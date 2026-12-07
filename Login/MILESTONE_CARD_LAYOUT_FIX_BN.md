# Student Dashboard — Milestone Card Layout Fix (বাংলা)

## কী সমস্যা ছিল
Student Dashboard-এর Milestone card CSS Grid-এ title/content, review badge এবং progress bar-কে একসাথে আলাদা grid column-এ বসানো ছিল। একই content column-এর মধ্যে Student Work, Teacher Review, progress control এবং Submit button-ও ছিল। ফলে ছোট width-এ একাধিক element জায়গা ভাগ করতে গিয়ে overlap করছিল।

## কী পরিবর্তন করা হয়েছে

1. `web/assets/student-workspace-visuals.js`
   - `renderMilestones()` function-এ milestone card-এর HTML পুনর্বিন্যাস করা হয়েছে।
   - Student Work এবং Teacher Review আলাদা status box-এ দেখায়।
   - Progress bar আলাদা row-তে দেখায়।
   - `Update progress` range এবং `Submit for review` button আলাদা action row-তে থাকে।
   - ছোট screen-এ button slider-এর নিচে full width-এ চলে যায়।
   - Submit form খোলা থাকলে Cancel button দিয়ে বন্ধ করা যায়।
   - Progress/submit-এর existing API calls বদলানো হয়নি।

2. `web/assets/student-milestone-layout.css`
   - Student milestone card-এর জন্য responsive layout, spacing, status boxes, progress controls এবং dark-mode colors যোগ করা হয়েছে।
   - CSS আলাদা file-এ রাখা হয়েছে, Teacher Dashboard-এর styles পরিবর্তন করা হয়নি।

3. `web/student-dashboard.html`
   - নতুন CSS file link করা হয়েছে।
   - সংশোধিত JS file-এর cache version update করা হয়েছে।

## Function কীভাবে কাজ করে

- **Update progress:** slider পরিবর্তনের পর `POST /api/milestones/{id}/update`-এ `progress` পাঠায়। Backend project membership/role যাচাই করে progress save করে এবং progress 0-এর বেশি হলে Student Work status `In progress` করে।
- **Submit for review:** button চাপলে submission form খোলে। Note/evidence দিয়ে `Send for review` চাপলে `POST /api/milestones/{id}/submit`-এ জমা হয়। Teacher Review status তখন pending review হয়।
- **Student Work:** `Not started`, `In progress` বা `Submitted` status দেখায়।
- **Teacher Review:** `Not submitted`, `Pending review`, `Revision requested` বা `Approved` status দেখায়।

## কোথায় কী পাওয়া যাবে

- Card rendering + click/progress/submit handlers: `web/assets/student-workspace-visuals.js`
- New responsive + dark mode styles: `web/assets/student-milestone-layout.css`
- CSS/JS links and cache version: `web/student-dashboard.html`
- Existing authorized backend handlers: `milestones_meetings.go` (`updateMilestone`, milestone submit handler)

## Validation

- `node --check web/assets/student-workspace-visuals.js`: Passed.
- Go tests: এই environment-এ `go test ./...` চালানোর সময় Go proxy-তে network/DNS connection পাওয়া যায়নি; তাই Go test result পাওয়া যায়নি। Dependencies download করা যায় এমন environment-এ `go test ./...` আবার চালাতে হবে।
