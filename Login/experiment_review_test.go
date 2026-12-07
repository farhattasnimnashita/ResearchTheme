package main

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

func TestExperimentReproducibilitySupervisorReviewFlow(t *testing.T) {
	a, links := setup(t)
	register(t, a, "experiment-flow-student@example.com", "student")
	verifyUser(t, a, links, "experiment-flow-student@example.com")
	studentCookie := loginUser(t, a, "experiment-flow-student@example.com", "student")

	register(t, a, "experiment-flow-teacher@example.com", "teacher")
	verifyUser(t, a, links, "experiment-flow-teacher@example.com")
	teacherCookie := loginUser(t, a, "experiment-flow-teacher@example.com", "teacher")

	projectID := makeProject(t, a, studentCookie)
	teacherID := researchToolTestUserID(t, a, "experiment-flow-teacher@example.com")
	if _, err := a.db.Exec("UPDATE projects SET teacher_id=? WHERE id=?", teacherID, projectID); err != nil {
		t.Fatal(err)
	}

	create := map[string]any{
		"project_id":      projectID,
		"experiment_name": "Baseline reproducibility run",
		"hypothesis":      "A fixed seed should produce repeatable results.",
		"run_date":        "2026-12-06",
		"protocol":        "Train the baseline with the documented split and fixed random seed.",
		"dataset_version": "dataset-v1",
		"environment":     "Go test environment; CPU only.",
		"parameters":      "epochs=5; batch=16",
		"random_seed":     "42",
		"accuracy":        88.5,
		"result_summary":  "Baseline result recorded for review.",
		"notes":           "First reproducibility run.",
	}
	created := call(t, a, http.MethodPost, "/api/experiment-reproducibility", create, studentCookie)
	expect(t, created, 201)
	var createdResult struct {
		ID int64 `json:"id"`
	}
	if err := json.Unmarshal(created.Body.Bytes(), &createdResult); err != nil || createdResult.ID <= 0 {
		t.Fatalf("missing experiment record ID: %s (%v)", created.Body.String(), err)
	}

	requested := call(t, a, http.MethodPost, "/api/experiment-reproducibility", map[string]any{
		"action": "request_review", "project_id": projectID, "id": createdResult.ID,
	}, studentCookie)
	expect(t, requested, 200)
	duplicate := call(t, a, http.MethodPost, "/api/experiment-reproducibility", map[string]any{
		"action": "request_review", "project_id": projectID, "id": createdResult.ID,
	}, studentCookie)
	expect(t, duplicate, 409)

	teacherNotifications := call(t, a, http.MethodGet, "/api/notifications", nil, teacherCookie)
	expect(t, teacherNotifications, 200)
	if !strings.Contains(teacherNotifications.Body.String(), "experiment_review") || !strings.Contains(teacherNotifications.Body.String(), "Baseline reproducibility run") {
		t.Fatalf("teacher should receive an experiment-review notification: %s", teacherNotifications.Body.String())
	}

	teacherRecords := call(t, a, http.MethodGet, "/api/experiment-reproducibility", nil, teacherCookie)
	expect(t, teacherRecords, 200)
	if !strings.Contains(teacherRecords.Body.String(), `"supervisor_review_status":"Pending"`) {
		t.Fatalf("teacher Experiment Review should load pending student requests: %s", teacherRecords.Body.String())
	}

	review := call(t, a, http.MethodPost, "/api/supervisor/tool-reviews", map[string]any{
		"project_id": projectID,
		"feature":    "experiment-reproducibility",
		"record_id":  createdResult.ID,
		"status":     "Changes Requested",
		"comment":    "Please include the software version and explain the dataset split.",
	}, teacherCookie)
	expect(t, review, 201)

	studentRecords := call(t, a, http.MethodGet, "/api/experiment-reproducibility", nil, studentCookie)
	expect(t, studentRecords, 200)
	if !strings.Contains(studentRecords.Body.String(), `"supervisor_review_status":"Changes Requested"`) {
		t.Fatalf("student should see updated experiment review status: %s", studentRecords.Body.String())
	}

	history := call(t, a, http.MethodGet, "/api/supervisor/tool-reviews?project_id="+itoa(projectID)+"&feature=experiment-reproducibility&record_id="+itoa(createdResult.ID), nil, studentCookie)
	expect(t, history, 200)
	if !strings.Contains(history.Body.String(), "Please include the software version") {
		t.Fatalf("student should see teacher feedback in experiment review history: %s", history.Body.String())
	}

	studentNotifications := call(t, a, http.MethodGet, "/api/notifications", nil, studentCookie)
	expect(t, studentNotifications, 200)
	if !strings.Contains(studentNotifications.Body.String(), "Please include the software version") {
		t.Fatalf("student should receive teacher feedback as a notification: %s", studentNotifications.Body.String())
	}

	edited := call(t, a, http.MethodPost, "/api/experiment-reproducibility", map[string]any{
		"id": createdResult.ID, "project_id": projectID,
		"experiment_name": "Baseline reproducibility run",
		"hypothesis":      "A fixed seed should produce repeatable results.",
		"run_date":        "2026-12-06",
		"protocol":        "Updated: document the software version and split.",
		"dataset_version": "dataset-v1", "environment": "Go test environment; CPU only; Go 1.23.",
		"parameters": "epochs=5; batch=16", "random_seed": "42", "accuracy": 88.5,
		"result_summary": "Baseline result recorded for review.", "notes": "Updated from supervisor comments.",
	}, studentCookie)
	expect(t, edited, 200)

	resubmitted := call(t, a, http.MethodPost, "/api/experiment-reproducibility", map[string]any{
		"action": "request_review", "project_id": projectID, "id": createdResult.ID,
	}, studentCookie)
	expect(t, resubmitted, 200)
}
