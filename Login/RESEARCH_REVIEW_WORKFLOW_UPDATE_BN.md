# Research Review Workflow Update (2026-12-06)

## Student submission → teacher notification
- Research Ethics & Approval continues to use its explicit **Request Supervisor Review** action. The assigned teacher receives a dashboard notification and the request appears in the Ethics Review queue.
- Saving or updating an Experiment Reproducibility record, Feedback Resolution entry, Risk Register / Decision Log entry, Dataset Registry record, or Research Budget request now creates a dashboard notification for the assigned supervisor.
- The teacher can open **Research Tool Reviews** to inspect the full submitted record and leave a comment, suggestion, approval, or change request according to the feature.

## Teacher feedback → student notification
- Supervisor tool reviews create dashboard notifications for the project owner and confirmed student teammates.
- Ethics review feedback is sent to the project owner and confirmed teammates.
- Students can read review history inside the matching tool; Experiment Reproducibility, Feedback Resolution, Risk Register, Dataset Registry and Research Budget display the supervisor feedback/status.
- Budget approval/rejection is routed through Research Tool Reviews so a written comment accompanies the decision; the old comment-free quick approval controls were removed.

## Layout
- Teacher dashboard switches to a full-width, non-overlapping sidebar/content layout at narrower and zoomed viewport widths.

## Verification
- JavaScript syntax checks passed for the modified dashboard scripts.
- `gofmt` completed for modified Go files.
- Full `go test ./...` could not run because required Go modules were not available in the environment and outbound DNS/network access to `proxy.golang.org` timed out.
