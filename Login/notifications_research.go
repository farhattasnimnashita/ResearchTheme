package main

import (
	"log"
)

// notifyAssignedResearchTeacher places a dashboard notification in the assigned
// supervisor's inbox whenever a student submits a reviewable research record.
func notifyAssignedResearchTeacher(db *Database, projectID int64, kind, message string) {
	if projectID <= 0 {
		return
	}
	var teacherID int64
	if err := db.QueryRow(`SELECT teacher_id FROM projects WHERE id=?`, projectID).Scan(&teacherID); err != nil {
		log.Printf("Could not find assigned teacher for research notification: %v", err)
		return
	}
	if teacherID <= 0 {
		return
	}
	notifyEthicsUser(db, teacherID, projectID, kind, message+" · Open Research Tool Reviews to respond.")
}

func notifyResearchStudentTeam(db *Database, projectID, ownerID int64, kind, message string) {
	notifyEthicsUser(db, ownerID, projectID, kind, message)
	rows, err := db.Query(`SELECT user_id FROM team_members WHERE project_id=? AND user_id<>?`, projectID, ownerID)
	if err != nil {
		return
	}
	defer rows.Close()
	for rows.Next() {
		var memberID int64
		if rows.Scan(&memberID) == nil {
			notifyEthicsUser(db, memberID, projectID, kind, message)
		}
	}
}
