# ResearchBridge Chat UI + Integration Fix (Bangla)

এই patch-টি Login(2).zip-এর project structure ধরে তৈরি। এতে chat interface-কে Messenger-style করা হয়েছে:

- নিজের message ডান পাশে, অন্যদের message বাম পাশে।
- Reply button চাপলে উপরে quoted preview আসে; message composer-এ স্বাভাবিকভাবে লিখে Send করা যায়।
- Reply-গুলো parent message-এর নিচে thread হিসেবে দেখা যায়।
- React button থেকে inline emoji picker খোলে; prompt/alert লাগে না।
- Chat backend routes, `/communication` page route, ChatHub fields এবং startup migration যুক্ত করা হয়েছে।
- Student dashboard-এ Communication link যুক্ত করা হয়েছে।

## Apply

1. Project folder-এর backup রাখুন।
2. ZIP extract করুন।
3. ZIP-এর `Login/` folder-এর ভিতরের ফাইলগুলো আপনার project-এর একই path-এ copy/replace করুন।
4. `.env` বা database file replace করবেন না; এই patch-এ সেগুলো নেই।
5. PowerShell-এ project folder থেকে চালান:

```powershell
gofmt -w main.go chat.go
go test ./...
go run .
```

6. Browser-এ `/communication` খুলুন। পুরোনো JS/CSS cache থাকলে Ctrl+F5 দিন।

## Notes

- Chat tables startup-এ `migrateChat` দিয়ে তৈরি হবে।
- `go test ./...` চালাতে Go dependencies download করার জন্য internet প্রয়োজন হতে পারে। এই build environment-এ proxy DNS/network timeout হওয়ায় full Go tests verify করা যায়নি।
- JavaScript syntax check (`node --check`) pass করেছে এবং Go source `gofmt` করা হয়েছে।
