# ResearchBridge — Teacher Approval Workflow Update

এই আপডেটে তিনটি required approval workflow যুক্ত/সম্পূর্ণ করা হয়েছে:

1. **Research Ethics & Approval** — Student ethics record save করে `Request supervisor review` পাঠাবে। Assigned teacher `Approved`, `Reviewed` বা `Changes requested` দিতে পারবেন। Teacher-এর approval official ethics committee approval নয়; committee-এর official decision আলাদাভাবে নথিভুক্ত করতে হবে।
2. **Dataset Registry** — Student dataset register করলে server নিজে `Pending` status সেট করে এবং assigned teacher-কে notification পাঠায়। Teacher `Approved`, `Rejected` বা `Changes Requested` দিতে পারবেন। Student নিজে approval status সেট করতে পারবে না। Approved dataset record আর edit করা যাবে না; নতুন version-এর জন্য নতুন record তৈরি করতে হবে।
3. **Research Budget Tracker** — Student budget request save করলে `Pending` status হয় এবং assigned teacher notification পান। Teacher review queue থেকে `Approved`, `Rejected` বা `Changes Requested` সিদ্ধান্ত ও comment দিতে পারবেন। Student নিজে approval দিতে পারবে না।

Teacher-এর সিদ্ধান্ত student/team notification-এ যায় এবং supervisor review history-তে সংরক্ষিত হয়।

## Run

Project root-এ আগের মতোই `go run .` চালাও। Database migration startup-এ আগের মতোই চলবে; নতুন approval status dataset record-এর JSON fields-এ সংরক্ষিত হয়, তাই আলাদা SQL migration লাগবে না।

## Validation note

এই build environment-এ Go dependencies internet থেকে download করা যায়নি, তাই `go test ./...` সম্পন্ন করা সম্ভব হয়নি। Go files `gofmt` করা হয়েছে এবং পরিবর্তিত JavaScript files `node --check` দিয়ে syntax-check করা হয়েছে। বাস্তব database-এ run করে workflow acceptance test করা প্রয়োজন।
