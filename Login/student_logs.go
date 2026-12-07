package main

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"sort"
	"strings"
)

// studentLogEntry is a normalized, read-only view of activity a student saved
// in the project workspace. It intentionally exposes only projects assigned
// to the authenticated teacher (or explicitly delegated through permissions).
type studentLogEntry struct {
	ID          string `json:"id"`
	ProjectID   int64  `json:"project_id"`
	ProjectName string `json:"project_name"`
	StudentName string `json:"student_name"`
	Category    string `json:"category"`
	Action      string `json:"action"`
	Title       string `json:"title"`
	Details     string `json:"details"`
	Status      string `json:"status"`
	CreatedAt   int64  `json:"created_at"`
}

const teacherLogProjectScope = `(p.teacher_id = ? OR EXISTS (
	SELECT 1 FROM project_permissions pp WHERE pp.project_id = p.id AND pp.teacher_id = ?
))`

func (a *App) teacherStudentLogs(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.Header().Set("Allow", http.MethodGet)
		fail(w, http.StatusMethodNotAllowed, "Method not allowed.")
		return
	}

	u, err := a.user(r)
	if err != nil {
		fail(w, http.StatusUnauthorized, "Please log in.")
		return
	}
	if u.Role != "teacher" {
		fail(w, http.StatusForbidden, "Only teachers can view assigned student logs.")
		return
	}

	logs := make([]studentLogEntry, 0, 64)
	appendRows := func(rows *sql.Rows, category, idPrefix string, scan func(*sql.Rows) (studentLogEntry, error)) error {
		defer rows.Close()
		for rows.Next() {
			item, scanErr := scan(rows)
			if scanErr != nil {
				return scanErr
			}
			item.ID = idPrefix + item.ID
			item.Category = category
			logs = append(logs, item)
		}
		return rows.Err()
	}
	baseScan := func(rows *sql.Rows) (studentLogEntry, error) {
		var item studentLogEntry
		err := rows.Scan(&item.ID, &item.ProjectID, &item.ProjectName, &item.StudentName,
			&item.Title, &item.Details, &item.Status, &item.CreatedAt)
		return item, err
	}
	query := func(sqlText string, args ...any) (*sql.Rows, error) {
		return a.db.Query(sqlText, args...)
	}

	// General workspace entries (milestones, submissions, tasks, meeting notes,
	// and other student-authored project records).
	rows, err := query(`SELECT CAST(w.id AS TEXT), w.project_id, p.title, u.name,
		w.title, w.body, w.status, w.updated_at
		FROM workspace_records w
		JOIN projects p ON p.id=w.project_id
		JOIN users u ON u.id=w.author_id
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY w.updated_at DESC, w.id DESC LIMIT 250`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load student workspace logs.")
		return
	}
	if err = appendRows(rows, "Project workspace", "workspace-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read student workspace logs.")
		return
	}

	// Saved experiment runs: these are the detailed reproducibility logs students
	// create from the Experiment Reproducibility tool.
	rows, err = query(`SELECT CAST(x.id AS TEXT), x.project_id, p.title, u.name,
		x.experiment_name,
		'Run date: ' || x.run_date || '\nHypothesis: ' || x.hypothesis || '\nProtocol: ' || x.protocol ||
		'\nDataset version: ' || x.dataset_version || '\nEnvironment: ' || x.environment ||
		'\nParameters: ' || x.parameters || '\nRandom seed: ' || x.random_seed ||
		'\nResult: ' || x.result_summary || '\nNotes: ' || x.notes,
		'Logged', x.created_at
		FROM experiment_reproducibility_records x
		JOIN projects p ON p.id=x.project_id
		JOIN users u ON u.id=x.created_by
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY x.created_at DESC, x.id DESC LIMIT 250`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load experiment logs.")
		return
	}
	if err = appendRows(rows, "Experiment run", "experiment-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read experiment logs.")
		return
	}

	// Feedback resolution records.
	rows, err = query(`SELECT CAST(f.id AS TEXT), f.project_id, p.title, u.name,
		f.source || ' feedback · ' || f.priority,
		'Comment: ' || f.comment_summary || '\nResponse plan: ' || f.response_plan ||
		'\nOwner: ' || f.owner || '\nResolution note: ' || f.resolution_note,
		f.status, f.created_at
		FROM feedback_resolution_records f
		JOIN projects p ON p.id=f.project_id
		JOIN users u ON u.id=f.created_by
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY f.created_at DESC, f.id DESC LIMIT 250`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load feedback logs.")
		return
	}
	if err = appendRows(rows, "Feedback tracker", "feedback-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read feedback logs.")
		return
	}

	// Structured research tool entries, including dataset registry and budget
	// requests. Keep the saved field values available to the assigned supervisor.
	rows, err = query(`SELECT CAST(x.id AS TEXT), x.project_id, p.title, u.name,
		x.title, x.fields_json, 'Saved', x.updated_at
		FROM research_tool_records x
		JOIN projects p ON p.id=x.project_id
		JOIN users u ON u.id=x.created_by
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY x.updated_at DESC, x.id DESC LIMIT 400`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load research tool logs.")
		return
	}
	researchToolScan := func(rows *sql.Rows) (studentLogEntry, error) {
		item, scanErr := baseScan(rows)
		if scanErr != nil {
			return item, scanErr
		}
		fields := map[string]string{}
		if json.Unmarshal([]byte(item.Details), &fields) == nil {
			if value := strings.TrimSpace(fields["approval_status"]); value != "" {
				item.Status = value
			} else if value := strings.TrimSpace(fields["status"]); value != "" {
				item.Status = value
			}
			if description := strings.TrimSpace(fields["description"]); description != "" {
				item.Details = description + "\n\nSaved fields:\n" + item.Details
			}
		}
		return item, nil
	}
	if err = appendRows(rows, "Research tool", "tool-", researchToolScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read research tool logs.")
		return
	}

	// Ethics records have one current row per project; include them as a dated
	// activity item so the supervisor can see the student's latest submission.
	rows, err = query(`SELECT CAST(e.project_id AS TEXT), e.project_id, p.title, u.name,
		'Research Ethics & Approval',
		'Ethics required: ' || e.ethics_required || '\nCommittee: ' || e.committee ||
		'\nParticipants involved: ' || e.participants_involved || '\nReview status: ' || e.review_status ||
		'\nSupervisor review: ' || e.supervisor_review_status || '\nSupervisor feedback: ' || e.supervisor_comment,
		e.supervisor_review_status, e.updated_at
		FROM ethics_reviews e JOIN projects p ON p.id=e.project_id
		JOIN users u ON u.id=e.student_id
		WHERE `+teacherLogProjectScope+`
		ORDER BY e.updated_at DESC LIMIT 150`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load ethics logs.")
		return
	}
	if err = appendRows(rows, "Research ethics", "ethics-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read ethics logs.")
		return
	}

	// Preserve student-authored edits as separate activity entries, not just the
	// latest snapshot of a workspace record.
	rows, err = query(`SELECT CAST(h.id AS TEXT), p.id, p.title, u.name,
		w.title, h.snapshot, 'Updated', h.created_at
		FROM workspace_history h
		JOIN workspace_records w ON w.id=h.record_id
		JOIN projects p ON p.id=w.project_id
		JOIN users u ON u.id=h.actor_id
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY h.created_at DESC, h.id DESC LIMIT 250`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load student change history.")
		return
	}
	if err = appendRows(rows, "Workspace change", "history-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read student change history.")
		return
	}

	// Uploaded project files are also part of a student's recorded work.
	rows, err = query(`SELECT CAST(f.id AS TEXT), f.project_id, p.title, u.name,
		f.name, 'File type: ' || f.media_type, 'Uploaded', f.created_at
		FROM workspace_files f JOIN projects p ON p.id=f.project_id
		JOIN users u ON u.id=f.author_id
		WHERE `+teacherLogProjectScope+` AND u.role='student'
		ORDER BY f.created_at DESC, f.id DESC LIMIT 200`, u.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "Could not load student file logs.")
		return
	}
	if err = appendRows(rows, "File upload", "file-", baseScan); err != nil {
		fail(w, http.StatusInternalServerError, "Could not read student file logs.")
		return
	}

	sort.SliceStable(logs, func(i, j int) bool { return logs[i].CreatedAt > logs[j].CreatedAt })
	if len(logs) > 1000 {
		logs = logs[:1000]
	}
	// Avoid returning accidental blank data from legacy records.
	for i := range logs {
		logs[i].Title = strings.TrimSpace(logs[i].Title)
	}
	reply(w, http.StatusOK, logs)
}
