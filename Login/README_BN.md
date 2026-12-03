# ResearchBridge — Research Portal & Notification Fix

এই patch টি `Login(5).zip`-এর উপর ভিত্তি করে তৈরি। এটি পুরো project replace করার জন্য নয়।

## কী ঠিক করা হয়েছে

1. Teacher Dashboard-এর Advanced Research Portal dynamically render হওয়ার পরে JavaScript initialize হচ্ছিল না। এখন `researchbridge:mount-advanced-research` event এ portal initialize হবে।
2. OpenAlex API এখন API key ছাড়া কাজ করে না। Backend-এ key না থাকলে পরিষ্কার error দেখাবে; `.env.example` এবং `.env.supabase.example`-এ `OPENALEX_API_KEY` যোগ করা হয়েছে।
3. Research search API প্রতিটি source-এর failure reason ফেরত দেয়, এবং portal-এ সেই কারণ দেখায়।
4. `EMAIL_MODE=supabase` থাকলেও optional Gmail SMTP credentials থাকলে ResearchBridge-এর supervision notification email পাঠানো যাবে। Supabase Auth নিজে arbitrary app notification email পাঠায় না।
5. Teacher-এর live reminder banner এখন `supervision_status=pending` request-ও ধরবে।
6. পুরোনো notification test-এ `last_notified_at` field ব্যবহার হচ্ছিল; বর্তমান schema-এর `last_sent_at` অনুযায়ী test আপডেট করা হয়েছে।

## Apply করার নিয়ম

1. Project folder-এর একটি backup রাখুন।
2. ZIP-এর ভেতরের ফাইলগুলো একই relative path-এ project-এর মধ্যে copy করুন এবং overwrite করুন।
3. আপনার আসল `.env` ফাইল overwrite করবেন না।
4. OpenAlex-এর free API key নিন: https://openalex.org/settings/api
5. আপনার existing `.env`-এ এই লাইন যোগ করুন:

   `OPENALEX_API_KEY=আপনার_API_KEY`

6. আপনার `.env`-এ `EMAIL_MODE=supabase` এবং Gmail SMTP credentials আগে থেকেই থাকলে আর mode বদলাতে হবে না। এই patch সেগুলো notification email-এর জন্য ব্যবহার করবে।
7. PowerShell-এ project folder থেকে চালান:

   `gofmt -w main.go advanced_research.go email.go teacher_research_notifications_test.go`

   `go test ./...`

   `go run .`

8. Browser-এ dashboard hard refresh করুন: `Ctrl + Shift + R`।

## গুরুত্বপূর্ণ সীমাবদ্ধতা

এই পরিবেশে Go module download-এর জন্য internet/DNS পাওয়া যায়নি, তাই `go test ./...` সম্পূর্ণ চালিয়ে verify করা সম্ভব হয়নি। JavaScript syntax check (`node --check`) এবং Go formatting (`gofmt`) সফল হয়েছে। Live provider requests ও Gmail delivery আপনার machine-এ যাচাই করতে হবে।

Google Scholar এবং IEEE Xplore-এর official pages external links হিসেবেই থাকবে; এগুলো API search results হিসেবে scrape করা হয় না.
