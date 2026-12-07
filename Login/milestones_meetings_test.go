package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// callNL resets the shared per-IP rate limiter: these tests exercise many
// consecutive workflow steps, not the limiter itself.
func callNL(t *testing.T, a *App, method, path string, data any, cookie *http.Cookie) *httptest.ResponseRecorder {
	t.Helper()
	a.limits = nil
	return call(t, a, method, path, data, cookie)
}

type milestoneList struct {
	Summary    map[string]int  `json:"summary"`
	Milestones []milestoneView `json:"milestones"`
}

type meetingList struct {
	Summary  map[string]int `json:"summary"`
	Meetings []meetingView  `json:"meetings"`
}

func getMilestones(t *testing.T, a *App, c *http.Cookie, query string) milestoneList {
	t.Helper()
	w := callNL(t, a, "GET", "/api/milestones"+query, nil, c)
	expect(t, w, 200)
	var out milestoneList
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func getMeetings(t *testing.T, a *App, c *http.Cookie, query string) meetingList {
	t.Helper()
	w := callNL(t, a, "GET", "/api/meetings"+query, nil, c)
	expect(t, w, 200)
	var out meetingList
	if err := json.Unmarshal(w.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	return out
}

func createdID(t *testing.T, a *App, c *http.Cookie, path string, body any) int64 {
	t.Helper()
	w := callNL(t, a, "POST", path, body, c)
	expect(t, w, 201)
	var out struct {
		ID int64 `json:"id"`
	}
	if json.Unmarshal(w.Body.Bytes(), &out) != nil || out.ID == 0 {
		t.Fatal("missing id")
	}
	return out.ID
}

func TestMilestoneStudentTeacherStudentWorkflow(t *testing.T) {
	a, owner, teacher, outsider, pid := workspaceFixture(t)
	a.limits = nil
	future := time.Now().Add(72 * time.Hour).Unix()
	id := createdID(t, a, teacher, "/api/milestones", map[string]any{"project_id": pid, "title": "Literature Review", "body": "Survey twenty papers", "stage": "Literature Review", "due_at": future})
	expect(t, callNL(t, a, "POST", "/api/milestones", map[string]any{"project_id": pid, "title": "Student must not create milestones", "stage": "Research Proposal"}, owner), 403)
	path := "/api/milestones/" + itoa(id)

	// Teacher-created milestone appears for the assigned student team.
	list := getMilestones(t, a, teacher, "")
	if len(list.Milestones) != 1 || list.Summary["total"] != 1 || list.Milestones[0].WorkStatus != "not_started" || list.Milestones[0].ReviewStatus != "none" {
		t.Fatalf("supervisor does not see the teacher-created milestone: %+v", list.Summary)
	}
	if got := getMilestones(t, a, outsider, ""); len(got.Milestones) != 0 {
		t.Fatal("unassigned supervisor can see another team's milestones")
	}
	expect(t, callNL(t, a, "GET", "/api/milestones?project_id="+itoa(pid), nil, outsider), 403)
	expect(t, callNL(t, a, "POST", "/api/milestones", map[string]any{"project_id": pid, "title": "Sneaky milestone", "stage": "Research Proposal"}, outsider), 403)
	expect(t, callNL(t, a, "GET", "/api/milestones", nil, nil), 401)

	// Progress belongs to the team; the supervisor cannot change it.
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 40}, owner), 200)
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 90}, teacher), 403)
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 140}, owner), 400)
	m := getMilestones(t, a, teacher, "").Milestones[0]
	if m.Progress != 40 || m.WorkStatus != "in_progress" || m.ReviewStatus != "none" || m.Status != "active" {
		t.Fatalf("progress did not synchronise: %+v", m)
	}

	// Submission rules.
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{}, owner), 400)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "x", "evidence": []string{"javascript:alert(1)"}}, owner), 400)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "x", "evidence": []string{"/api/files/9999"}}, owner), 400)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "Draft"}, teacher), 403)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "First draft ready", "evidence": []string{"https://example.com/draft.pdf"}, "progress": 100}, owner), 200)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "again"}, owner), 409)
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 10}, owner), 409)
	list = getMilestones(t, a, teacher, "")
	m = list.Milestones[0]
	if list.Summary["pending_review"] != 1 || m.ReviewStatus != "pending_review" || m.WorkStatus != "submitted" || len(m.Submissions) != 1 || m.Submissions[0].Evidence[0] != "https://example.com/draft.pdf" {
		t.Fatalf("submission is not pending review: %+v", list.Summary)
	}

	// Only the assigned supervisor reviews; revision needs a reason.
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "approve"}, owner), 403)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "approve"}, outsider), 404)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "revision"}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "revision", "reason": strings.Repeat("x", 301)}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "bogus", "reason": "nope"}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "revision", "reason": "Add the missing comparison table"}, teacher), 200)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "approve"}, teacher), 409)

	// The decision is visible to the student, who keeps independent progress.
	m = getMilestones(t, a, owner, "").Milestones[0]
	if m.ReviewStatus != "revision_requested" || m.ReviewReason != "Add the missing comparison table" || m.Status != "changes_requested" || m.Feedback != m.ReviewReason || m.WorkStatus != "in_progress" {
		t.Fatalf("student does not see the revision request: %+v", m)
	}
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 80}, owner), 200)

	// Resubmission automatically returns to Pending Review and keeps history.
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "Comparison table added"}, owner), 200)
	m = getMilestones(t, a, teacher, "").Milestones[0]
	if m.ReviewStatus != "pending_review" || len(m.Submissions) != 2 || m.Submissions[0].Decision != "revision_requested" || m.Submissions[1].Decision != "pending" {
		t.Fatalf("resubmission did not return to review: %+v", m.Submissions)
	}
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "approve", "reason": "Well done"}, teacher), 200)
	list = getMilestones(t, a, owner, "?project_id="+itoa(pid))
	m = list.Milestones[0]
	if list.Summary["completed"] != 1 || m.ReviewStatus != "approved" || m.Status != "approved" || m.Submissions[1].Decision != "approved" || m.Submissions[1].ReviewedBy == "" {
		t.Fatalf("approval not recorded: %+v", m)
	}
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 10}, owner), 409)

	// Version trail and notifications reuse the existing systems.
	w := callNL(t, a, "GET", "/api/records/"+itoa(id)+"/history", nil, owner)
	expect(t, w, 200)
	var versions []any
	json.Unmarshal(w.Body.Bytes(), &versions)
	if len(versions) < 5 {
		t.Fatalf("history is incomplete: %d", len(versions))
	}
	expect(t, callNL(t, a, "GET", "/api/records/"+itoa(id)+"/history", nil, outsider), 403)
	notes := callNL(t, a, "GET", "/api/notifications", nil, teacher).Body.String()
	if !strings.Contains(notes, "Submitted for review: Literature Review") {
		t.Fatal("supervisor was not notified of the submission")
	}
	notes = callNL(t, a, "GET", "/api/notifications", nil, owner).Body.String()
	if !strings.Contains(notes, "Revision requested") || !strings.Contains(notes, "Approved: Literature Review") {
		t.Fatal("student was not notified of review decisions")
	}
}

func TestMilestoneOverdueAndSupervisorMilestones(t *testing.T) {
	a, owner, teacher, _, pid := workspaceFixture(t)
	a.limits = nil
	past := time.Now().Add(-48 * time.Hour).Unix()
	late := createdID(t, a, teacher, "/api/milestones", map[string]any{"project_id": pid, "title": "Research Proposal", "stage": "Research Proposal", "due_at": past})
	custom := createdID(t, a, teacher, "/api/milestones", map[string]any{"project_id": pid, "title": "Field survey in Sylhet", "stage": "Custom Stage", "custom_stage_name": "Field research"})
	list := getMilestones(t, a, teacher, "")
	if list.Summary["total"] != 2 || list.Summary["overdue"] != 1 || list.Summary["completed"] != 0 {
		t.Fatalf("overview counts wrong: %+v", list.Summary)
	}
	for _, m := range list.Milestones {
		if m.ID == late && !m.Overdue {
			t.Fatal("past deadline not flagged")
		}
		if m.ID == custom && (m.Overdue || m.Stage != "Custom Stage" || m.CustomStageName != "Field research") {
			t.Fatal("custom stage lost or wrongly overdue")
		}
	}
	// Students cannot rewrite supervisor milestones but can report progress.
	expect(t, callNL(t, a, "POST", "/api/milestones/"+itoa(late)+"/update", map[string]any{"title": "Changed"}, owner), 403)
	expect(t, callNL(t, a, "POST", "/api/milestones/"+itoa(late)+"/update", map[string]any{"due_at": time.Now().Add(time.Hour).Unix()}, owner), 403)
	expect(t, callNL(t, a, "POST", "/api/milestones/"+itoa(late)+"/update", map[string]any{"progress": 20, "work_status": "in_progress"}, owner), 200)
	// The assigned supervisor can extend deadlines and edit milestone details.
	expect(t, callNL(t, a, "POST", "/api/milestones/"+itoa(custom)+"/update", map[string]any{"due_at": time.Now().Add(96 * time.Hour).Unix()}, teacher), 200)
	expect(t, callNL(t, a, "POST", "/api/milestones/"+itoa(custom)+"/update", map[string]any{"title": "Rewritten"}, teacher), 200)
	// The generic records API cannot bypass the dedicated teacher workflow.
	expect(t, callNL(t, a, "POST", "/api/workspace/"+itoa(pid)+"/records", WorkspaceRecord{Kind: "milestone", Title: "Legacy bypass", Status: "completed"}, teacher), 403)
	list = getMilestones(t, a, owner, "")
	if list.Summary["total"] != 2 || list.Summary["completed"] != 0 {
		t.Fatalf("milestone ownership or statuses wrong: %+v", list.Summary)
	}
}

func TestMeetingRequestAcceptRejectRescheduleWorkflow(t *testing.T) {
	a, owner, teacher, outsider, pid := workspaceFixture(t)
	a.limits = nil
	start := time.Now().Add(48 * time.Hour).Truncate(time.Minute).Unix()
	id := createdID(t, a, owner, "/api/meetings", map[string]any{"project_id": pid, "title": "Review results", "body": "Discuss evaluation", "due_at": start, "duration_min": 45})
	path := "/api/meetings/" + itoa(id)
	list := getMeetings(t, a, teacher, "")
	if len(list.Meetings) != 1 || list.Summary["pending"] != 1 || list.Meetings[0].Status != "pending" || list.Meetings[0].DurationMin != 45 || len(list.Meetings[0].Participants) < 2 {
		t.Fatalf("supervisor cannot see the request: %+v", list.Summary)
	}
	if len(getMeetings(t, a, outsider, "").Meetings) != 0 {
		t.Fatal("unassigned supervisor sees another team's meetings")
	}
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "accept"}, outsider), 404)
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "accept"}, owner), 403)
	expect(t, callNL(t, a, "POST", "/api/meetings", map[string]any{"project_id": pid, "title": "Past", "due_at": time.Now().Add(-time.Hour).Unix()}, owner), 400)

	// Alternative time, then the student accepts it.
	alt := start + 7200
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "suggest", "alt_at": time.Now().Add(-time.Hour).Unix()}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "suggest", "alt_at": alt, "reason": "I teach until noon"}, teacher), 200)
	m := getMeetings(t, a, owner, "").Meetings[0]
	if m.Status != "pending" || m.AltAt != alt || m.AltNote != "I teach until noon" {
		t.Fatalf("student cannot see the alternative: %+v", m)
	}
	expect(t, callNL(t, a, "POST", path+"/reply", map[string]any{"action": "accept_alternative"}, teacher), 403)
	expect(t, callNL(t, a, "POST", path+"/reply", map[string]any{"action": "accept_alternative"}, owner), 200)
	m = getMeetings(t, a, owner, "").Meetings[0]
	if m.Status != "scheduled" || m.DueAt != alt || m.AltAt != 0 {
		t.Fatalf("alternative not applied: %+v", m)
	}

	// Overlapping request cannot be confirmed; rejection needs a reason.
	other := createdID(t, a, owner, "/api/meetings", map[string]any{"project_id": pid, "title": "Overlap", "due_at": alt + 900, "duration_min": 30})
	otherPath := "/api/meetings/" + itoa(other)
	expect(t, callNL(t, a, "POST", otherPath+"/respond", map[string]any{"action": "accept"}, teacher), 409)
	expect(t, callNL(t, a, "POST", otherPath+"/respond", map[string]any{"action": "reject"}, teacher), 400)
	expect(t, callNL(t, a, "POST", otherPath+"/respond", map[string]any{"action": "reject", "reason": "Please send the draft first"}, teacher), 200)
	expect(t, callNL(t, a, "POST", otherPath+"/respond", map[string]any{"action": "accept"}, teacher), 409)
	declined := getMeetings(t, a, owner, "").Meetings
	var sawRejected bool
	for _, d := range declined {
		if d.ID == other && d.Status == "rejected" && d.Feedback == "Please send the draft first" {
			sawRejected = true
		}
	}
	if !sawRejected {
		t.Fatal("student does not see the rejection reason")
	}

	// Reschedule with a reason, keep a record of the previous slot.
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "reschedule", "due_at": alt + 86400}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "reschedule", "due_at": alt + 86400, "reason": "Faculty meeting"}, teacher), 200)
	m = getMeetings(t, a, owner, "").Meetings[0]
	for _, c := range getMeetings(t, a, owner, "").Meetings {
		if c.ID == id {
			m = c
		}
	}
	if m.DueAt != alt+86400 || m.RescheduledFrom != alt || m.Status != "scheduled" {
		t.Fatalf("reschedule not saved: %+v", m)
	}

	// Notes, decisions and action items stay with the project team.
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "Student forged notes"}, owner), 403)
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "Reviewed the evaluation chapter."}, teacher), 200)
	expect(t, callNL(t, a, "POST", path+"/items", map[string]any{"kind": "decision", "body": "Use 5-fold validation"}, owner), 403)
	expect(t, callNL(t, a, "POST", path+"/items", map[string]any{"kind": "decision", "body": "Use 5-fold validation", "assignee_id": 1}, teacher), 400)
	expect(t, callNL(t, a, "POST", path+"/items", map[string]any{"kind": "decision", "body": "Use 5-fold validation"}, teacher), 201)
	var ownerID int64
	a.db.QueryRow("SELECT id FROM users WHERE email='owner@example.com'").Scan(&ownerID)
	var outsiderID int64
	a.db.QueryRow("SELECT id FROM users WHERE email='outsider@example.com'").Scan(&outsiderID)
	expect(t, callNL(t, a, "POST", path+"/items", map[string]any{"kind": "action", "body": "Rerun baselines", "assignee_id": outsiderID}, teacher), 400)
	itemID := createdID(t, a, teacher, path+"/items", map[string]any{"kind": "action", "body": "Rerun baselines", "assignee_id": ownerID, "due_at": alt + 7*86400})
	expect(t, callNL(t, a, "POST", "/api/meeting-items/"+itoa(itemID), map[string]any{"done": true}, outsider), 404)
	expect(t, callNL(t, a, "POST", "/api/meeting-items/"+itoa(itemID), map[string]any{"done": true}, owner), 200)
	for _, c := range getMeetings(t, a, owner, "").Meetings {
		if c.ID == id {
			m = c
		}
	}
	if m.Notes != "Reviewed the evaluation chapter." || m.NotesBy == "" || len(m.Items) != 2 || !m.Items[1].Done || m.Items[1].AssigneeName == "" {
		t.Fatalf("notes or items missing for the team: %+v", m)
	}
	expect(t, callNL(t, a, "DELETE", "/api/meeting-items/"+itoa(itemID), nil, owner), 403)

	// Completion needs the meeting to have started; cancellation needs a reason.
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "complete"}, teacher), 409)
	a.db.Exec("UPDATE workspace_records SET due_at=? WHERE id=?", time.Now().Add(-3*time.Hour).Unix(), id)
	if !getMeetings(t, a, teacher, "").Meetings[0].NeedsClosure && !anyNeedsClosure(getMeetings(t, a, teacher, "").Meetings) {
		t.Fatal("started meeting should ask to be closed")
	}
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "complete"}, teacher), 200)
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "cancel", "reason": "late"}, teacher), 409)
	summary := getMeetings(t, a, teacher, "").Summary
	if summary["completed"] != 1 || summary["rejected"] != 1 || summary["pending"] != 0 {
		t.Fatalf("summary wrong: %+v", summary)
	}

	// Cancel a scheduled meeting with a reason, and withdraw a pending request.
	next := createdID(t, a, owner, "/api/meetings", map[string]any{"project_id": pid, "title": "Follow-up", "due_at": start + 4*86400})
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(next)+"/respond", map[string]any{"action": "accept"}, teacher), 200)
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(next)+"/respond", map[string]any{"action": "cancel"}, teacher), 400)
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(next)+"/respond", map[string]any{"action": "cancel", "reason": "Supervisor travelling"}, teacher), 200)
	withdrawn := createdID(t, a, owner, "/api/meetings", map[string]any{"project_id": pid, "title": "Not needed", "due_at": start + 5*86400})
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(withdrawn)+"/reply", map[string]any{"action": "edit", "title": "Needed after all", "body": "Agenda", "due_at": start + 6*86400}, owner), 200)
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(withdrawn)+"/reply", map[string]any{"action": "withdraw"}, owner), 200)
	expect(t, callNL(t, a, "POST", "/api/meetings/"+itoa(withdrawn)+"/reply", map[string]any{"action": "withdraw"}, owner), 409)
	summary = getMeetings(t, a, owner, "?project_id="+itoa(pid)).Summary
	if summary["cancelled"] != 2 || summary["total"] != 4 {
		t.Fatalf("cancelled meetings not tracked: %+v", summary)
	}

	// History and notifications.
	w := callNL(t, a, "GET", "/api/records/"+itoa(id)+"/history", nil, owner)
	expect(t, w, 200)
	var versions []any
	json.Unmarshal(w.Body.Bytes(), &versions)
	if len(versions) < 4 {
		t.Fatalf("meeting history incomplete: %d", len(versions))
	}
	notes := callNL(t, a, "GET", "/api/notifications", nil, owner).Body.String()
	if !strings.Contains(notes, "Alternative time suggested") || !strings.Contains(notes, "Meeting rescheduled") || !strings.Contains(notes, "Meeting completed") {
		t.Fatal("student was not notified of meeting decisions")
	}
}

func anyNeedsClosure(list []meetingView) bool {
	for _, m := range list {
		if m.NeedsClosure {
			return true
		}
	}
	return false
}

func TestSupervisorScheduledMeetingAndMigrationRepeats(t *testing.T) {
	a, owner, teacher, _, pid := workspaceFixture(t)
	a.limits = nil
	start := time.Now().Add(24 * time.Hour).Unix()
	createdID(t, a, teacher, "/api/meetings", map[string]any{"project_id": pid, "title": "Kick-off", "due_at": start, "duration_min": 60})
	expect(t, callNL(t, a, "POST", "/api/meetings", map[string]any{"project_id": pid, "title": "Clash", "due_at": start + 600, "duration_min": 60}, teacher), 409)
	if m := getMeetings(t, a, owner, "").Meetings; len(m) != 1 || m[0].Status != "scheduled" {
		t.Fatal("a supervisor-scheduled meeting must appear as confirmed for the team")
	}
	for i := 0; i < 2; i++ {
		if err := migrateMilestonesMeetings(a.db); err != nil {
			t.Fatal(err)
		}
	}
	if len(getMeetings(t, a, owner, "").Meetings) != 1 {
		t.Fatal("repeating the migration lost meetings")
	}
}

func TestMeetingNotesPrivacyCalendarAndNotificationNavigation(t *testing.T) {
	a, student, teacher, _, pid := workspaceFixture(t)
	a.limits = nil
	start := time.Now().Add(72 * time.Hour).Truncate(time.Minute).Unix()
	meetingID := createdID(t, a, student, "/api/meetings", map[string]any{
		"project_id": pid, "title": "Notes and calendar integration", "body": "Discuss findings", "due_at": start, "duration_min": 45,
	})
	path := "/api/meetings/" + itoa(meetingID)
	expect(t, callNL(t, a, "POST", path+"/respond", map[string]any{"action": "accept"}, teacher), 200)

	// A student can save private notes, but cannot publish shared supervisor notes.
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "My private reminders", "visibility": "private"}, student), 200)
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "I am the student", "visibility": "shared"}, student), 403)

	// A teacher can keep a private note and separately share a summary with the team.
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "Teacher-only reminder", "visibility": "private"}, teacher), 200)
	expect(t, callNL(t, a, "POST", path+"/notes", map[string]any{"notes": "Please compare the two result tables", "visibility": "shared"}, teacher), 200)

	var studentNotes struct {
		Personal string `json:"personal_note"`
		Shared   string `json:"shared_note"`
	}
	studentResponse := callNL(t, a, "GET", path+"/notes", nil, student)
	expect(t, studentResponse, 200)
	if err := json.Unmarshal(studentResponse.Body.Bytes(), &studentNotes); err != nil {
		t.Fatal(err)
	}
	if studentNotes.Personal != "My private reminders" || studentNotes.Shared != "Please compare the two result tables" {
		t.Fatalf("student notes are not correctly separated: %+v", studentNotes)
	}

	var teacherNotes struct {
		Personal string `json:"personal_note"`
		Shared   string `json:"shared_note"`
	}
	teacherResponse := callNL(t, a, "GET", path+"/notes", nil, teacher)
	expect(t, teacherResponse, 200)
	if err := json.Unmarshal(teacherResponse.Body.Bytes(), &teacherNotes); err != nil {
		t.Fatal(err)
	}
	if teacherNotes.Personal != "Teacher-only reminder" || teacherNotes.Shared != "Please compare the two result tables" {
		t.Fatalf("teacher notes are not correctly separated: %+v", teacherNotes)
	}

	// The accepted meeting must be visible in the calendar with a deep link.
	calendarResponse := callNL(t, a, "GET", "/api/calendar", nil, student)
	expect(t, calendarResponse, 200)
	var events []calendarEvent
	if err := json.Unmarshal(calendarResponse.Body.Bytes(), &events); err != nil {
		t.Fatal(err)
	}
	foundMeeting := false
	for _, event := range events {
		if event.ID == meetingID {
			foundMeeting = event.Kind == "meeting" && event.Status == "scheduled" && event.Route == "#meetings/"+itoa(meetingID)
		}
	}
	if !foundMeeting {
		t.Fatal("accepted meeting did not appear in the calendar with its meeting link")
	}

	// Shared-note notifications contain the meeting destination and can be read individually.
	notificationResponse := callNL(t, a, "GET", "/api/notifications", nil, student)
	expect(t, notificationResponse, 200)
	var notifications []struct {
		ID         int64  `json:"id"`
		Message    string `json:"message"`
		TargetType string `json:"target_type"`
		TargetID   int64  `json:"target_id"`
		Route      string `json:"route"`
		ReadAt     int64  `json:"read_at"`
	}
	if err := json.Unmarshal(notificationResponse.Body.Bytes(), &notifications); err != nil {
		t.Fatal(err)
	}
	var noteNoticeID int64
	for _, n := range notifications {
		if strings.Contains(n.Message, "Supervisor shared meeting notes") {
			if n.TargetType != "meeting" || n.TargetID != meetingID || n.Route != "#meetings/"+itoa(meetingID) {
				t.Fatalf("shared-note notification has the wrong destination: %+v", n)
			}
			noteNoticeID = n.ID
			break
		}
	}
	if noteNoticeID == 0 {
		t.Fatal("student did not receive a shared-meeting-note notification")
	}
	expect(t, callNL(t, a, "POST", "/api/notifications/"+itoa(noteNoticeID)+"/read", map[string]any{}, student), 200)
}

func TestNotificationRouteForProjectRecords(t *testing.T) {
	if got := notificationRoute("student", "task", "task", 42, 7); got != "#milestones/42" {
		t.Fatalf("student task notification route = %q", got)
	}
	if got := notificationRoute("teacher", "task", "task", 42, 7); got != "#projects/7/progress" {
		t.Fatalf("teacher task notification route = %q", got)
	}
}

func TestMilestoneProgressAndReviewsAreIndependentPerStudent(t *testing.T) {
	a, links := setup(t)
	a.limits = nil
	for _, v := range []struct{ email, role string }{
		{"owner@example.com", "student"},
		{"supervisor@example.com", "teacher"},
		{"outsider@example.com", "teacher"},
		{"teammate@example.com", "student"},
	} {
		register(t, a, v.email, v.role)
		verifyUser(t, a, links, v.email)
	}
	owner := loginUser(t, a, "owner@example.com", "student")
	teacher := loginUser(t, a, "supervisor@example.com", "teacher")
	teammate := loginUser(t, a, "teammate@example.com", "student")
	pid := makeProject(t, a, owner)
	var teacherID, ownerID, teammateID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='supervisor@example.com'").Scan(&teacherID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='owner@example.com'").Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='teammate@example.com'").Scan(&teammateID); err != nil {
		t.Fatal(err)
	}
	expect(t, callNL(t, a, "POST", "/api/projects/"+itoa(pid)+"/submit", map[string]any{"teacher_id": teacherID, "abstract": "A substantial research idea about collaborative research milestones."}, owner), 200)
	if _, err := a.db.Exec("INSERT INTO team_members(project_id,user_id) VALUES(?,?)", pid, teammateID); err != nil {
		t.Fatal(err)
	}

	id := createdID(t, a, teacher, "/api/milestones", map[string]any{
		"project_id": pid, "title": "Shared research stage", "stage": "Methodology", "body": "Complete the method section",
	})
	path := "/api/milestones/" + itoa(id)
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 25}, owner), 200)
	expect(t, callNL(t, a, "POST", path+"/update", map[string]any{"progress": 70}, teammate), 200)

	ownerView := getMilestones(t, a, owner, "").Milestones[0]
	teammateView := getMilestones(t, a, teammate, "").Milestones[0]
	teacherView := getMilestones(t, a, teacher, "").Milestones[0]
	if ownerView.Progress != 25 || teammateView.Progress != 70 || len(teacherView.MemberProgress) != 2 {
		t.Fatalf("student progress was not stored separately: owner=%d teammate=%d members=%+v", ownerView.Progress, teammateView.Progress, teacherView.MemberProgress)
	}

	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "Owner's methodology draft"}, owner), 200)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "Teammate's methodology draft"}, teammate), 200)
	teacherView = getMilestones(t, a, teacher, "").Milestones[0]
	if len(teacherView.Submissions) != 2 || teacherView.Submissions[0].SubmittedByID == teacherView.Submissions[1].SubmittedByID {
		t.Fatalf("teacher did not receive individually attributed submissions: %+v", teacherView.Submissions)
	}

	var ownerSubmission int64
	for _, submission := range teacherView.Submissions {
		if submission.SubmittedByID == ownerID {
			ownerSubmission = submission.ID
		}
	}
	if ownerSubmission == 0 {
		t.Fatal("could not locate the owner's submission")
	}
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"submission_id": ownerSubmission, "decision": "approve", "reason": "Good work"}, teacher), 200)
	ownerView = getMilestones(t, a, owner, "").Milestones[0]
	teammateView = getMilestones(t, a, teammate, "").Milestones[0]
	if ownerView.ReviewStatus != reviewApproved || teammateView.ReviewStatus != reviewPending {
		t.Fatalf("reviewing one student changed another student's state: owner=%s teammate=%s", ownerView.ReviewStatus, teammateView.ReviewStatus)
	}
	if len(ownerView.Submissions) != 2 || len(teammateView.Submissions) != 2 {
		t.Fatalf("all confirmed teammates should see the shared milestone submission history: owner=%d teammate=%d", len(ownerView.Submissions), len(teammateView.Submissions))
	}
	foundOwnersFileForTeammate := false
	for _, submission := range teammateView.Submissions {
		if submission.SubmittedByID == ownerID && submission.Note == "Owner's methodology draft" {
			foundOwnersFileForTeammate = true
		}
	}
	if !foundOwnersFileForTeammate {
		t.Fatal("teammate could not see the owner's shared milestone submission")
	}
}
