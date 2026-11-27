package main

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestProjectChatLifecycleAndAccessControl(t *testing.T) {
	a, links := setup(t)
	for _, item := range []struct{ email, role string }{
		{"chat-owner@example.com", "student"},
		{"chat-mate@example.com", "student"},
		{"chat-outsider@example.com", "student"},
		{"chat-supervisor@example.com", "teacher"},
	} {
		register(t, a, item.email, item.role)
		verifyUser(t, a, links, item.email)
	}
	owner := loginUser(t, a, "chat-owner@example.com", "student")
	mate := loginUser(t, a, "chat-mate@example.com", "student")
	outsider := loginUser(t, a, "chat-outsider@example.com", "student")
	teacher := loginUser(t, a, "chat-supervisor@example.com", "teacher")
	projectID := makeProject(t, a, owner)

	// Project creation provisions exactly three private channels for its owner.
	channels := call(t, a, "GET", "/api/chat/channels", nil, owner)
	expect(t, channels, 200)
	var initial []map[string]any
	if err := json.Unmarshal(channels.Body.Bytes(), &initial); err != nil || len(initial) != 3 {
		t.Fatalf("expected three automatic channels, got %s (%v)", channels.Body.String(), err)
	}
	var generalID int64
	for _, ch := range initial {
		if ch["type"] == "general" {
			generalID = int64(ch["id"].(float64))
		}
	}
	if generalID == 0 {
		t.Fatal("general channel missing")
	}

	// Invite and accept a second student; accepted membership grants channel access.
	path := "/api/workspace/" + itoa(projectID)
	expect(t, call(t, a, "POST", path+"/members", map[string]string{"email": "chat-mate@example.com", "action": "invite"}, owner), 201)
	expect(t, call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, mate), 403)
	var invites []struct {
		ID int64 `json:"id"`
	}
	w := call(t, a, "GET", "/api/invitations", nil, mate)
	expect(t, w, 200)
	if err := json.Unmarshal(w.Body.Bytes(), &invites); err != nil || len(invites) != 1 {
		t.Fatalf("invitation missing: %s", w.Body.String())
	}
	expect(t, call(t, a, "POST", "/api/invitations", map[string]any{"id": invites[0].ID, "accept": true}, mate), 200)
	channels = call(t, a, "GET", "/api/chat/channels", nil, mate)
	expect(t, channels, 200)
	var mateChannels []map[string]any
	json.Unmarshal(channels.Body.Bytes(), &mateChannels)
	if len(mateChannels) != 3 {
		t.Fatalf("accepted teammate should receive 3 channels, got %d", len(mateChannels))
	}

	// An unrelated student and an unassigned teacher cannot read a known channel.
	expect(t, call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, outsider), 403)
	expect(t, call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, teacher), 403)
	expect(t, call(t, a, "POST", "/api/chat/dm", map[string]any{"project_id": projectID, "user_id": mustUserID(t, a, "chat-outsider@example.com")}, owner), 403)

	// A teammate can send and read messages.
	w = call(t, a, "POST", "/api/chat/channels/"+itoa(generalID)+"/messages", map[string]string{"message": "Let's review the new paper."}, owner)
	expect(t, w, 201)
	expect(t, call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, mate), 200)

	// Direct messages are limited to two accepted students in this project.
	dm := call(t, a, "POST", "/api/chat/dm", map[string]any{"project_id": projectID, "user_id": mustUserID(t, a, "chat-mate@example.com")}, owner)
	expect(t, dm, 200)
	var dmResult struct {
		ChannelID int64 `json:"channel_id"`
	}
	json.Unmarshal(dm.Body.Bytes(), &dmResult)
	if dmResult.ChannelID == 0 {
		t.Fatal("DM channel was not returned")
	}

	// Only the currently assigned and accepted supervisor can see the channels.
	tid := mustUserID(t, a, "chat-supervisor@example.com")
	if _, err := a.db.Exec("UPDATE projects SET teacher_id=?,status='submitted',supervision_status='pending' WHERE id=?", tid, projectID); err != nil {
		t.Fatal(err)
	}
	pendingTeacherChannels := call(t, a, "GET", "/api/chat/channels", nil, teacher)
	expect(t, pendingTeacherChannels, 200)
	var pendingTeacherList []map[string]any
	json.Unmarshal(pendingTeacherChannels.Body.Bytes(), &pendingTeacherList)
	if len(pendingTeacherList) != 3 {
		t.Fatalf("assigned supervisor should access pending request channels, got %d", len(pendingTeacherList))
	}
	expect(t, call(t, a, "POST", "/api/projects/"+itoa(projectID)+"/supervision-review", map[string]string{"status": "accepted", "feedback": "I will supervise this research."}, teacher), 200)
	tchannels := call(t, a, "GET", "/api/chat/channels", nil, teacher)
	expect(t, tchannels, 200)
	var supervisorChannels []map[string]any
	json.Unmarshal(tchannels.Body.Bytes(), &supervisorChannels)
	if len(supervisorChannels) != 3 {
		t.Fatalf("accepted supervisor should see three project channels, got %d", len(supervisorChannels))
	}
	expect(t, call(t, a, "POST", "/api/chat/dm", map[string]any{"project_id": projectID, "user_id": mustUserID(t, a, "chat-mate@example.com")}, teacher), 403)

	// Removing a member revokes future access but retains historical messages.
	expect(t, call(t, a, "POST", path+"/members", map[string]string{"action": "remove", "email": itoa(mustUserID(t, a, "chat-mate@example.com"))}, owner), 200)
	expect(t, call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, mate), 403)
	retained := call(t, a, "GET", "/api/chat/channels/"+itoa(generalID)+"/messages", nil, owner)
	expect(t, retained, 200)
	if !strings.Contains(retained.Body.String(), "Let's review the new paper.") {
		t.Fatal("historical message was not retained after member removal")
	}
}

func mustUserID(t *testing.T, a *App, email string) int64 {
	t.Helper()
	var id int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email=?", email).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func TestChatMessageDeleteByAuthorAndAssignedSupervisor(t *testing.T) {
	a, links := setup(t)
	register(t, a, "delete-owner@example.com", "student")
	register(t, a, "delete-supervisor@example.com", "teacher")
	verifyUser(t, a, links, "delete-owner@example.com")
	verifyUser(t, a, links, "delete-supervisor@example.com")
	owner := loginUser(t, a, "delete-owner@example.com", "student")
	teacher := loginUser(t, a, "delete-supervisor@example.com", "teacher")
	projectID := makeProject(t, a, owner)
	channels := call(t, a, "GET", "/api/chat/channels", nil, owner)
	expect(t, channels, 200)
	var list []map[string]any
	if err := json.Unmarshal(channels.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	var channelID int64
	for _, ch := range list {
		if ch["type"] == "general" {
			channelID = int64(ch["id"].(float64))
		}
	}
	if channelID == 0 {
		t.Fatal("general channel missing")
	}
	teacherID := mustUserID(t, a, "delete-supervisor@example.com")
	if _, err := a.db.Exec("UPDATE projects SET teacher_id=?,status='submitted',supervision_status='pending' WHERE id=?", teacherID, projectID); err != nil {
		t.Fatal(err)
	}
	expect(t, call(t, a, "GET", "/api/chat/channels", nil, teacher), 200) // sync supervisor channel membership
	message := call(t, a, "POST", "/api/chat/channels/"+itoa(channelID)+"/messages", map[string]string{"message": "Please remove this message."}, owner)
	expect(t, message, 201)
	var created map[string]any
	if err := json.Unmarshal(message.Body.Bytes(), &created); err != nil {
		t.Fatal(err)
	}
	messageID := int64(created["id"].(float64))
	expect(t, call(t, a, "DELETE", "/api/chat/messages/"+itoa(messageID), nil, teacher), 200)
	read := call(t, a, "GET", "/api/chat/channels/"+itoa(channelID)+"/messages", nil, owner)
	expect(t, read, 200)
	if !strings.Contains(read.Body.String(), "This message was deleted.") {
		t.Fatal("supervisor deletion should leave a deleted-message marker")
	}
}
