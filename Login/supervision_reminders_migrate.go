package main

import "time"

// migrateSupervisionReminders repairs databases that still hold an older
// supervision_request_reminders table. CREATE TABLE IF NOT EXISTS never alters
// an existing table, so an old layout (without last_sent_at / resolved_at)
// caused "column r.last_sent_at does not exist". The table only stores a
// reminder schedule, so it is rebuilt and re-seeded from pending requests.
func migrateSupervisionReminders(d *Database) error {
	if !d.postgres {
		return nil
	}
	var ok int
	if err := d.QueryRow(`SELECT COUNT(*) FROM information_schema.columns
		WHERE table_schema=current_schema() AND table_name='supervision_request_reminders'
		AND ((column_name IN ('project_id','teacher_id')) OR (column_name IN ('last_sent_at','resolved_at') AND data_type IN ('bigint','integer')))`).Scan(&ok); err != nil {
		return err
	}
	if ok == 4 {
		return nil
	}
	tx, err := d.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec(`DROP TABLE IF EXISTS supervision_request_reminders`); err != nil {
		return err
	}
	if _, err = tx.Exec(`CREATE TABLE supervision_request_reminders(project_id BIGINT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,teacher_id BIGINT NOT NULL REFERENCES users(id),last_sent_at BIGINT NOT NULL,resolved_at BIGINT NOT NULL DEFAULT 0)`); err != nil {
		return err
	}
	// Existing pending requests get their next reminder in 24 hours.
	if _, err = tx.Exec(`INSERT INTO supervision_request_reminders(project_id,teacher_id,last_sent_at,resolved_at)
		SELECT id,teacher_id,?,0 FROM projects WHERE supervision_status='pending' AND teacher_id IS NOT NULL
		ON CONFLICT(project_id) DO NOTHING`, time.Now().Unix()); err != nil {
		return err
	}
	return tx.Commit()
}
