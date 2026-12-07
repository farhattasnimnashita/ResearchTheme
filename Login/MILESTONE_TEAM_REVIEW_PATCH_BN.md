# ResearchBridge — Milestone Team Review Patch

এই patch টি `Login(10).zip`-এর উপর apply করার জন্য। `Login(20261207-180211).zip`-এর সম্পূর্ণ Milestone/Meeting UI ফিরিয়ে আনা হয়েছে, তবে প্রথম ZIP-এর per-member milestone backend বজায় রাখা হয়েছে।

## পরিবর্তিত ফাইল

- `milestones_meetings.go`
- `milestones_meetings_test.go`
- `web/assets/teacher-milestones-meetings.js`
- `web/assets/student-workspace-visuals.js`
- `web/teacher-dashboard.html`
- `web/student-dashboard.html`

## Workflow

1. Teacher Dashboard → Milestones → Add milestone দিয়ে একটি project milestone তৈরি করবে।
2. Milestone একই project-এর সব confirmed student teammate-এর dashboard-এ দেখা যাবে।
3. প্রত্যেক student একই milestone-এ নিজের progress আলাদাভাবে update করতে পারবে।
4. Student milestone card থেকে file সরাসরি upload করে note/evidence সহ Submit for review করতে পারবে। File project-এর shared Files area-তেও save হবে।
5. Team members shared milestone submission history দেখতে পারবে; প্রত্যেকের review/progress status আলাদা থাকবে।
6. Teacher dashboard-এ প্রত্যেক student-এর submission আলাদাভাবে দেখাবে এবং নির্দিষ্ট submission Approve বা Request revision করা যাবে।
7. Submit এবং teacher review—দুই ক্ষেত্রেই project notification তৈরি হবে।

## Apply

1. Server বন্ধ করো (`Ctrl+C`)।
2. ZIP extract করো।
3. ZIP-এর `Login/` folder-এর ভিতরের file-গুলো তোমার project-এর একই relative path-এ copy করে replace করো।
4. Server চালাও: `go run .`
5. Browser-এ hard refresh করো: `Ctrl + Shift + R`।

Student milestone direct upload-এর সীমা backend-এর existing policy অনুযায়ী সর্বোচ্চ 8 MB এবং অনুমোদিত file extension-এ সীমাবদ্ধ।
