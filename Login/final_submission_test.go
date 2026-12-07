package main

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"
)

func createProjectPDF(t *testing.T, a *App, cookie *http.Cookie, projectID int64, name string, data []byte) int64 {
	t.Helper()
	var userID int64
	if err := a.db.QueryRow("SELECT id FROM users WHERE email='owner@example.com'").Scan(&userID); err != nil {
		t.Fatal(err)
	}
	id, err := a.db.InsertID("INSERT INTO workspace_files(project_id,author_id,name,media_type,data,created_at) VALUES(?,?,?,?,?,?)", projectID, userID, name, "application/pdf", data, time.Now().Unix())
	if err != nil {
		t.Fatal(err)
	}
	return id
}

func finalSubmissionBody(projectID, paperID int64, abstract, notes string) map[string]any {
	return map[string]any{
		"project_id":         projectID,
		"abstract":           abstract,
		"repository_url":     "https://github.com/research-team/project",
		"demonstration_link": "https://example.com/demo",
		"notes":              notes,
		"files": map[string]any{
			"final_paper":          map[string]any{"id": paperID},
			"supporting_documents": []any{},
		},
	}
}

func approveMilestoneForFinalSubmission(t *testing.T, a *App, owner, teacher *http.Cookie, projectID int64, title, stage string) int64 {
	t.Helper()
	id := createdID(t, a, teacher, "/api/milestones", map[string]any{"project_id": projectID, "title": title, "body": "Required research deliverable", "stage": stage})
	path := "/api/milestones/" + itoa(id)
	expect(t, callNL(t, a, "POST", path+"/submit", map[string]any{"note": "Completed this research stage"}, owner), 200)
	expect(t, callNL(t, a, "POST", path+"/review", map[string]any{"decision": "approve", "reason": "Approved"}, teacher), 200)
	return id
}

func TestFinalSubmissionEligibilityVersionedReviewAndSecurity(t *testing.T) {
	a, owner, teacher, outsider, projectID := workspaceFixture(t)
	expect(t, callNL(t, a, "POST", "/api/projects/"+itoa(projectID)+"/supervision-review", map[string]string{"status": "accepted", "feedback": "I will supervise this research."}, teacher), 200)
	abstract := "This research investigates a practical problem, describes the research methodology, evaluates the proposed implementation, and summarizes the outcomes and limitations of the completed project."
	paper1 := createProjectPDF(t, a, owner, projectID, "final-paper-v1.pdf", []byte("%PDF-1.7\nversion one"))
	paper2 := createProjectPDF(t, a, owner, projectID, "final-paper-v2.pdf", []byte("%PDF-1.7\nversion two"))

	// With no teacher-created required milestones, final submission is locked.
	var initial struct {
		Projects []finalSubmissionProjectView `json:"projects"`
	}
	expect(t, callNL(t, a, "GET", "/api/final-submissions", nil, owner), 200)
	read := callNL(t, a, "GET", "/api/final-submissions", nil, owner)
	if err := json.Unmarshal(read.Body.Bytes(), &initial); err != nil {
		t.Fatal(err)
	}
	if len(initial.Projects) != 1 || initial.Projects[0].Eligible || initial.Projects[0].TotalRequired != 0 {
		t.Fatalf("final submission should remain locked without required milestones: %+v", initial.Projects)
	}
	body := finalSubmissionBody(projectID, paper1, "Draft abstract that will be expanded later.", "Working draft")
	expect(t, callNL(t, a, "POST", "/api/final-submissions/draft", body, owner), 200)
	expect(t, callNL(t, a, "POST", "/api/final-submissions/submit", finalSubmissionBody(projectID, paper1, abstract, "Cannot submit yet"), owner), 409)

	// Two teacher-created milestones are required; both must be approved.
	approveMilestoneForFinalSubmission(t, a, owner, teacher, projectID, "Proposal approval", "Research Proposal")
	second := createdID(t, a, teacher, "/api/milestones", map[string]any{"project_id": projectID, "title": "Final Report", "body": "Final report milestone, not the final package", "stage": "Final Report"})
	secondPath := "/api/milestones/" + itoa(second)
	expect(t, callNL(t, a, "POST", secondPath+"/submit", map[string]any{"note": "Report milestone submitted"}, owner), 200)
	// One approved milestone and one pending milestone must still be ineligible.
	read = callNL(t, a, "GET", "/api/final-submissions", nil, owner)
	if err := json.Unmarshal(read.Body.Bytes(), &initial); err != nil {
		t.Fatal(err)
	}
	if initial.Projects[0].Eligible || initial.Projects[0].ApprovedMilestones != 1 || initial.Projects[0].PendingMilestones != 1 {
		t.Fatalf("eligibility count is incorrect while a milestone is pending: %+v", initial.Projects[0])
	}
	expect(t, callNL(t, a, "POST", "/api/final-submissions/submit", finalSubmissionBody(projectID, paper1, abstract, "blocked"), owner), 409)
	expect(t, callNL(t, a, "POST", secondPath+"/review", map[string]any{"decision": "approve"}, teacher), 200)

	// Backend rejects a PDF filename whose actual bytes are not a PDF.
	badID := createProjectPDF(t, a, owner, projectID, "fake.pdf", []byte("not a pdf"))
	bad := finalSubmissionBody(projectID, badID, abstract, "bad attachment")
	expect(t, callNL(t, a, "POST", "/api/final-submissions/submit", bad, owner), 400)

	// Once every required milestone is approved, a full version can be submitted.
	if response := callNL(t, a, "POST", "/api/final-submissions/submit", finalSubmissionBody(projectID, paper1, abstract, "First complete package"), owner); response.Code != 201 {
		t.Fatalf("first final submission failed: %d %s", response.Code, response.Body.String())
	} else {
		var result struct {
			ID      int64 `json:"id"`
			Version int64 `json:"version_no"`
		}
		if json.Unmarshal(response.Body.Bytes(), &result) != nil || result.ID == 0 || result.Version != 1 {
			t.Fatal("missing first version identity")
		}
	}

	// It appears in the same teacher endpoint; unassigned teachers cannot view/review it.
	read = callNL(t, a, "GET", "/api/final-submissions", nil, teacher)
	expect(t, read, 200)
	var teacherView struct {
		Projects []finalSubmissionProjectView `json:"projects"`
	}
	if err := json.Unmarshal(read.Body.Bytes(), &teacherView); err != nil {
		t.Fatal(err)
	}
	if len(teacherView.Projects) != 1 || len(teacherView.Projects[0].Versions) != 1 || teacherView.Projects[0].PendingReviewCount != 1 {
		t.Fatalf("teacher review endpoint did not receive the submission: %+v", teacherView.Projects)
	}
	version1 := teacherView.Projects[0].Versions[0]
	if version1.Abstract != abstract || version1.Files.FinalPaper == nil || version1.RepositoryURL == "" || version1.Notes != "First complete package" {
		t.Fatal("teacher did not receive abstract, paper, repository or notes")
	}
	outsiderList := callNL(t, a, "GET", "/api/final-submissions?project_id="+itoa(projectID), nil, outsider)
	expect(t, outsiderList, 403)
	expect(t, callNL(t, a, "POST", "/api/final-submissions/"+itoa(version1.ID)+"/review", map[string]any{"decision": "approve"}, owner), 403)
	expect(t, callNL(t, a, "POST", "/api/final-submissions/"+itoa(version1.ID)+"/review", map[string]any{"decision": "revision", "reason": "Not my team"}, outsider), 403)
	expect(t, callNL(t, a, "POST", "/api/final-submissions/"+itoa(version1.ID)+"/review", map[string]any{"decision": "revision"}, teacher), 400)

	// Revision requires a reason; the student sees it and submits a new version.
	expect(t, callNL(t, a, "POST", "/api/final-submissions/"+itoa(version1.ID)+"/review", map[string]any{"decision": "revision", "reason": "Expand the evaluation and add a limitations section."}, teacher), 200)
	read = callNL(t, a, "GET", "/api/final-submissions", nil, owner)
	if err := json.Unmarshal(read.Body.Bytes(), &initial); err != nil {
		t.Fatal(err)
	}
	latest := initial.Projects[0].Versions[0]
	if latest.Status != reviewRevision || !strings.Contains(latest.CorrectionReason, "limitations") || latest.ReviewedAt == 0 {
		t.Fatalf("student did not receive correction reason and review date: %+v", latest)
	}
	resubmit := finalSubmissionBody(projectID, paper2, abstract+" The revised version includes the requested evaluation and limitations.", "Second version after revision")
	response := callNL(t, a, "POST", "/api/final-submissions/submit", resubmit, owner)
	expect(t, response, 201)
	var secondVersion struct {
		Version int64 `json:"version_no"`
	}
	if json.Unmarshal(response.Body.Bytes(), &secondVersion) != nil || secondVersion.Version != 2 {
		t.Fatal("resubmission did not create version 2")
	}
	// Version 1 is retained unchanged while version 2 awaits review.
	read = callNL(t, a, "GET", "/api/final-submissions", nil, teacher)
	if err := json.Unmarshal(read.Body.Bytes(), &teacherView); err != nil {
		t.Fatal(err)
	}
	versions := teacherView.Projects[0].Versions
	if len(versions) != 2 || versions[0].Status != reviewRevision || versions[1].Status != reviewPending || versions[0].CorrectionReason == "" {
		t.Fatalf("version history was overwritten: %+v", versions)
	}
	version2ID := versions[1].ID
	expect(t, callNL(t, a, "POST", "/api/final-submissions/"+itoa(version2ID)+"/review", map[string]any{"decision": "approve"}, teacher), 200)
	read = callNL(t, a, "GET", "/api/final-submissions", nil, owner)
	if err := json.Unmarshal(read.Body.Bytes(), &initial); err != nil {
		t.Fatal(err)
	}
	versions = initial.Projects[0].Versions
	if len(versions) != 2 || versions[1].Status != reviewApproved || versions[1].ReviewedAt == 0 || versions[0].Status != reviewRevision {
		t.Fatalf("final approval not synchronized while preserving history: %+v", versions)
	}
	if !strings.Contains(callNL(t, a, "GET", "/api/notifications", nil, teacher).Body.String(), "Final research project submitted") {
		t.Fatal("teacher was not notified of final submission")
	}
	if !strings.Contains(callNL(t, a, "GET", "/api/notifications", nil, owner).Body.String(), "Final submission") {
		t.Fatal("student was not notified of final review decision")
	}
}

func TestFinalSubmissionRequiresPaperAndRejectsGenericRecordBypass(t *testing.T) {
	a, owner, teacher, _, projectID := workspaceFixture(t)
	expect(t, callNL(t, a, "POST", "/api/projects/"+itoa(projectID)+"/supervision-review", map[string]string{"status": "accepted", "feedback": "I will supervise this research."}, teacher), 200)
	approveMilestoneForFinalSubmission(t, a, owner, teacher, projectID, "Proposal", "Research Proposal")
	body := map[string]any{"project_id": projectID, "abstract": strings.Repeat("A", 60), "files": map[string]any{}}
	expect(t, callNL(t, a, "POST", "/api/final-submissions/submit", body, owner), 400)
	expect(t, callNL(t, a, "POST", "/api/workspace/"+itoa(projectID)+"/records", map[string]any{"kind": "final_submission", "title": "Fake final submission", "status": "pending"}, owner), 403)
	expect(t, callNL(t, a, "POST", "/api/final-submissions/draft", body, teacher), 403)
}
