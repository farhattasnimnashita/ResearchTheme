# ResearchBridge — Supervisor Research Workflow Fixes

এই আপডেটে Teacher Dashboard-এর supervisor review navigation এবং ছয়টি research workflow-এর review UI ঠিক করা হয়েছে।

## কী ঠিক করা হয়েছে

1. **Research Ethics & Approval** — Teacher Dashboard-এর Additional research tools-এ আলাদা Ethics Review link যোগ হয়েছে। এটি সব assigned project-এর ethics request দেখায়; project ID `0` দিয়ে project workspace load করার ভুল flow এড়ানো হয়েছে। Approved ও Reviewed request completed হিসেবে দেখা যায়।
2. **Experiment Reproducibility** — Research Tool Reviews queue-তে experiment details এবং teacher comment / changes-requested review করা যায়। Student-এর Experiment Tool-এ review history দেখায়।
3. **Feedback Resolution Tracker** — Queue-তে feedback resolution details এবং teacher suggestion / changes-requested review করা যায়। Student-এর Tool-এ suggestion history দেখায়।
4. **Risk Register & Decision Log** — Queue-তে risk/decision details এবং mitigation suggestion / comment পাঠানো যায়। Student record-এর review history-তে তা দেখা যায়।
5. **Dataset Registry** — Teacher Approve অথবা Changes Requested বেছে comment দিতে পারে। Student Dataset Registry record-এ status ও comment দেখতে পারে।
6. **Research Budget Tracker** — Teacher Approve, Reject, Changes Requested অথবা suggestion দিতে পারে। Approve/Reject হলে budget record-এর approval status-ও update হয়; student Budget Tool-এ status ও review history দেখতে পারে।

Research Tool Reviews এখন floating shortcut-এর পাশাপাশি Teacher Dashboard-এর Additional research tools navigation থেকেও খোলা যায়। Review submit করার আগে comment/suggestion বাধ্যতামূলক করা হয়েছে।

## Apply

1. Local Go server বন্ধ করো।
2. ZIP extract করো।
3. Extract করা `Login` folder থেকে PowerShell চালিয়ে existing project folder-এর path বসিয়ে চালাও:

```powershell
.\APPLY_UPDATE.ps1 -Target "D:\path\to\your\existing\Login"
```

4. Existing `.env` এবং Supabase `DATABASE_URL` অপরিবর্তিত রাখো।
5. Existing project folder-এ চালাও:

```powershell
go test ./...
go build ./...
go run .
```

6. Browser-এ Ctrl+F5 দাও। Render deploy করার আগে GitHub-এ সেই branch-এ push করো যেটি Render deploy করে।

## Manual end-to-end checklist

- [ ] Student ethics record save করে Request Supervisor Review করবে
- [ ] Assigned teacher → Additional research tools → Research Ethics & Approval-এ request দেখবে
- [ ] Teacher Approved বা Changes requested + feedback save করবে
- [ ] Student notification এবং Ethics Tool-এ supervisor feedback দেখবে
- [ ] Student experiment run submit করবে; teacher Research Tool Reviews-এ details ও comment দেখবে
- [ ] Student Experiment Reproducibility Tool-এ comment দেখবে
- [ ] Student feedback resolution entry তৈরি করবে; teacher suggestion দেবে
- [ ] Student Feedback Resolution Tool-এ suggestion দেখবে
- [ ] Student risk/decision entry তৈরি করবে; teacher mitigation suggestion দেবে
- [ ] Student Risk Register record-এ suggestion দেখবে
- [ ] Student dataset register করবে; teacher Approve বা Changes Requested + comment দেবে
- [ ] Student Dataset Registry-তে status ও comment দেখবে
- [ ] Student budget submit করবে; teacher Approve/Reject বা Changes Requested + suggestion দেবে
- [ ] Student Research Budget Tool-এ updated approval status ও feedback দেখবে
- [ ] অন্য teacher assigned নয় এমন project-এর record review করতে পারবে না
- [ ] Local ও Render দুটোতেই একই Supabase PostgreSQL data দেখা যাচ্ছে

**Note:** Supervisor Ethics `Approved` official Ethics Committee approval নয়। এটি শুধু assigned supervisor-এর academic review decision।
