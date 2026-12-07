package main

import (
	"encoding/json"
	"testing"
)

func TestTeamHistoryDoesNotShowRemovedMembersAsAccepted(t *testing.T) {
	a, links := setup(t)
	register(t, a, "team-owner-history@example.com", "student")
	verifyUser(t, a, links, "team-owner-history@example.com")
	register(t, a, "team-active-history@example.com", "student")
	verifyUser(t, a, links, "team-active-history@example.com")
	register(t, a, "team-removed-history@example.com", "student")
	verifyUser(t, a, links, "team-removed-history@example.com")

	owner := loginUser(t, a, "team-owner-history@example.com", "student")
	projectID := makeProject(t, a, owner)

	var ownerID, activeID, removedID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email=?", "team-owner-history@example.com").Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT id FROM users WHERE email=?", "team-active-history@example.com").Scan(&activeID); err != nil {
		t.Fatal(err)
	}
	if err := a.db.QueryRow("SELECT id FROM users WHERE email=?", "team-removed-history@example.com").Scan(&removedID); err != nil {
		t.Fatal(err)
	}

	for _, userID := range []int64{activeID, removedID} {
		if _, err := a.db.Exec(`INSERT INTO workspace_records
			(project_id,author_id,kind,title,body,status,assignee_id,updated_at)
			VALUES(?,?,'invitation','Team invitation','','accepted',?,?)`, projectID, ownerID, userID, 100); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := a.db.Exec("INSERT INTO team_members(project_id,user_id) VALUES(?,?)", projectID, activeID); err != nil {
		t.Fatal(err)
	}

	response := call(t, a, "GET", "/api/projects/"+itoa(projectID)+"/team-status", nil, owner)
	expect(t, response, 200)
	var result struct {
		Members     []map[string]any `json:"members"`
		Invitations []struct {
			UserID int64  `json:"user_id"`
			Status string `json:"status"`
		} `json:"invitations"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}

	statuses := map[int64]string{}
	for _, invitation := range result.Invitations {
		statuses[invitation.UserID] = invitation.Status
	}
	if statuses[activeID] != "accepted" {
		t.Fatalf("active member should remain accepted, got %q", statuses[activeID])
	}
	if statuses[removedID] != "removed" {
		t.Fatalf("accepted invitation without membership must show removed, got %q", statuses[removedID])
	}
	if len(result.Members) != 2 {
		t.Fatalf("expected owner plus one active member, got %d members", len(result.Members))
	}
}
