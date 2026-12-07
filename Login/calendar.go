package main

import (
	"net/http"
	"sort"
	"strconv"
)

// calendarEvent is a read model over the canonical meeting and workspace records.
// No second event table is maintained, so reschedules and cancellations cannot
// leave stale/duplicate calendar rows behind.
type calendarEvent struct {
	ID        int64  `json:"id"`
	ProjectID int64  `json:"project_id"`
	Project   string `json:"project"`
	Title     string `json:"title"`
	Kind      string `json:"kind"`
	Status    string `json:"status"`
	StartAt   int64  `json:"start_at"`
	EndAt     int64  `json:"end_at"`
	Route     string `json:"route"`
}

func (a *App) calendar(w http.ResponseWriter, r *http.Request) {
	u, ok := a.requireUser(w, r)
	if !ok {
		return
	}
	projects, status, message := a.scopedProjects(u, 0)
	if status != 0 {
		fail(w, status, message)
		return
	}
	if len(projects) == 0 {
		reply(w, 200, []calendarEvent{})
		return
	}
	args := projectIDsArgs(projects)
	ids := placeholders(len(args))
	projectNames := make(map[int64]string, len(projects))
	for _, p := range projects {
		projectNames[p.ID] = p.Title
	}

	// Confirmed meetings only. The meeting record itself is authoritative; its
	// duration is read from meeting_details, defaulting to one hour.
	rows, err := a.db.Query(`SELECT r.id,COALESCE(r.project_id,0),r.title,r.status,r.due_at,COALESCE(md.duration_min,60)
		FROM workspace_records r LEFT JOIN meeting_details md ON md.record_id=r.id
		WHERE r.project_id IN (`+ids+`) AND r.kind='meeting' AND r.status IN ('scheduled','completed') AND r.due_at>0`, args...)
	if err != nil {
		fail(w, 500, "Could not load calendar meetings.")
		return
	}
	out := make([]calendarEvent, 0)
	for rows.Next() {
		var e calendarEvent
		var duration int64
		if err = rows.Scan(&e.ID, &e.ProjectID, &e.Title, &e.Status, &e.StartAt, &duration); err != nil {
			rows.Close()
			fail(w, 500, "Could not read calendar meetings.")
			return
		}
		e.Project = projectNames[e.ProjectID]
		e.Kind = "meeting"
		e.EndAt = e.StartAt + duration*60
		e.Route = calendarRoute(e.Kind, e.ID)
		out = append(out, e)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		fail(w, 500, "Could not read calendar meetings.")
		return
	}
	rows.Close()

	// Deadline events are projections of the existing proposal, milestone,
	// task and final-submission records. Completed/rejected/cancelled work is
	// excluded so the dashboard always reflects current active deadlines.
	rows, err = a.db.Query(`SELECT r.id,COALESCE(r.project_id,0),r.title,r.kind,r.status,r.due_at
		FROM workspace_records r WHERE r.project_id IN (`+ids+`) AND r.kind IN ('proposal','milestone','task','final_submission')
		AND r.due_at>0 AND lower(r.status) NOT IN ('completed','approved','rejected','cancelled','archived')`, args...)
	if err != nil {
		fail(w, 500, "Could not load project deadlines.")
		return
	}
	for rows.Next() {
		var e calendarEvent
		if err = rows.Scan(&e.ID, &e.ProjectID, &e.Title, &e.Kind, &e.Status, &e.StartAt); err != nil {
			rows.Close()
			fail(w, 500, "Could not read project deadlines.")
			return
		}
		e.Project = projectNames[e.ProjectID]
		e.EndAt = e.StartAt
		e.Route = calendarRoute(e.Kind, e.ID)
		out = append(out, e)
	}
	if err = rows.Err(); err != nil {
		rows.Close()
		fail(w, 500, "Could not read project deadlines.")
		return
	}
	rows.Close()
	sort.Slice(out, func(i, j int) bool {
		if out[i].StartAt == out[j].StartAt {
			return out[i].ID < out[j].ID
		}
		return out[i].StartAt < out[j].StartAt
	})
	w.Header().Set("Cache-Control", "no-store")
	reply(w, http.StatusOK, out)
}

func calendarRoute(kind string, id int64) string {
	switch kind {
	case "meeting":
		return "#meetings/" + strconv.FormatInt(id, 10)
	case "proposal":
		return "#proposal"
	case "milestone", "task":
		return "#milestones/" + strconv.FormatInt(id, 10)
	case "final_submission":
		return "#final-submission"
	default:
		return "#milestones"
	}
}
