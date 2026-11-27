# ResearchBridge Communication — Implementation Notes

এই ZIP-এ project-based Slack-like communication feature যোগ করা হয়েছে। এটি existing ResearchBridge authentication, projects, `team_members` এবং supervisor assignment workflow reuse করে।

## Implemented features

- Project create হলে `#general`, `#research-progress`, `#literature-review` channel automatically তৈরি হয়।
- Existing accepted team members channel access পায়; invitation pending থাকলে পায় না।
- বর্তমানে assigned teacher project channels দেখতে ও message দিতে পারেন—project submitted হলে অথবা supervision request pending/accepted থাকলে। Declined assignment-এর access revoke হয়।
- Student-দের জন্য একই project-এর accepted student team members-এর মধ্যে private DM তৈরি করা যায়।
- REST API দিয়ে message send/history, edit, soft-delete, replies, reactions, read status ও in-app notifications।
- WebSocket দিয়ে real-time message broadcast; authenticated session, exact Origin validation, channel join authorization এবং session re-check আছে।
- PDF, Office document, text file এবং image attachment সর্বোচ্চ 10 MB পর্যন্ত upload/download করা যায়। File bytes application database-এ রাখা হয়।
- Team member remove হলে সব project channel ও DM membership revoke হয়; active WebSocket channel subscription-ও revoke হয়। Historical messages hard-delete করা হয় না।
- Existing project-এর channel প্রথমবার Communication খুললে lazily provision/synchronize হয়।

## Database

Application startup-এ `migrateChat` নতুন tables/indexes তৈরি করে। SQLite এবং PostgreSQL-এর জন্য dialect-specific identity/blob type ব্যবহার করা হয়েছে। Existing `users`, `projects`, `team_members` table বদলানো হয়নি।

New tables:

- `chat_channels`
- `chat_channel_members`
- `chat_messages`
- `chat_reactions`
- `chat_attachments`
- `chat_message_reads`
- `chat_notifications`

## Routes

- `GET /communication` — communication UI
- `GET /api/chat/channels` — current user's channels
- `GET /api/chat/channels/{id}/messages` — paginated message history
- `POST /api/chat/channels/{id}/messages` — send message
- `POST /api/chat/dm` — open/create team DM
- `GET /api/chat/projects/{id}/members` — eligible student team members
- `PUT|DELETE /api/chat/messages/{id}` — edit/soft-delete own message
- `GET|POST /api/chat/messages/{id}/replies` — thread replies
- `POST|DELETE /api/chat/messages/{id}/reactions` — reactions
- `POST /api/chat/channels/{id}/read` — mark channel read
- `GET|POST /api/chat/notifications` — list/mark notifications
- `POST /api/chat/attachments` — upload attachment (multipart)
- `GET /api/chat/attachments/{id}` — authorized attachment download
- `GET /api/chat/ws` — WebSocket endpoint

All chat API requests require the existing `rb_session` authentication. POST JSON requests use the existing `Origin` and `X-Requested-With: ResearchBridge` protection. The WebSocket handshake checks the session and exact configured application Origin.

## Local run

1. Extract the ZIP.
2. Keep the existing `.env` configuration; do not overwrite it with `.env.example`.
3. Run `go run .` from the `Login` directory.
4. Sign in and open `/communication`, or use the Communication link in either dashboard.
5. Create a project or join an existing team. Existing projects are provisioned when a member opens Communication.

The new chat schema is applied automatically at application startup. Back up `researchbridge.db` or your Supabase PostgreSQL project before first launch.

## Important implementation notes

- Chat file bytes are stored in the database in this first implementation. For larger deployments, move them to private object storage and keep only metadata in `chat_attachments`.
- The initial frontend provides channel switching, DM creation, message actions, reactions, thread replies, notifications and attachments. Message search, typing indicators, presence indicators, announcement-specific permissions and multi-instance WebSocket fan-out are not included yet.
- The WebSocket hub is in-memory and designed for one Go server instance. Multiple instances require shared pub/sub (for example Redis) and coordinated connection revocation.
- Team and supervisor authorization is checked against current `projects` and `team_members` records as well as active chat membership. The chat membership table is not the sole source of authorization.
- Removed members retain historical message records, but cannot retrieve them after removal. This follows the selected access-revocation policy.

## Verification

The SQLite DDL and representative channel/message/DM/notification/retention SQL were smoke-checked using Python's SQLite engine. `node --check web/assets/chat.js` and `gofmt` completed successfully.

A full `go test ./...` run could not be completed in the build environment because the existing Go module dependencies (`pgx`, `x/crypto`, `modernc.org/sqlite`) were not cached and outbound access to `proxy.golang.org` was unavailable. Run `go test ./...` locally after dependencies are available.
