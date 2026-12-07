# Student Dashboard – Research Teams Layout Update

## কী পরিবর্তন করা হয়েছে

1. Welcome / Hero section-কে dashboard content-এর পুরো প্রস্থে দেখানো হয়েছে।
2. ডান পাশের hover/floating `Your Research Team` panel সরিয়ে Welcome section-এর ঠিক নিচে normal page flow-তে `Your Research Teams` section বসানো হয়েছে।
3. Project cards responsive grid-এ দেখায়: বড় desktop-এ সর্বোচ্চ ৩টি, tablet-এ ২টি এবং mobile-এ ১টি card প্রতি row-তে।
4. Existing `GET /api/projects` endpoint এবং existing Supabase relationships ব্যবহার করা হয়েছে; নতুন API বা database table যোগ করা হয়নি।
5. কেবল accepted supervision অথবা approved project দেখানো হয়। Explicitly declined supervision active team হিসেবে দেখানো হয় না। Pending request আগের Supervisor/request area-তেই থাকে।
6. Card deduplication project title দিয়ে নয়, `project.id` দিয়ে করা হয়। তাই একই নামের আলাদা project আলাদা card-ই থাকবে।
7. Existing student Light/Dark theme-এর জন্য section ও card styling যোগ করা হয়েছে।

## পরিবর্তিত ফাইল

- `web/student-dashboard.html`
- `web/assets/student-placement.js`
- `web/assets/student-research-teams-layout.css` (নতুন)

## Validation

- JavaScript syntax check: Passed
- Student placement runtime test: Passed (accepted/approved filtering, project ID deduplication, summary count)
- HTML structure assertions: Passed
- CSS parser check: Passed
- `go test ./...`: এই environment-এ চালানো যায়নি; Go module proxy-তে DNS/network connection refused হয়েছে। এই পরিবর্তনে Go backend বা database schema পরিবর্তন করা হয়নি।

## Database / deployment note

এই layout update-এর জন্য database migration প্রয়োজন নেই। Existing Supabase configuration এবং data অপরিবর্তিত রাখা হয়েছে। Project card-এর data existing `/api/projects` endpoint থেকে আসে।
