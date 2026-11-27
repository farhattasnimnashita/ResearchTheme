# Teacher Supervision Tools — Follow-up implementation

## এই আপডেটে যা করা হয়েছে

1. **Capacity reservation:** Supervision request Accept হলেই team ও owner-সহ সব confirmed student capacity-তে reserve হয়। Pending request capacity নেয় না। Full proposal পরে approve হলে একই team দ্বিতীয়বার count হয় না। Capacity check ও decision একই transaction-এ হয়।
2. **Capacity-aware request review:** Teacher request dialog-এ available team/student slots দেখেন। Capacity না থাকলে Accept button disabled থাকে; backend-ও একই নিয়ম enforce করে।
3. **Separated decisions:** Supervision Accept/Decline এবং full proposal Approve/Ask for changes/Reject পৃথক ধাপ। Full proposal dialog-এর label ও guidance ঠিক করা হয়েছে।
4. **Evaluation rubric:** Evaluation record-এ ৬টি criterion—Problem & Objectives (20), Literature & Gap (15), Methodology (25), Feasibility (15), Originality (15), Writing & References (10)। Total 100 automatically calculate হয়; saved record-এ criterion-wise marks ও reasoning থাকে। Existing plain-text criteria records-ও render হয়।
5. **Communication theme:** Login করা account-এর role অনুযায়ী Communication page theme নেয়। Teacher-এর dashboard-এর sky-blue palette; Student-এর dashboard-এর maroon/cream palette। Role `/api/me` থেকে নেওয়া হয়, URL বা user input থেকে নয়।

## Verification

- `node --check web/assets/chat.js` — passed
- `node --check web/assets/teacher-dashboard.js` — passed
- `gofmt -d supervision_capacity.go proposal.go supervision_capacity_test.go` — no formatting diff
- SQLite in-memory capacity SQL smoke test — passed; accepted team reserve এবং exclude-current-project calculation যাচাই করা হয়েছে
- Added Go regression tests for accepted-capacity reservation and capacity rejection.
- `go test ./...` — **not run to completion**: required modules were not cached and `proxy.golang.org` DNS/network was unavailable. Run it locally after `go mod download`.

## এখনো বাকি (এই ZIP-এ সম্পূর্ণ নয়)

- Teacher availability slots ও student self-service meeting booking calendar.
- Server-side scheduled deadline/meeting reminders (বর্তমানে in-app notification/polling আছে, durable scheduler নেই).
- Help & Support ticket/reply console; project-এ আলাদা support-admin role বা admin authorization model নেই, তাই নিরাপদ admin access ছাড়া এটি যোগ করা হয়নি.
- Coordinator-controlled reviewer assignment, defense scheduling, official result publication এবং institution-level completion gate.
- External DOI/citation indexing, lab ownership verification এবং public showcase consent workflow.

এইগুলোকে complete বলা হচ্ছে না; এগুলোর জন্য আলাদা role/permission ও workflow design দরকার।
