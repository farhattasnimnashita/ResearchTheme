# ResearchBridge — Teacher Notification ও Multi-Project Patch

এই ZIP-এ পুরো project নেই; শুধু পরিবর্তিত/নতুন ফাইল আছে। ZIP-টি `go.mod` থাকা project root-এ extract করবে এবং একই relative path-এর ফাইল replace করবে।

## পরিবর্তন

- Teacher Dashboard-এর Pending work & notifications পেজে এখন শুধু notification inbox থাকবে। Proposal, Work awaiting attention এবং Upcoming meetings-এর summary panel সরানো হয়েছে।
- Notification-এ click করলে notification-এর ধরন অনুযায়ী সংশ্লিষ্ট proposal, project workspace, meeting, milestone, feedback বা research-tool review page খুলবে। একই page আগে থেকেই খোলা থাকলেও notification read হবে এবং review panel পুনরায় খুলবে।
- Teacher Dashboard-এর Files & Feedback shortcut/link সরানো হয়েছে। Student-এর file workspace অক্ষত আছে; Teacher-এর জন্য আলাদা Feedback tool রাখা হয়েছে।
- Teacher Overview-তে প্রথম তিনটি নয়, assigned সব accepted/approved project দেখানো হবে।
- একজন Teacher একাধিক project supervise করতে পারবেন এবং একজন Student একাধিক project-এর team member হতে পারবেন। Existing `projects.teacher_id` ও project-scoped `team_members(project_id,user_id)` schema-তে এই সম্পর্ক সম্ভব; migration প্রয়োজন নেই।
- Capacity check একই Teacher-এর একাধিক project-এ থাকা একই Student-কে বারবার গণনা করবে না।
- Multi-project membership এবং notification route-এর regression test যোগ করা হয়েছে।

## Install

1. Server বন্ধ করে project-এর backup রাখবে।
2. ZIP-টি project root-এ extract করে একই path অনুযায়ী ফাইল replace করবে।
3. `gofmt -w workspace.go supervision_capacity.go project_multi_membership_test.go teacher_notification_routes_test.go` চালাবে।
4. `go test ./...` চালাবে।
5. GitHub-এ changed files commit/push করলে Render deploy হবে। HTML-এর script version-ও update করা হয়েছে, তাই browser-এ hard refresh করবে।

Database migration প্রয়োজন নেই। Go dependency download বন্ধ থাকলে full test চালানো সম্ভব হবে না—সেক্ষেত্রে Render build logs পরীক্ষা করবে।
