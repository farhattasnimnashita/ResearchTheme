# Milestones & Meetings update

## Student dashboard changes
- Removed the **Files & Feedback** navigation item and its standalone page from the student dashboard.
- Removed old dashboard/handbook links to `#files`; the handbook now points students to Feedback Resolution Tracker, Experiment Reproducibility and Project Export & Handover.

## Milestones
- Reads real milestone and task records from the selected project workspace.
- Shows a completion ring, total milestone count, completed count and remaining count.
- Shows each milestone/task with description, due date, author, status and progress.
- Does not create sample/demo records. Empty states are shown until a supervisor adds milestones/tasks.

## Meetings
- Shows existing pending, confirmed and past meetings from the project workspace.
- Adds a student meeting-request form with title, preferred date/time, agenda and optional online meeting link.
- New student requests are sent as `pending`; the existing backend workflow allows the supervisor to confirm them.
- A meeting join link is shown only when the meeting is confirmed (`scheduled`).

## Files retained
Only the student dashboard menu/page entry was removed. The shared backend file-storage APIs and teacher workspace file-review functionality were not deleted.
