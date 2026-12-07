package main

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

func TestTeacherCanViewOnlyAssignedStudentLogs(t *testing.T) {
	a, links := setup(t)
	if err := migrateWorkspace(a.db.DB); err != nil {
		t.Fatal(err)
	}
	for name, migrate := range map[string]func(*Database) error{
		"ethics":   migrateEthicsReviews,
		"tracking": migrateResearchTracking,
		"tools":    migrateResearchTools,
	} {
		if err := migrate(a.db); err != nil {
			t.Fatalf("%s migration failed: %v", name, err)
		}
	}

	register(t, a, "logs-student@example.com", "student")
	verifyUser(t, a, links, "logs-student@example.com")
	student := loginUser(t, a, "logs-student@example.com", "student")
	projectID := makeProject(t, a, student)

	register(t, a, "logs-teacher@example.com", "teacher")
	verifyUser(t, a, links, "logs-teacher@example.com")
	teacher := loginUser(t, a, "logs-teacher@example.com", "teacher")
	teacherID := researchToolTestUserID(t, a, "logs-teacher@example.com")
	if _, err := a.db.Exec(`UPDATE projects SET teacher_id=?,status='approved',supervision_status='accepted' WHERE id=?`, teacherID, projectID); err != nil {
		t.Fatal(err)
	}

	created := call(t, a, http.MethodPost, "/api/experiment-reproducibility", map[string]any{
		"project_id":      projectID,
		"experiment_name": "Reproducibility run A",
		"run_date":        "2026-12-07",
		"protocol":        "Train and evaluate using the recorded protocol.",
		"environment":     "Go test environment",
		"accuracy":        88.5,
		"result_summary":  "Baseline reproduced successfully.",
		"notes":           "Student experiment log entry",
	}, student)
	expect(t, created, http.StatusCreated)

	toolCreated := call(t, a, http.MethodPost, "/api/research-tools/dataset-registry", map[string]any{
		"project_id": projectID,
		"fields": map[string]string{
			"title": "Student dataset log", "description": "A de-identified dataset record.",
			"source_url": "https://example.org/data", "sensitivity": "Internal", "license": "CC BY 4.0",
		},
	}, student)
	expect(t, toolCreated, http.StatusCreated)

	response := call(t, a, http.MethodGet, "/api/teacher/student-logs", nil, teacher)
	expect(t, response, http.StatusOK)
	var logs []studentLogEntry
	if err := json.Unmarshal(response.Body.Bytes(), &logs); err != nil {
		t.Fatalf("could not decode student logs: %v; body=%s", err, response.Body.String())
	}
	if len(logs) < 2 {
		t.Fatalf("expected experiment and dataset log entries; got %d: %s", len(logs), response.Body.String())
	}
	body := response.Body.String()
	if !strings.Contains(body, "Reproducibility run A") || !strings.Contains(body, "Student dataset log") {
		t.Fatalf("expected assigned student's experiment and dataset records: %s", body)
	}

	register(t, a, "other-logs-teacher@example.com", "teacher")
	verifyUser(t, a, links, "other-logs-teacher@example.com")
	otherTeacher := loginUser(t, a, "other-logs-teacher@example.com", "teacher")
	unassigned := call(t, a, http.MethodGet, "/api/teacher/student-logs", nil, otherTeacher)
	expect(t, unassigned, http.StatusOK)
	if strings.Contains(unassigned.Body.String(), "Reproducibility run A") || strings.Contains(unassigned.Body.String(), "Student dataset log") {
		t.Fatalf("unassigned teacher must not see another teacher's project logs: %s", unassigned.Body.String())
	}

	studentDenied := call(t, a, http.MethodGet, "/api/teacher/student-logs", nil, student)
	expect(t, studentDenied, http.StatusForbidden)
}
