# Supervisor Research Tool Review — Update

এই আপডেটে Student ও assigned Teacher-এর মধ্যে নিচের Research Tool-গুলোর review workflow যুক্ত করা হয়েছে:

- Research Ethics & Approval: আলাদা supervisor approval/review এবং official ethics committee decision। Supervisor `Approved`, `Reviewed` অথবা `Changes requested` দিতে পারবেন।
- Experiment Reproducibility: Teacher experiment run-এর তথ্য দেখে review/comment দিতে পারবেন।
- Feedback Resolution Tracker: Teacher feedback-resolution entry দেখে review/comment দিতে পারবেন।
- Risk Register & Decision Log: Teacher risk/decision entry দেখে suggestion/comment দিতে পারবেন।
- Dataset Registry: Teacher `Approved`, `Changes Requested`, `Reviewed`, `Rejected` বা `Comment` status দিয়ে feedback দিতে পারবেন।
- Research Budget Tracker: Teacher budget request দেখে approve/reject/change request এবং comment দিতে পারবেন। Approve/Reject হলে budget-এর approval status-ও update হবে।

## Workflow

1. Student নিজের project-এর tool-এ record submit/save করবে।
2. Assigned Teacher dashboard-এর `Research Tool Reviews` panel থেকে submission দেখবেন।
3. Teacher status ও comment submit করবেন।
4. Student-এর কাছে workspace notification যাবে। Team member-দেরও notification দেওয়া হবে।
5. Student সংশ্লিষ্ট tool-এর record card-এর `Supervisor feedback` অংশে review history দেখতে পারবে।
6. `Changes Requested` হলে Student record edit করে আবার submit করতে পারবে।

## Access control

- Review POST endpoint শুধু teacher role গ্রহণ করে এবং project-এর `teacher_id` অবশ্যই logged-in Teacher-এর ID হতে হবে।
- Review করা record-টি একই project ও নির্দিষ্ট feature-এর হতে হবে।
- Student review history শুধু project access থাকলে দেখতে পারবে।
- Review history `supervisor_tool_reviews` টেবিলে রাখা হয়; আগের comment মুছে যায় না।
- Research Ethics-এর supervisor approval official Ethics Committee approval নয়। Official committee status আলাদা থাকবে।

## Database

Startup migration স্বয়ংক্রিয়ভাবে `supervisor_tool_reviews` টেবিল তৈরি করবে—SQLite ও PostgreSQL উভয়ের জন্য। আলাদা SQL migration চালানোর প্রয়োজন নেই।

## Teacher UI

Teacher Dashboard-এ নিচের ডান পাশে `Research Tool Reviews` button থাকবে। সেখান থেকে assigned project-এর submission queue খুলবে।

## Verification note

JavaScript syntax check করা হয়েছে। Go test চালানোর চেষ্টা করা হয়েছিল, কিন্তু execution environment-এ Go module proxy/network access না থাকায় প্রয়োজনীয় dependency download হয়নি; তাই Go test suite এখানে সম্পূর্ণ চালানো যায়নি। নিজের environment-এ `go test ./...` চালিয়ে যাচাই করতে হবে।
