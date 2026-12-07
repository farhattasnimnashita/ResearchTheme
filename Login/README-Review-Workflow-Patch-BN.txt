ResearchBridge — Ethics & Experiment Review Workflow Patch

এই ZIP-এ পুরো project নেই; শুধু পরিবর্তিত/new ফাইল আছে।

Install:
1. ResearchBridge server বন্ধ করো।
2. তোমার project-এর backup রাখো।
3. এই ZIP সরাসরি সেই project folder-এ extract করো, যেখানে go.mod আছে।
   ZIP-এর folder paths আগের project-এর সঙ্গে মিল রেখে রাখা হয়েছে।
4. Go server আবার চালাও (যেমন: go run .)।
5. Browser-এ Student ও Teacher Dashboard খুলে Ctrl+F5 দাও।

Workflow:
- Student Dashboard > Research Ethics & Approval: ethics record save করে Request Supervisor Review চাপবে।
- Assigned Teacher-এর notification bar-এ request আসবে; View update Ethics & Approval review section খুলবে।
- Teacher review/feedback দিলে Student notification এবং Ethics record details-এ feedback দেখা যাবে।
- Student Dashboard > Experiment Reproducibility: experiment record save করে Submit for Review চাপবে।
- Assigned Teacher-এর notification bar-এ experiment name-সহ request আসবে; View update সংশ্লিষ্ট project-এর Experiment Review খুলবে।
- Teacher Reviewed বা Changes Requested এবং comment জমা দিলে Student notification ও experiment card-এর Supervisor feedback history-তে দেখা যাবে।
- Changes Requested হলে Student record update করে আবার Submit for Review করতে পারবে।

Database migration:
App startup-এ experiment review status/request/review timestamp columns স্বয়ংক্রিয়ভাবে add হবে; manual SQL migration দরকার নেই।

Important:
Supervisor review মানে official Institutional Ethics Committee approval নয়। Committee approval status আলাদা থাকবে।

Checks:
- Modified JavaScript files-এর node --check সফল।
- Modified Go files gofmt/parser check-এ সফল।
- `go test ./...` চালানো যায়নি, কারণ এই environment-এ প্রয়োজনীয় Go modules download/cache করা সম্ভব হয়নি। তাই production/live database-এ end-to-end test এখনও বাকি।
