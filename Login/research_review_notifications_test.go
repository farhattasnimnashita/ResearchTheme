package main

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

func TestDatasetAndBudgetRequestsNotifyBothSidesAndCanBeResubmitted(t *testing.T) {
	a, links := setup(t)
	register(t, a, "reviewflow-student@example.com", "student")
	verifyUser(t, a, links, "reviewflow-student@example.com")
	student := loginUser(t, a, "reviewflow-student@example.com", "student")
	projectID := makeProject(t, a, student)

	register(t, a, "reviewflow-teacher@example.com", "teacher")
	verifyUser(t, a, links, "reviewflow-teacher@example.com")
	teacher := loginUser(t, a, "reviewflow-teacher@example.com", "teacher")
	teacherID := researchToolTestUserID(t, a, "reviewflow-teacher@example.com")
	studentID := researchToolTestUserID(t, a, "reviewflow-student@example.com")
	if _, err := a.db.Exec("UPDATE projects SET teacher_id=?, supervision_status='accepted' WHERE id=?", teacherID, projectID); err != nil {
		t.Fatal(err)
	}

	datasetPayload := map[string]any{"project_id": projectID, "fields": map[string]string{
		"title": "Study survey dataset", "description": "An approved, de-identified research dataset.", "source_url": "https://example.org/dataset", "sensitivity": "Internal", "license": "CC BY 4.0",
	}}
	datasetResponse := call(t, a, http.MethodPost, "/api/research-tools/dataset-registry", datasetPayload, student)
	expect(t, datasetResponse, http.StatusCreated)
	var datasetSaved map[string]any
	if err := json.Unmarshal(datasetResponse.Body.Bytes(), &datasetSaved); err != nil {
		t.Fatal(err)
	}
	datasetID := int64(datasetSaved["id"].(float64))

	budgetPayload := map[string]any{"project_id": projectID, "fields": map[string]string{
		"title": "Cloud compute request", "category": "Software / cloud", "quantity": "1", "estimated_cost": "3500", "currency": "BDT", "description": "Short-term compute for model evaluation.",
	}}
	budgetResponse := call(t, a, http.MethodPost, "/api/research-tools/research-budget", budgetPayload, student)
	expect(t, budgetResponse, http.StatusCreated)
	var budgetSaved map[string]any
	if err := json.Unmarshal(budgetResponse.Body.Bytes(), &budgetSaved); err != nil {
		t.Fatal(err)
	}
	budgetID := int64(budgetSaved["id"].(float64))

	for _, kind := range []string{"dataset-registry", "research-budget"} {
		var teacherCount, studentCount int
		if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind=?", teacherID, projectID, kind).Scan(&teacherCount); err != nil {
			t.Fatal(err)
		}
		if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind=?", studentID, projectID, kind).Scan(&studentCount); err != nil {
			t.Fatal(err)
		}
		if teacherCount != 1 || studentCount != 1 {
			t.Fatalf("%s submission should notify both student and teacher; teacher=%d student=%d", kind, teacherCount, studentCount)
		}
	}

	queue := call(t, a, http.MethodGet, "/api/supervisor/tool-review-queue", nil, teacher)
	expect(t, queue, http.StatusOK)
	if !strings.Contains(queue.Body.String(), `"feature":"dataset-registry"`) || !strings.Contains(queue.Body.String(), `"feature":"research-budget"`) {
		t.Fatalf("teacher review queue must contain dataset and budget requests: %s", queue.Body.String())
	}

	for _, item := range []struct {
		feature string
		id      int64
	}{{"dataset-registry", datasetID}, {"research-budget", budgetID}} {
		response := call(t, a, http.MethodPost, "/api/supervisor/tool-reviews", map[string]any{
			"project_id": projectID, "feature": item.feature, "record_id": item.id,
			"status": "Changes Requested", "comment": "Please clarify the source and intended use before approval.",
		}, teacher)
		expect(t, response, http.StatusCreated)
	}

	studentNotices := call(t, a, http.MethodGet, "/api/notifications", nil, student)
	expect(t, studentNotices, http.StatusOK)
	if !strings.Contains(studentNotices.Body.String(), "Please clarify the source and intended use") {
		t.Fatalf("student dashboard should receive supervisor feedback notifications: %s", studentNotices.Body.String())
	}

	// A changes-requested dataset/budget can be edited and resubmitted. The
	// server resets status to Pending and notifies the assigned teacher again.
	datasetUpdate := map[string]any{"id": datasetID, "project_id": projectID, "fields": map[string]string{
		"title": "Study survey dataset v2", "description": "Updated description after supervisor feedback.", "source_url": "https://example.org/dataset-v2", "sensitivity": "Internal", "license": "CC BY 4.0",
	}}
	expect(t, call(t, a, http.MethodPut, "/api/research-tools/dataset-registry", datasetUpdate, student), http.StatusOK)
	budgetUpdate := map[string]any{"id": budgetID, "project_id": projectID, "fields": map[string]string{
		"title": "Cloud compute request v2", "category": "Software / cloud", "quantity": "1", "estimated_cost": "3200", "currency": "BDT", "description": "Updated estimate after supervisor feedback.",
	}}
	expect(t, call(t, a, http.MethodPut, "/api/research-tools/research-budget", budgetUpdate, student), http.StatusOK)

	for _, feature := range []string{"dataset-registry", "research-budget"} {
		listed := call(t, a, http.MethodGet, "/api/research-tools/"+feature+"?project_id="+itoa(projectID), nil, student)
		expect(t, listed, http.StatusOK)
		var records []researchToolRecord
		if err := json.Unmarshal(listed.Body.Bytes(), &records); err != nil || len(records) != 1 || records[0].Fields["approval_status"] != "Pending" {
			t.Fatalf("%s resubmission should return to Pending: %s (%v)", feature, listed.Body.String(), err)
		}
		var teacherCount int
		if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind=?", teacherID, projectID, feature).Scan(&teacherCount); err != nil {
			t.Fatal(err)
		}
		if teacherCount != 2 {
			t.Fatalf("%s resubmission should notify the teacher again; count=%d", feature, teacherCount)
		}
	}
}
