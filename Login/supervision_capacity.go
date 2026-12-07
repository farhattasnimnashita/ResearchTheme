package main

import (
	"database/sql"
	"errors"
	"net/http"
)

type capacityReader interface{ QueryRow(string, ...any) *sql.Row }
type SupervisionCapacity struct {
	MaxTeams          int  `json:"max_teams"`
	MaxStudents       int  `json:"max_students"`
	UsedTeams         int  `json:"used_teams"`
	UsedStudents      int  `json:"used_students"`
	RemainingTeams    int  `json:"remaining_teams"`
	RemainingStudents int  `json:"remaining_students"`
	Full              bool `json:"full"`
}

// Owners count as students too; UNION prevents counting a person twice.
const supervisedStudentsSQL = `SELECT COUNT(DISTINCT uid) FROM (
 SELECT student_id AS uid FROM projects WHERE teacher_id=? AND (status='approved' OR COALESCE(supervision_status,'none')='accepted') AND (?=0 OR id<>?)
 UNION SELECT tm.user_id AS uid FROM team_members tm JOIN projects p ON p.id=tm.project_id WHERE p.teacher_id=? AND (p.status='approved' OR COALESCE(p.supervision_status,'none')='accepted') AND (?=0 OR p.id<>?)
)`

func readCapacity(q capacityReader, teacherID int64) (SupervisionCapacity, error) {
	return readCapacityExcluding(q, teacherID, 0)
}

// Accepted supervision requests reserve capacity before the full proposal is
// approved. Excluding the project being approved prevents double counting it.
func readCapacityExcluding(q capacityReader, teacherID, excludeProjectID int64) (SupervisionCapacity, error) {
	c := SupervisionCapacity{MaxTeams: 5, MaxStudents: 20}
	err := q.QueryRow("SELECT max_teams,max_students FROM supervision_capacity WHERE teacher_id=?", teacherID).Scan(&c.MaxTeams, &c.MaxStudents)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return c, err
	}
	if err = q.QueryRow("SELECT COUNT(*) FROM projects WHERE teacher_id=? AND (status='approved' OR COALESCE(supervision_status,'none')='accepted') AND (?=0 OR id<>?)", teacherID, excludeProjectID, excludeProjectID).Scan(&c.UsedTeams); err != nil {
		return c, err
	}
	if err = q.QueryRow(supervisedStudentsSQL, teacherID, excludeProjectID, excludeProjectID, teacherID, excludeProjectID, excludeProjectID).Scan(&c.UsedStudents); err != nil {
		return c, err
	}
	c.RemainingTeams = max(0, c.MaxTeams-c.UsedTeams)
	c.RemainingStudents = max(0, c.MaxStudents-c.UsedStudents)
	c.Full = c.RemainingTeams == 0 || c.RemainingStudents == 0
	return c, nil
}
func (a *App) supervisionCapacity(w http.ResponseWriter, r *http.Request) {
	u, err := a.user(r)
	if err != nil {
		fail(w, 401, "Please log in.")
		return
	}
	if u.Role != "teacher" {
		fail(w, 403, "Only teachers can manage supervision capacity.")
		return
	}
	if r.Method == "POST" {
		var in struct {
			MaxTeams    int `json:"max_teams"`
			MaxStudents int `json:"max_students"`
		}
		if !decode(w, r, &in) {
			return
		}
		if in.MaxTeams < 0 || in.MaxTeams > 1000 || in.MaxStudents < 0 || in.MaxStudents > 10000 {
			fail(w, 400, "Enter teams from 0 to 1000 and students from 0 to 10000.")
			return
		}
		tx, e := a.db.Begin()
		if e != nil {
			fail(w, 500, "Could not save capacity.")
			return
		}
		defer tx.Rollback()
		// Uses the same serialized transaction as approvals and team joins.
		if _, e = tx.Exec(`INSERT INTO supervision_capacity(teacher_id,max_teams,max_students) VALUES(?,?,?) ON CONFLICT(teacher_id) DO UPDATE SET max_teams=excluded.max_teams,max_students=excluded.max_students`, u.ID, in.MaxTeams, in.MaxStudents); e != nil {
			fail(w, 500, "Could not save capacity.")
			return
		}
		if e = tx.Commit(); e != nil {
			fail(w, 500, "Could not save capacity.")
			return
		}
	}
	c, err := readCapacity(a.db, u.ID)
	if err != nil {
		fail(w, 500, "Could not load capacity.")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	reply(w, 200, c)
}

// Approval checks run inside the same transaction as the status change.
func checkApprovalCapacity(tx *Transaction, teacherID, projectID int64) error {
	// Membership is project-scoped: the same student may participate in
	// multiple independent research projects under different supervisors.
	// Capacity checks below remain scoped to this teacher and this project.
	c, err := readCapacityExcluding(tx, teacherID, projectID)
	if err != nil {
		return err
	}
	// Only reserve capacity for students who are not already in another
	// accepted project supervised by this teacher. A student may participate
	// in several projects; their headcount is unique per supervisor.
	var additionalStudents int
	err = tx.QueryRow(`
		SELECT COUNT(DISTINCT incoming.uid)
		FROM (
			SELECT student_id AS uid FROM projects WHERE id=?
			UNION SELECT user_id AS uid FROM team_members WHERE project_id=?
		) incoming
		WHERE NOT EXISTS (
			SELECT 1 FROM projects existing
			WHERE existing.teacher_id=? AND existing.id<>?
			  AND (existing.status='approved' OR COALESCE(existing.supervision_status,'none')='accepted')
			  AND (existing.student_id=incoming.uid OR EXISTS (
				SELECT 1 FROM team_members member
				WHERE member.project_id=existing.id AND member.user_id=incoming.uid
			  ))
		)
	`, projectID, projectID, teacherID, projectID).Scan(&additionalStudents)
	if err != nil {
		return err
	}
	if c.UsedTeams+1 > c.MaxTeams || c.UsedStudents+additionalStudents > c.MaxStudents {
		return errors.New("Not enough supervision capacity for this team. Update your capacity in Profile or decline the request.")
	}
	return nil
}
func checkJoinCapacity(tx *Transaction, projectID, studentID int64) error {
	var tid int64
	var status string
	if err := tx.QueryRow("SELECT COALESCE(teacher_id,0),status FROM projects WHERE id=?", projectID).Scan(&tid, &status); err != nil {
		return err
	}
	var supervision string
	if err := tx.QueryRow("SELECT COALESCE(supervision_status,'none') FROM projects WHERE id=?", projectID).Scan(&supervision); err != nil {
		return err
	}
	if (status != "approved" && supervision != "accepted") || tid == 0 {
		return nil
	}
	c, err := readCapacity(tx, tid)
	if err != nil {
		return err
	}
	var exists int
	err = tx.QueryRow(`SELECT COUNT(*) FROM projects p WHERE p.teacher_id=? AND (p.status='approved' OR COALESCE(p.supervision_status,'none')='accepted') AND (p.student_id=? OR EXISTS(SELECT 1 FROM team_members t WHERE t.project_id=p.id AND t.user_id=?))`, tid, studentID, studentID).Scan(&exists)
	if err != nil {
		return err
	}
	if exists == 0 && c.UsedStudents+1 > c.MaxStudents {
		return errors.New("The supervisor's student capacity is full. Ask the supervisor to increase capacity before joining.")
	}
	return nil
}
func (a *App) studentPlacement(w http.ResponseWriter, r *http.Request) {
	u, e := a.user(r)
	if e != nil {
		fail(w, 401, "Please log in.")
		return
	}
	if u.Role != "student" {
		fail(w, 403, "Students only.")
		return
	}
	var id int64
	var title, status, teacher string
	var size int
	e = a.db.QueryRow(`
    SELECT
        p.id,
        p.title,
        CASE
            WHEN p.status = 'approved' THEN 'approved'
            WHEN p.supervision_status = 'accepted' THEN 'approved'
            WHEN p.supervision_status = 'pending' AND p.status IN ('changes_requested','rejected') THEN p.status
            WHEN p.supervision_status = 'pending' THEN 'submitted'
            WHEN p.supervision_status = 'declined' THEN 'rejected'
            ELSE p.status
        END,
        COALESCE(t.name, ''),
        (
            SELECT COUNT(*)
            FROM users m
            WHERE m.id = p.student_id
               OR m.id IN (
                   SELECT user_id
                   FROM team_members
                   WHERE project_id = p.id
               )
        )
    FROM projects p
    LEFT JOIN users t ON t.id = p.teacher_id
    WHERE p.student_id = ?
       OR EXISTS (
           SELECT 1
           FROM team_members m
           WHERE m.project_id = p.id AND m.user_id = ?
       )
    ORDER BY
        CASE
            WHEN p.supervision_status = 'accepted'
              OR p.status = 'approved' THEN 0
            WHEN p.supervision_status = 'pending'
              OR p.status = 'submitted' THEN 1
            ELSE 2
        END,
        p.updated_at DESC,
        p.id DESC
    LIMIT 1
`, u.ID, u.ID).Scan(&id, &title, &status, &teacher, &size)
	if e != nil && !errors.Is(e, sql.ErrNoRows) {
		fail(w, 500, "Could not load team status.")
		return
	}
	membership := "Looking for a team"
	if size > 1 {
		membership = "Team joined"
	} else if id > 0 {
		membership = "Project created — invite teammates"
	}
	supervision := "No supervisor assigned"
	if status == "approved" {
		supervision = "Supervisor assigned"
	} else if status == "submitted" {
		supervision = "Awaiting teacher approval"
	} else if status == "changes_requested" {
		supervision = "Teacher requested changes"
	} else if status == "rejected" {
		supervision = "Request declined"
	}
	w.Header().Set("Cache-Control", "no-store")
	reply(w, 200, map[string]any{"project_id": id, "title": title, "membership": membership, "supervision": supervision, "teacher": teacher, "team_size": size, "status": status})
}
