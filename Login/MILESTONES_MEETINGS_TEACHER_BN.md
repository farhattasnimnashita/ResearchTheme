# Teacher Dashboard – Milestones & Meetings

## New files
- `milestones_meetings.go` – migrations, handlers, access control
- `milestones_meetings_test.go` – workflow + permission tests
- `web/assets/teacher-milestones-meetings.js/.css` – teacher UI (existing teacher theme tokens)

## Modified files
- `main.go` (routes + migration call), `postgres.go` (migration call)
- `web/teacher-dashboard.html` (loads new JS/CSS), `web/assets/teacher-dashboard.js` (delegates Milestones/Meetings tools)
- `web/student-dashboard.html`, `web/assets/student-workspace-visuals.js` (student side of the same workflow)

## Database (created automatically at startup, SQLite and Supabase PostgreSQL)
`milestone_state`, `milestone_submissions`, `meeting_details`, `meeting_items`.
Existing `workspace_records`, `workspace_history`, `workspace_files`, `workspace_notifications` are reused.

## Routes
GET/POST `/api/milestones`; POST `/api/milestones/{id}/update|submit|review`
GET/POST `/api/meetings`; POST `/api/meetings/{id}/respond|reply|notes|items`
POST/DELETE `/api/meeting-items/{id}`
