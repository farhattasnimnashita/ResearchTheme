# ResearchBridge UX & Workflow Update (2026-11-19)

## কী পরিবর্তন হয়েছে
- Student ও Teacher dashboard-এ Back button যোগ হয়েছে। একই সাইটের আগের নিরাপদ পেজে ফেরে; history না থাকলে dashboard-এর মূল পেজে ফেরে।
- Logout আলাদা action হিসেবে রাখা হয়েছে; Back চাপলে logout হয় না। Teacher sidebar-এর duplicate logout সরানো হয়েছে, header-এর logout রাখা হয়েছে।
- Student-এর membership API `Team joined` জানালে dashboard-এ সবুজ `✓ Done` status দেখা যায়। Team owner-এর directory view-তেও accepted member থাকলে একই status দেখা যায়। শুধু project তৈরি করলেই Done দেখায় না।
- Student notification panel ও Communication chat—দুই জায়গাতেই opt-in sound control যোগ হয়েছে। নতুন invitation, dashboard notification বা অন্য সদস্যের নতুন chat message এলে chime বাজে। Browser autoplay policy-র কারণে sound প্রথমবার Enable করতে হয়; preference local browser-এ রাখা হয়।
- Teacher sidebar-এ workflow-first navigation: Dashboard, Assigned Teams, Communication, Supervision Requests, Proposal Review, Milestones, Files & Feedback, Meetings। অতিরিক্ত team workflow ও review tools collapsed section-এ গুছানো হয়েছে। Duplicate/low-priority community links dashboard থেকে সরানো হয়েছে।

## গুরুত্বপূর্ণ সীমা
- Browser tab বন্ধ, muted, অথবা device/browser audio disabled থাকলে notification sound শোনা নাও যেতে পারে; visual notification কাজ করবে।
- Back button external site বা login page-এ ফেরত পাঠায় না। Safe same-origin history না থাকলে dashboard home-এ fallback করে।
- Tool implementations মুছে ফেলা হয়নি; navigation থেকে low-priority/rarely-used entries আড়াল করা হয়েছে যাতে direct workflow ভাঙে না।
