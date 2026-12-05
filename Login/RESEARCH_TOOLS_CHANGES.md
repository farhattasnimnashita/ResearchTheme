# Research Tools update (4 December 2026)

## Student dashboard tools retained
- Risk Register & Decision Log
- Dataset Registry
- Team Workload Insights (automatic, read-only dashboard from existing tasks/milestones)
- Authorship & Contribution Agreement
- Research Budget Tracker

## Removed from the student dashboard
- Citation & Reference Manager: academic search portal already supports saved papers and citation generation.
- Research Gap Tracker: research-gap notes already exist in the Literature Review Matrix.
- Research Question Map, Task Dependency Map, Project Export & Handover,
  Data Access & Embargo Settings, and Research Impact Tracker: removed from this
  dashboard to reduce duplicate/low-value tools. Existing database rows are not deleted.

## Interaction changes
- Record-entry forms are hidden until the user chooses “Add item”.
- Editing an existing item opens the same form; saving or cancelling closes it.
- Team Workload Insights reads existing project tasks and confirmed team members;
  it does not ask users to re-enter tasks, assignments or progress.

## Backend wiring
- Registered `/api/research-tools/{feature}` and citation-source API routes.
- Added `migrateResearchTools` to SQLite and PostgreSQL startup.
- Added the research-tools JavaScript and CSS assets to `student-dashboard.html`.

## Validation
- JavaScript syntax check passed with `node --check`.
- `gofmt` applied to changed Go files.
- `go test ./...` could not complete in this environment because Go dependencies
  could not be downloaded (network/DNS unavailable). Run it locally before pushing.
