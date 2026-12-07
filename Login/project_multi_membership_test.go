package main

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestTeacherAndStudentCanParticipateInMultipleProjects(t *testing.T) {
	a, links := setup(t)
	for _, account := range []struct{ email, role string }{
		{"multi-owner-a@example.com", "student"},
		{"multi-owner-b@example.com", "student"},
		{"multi-member@example.com", "student"},
		{"multi-supervisor@example.com", "teacher"},
	} {
		register(t, a, account.email, account.role)
		verifyUser(t, a, links, account.email)
	}
	ownerA := loginUser(t, a, "multi-owner-a@example.com", "student")
	ownerB := loginUser(t, a, "multi-owner-b@example.com", "student")
	member := loginUser(t, a, "multi-member@example.com", "student")
	teacher := loginUser(t, a, "multi-supervisor@example.com", "teacher")
	var teacherID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email=?", "multi-supervisor@example.com").Scan(&teacherID); err != nil {
		t.Fatal(err)
	}

	projectA := makeProject(t, a, ownerA)
	projectB := makeProject(t, a, ownerB)
	for _, entry := range []struct {
		id    int64
		owner *http.Cookie
	}{{projectA, ownerA}, {projectB, ownerB}} {
		expect(t, call(t, a, "POST", "/api/projects/"+itoa(entry.id)+"/submit", map[string]any{"teacher_id": teacherID, "abstract": "A substantial proposal that can be supervised as one of multiple projects."}, entry.owner), 200)
		expect(t, call(t, a, "POST", "/api/workspace/"+itoa(entry.id)+"/members", map[string]string{"email": "multi-member@example.com", "action": "invite"}, entry.owner), 201)
	}
	var invitations []struct {
		ID int64 `json:"id"`
	}
	invitesResponse := call(t, a, "GET", "/api/invitations", nil, member)
	expect(t, invitesResponse, 200)
	if err := json.Unmarshal(invitesResponse.Body.Bytes(), &invitations); err != nil {
		t.Fatal(err)
	}
	if len(invitations) != 2 {
		t.Fatalf("expected invitations for two projects, got %d", len(invitations))
	}
	for _, invitation := range invitations {
		expect(t, call(t, a, "POST", "/api/invitations", map[string]any{"id": invitation.ID, "accept": true}, member), 200)
	}

	expect(t, call(t, a, "POST", "/api/supervision-capacity", map[string]int{"max_teams": 2, "max_students": 3}, teacher), 200)
	for _, projectID := range []int64{projectA, projectB} {
		expect(t, call(t, a, "POST", "/api/projects/"+itoa(projectID)+"/supervision-review", map[string]string{"status": "accepted", "feedback": "I accept this project for supervision."}, teacher), 200)
	}

	var teacherProjects []map[string]any
	teacherList := call(t, a, "GET", "/api/collaboration-projects", nil, teacher)
	expect(t, teacherList, 200)
	if err := json.Unmarshal(teacherList.Body.Bytes(), &teacherProjects); err != nil {
		t.Fatal(err)
	}
	if len(teacherProjects) != 2 {
		t.Fatalf("teacher should see both supervised projects, got %d", len(teacherProjects))
	}

	var studentProjects []Project
	studentList := call(t, a, "GET", "/api/projects", nil, member)
	expect(t, studentList, 200)
	if err := json.Unmarshal(studentList.Body.Bytes(), &studentProjects); err != nil {
		t.Fatal(err)
	}
	if len(studentProjects) != 2 {
		t.Fatalf("student should be listed in both projects, got %d", len(studentProjects))
	}
	for _, project := range studentProjects {
		if project.TeamSize != 2 {
			t.Fatalf("project %d should report its owner and one accepted member, got team_size=%d", project.ID, project.TeamSize)
		}
	}

	capacity := call(t, a, "GET", "/api/supervision-capacity", nil, teacher)
	expect(t, capacity, 200)
	var usage SupervisionCapacity
	if err := json.Unmarshal(capacity.Body.Bytes(), &usage); err != nil {
		t.Fatal(err)
	}
	if usage.UsedTeams != 2 || usage.UsedStudents != 3 {
		t.Fatalf("capacity should count two projects and three unique students, got teams=%d students=%d", usage.UsedTeams, usage.UsedStudents)
	}
}
