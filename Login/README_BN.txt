ResearchBridge Teacher Dashboard UI + View Logs Patch

এই ZIP-এ শুধু পরিবর্তিত/নতুন ফাইল আছে। ZIP root থেকে project-এর মূল folder-এ extract করুন (যেখানে go.mod আছে), এবং একই relative path-এ replace/merge করতে দিন।

এই patch-এর কাজ:
1) Research Tool Reviews-এর floating review panel এখন শুধু #research-tool-reviews route-এ খোলে; অন্য sidebar section-এ click বা route change হলে বন্ধ হয়।
2) Teacher Dashboard থেকে Paper Review, Final Submission Review, Evaluation, Final Corrections Review menu সরানো হয়েছে; এই চারটি পুরোনো #tools route সরাসরি খুললেও Teacher-এর কাছে redirect হবে।
3) Teacher-এর Additional Research Tools-এ View Logs যুক্ত হয়েছে। এটি assigned/delegated project-এর Student-authored workspace, experiment, feedback, research-tool (Dataset Registry ও Budget Tracker-সহ), ethics, change-history ও file-upload entries দেখায়।
4) API route: GET /api/teacher/student-logs (teacher role only; assigned/delegated project scope enforced server-side).
5) notification_compat.go রাখা হয়েছে যাতে আগের notification patch-এর legacy helper call থাকলে compile failure না হয়।

ইনস্টল:
- আগে project backup নিন।
- ZIP-টি go.mod-সহ মূল project folder-এ extract করে existing file replace করুন।
- Server restart করুন: go run .
- Browser-এ Ctrl+F5 দিন।
- Teacher Dashboard > Additional research tools > View Logs খুলুন।

নোট:
- View Logs হলো project-এর saved student research activity; এটি login history বা browser history নয়।
- JavaScript syntax checks, gofmt parsing/formatting, ZIP integrity এবং 7টি SQL query-র SQLite schema validation করা হয়েছে।
- Go dependency download করার জন্য network unavailable থাকায় go test ./... সম্পন্ন করা যায়নি। Live database/notification end-to-end পরীক্ষা আপনার machine-এ করতে হবে।
