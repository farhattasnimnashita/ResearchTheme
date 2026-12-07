package main

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func TestCapacityApprovalAndPlacement(t *testing.T) {
	a, owner, teacher, outsider, id := workspaceFixture(t)
	expect(t, call(t, a, "GET", "/api/supervision-capacity", nil, owner), 403)
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 1, "max_students": 1}, teacher), 200)
	path := "/api/projects/" + itoa(id) + "/review"
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, outsider), 409)
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, teacher), 200)
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, teacher), 409)
	var c SupervisionCapacity
	w := call(t, a, "GET", "/api/supervision-capacity", nil, teacher)
	expect(t, w, 200)
	if err := json.Unmarshal(w.Body.Bytes(), &c); err != nil {
		t.Fatal(err)
	}
	if c.UsedTeams != 1 || c.UsedStudents != 1 || !c.Full {
		t.Fatalf("bad counts: %+v", c)
	}
	var p map[string]any
	w = call(t, a, "GET", "/api/student-placement", nil, owner)
	expect(t, w, 200)
	json.Unmarshal(w.Body.Bytes(), &p)
	if p["supervision"] != "Supervisor assigned" {
		t.Fatal(p)
	}
	// Lowering limits never removes an already-approved team.
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 0, "max_students": 0}, teacher), 200)
	var status string
	a.db.QueryRow("SELECT status FROM projects WHERE id=?", id).Scan(&status)
	if status != "approved" {
		t.Fatal(status)
	}
}
func TestCapacityRejectsOversizedTeamAndReleasesPending(t *testing.T) {
	a, owner, teacher, _, id := workspaceFixture(t)
	var tid, uid int64
	if e := a.db.QueryRow("SELECT teacher_id,student_id FROM projects WHERE id=?", id).Scan(&tid, &uid); e != nil {
		t.Fatal(e)
	}
	member, e := a.db.InsertID("INSERT INTO users(name,email,password_hash,role,verified,created_at) VALUES(?,?,?,'student',1,0)", "Member", "member@example.com", "unused")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = a.db.Exec("INSERT INTO team_members(project_id,user_id) VALUES(?,?)", id, member); e != nil {
		t.Fatal(e)
	}
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 1, "max_students": 1}, teacher), 200)
	path := "/api/projects/" + itoa(id) + "/review"
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, teacher), 409)
	c, e := readCapacity(a.db, tid)
	if e != nil {
		t.Fatal(e)
	}
	if c.UsedTeams != 0 || c.UsedStudents != 0 {
		t.Fatal(c)
	}
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 1, "max_students": 2}, teacher), 200)
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, teacher), 200)
	c, e = readCapacity(a.db, tid)
	if e != nil || c.UsedStudents != 2 || !c.Full {
		t.Fatalf("%+v %v", c, e)
	}
	tx, e := a.db.Begin()
	if e != nil {
		t.Fatal(e)
	}
	if e = checkJoinCapacity(tx, id, 99999); e == nil {
		t.Fatal("joining a full supervisor allowed")
	}
	tx.Rollback()
	// A member counted as both owner and member must still only count once.
	a.db.Exec("INSERT INTO team_members(project_id,user_id) VALUES(?,?)", id, uid)
	c, e = readCapacity(a.db, tid)
	if e != nil || c.UsedStudents != 2 {
		t.Fatalf("duplicate count: %+v %v", c, e)
	}
	w := call(t, a, "GET", "/api/student-placement", nil, owner)
	expect(t, w, 200)
	var p map[string]any
	json.Unmarshal(w.Body.Bytes(), &p)
	if p["membership"] != "Team joined" {
		t.Fatal(p)
	}
}
func TestCapacityFullCannotBeBypassedAndCorrectionsStillAllowed(t *testing.T) {
	a, _, teacher, _, id := workspaceFixture(t)
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 0, "max_students": 10}, teacher), 200)
	path := "/api/projects/" + itoa(id) + "/review"
	expect(t, call(t, a, "POST", path, map[string]string{"status": "approved"}, teacher), 409)
	expect(t, call(t, a, "POST", path, map[string]string{"status": "changes_requested"}, teacher), 400)
	expect(t, call(t, a, "POST", path, map[string]string{"status": "changes_requested", "feedback": "Please clarify the methodology."}, teacher), 200)
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": -1, "max_students": 10}, teacher), 400)
}

func TestConcurrentApprovalsRespectOneRemainingTeam(t *testing.T) {
	a, _, teacher, _, first := workspaceFixture(t)
	var tid int64
	if e := a.db.QueryRow("SELECT teacher_id FROM projects WHERE id=?", first).Scan(&tid); e != nil {
		t.Fatal(e)
	}
	uid, e := a.db.InsertID("INSERT INTO users(name,email,password_hash,role,verified,created_at) VALUES(?,?,?,'student',1,0)", "Second owner", "second@example.com", "unused")
	if e != nil {
		t.Fatal(e)
	}
	second, e := a.db.InsertID("INSERT INTO projects(student_id,teacher_id,title,area,abstract,status,updated_at) VALUES(?,?,?,?,?,'submitted',0)", uid, tid, "Second project", "Data", "A detailed research abstract")
	if e != nil {
		t.Fatal(e)
	}
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 1, "max_students": 10}, teacher), 200)
	codes := make(chan int, 2)
	for _, id := range []int64{first, second} {
		go func(id int64) {
			codes <- call(t, a, "POST", "/api/projects/"+itoa(id)+"/review", map[string]string{"status": "approved"}, teacher).Code
		}(id)
	}
	one, two := <-codes, <-codes
	if !((one == 200 && two == 409) || (one == 409 && two == 200)) {
		t.Fatalf("concurrent results %d %d", one, two)
	}
	c, e := readCapacity(a.db, tid)
	if e != nil || c.UsedTeams != 1 {
		t.Fatalf("capacity oversubscribed %+v %v", c, e)
	}
}

func TestAcceptedSupervisionReservesCapacityImmediately(t *testing.T) {
	a, _, teacher, _, id := workspaceFixture(t)
	var tid int64
	if err := a.db.QueryRow("SELECT teacher_id FROM projects WHERE id=?", id).Scan(&tid); err != nil {
		t.Fatal(err)
	}
	// Convert the legacy fixture into a staged, pending supervision request.
	if _, err := a.db.Exec("UPDATE projects SET status='draft',supervision_status='pending' WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 1, "max_students": 1}, teacher), 200)
	path := "/api/projects/" + itoa(id) + "/supervision-review"
	expect(t, call(t, a, "POST", path, map[string]string{"status": "accepted"}, teacher), 200)
	c, err := readCapacity(a.db, tid)
	if err != nil || c.UsedTeams != 1 || c.UsedStudents != 1 || !c.Full {
		t.Fatalf("accepted supervision did not reserve capacity: %+v %v", c, err)
	}
	// Approving the full proposal must not count the already-reserved team twice.
	tx, err := a.db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if err := checkApprovalCapacity(tx, tid, id); err != nil {
		t.Fatalf("reserved project was double-counted: %v", err)
	}
	tx.Rollback()
}

func TestSupervisionAcceptanceCannotExceedCapacity(t *testing.T) {
	a, _, teacher, _, id := workspaceFixture(t)
	if _, err := a.db.Exec("UPDATE projects SET status='draft',supervision_status='pending' WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 0, "max_students": 10}, teacher), 200)
	path := "/api/projects/" + itoa(id) + "/supervision-review"
	expect(t, call(t, a, "POST", path, map[string]string{"status": "accepted"}, teacher), 409)
	var state string
	if err := a.db.QueryRow("SELECT supervision_status FROM projects WHERE id=?", id).Scan(&state); err != nil || state != "pending" {
		t.Fatalf("failed capacity check changed request state: %q %v", state, err)
	}
}

func TestStudentCanHaveIndependentAcceptedSupervisorsAcrossProjects(t *testing.T) {
	a, student, teacherA, teacherB, firstProject := workspaceFixture(t)
	// Accept the student's first project under Teacher A.
	expect(t, call(t, a, "POST", "/api/projects/"+itoa(firstProject)+"/supervision-review", map[string]string{"status": "accepted"}, teacherA), 200)
	var studentID, teacherBID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='owner@example.com'").Scan(&studentID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='outsider@example.com'").Scan(&teacherBID); err != nil {
		t.Fatal(err)
	}
	secondProject, err := a.db.InsertID(`INSERT INTO projects(student_id,teacher_id,title,area,abstract,status,supervision_status,updated_at) VALUES(?,?,?,?,?,'draft','pending',0)`, studentID, teacherBID, "Second independent paper", "AI", "A second research paper with its own team and supervisor")
	if err != nil {
		t.Fatal(err)
	}
	memberID, err := a.db.InsertID(`INSERT INTO users(name,email,password_hash,role,verified,created_at) VALUES(?,?,?,'student',1,0)`, "Second project member", "second-project-member@example.com", "unused")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = a.db.Exec("INSERT INTO team_members(project_id,user_id) VALUES(?,?)", secondProject, memberID); err != nil {
		t.Fatal(err)
	}
	// Teacher B can independently accept even though the student is already
	// accepted by Teacher A on another project.
	expect(t, call(t, a, "POST", "/api/projects/"+itoa(secondProject)+"/supervision-review", map[string]string{"status": "accepted"}, teacherB), 200)
	var firstTeacher, secondTeacher int64
	var firstStatus, secondStatus string
	if err := a.db.QueryRow("SELECT teacher_id,supervision_status FROM projects WHERE id=?", firstProject).Scan(&firstTeacher, &firstStatus); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT teacher_id,supervision_status FROM projects WHERE id=?", secondProject).Scan(&secondTeacher, &secondStatus); err != nil {
		t.Fatal(err)
	}
	if firstTeacher == secondTeacher || firstStatus != "accepted" || secondStatus != "accepted" {
		t.Fatalf("project supervision assignments crossed: first=(%d,%s) second=(%d,%s)", firstTeacher, firstStatus, secondTeacher, secondStatus)
	}
	w := call(t, a, "GET", "/api/projects", nil, student)
	expect(t, w, 200)
	var projects []Project
	if err := json.Unmarshal(w.Body.Bytes(), &projects); err != nil {
		t.Fatal(err)
	}
	if len(projects) != 2 {
		t.Fatalf("student should see both projects, got %d: %+v", len(projects), projects)
	}
	for _, project := range projects {
		if project.ID == firstProject && project.TeacherID != firstTeacher {
			t.Fatalf("first project's supervisor was overwritten: %+v", project)
		}
		if project.ID == secondProject && !strings.Contains(project.TeamMembers, "Second project member") {
			t.Fatalf("second project's team members missing or mixed: %+v", project)
		}
	}
}

func TestSupervisionDecisionClearsRequestNotifications(t *testing.T) {
	for _, decision := range []string{"accepted", "declined"} {
		t.Run(decision, func(t *testing.T) {
			a, owner, teacher, _, projectID := workspaceFixture(t)
			var teacherID, ownerID int64
			if err := a.db.QueryRow(`SELECT teacher_id,student_id FROM projects WHERE id=?`, projectID).Scan(&teacherID, &ownerID); err != nil {
				t.Fatal(err)
			}
			for _, userID := range []int64{teacherID, ownerID} {
				if _, err := a.db.Exec(`INSERT INTO workspace_notifications(user_id,project_id,kind,message,created_at) VALUES(?,?,'request','Pending supervision request',?)`, userID, projectID, time.Now().Unix()); err != nil {
					t.Fatal(err)
				}
			}

			payload := map[string]string{"status": decision}
			if decision == "declined" {
				payload["feedback"] = "The request does not fit my current supervision area."
			}
			expect(t, call(t, a, http.MethodPost, "/api/projects/"+itoa(projectID)+"/supervision-review", payload, teacher), http.StatusOK)

			var remaining int
			if err := a.db.QueryRow(`SELECT COUNT(*) FROM workspace_notifications WHERE project_id=? AND kind='request'`, projectID).Scan(&remaining); err != nil || remaining != 0 {
				t.Fatalf("resolved request notifications remain: %d (%v)", remaining, err)
			}

			// Also ensure stale request reminders from older data are hidden by the API.
			if _, err := a.db.Exec(`INSERT INTO workspace_notifications(user_id,project_id,kind,message,created_at) VALUES(?,?,'request','Stale pending reminder',?)`, teacherID, projectID, time.Now().Unix()); err != nil {
				t.Fatal(err)
			}
			w := call(t, a, http.MethodGet, "/api/notifications", nil, teacher)
			expect(t, w, http.StatusOK)
			if strings.Contains(w.Body.String(), "Stale pending reminder") || strings.Contains(w.Body.String(), "Pending supervision request") {
				t.Fatalf("resolved request notification was returned: %s", w.Body.String())
			}

			if _, err := a.db.Exec(`INSERT INTO workspace_notifications(user_id,project_id,kind,message,created_at) VALUES(?,?,'request','Stale student reminder',?)`, ownerID, projectID, time.Now().Unix()); err != nil {
				t.Fatal(err)
			}
			w = call(t, a, http.MethodGet, "/api/notifications", nil, owner)
			expect(t, w, http.StatusOK)
			if strings.Contains(w.Body.String(), "Stale student reminder") {
				t.Fatalf("resolved request notification was returned to student: %s", w.Body.String())
			}
		})
	}
}
