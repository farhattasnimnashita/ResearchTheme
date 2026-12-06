package main

import (
	"fmt"
	"log"
	"strings"
	"time"
)

const supervisionReminderInterval = 24 * time.Hour

// saveSupervisionRequestNotification keeps one unread in-app notification per
// pending supervision request. Repeated submission hooks and daily reminders
// update the same unread item instead of increasing the badge indefinitely.
func (a *App) saveSupervisionRequestNotification(teacherID, projectID int64, message string, now int64) {
	result, err := a.db.Exec(`
		UPDATE workspace_notifications
		SET message=?, created_at=?
		WHERE id=(
			SELECT id FROM workspace_notifications
			WHERE user_id=? AND project_id=? AND kind='request' AND read_at=0
			ORDER BY id DESC LIMIT 1
		)
	`, message, now, teacherID, projectID)
	if err != nil {
		log.Printf("could not update dashboard request notification for project %d: %v", projectID, err)
		return
	}
	affected, _ := result.RowsAffected()
	if affected > 0 {
		return
	}
	if _, err := a.db.Exec(`
		INSERT INTO workspace_notifications
		(user_id, project_id, kind, message, read_at, created_at)
		SELECT ?, ?, 'request', ?, 0, ?
		WHERE EXISTS (
			SELECT 1 FROM projects
			WHERE id=? AND teacher_id=? AND supervision_status='pending'
		)
	`, teacherID, projectID, message, now, projectID, teacherID); err != nil {
		log.Printf("could not create dashboard request notification for project %d: %v", projectID, err)
	}
}

// collapseDuplicateSupervisionNotifications repairs older databases where
// both supervisor-selection and proposal-submit hooks created the same item.
func (a *App) collapseDuplicateSupervisionNotifications() error {
	_, err := a.db.Exec(`
		UPDATE workspace_notifications
		SET read_at=?
		WHERE kind='request' AND read_at=0
		  AND id NOT IN (
			SELECT MAX(id)
			FROM workspace_notifications
			WHERE kind='request' AND read_at=0
			GROUP BY user_id, project_id
		  )
	`, time.Now().Unix())
	return err
}

// startSupervisionReminderWorker sends a reminder at most once per 24 hours
// while a student-selected supervision request remains pending.
func (a *App) startSupervisionReminderWorker() {
	go func() {
		a.sendDueSupervisionReminders()

		ticker := time.NewTicker(time.Hour)
		defer ticker.Stop()

		for range ticker.C {
			a.sendDueSupervisionReminders()
		}
	}()
}

// startSupervisionRequestNotifications creates the reminder schedule and sends
// the initial in-app and email notifications without changing the request flow.
func (a *App) startSupervisionRequestNotifications(projectID, studentID, teacherID int64) {
	now := time.Now().Unix()

	_, err := a.db.Exec(`
		INSERT INTO supervision_request_reminders
		(project_id, teacher_id, last_sent_at, resolved_at)
		VALUES (?, ?, ?, 0)
		ON CONFLICT(project_id) DO UPDATE SET
			teacher_id = excluded.teacher_id,
			last_sent_at = excluded.last_sent_at,
			resolved_at = 0
	`, projectID, teacherID, now)

	if err != nil {
		log.Printf("supervision reminder schedule could not be saved for project %d: %v", projectID, err)
	}

	title := projectTitle(a.db, projectID)
	message := "New supervision request: " + strings.TrimSpace(title)

	// Create or update one teacher-side dashboard notification.
	a.saveSupervisionRequestNotification(teacherID, projectID, message, now)

	if err := a.sendSupervisionRequestEmail(projectID, false); err != nil {
		log.Printf("initial supervision request email could not be sent for project %d: %v", projectID, err)
	}
}

func (a *App) sendDueSupervisionReminders() {
	now := time.Now().Unix()
	cutoff := now - int64(supervisionReminderInterval.Seconds())

	rows, err := a.db.Query(`
		SELECT r.project_id, r.teacher_id, p.student_id, p.title
		FROM supervision_request_reminders r
		JOIN projects p ON p.id = r.project_id
		WHERE p.supervision_status = 'pending'
		  AND p.teacher_id = r.teacher_id
		  AND r.resolved_at = 0
		  AND r.last_sent_at <= ?
	`, cutoff)

	if err != nil {
		log.Printf("could not load due supervision reminders: %v", err)
		return
	}

	type dueReminder struct {
		projectID, teacherID, studentID int64
		title                           string
	}

	due := make([]dueReminder, 0)

	for rows.Next() {
		var item dueReminder

		if err := rows.Scan(
			&item.projectID,
			&item.teacherID,
			&item.studentID,
			&item.title,
		); err != nil {
			log.Printf("could not read supervision reminder: %v", err)
			continue
		}

		due = append(due, item)
	}

	if err := rows.Err(); err != nil {
		log.Printf("supervision reminder scan failed: %v", err)
	}

	rows.Close()

	for _, item := range due {
		// Compare-and-set prevents duplicate claims.
		result, err := a.db.Exec(`
			UPDATE supervision_request_reminders
			SET last_sent_at = ?
			WHERE project_id = ?
			  AND teacher_id = ?
			  AND resolved_at = 0
			  AND last_sent_at <= ?
			  AND EXISTS (
				SELECT 1 FROM projects p
				WHERE p.id = ?
				  AND p.teacher_id = ?
				  AND p.supervision_status = 'pending'
			  )
		`, now, item.projectID, item.teacherID, cutoff, item.projectID, item.teacherID)

		if err != nil {
			log.Printf("could not claim reminder for project %d: %v", item.projectID, err)
			continue
		}

		affected, _ := result.RowsAffected()
		if affected == 0 {
			continue
		}

		message := "Reminder: a supervision request is still waiting for your response — " +
			strings.TrimSpace(item.title)

		// Update the same unread request item; the badge counts pending requests,
		// not a growing stack of daily reminders.
		a.saveSupervisionRequestNotification(item.teacherID, item.projectID, message, now)

		if err := a.sendSupervisionRequestEmail(item.projectID, true); err != nil {
			log.Printf("daily supervision reminder email could not be sent for project %d: %v", item.projectID, err)
		}
	}
}

func (a *App) sendSupervisionRequestEmail(projectID int64, reminder bool) error {
	var teacherEmail, teacherName, studentName, title string

	err := a.db.QueryRow(`
		SELECT t.email, t.name, s.name, p.title
		FROM projects p
		JOIN users t ON t.id = p.teacher_id
		JOIN users s ON s.id = p.student_id
		WHERE p.id = ?
		  AND p.supervision_status = 'pending'
	`, projectID).Scan(&teacherEmail, &teacherName, &studentName, &title)

	if err != nil {
		return err
	}

	subject := "New ResearchBridge supervision request"

	intro := fmt.Sprintf(
		"Hello %s,\n\n%s has sent you a supervision request for the research project: %s.\n\nPlease sign in to your ResearchBridge Teacher Dashboard and open Supervision Requests to accept or decline.",
		teacherName,
		studentName,
		title,
	)

	if reminder {
		subject = "Reminder: supervision request awaiting your response"

		intro = fmt.Sprintf(
			"Hello %s,\n\nThis is a daily reminder that %s's supervision request for the research project %q is still awaiting your response.\n\nPlease sign in to your ResearchBridge Teacher Dashboard and open Supervision Requests to accept or decline.",
			teacherName,
			studentName,
			title,
		)
	}

	// Uses the existing method from email.go.
	return a.sendNotificationEmail(teacherEmail, subject, intro)
}
