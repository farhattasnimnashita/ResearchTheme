package main

import (
	"encoding/json"
	"testing"
	"time"
)

func TestTeacherCanUseAdvancedResearchLibrary(t *testing.T) {
	a, links := setup(t)
	register(t, a, "research-teacher@example.com", "teacher")
	verifyUser(t, a, links, "research-teacher@example.com")
	teacher := loginUser(t, a, "research-teacher@example.com", "teacher")
	paper := ResearchPaper{Title: "A Teacher Research Paper", Authors: "A Researcher", Year: 2025, DOI: "10.1000/example", URL: "https://example.org/paper", Source: "OpenAlex"}
	expect(t, call(t, a, "POST", "/api/research/saved-papers", paper, teacher), 201)
	w := call(t, a, "GET", "/api/research/saved-papers", nil, teacher)
	expect(t, w, 200)
	var saved []savedResearchPaper
	if err := json.Unmarshal(w.Body.Bytes(), &saved); err != nil || len(saved) != 1 || saved[0].Title != paper.Title {
		t.Fatalf("teacher research library did not return saved paper: %s (%v)", w.Body.String(), err)
	}
}

func TestSupervisionRequestDailyEmailAndDashboardReminder(t *testing.T) {
	a, _, teacher, _, projectID := workspaceFixture(t)
	var teacherID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='supervisor@example.com'").Scan(&teacherID); err != nil {
		t.Fatal(err)
	}
	var first int64
	if err := a.db.QueryRow("SELECT last_sent_at FROM supervision_request_reminders WHERE project_id=?", projectID).Scan(&first); err != nil || first == 0 {
		t.Fatalf("initial reminder timestamp missing: %d (%v)", first, err)
	}
	var before int
	if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind='request'", teacherID, projectID).Scan(&before); err != nil || before != 1 {
		t.Fatalf("expected one initial dashboard request notification, got %d (%v)", before, err)
	}
	a.startSupervisionRequestNotifications(projectID, 1, teacherID)
	var repeated int
	if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind='request' AND read_at=0", teacherID, projectID).Scan(&repeated); err != nil || repeated != 1 {
		t.Fatalf("duplicate submission hook created more than one unread request item: %d (%v)", repeated, err)
	}
	if err := a.sendSupervisionRequestEmail(projectID, false); err != nil {
		t.Fatal(err)
	}
	var unchanged int64
	_ = a.db.QueryRow("SELECT last_sent_at FROM supervision_request_reminders WHERE project_id=?", projectID).Scan(&unchanged)
	if unchanged != first {
		t.Fatal("daily reminder was sent more than once within 24 hours")
	}
	_, _ = a.db.Exec("UPDATE supervision_request_reminders SET last_sent_at=? WHERE project_id=?", time.Now().Add(-25*time.Hour).Unix(), projectID)
	a.sendDueSupervisionReminders()
	var after int
	if err := a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind='request' AND read_at=0", teacherID, projectID).Scan(&after); err != nil || after != 1 {
		t.Fatalf("expected one unread dashboard request item after daily reminder, got %d (%v)", after, err)
	}
	_, _ = a.db.Exec("UPDATE projects SET supervision_status='accepted' WHERE id=?", projectID)
	_, _ = a.db.Exec("UPDATE supervision_request_reminders SET last_sent_at=0 WHERE project_id=?", projectID)
	a.sendDueSupervisionReminders()
	var finalCount int
	_ = a.db.QueryRow("SELECT COUNT(*) FROM workspace_notifications WHERE user_id=? AND project_id=? AND kind='request'", teacherID, projectID).Scan(&finalCount)
	if finalCount != 1 {
		t.Fatal("reminder continued after teacher responded")
	}
	_ = teacher
}
