# Communication / Slack Fixes (Bangla)

## Message delete
- নিজের message author delete করতে পারবে।
- Assigned supervisor নিজের supervised project channel-এর message moderate/delete করতে পারবে।
- Delete operation soft-delete: conversation-এ message-এর জায়গায় `This message was deleted.` দেখাবে; এতে replies/notification/read-history-এর foreign-key সম্পর্ক ভাঙে না।
- DELETE request-সহ সব non-GET request-এ `X-Requested-With: ResearchBridge` header পাঠানো হয়।

## Attachment display
- Attachment এখন বড় card-এ file type, filename, size এবং Download link-সহ দেখা যায়।
- Image attachment chat-এর মধ্যে preview হয়।
- PDF attachment inline preview দেখায়; চাইলে আলাদা করে Download করা যায়।
- DOCX/XLSX/PPTX/TXT-এর মতো file card-এ filename/type/size দেখা যায় এবং Download করা যায়।
- Inline preview শুধু image ও PDF-এর জন্য; অন্য file download হিসেবেই থাকবে।

## Limits
- সর্বোচ্চ upload size আগের মতো 10 MB।
- Attachment project chat access check-এর অধীন।
- Removed team member আগের মতোই chat/file access পাবে না।
