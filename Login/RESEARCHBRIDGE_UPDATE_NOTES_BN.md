# ResearchBridge Update Notes

## 1. Multiple research projects / supervision
- Removed the cross-project membership rejection from supervision acceptance.
- Removed the equivalent cross-project rejection when accepting a team invitation.
- Removed the old one-approved-project gate from project creation, project listing, and collaboration project listing.
- Kept teacher capacity checks and project-scoped membership checks.
- Kept `team_members` uniqueness at `(project_id, user_id)`; no database table or migration was added.
- Supervision decisions still update only the selected project and selected teacher's pending request.

## 2. Student Research Team cards
- `/api/projects` now includes the team member names for student accounts as well as teacher accounts.
- Student Dashboard loads all projects and renders a separate responsive card for each project with topic, team members, supervisor, and status.

## 3. Milestones
- Student Dashboard now loads milestone data separately for every project the student owns or has joined.
- Milestones are visually grouped by project and retain their own project IDs.
- Evidence file choices are loaded per project so submissions cannot accidentally use another project's file list.
- Existing milestone APIs, workspace records, and milestone state tables are reused.
- Existing role and project-membership authorization remains in place.

## 4. Light / Dark Mode
- Student and Teacher dashboards use the same persisted `researchbridge-theme` preference.
- Both controls remain visible at the upper-right of their dashboards.
- Student dark surfaces use the muted maroon palette; Teacher dark surfaces retain the existing blue/cyan identity.
- Added role-scoped contrast fixes for dashboard panels, forms, tables, and dialogs.

## 5. Database / migration
- No new database tables, API routes, or dependencies were added.
- Existing `team_members` primary key is project-scoped and already prevents duplicate membership in the same project.
- No live Supabase database was modified. The supplied project schema and migration code were inspected; no schema change was required for these changes.

## 6. Verification
- JavaScript syntax checks passed for the modified Student Dashboard scripts and the existing Teacher milestone/theme scripts.
- `gofmt` completed for modified Go source and test files.
- `go test ./...` could not complete in this environment because Go dependencies (`pgx`, `x/crypto`, `modernc/sqlite`) were not cached and outbound access to `proxy.golang.org` was unavailable. Run `go test ./...` locally after dependencies can be downloaded.
