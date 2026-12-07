# Milestone and Final Submission Integration

This update connects the existing teacher milestone workspace with student milestone submissions and adds a separate student Final Submission page. The existing Teacher Dashboard route `#tools/final_submission` remains the only teacher final-submission review interface.

## Workflow

- Teachers create and edit milestones in the existing Teacher Milestone Review. The backend rejects student creation and generic workspace-record bypasses.
- Students see teacher-created milestones in the existing Student Dashboard Milestones page, update progress, attach project files from Files & Feedback, submit a note/evidence, and see each review decision and submission history.
- Teacher Approve / Request Revision actions update the same milestone state and notify the project team. Revision requests require a correction reason.
- Student Final Submission is a separate page. Drafts can be saved before eligibility. The backend only accepts a final project when a supervisor has accepted supervision, at least one required teacher-created milestone exists, and every such milestone is approved.
- Each final package submission is a new immutable numbered version. A teacher can approve or request revisions in the existing `#tools/final_submission` module. A revision requires a correction reason; the student can then submit another version. Earlier package payloads and decisions remain available.

## Database changes

The existing milestone tables and shared project files/notifications remain in use. Startup migrations add:

- `milestone_state.custom_stage_name` for the Custom Stage option.
- `final_submission_drafts` for a project's saved draft.
- `final_submission_versions` for immutable submitted package versions and their review metadata.

Uploaded final-package documents are stored through the existing project file upload flow and, in Supabase mode, the existing Supabase Storage bucket. They are linked by project-scoped file IDs and remain protected by the existing authenticated file-download route.

## Routes

Existing milestone routes reused:

- `GET /api/milestones`
- `POST /api/milestones`
- `POST /api/milestones/{id}/update`
- `POST /api/milestones/{id}/submit`
- `POST /api/milestones/{id}/review`

New final-submission routes:

- `GET /api/final-submissions`
- `POST /api/final-submissions/draft`
- `POST /api/final-submissions/submit`
- `POST /api/final-submissions/{id}/review`

Shared upload, download and notification routes reused:

- `POST /api/workspace/{id}/files`
- `GET /api/workspace/{id}/files`
- `GET /api/files/{id}`
- `GET /api/notifications`

## Security and validation

- Student project access is restricted to the owning student or a current team member.
- Teacher access is restricted to their assigned projects.
- Milestone creation/editing and both review decisions are role-checked on the backend.
- Generic workspace-record creation cannot bypass the milestone or final-submission APIs.
- Final submission eligibility is recalculated on the backend and rechecked inside the version-creation transaction.
- The final research paper must be a PDF; file references must belong to the same project, allowed extensions are checked by category, and file signatures are verified for PDF/Office/ZIP/image formats.
- Final submission versions can only be reviewed once. Resubmission is allowed only after a revision request.

## Verification

- `gofmt` completed on the changed Go files.
- `node --check` passed for the changed dashboard JavaScript files.
- `go test ./...` was attempted but could not reach compilation because the environment could not resolve `proxy.golang.org` to download existing Go modules (`pgx`, `x/crypto`, and `modernc.org/sqlite`). Re-run `go test ./...` in the project environment with Go module network access.
- A live Supabase integration run was not possible in this isolated environment; startup migrations will run automatically when the app opens its SQLite or Supabase PostgreSQL database.
