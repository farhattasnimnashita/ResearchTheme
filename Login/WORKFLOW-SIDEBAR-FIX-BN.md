# Teacher Workflow Sidebar Fix

## কী পরিবর্তন হয়েছে
- Workspace-এর horizontal module tabs সরানো হয়েছে।
- Team Workflow ও Reviews & Permissions-এর feature links sidebar থেকেই ব্যবহার হবে।
- Sidebar minimize/expand button যোগ হয়েছে।
- Minimize preference একই browser-এ মনে রাখা হবে।

## Install
ZIP extract করে একই relative path-এ এই ৩টি ফাইল replace করুন:
- `web/teacher-dashboard.html`
- `web/assets/teacher-dashboard.js`
- `web/assets/teacher-layout.css`

`.env` বা database file পরিবর্তন করবেন না। তারপর browser-এ Ctrl+F5 দিন।
