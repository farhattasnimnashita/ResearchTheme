# ResearchBridge – Feature updates (2026-12-05)

## Experiment Reproducibility
- Added a required measured Accuracy (%) value (0–100) to each new experiment run.
- Added an accuracy trend graph with run date, latest accuracy and average accuracy.
- The graph uses only saved measured accuracy values; it does not generate sample values.
- Existing records without an accuracy value remain excluded from the graph.

## Authorship & Contribution Agreement
- The signed-in student account is automatically used as the contributor; the form no longer lets a student select another member.
- Every team member can view all contribution records.
- Only the account that created a contribution can edit or delete it. The backend checks this as well as the UI.
- No special Project Owner role is used for this permission.

## Research Budget Tracker
- Students submit a request with the item, category, quantity, amount and currency. The form has no Approval Status field.
- The server marks new requests as Pending and records the requesting student's account name.
- The assigned supervisor has a Research Budget Requests page in the teacher dashboard to accept or reject pending requests.
- Only accepted requests are included in the approved budget total. Pending and rejected requests are shown separately.
- A reviewed request cannot be reviewed again; students cannot edit/delete an accepted or rejected request.

## Verification
- `gofmt` completed for modified Go files.
- JavaScript syntax checks passed for the modified dashboard scripts.
- `go test ./...` could not complete in this environment because required Go modules were not cached and outbound access to `proxy.golang.org` was unavailable. Run `go test ./...` locally after extracting the ZIP.
