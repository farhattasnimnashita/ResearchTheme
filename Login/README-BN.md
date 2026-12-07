# ResearchBridge — Current Project Surgical Fix

এই patch-টি `Login(4).zip`-এর বর্তমান project structure-এর ওপর তৈরি। এটি সম্পূর্ণ project replacement নয়। শুধু নিচের ফাইলগুলো update/add করে:

- `web/teacher-dashboard.html` — Teacher Advanced Research Portal-এর সম্পূর্ণ markup template যোগ করা এবং `advanced-research.js` load করা। আগের ফাইলটিতে শুধু search form-এর অংশ ছিল; result list, saved papers, pagination এবং export controls অনুপস্থিত ছিল।
- `web/assets/advanced-research.js` — Author ও DOI filter এবং IEEE reference export চালু করা।
- `proposal.go` — Student supervisor request পাঠালে reminder workflow শুরু করা; teacher response এলে reminder বন্ধ করা।
- `workspace.go` — SQLite-এর জন্য reminder table migration যোগ করা।
- `postgres_schema.sql` — Supabase/PostgreSQL-এর জন্য একই reminder table যোগ করা।
- `main.go` — App চালু হলে reminder worker start করা।
- `supervision_reminders.go` — নতুন additive file; dashboard + email notification এবং ২৪ ঘণ্টা অন্তর pending request reminder পরিচালনা করে।

## বসানোর নিয়ম

1. বর্তমান `Login` folder-এর backup রাখুন।
2. ZIP extract করে এর ভেতরের ফাইলগুলো আপনার বিদ্যমান `Login` project folder-এর একই path-এ merge/replace করুন।
3. `.env`, database file, `go.mod`, `go.sum` বা অন্য কোনো file replace করবেন না।
4. PowerShell-এ project folder থেকে চালান:

```powershell
gofmt -w main.go proposal.go workspace.go supervision_reminders.go
node --check .\web\assets\advanced-research.js
go test ./...
go run .
```

## Email configuration

- `EMAIL_MODE=smtp` হলে বিদ্যমান `SMTP_USER`, `SMTP_PASS` (Gmail App Password) এবং `EMAIL_FROM` ব্যবহার হবে।
- `EMAIL_MODE=resend` হলে `RESEND_API_KEY` এবং `EMAIL_FROM` লাগবে।
- `EMAIL_MODE=supabase` হলে Supabase Auth-এর পাশাপাশি custom reminder email পাঠাতে `RESEND_API_KEY` ও `EMAIL_FROM` configure করতে হবে। Supabase Auth email setting একা এই custom reminder পাঠায় না।
- `EMAIL_MODE=console` development-এ শুধু terminal-এ email content log করে; আসল email পাঠায় না।

## Reminder behavior

- Student supervisor request পাঠানোর সঙ্গে সঙ্গে teacher-এর dashboard notification তৈরি হয় এবং configured email provider-এ initial email পাঠানোর চেষ্টা হয়।
- Request `pending` থাকা পর্যন্ত সর্বোচ্চ প্রতি ২৪ ঘণ্টায় একটি dashboard reminder এবং email reminder পাঠানোর চেষ্টা হয়। Worker প্রতি ঘণ্টায় due reminder পরীক্ষা করে।
- Teacher Accept বা Decline করলে reminder resolved হিসেবে চিহ্নিত হয় এবং আর reminder যায় না।
- Server বন্ধ থাকলে reminder ওই সময় পাঠানো যাবে না; server আবার চালু হলে due reminder process হবে।

## Verification status

- JavaScript syntax check: passed.
- Teacher ও Student HTML parse: passed.
- Teacher template-এ `advanced-research.js`-এর প্রয়োজনীয় সব element ID আছে: passed.
- `gofmt`: passed.
- Full `go test ./...`: এই environment-এ Go module proxy DNS/network failure-এর কারণে সম্পন্ন হয়নি; local machine-এ চালিয়ে verify করুন।

## ResearchBridge AI Assistant (Gemini)

Student এবং Teacher dashboard-এ নিচের ডান পাশে **AI Assistant** button দেখা যাবে। এটি Go backend-এর `/api/ai/assistant` endpoint দিয়ে Gemini API-তে request পাঠায়; API key কখনো browser JavaScript-এ পাঠানো হয় না।

1. Google AI Studio থেকে Gemini API key তৈরি করুন: https://aistudio.google.com/ ।
2. Project root-এর `.env` ফাইলে নিচের মানগুলো যোগ করুন (নিজের key বসান):

```env
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

3. Server restart করুন। Dashboard-এ AI Assistant খুলে প্রশ্ন পাঠান।

**গুরুত্বপূর্ণ:** `.env` Git-এ commit করবেন না এবং API key কাউকে পাঠাবেন না। Free tier-এর quota/rate limit থাকে এবং Google-এর বর্তমান Free Tier terms অনুযায়ী submitted content product improvement-এ ব্যবহৃত হতে পারে। তাই confidential participant information, personal identifiers, passwords, unpublished sensitive data বা institutional confidential material AI chat-এ paste করবেন না। AI-এর উত্তর, references এবং ethics-related suggestions যাচাই করে নিন; AI কোনো institutional approval বা supervisor decision-এর বিকল্প নয়।

**Implementation notes:** Chat history browser tab-এ সাময়িকভাবে থাকে; database-এ save করা হয় না। Backend কেবল signed-in user-এর role এবং নির্বাচিত research topic model instruction-এ দেয়; dashboard-এর private project records নিজে থেকে Gemini-তে পাঠায় না। Model পরিবর্তন করতে `GEMINI_MODEL` environment variable ব্যবহার করুন।

**Verification:** `node --check web/assets/researchbridge-ai.js` এবং `gofmt` চালানো হয়েছে। এই build environment-এ Go module proxy-তে network/DNS access না থাকায় `go test ./...` dependency download করতে পারেনি; নিজের machine-এ dependencies available থাকা অবস্থায় `go test ./...` চালিয়ে নিন।
