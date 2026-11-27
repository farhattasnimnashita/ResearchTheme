# ResearchBridge Communication Integration — বাংলা নির্দেশিকা

এই patch-টি `Login(2).zip`-এ পাওয়া Communication/Chat feature-এর connection ঠিক করে।

## Patch-এ কী ঠিক করা হয়েছে

1. `main.go`-এর `App` struct-এ `chatHubOnce sync.Once` এবং `chatHub *ChatHub` যোগ করা হয়েছে। এতে `chat.go`-এর undefined-field compile error দূর হবে।
2. SQLite startup migration-এ `migrateChat(...)` যোগ হয়েছে।
3. Supabase PostgreSQL startup migration-এও `migrateChat(...)` যোগ হয়েছে।
4. `main.go`-তে Chat API routes নিবন্ধন করা হয়েছে: channels, messages, DM, project members, notifications, replies, reactions, read receipts, attachments এবং WebSocket।
5. `/communication` page route যোগ হয়েছে এবং login/session guard-এর অধীনে রাখা হয়েছে।
6. Student ও Teacher dashboard sidebar-এ Communication link যোগ হয়েছে।
7. Multipart upload security middleware-এ `/api/chat/attachments` অনুমোদন করা হয়েছে; JSON API-এর origin/header protection অপরিবর্তিত।
8. Supervisor message moderation-এর delete query ঠিক করা হয়েছে—authorization check-এর পর assigned supervisor-ও অন্যের message soft-delete করতে পারবে।

## কোন ফাইল কোথায় বসবে

Patch ZIP-এর ফাইলগুলো project root-এর একই relative path-এ copy করে existing file replace করবে:

- `main.go` → project root-এর `main.go`
- `postgres.go` → project root-এর `postgres.go`
- `chat.go` → project root-এর `chat.go`
- `web/student-dashboard.html` → `web/student-dashboard.html`
- `web/teacher-dashboard.html` → `web/teacher-dashboard.html`

এই patch-এ `.env`, database file, backup folder বা user data নেই। তোমার existing `.env` এবং `researchbridge.db` replace করবে না।

## কী কী connect হবে

### Frontend
- Student Dashboard → Communication link → `/communication`
- Teacher Dashboard → Communication link → `/communication`
- `/communication` → `web/chat.html`
- `web/chat.html` → `/assets/chat.css` এবং `/assets/chat.js`
- `chat.js` → `/api/chat/...` endpoints এবং `/api/chat/ws` WebSocket

### Backend
- `main.go` → `a.routes()`-এ Chat endpoints register
- `main.go` → `App` struct-এ ChatHub state
- `chat.go` → channel/message/DM/notification/attachment logic
- `projects.go`, `proposal.go`, `workspace.go` → project/team membership change হলে chat membership sync
- `main.go` SQLite startup ও `postgres.go` PostgreSQL startup → `migrateChat(...)`

### Database
Chat tables automatically create হবে startup-এ:
- `chat_channels`
- `chat_channel_members`
- `chat_messages`
- `chat_reactions`
- `chat_attachments`
- `chat_message_reads`
- `chat_notifications`

SQLite mode-এ এগুলো local database-এ তৈরি হবে। Supabase PostgreSQL mode-এ এগুলো `researchbridge` schema-তে তৈরি হবে; `public` schema-তে নয়। আলাদা করে Supabase SQL Editor-এ table বানানোর দরকার নেই।

## চালানোর ধাপ (PowerShell)

Project root-এ যাও:
```powershell
cd D:\project-250\ResearchTheme-GitHub\Login
```

প্রথমে patch-এর পাঁচটি file সঠিক জায়গায় replace হয়েছে কি না নিশ্চিত করো। তারপর:
```powershell
gofmt -w main.go postgres.go chat.go
go mod download
go test ./...
go run .
```

`go test ./...` সফল হলে server চালু করো। Browser-এ তোমার `.env`-এর `APP_URL` অনুযায়ী site খোলো এবং login করো। Dashboard থেকে Communication চাপো। সরাসরি `/communication`-ও খোলা যাবে।

## Supabase connection

- `.env`-এ `DATABASE_URL`-এ Supabase PostgreSQL **Session pooler connection URI** ব্যবহার করবে।
- `DATABASE_URL`-এ database password থাকলে `.env`-এ রাখবে; GitHub-এ commit করবে না।
- `SUPABASE_URL` বা publishable key-কে `DATABASE_URL` হিসেবে বসাবে না।
- App restart করলে startup migration নিজে Chat tables তৈরি করবে।
- Local SQLite ব্যবহার করলে `DATABASE_URL` ফাঁকা থাকবে।

## যাচাই

- Project তৈরি হলে তিনটি project channel তৈরি হওয়ার কথা।
- Accepted team member যোগ হলে সে channel access পাবে।
- Team member remove করলে তার future chat access বন্ধ হবে।
- Assigned supervisor ও project members তাদের অনুমোদিত channel দেখতে পারবে।
- Attachment সর্বোচ্চ 10 MB; upload এবং download দুটোই login ও project-membership check-এর অধীনে।

## গুরুত্বপূর্ণ নিরাপত্তা

ZIP-এ `.env` থাকলে সেটি কাউকে পাঠাবে না এবং GitHub-এ commit করবে না। আগে কখনও public repository-তে secret push হয়ে থাকলে সংশ্লিষ্ট credentials rotate করবে। এই patch ZIP-এ `.env` রাখা হয়নি।

## Verification status

এই পরিবেশে JavaScript syntax checks এবং `gofmt` সফল হয়েছে। `go test ./...` চালানোর সময় Go module proxy-তে network/DNS access না থাকায় dependencies download হয়নি; তাই full Go test pass হয়েছে বলে দাবি করা হচ্ছে না। তোমার Windows machine-এ `go mod download` ও `go test ./...` চালিয়ে ফলাফল যাচাই করতে হবে।
