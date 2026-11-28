# Architecture note

## Stack
- **Next.js (App Router)** for UI and server logic in one deployable app. Writes go through server actions, so validation runs on the server.
- **Supabase** for Postgres and auth. Free tier, nothing for reviewers to pay for.
- **Tiptap** (ProseMirror) for the editor. It gives reliable rich-text behaviour and a strict schema.

## Data model
- `profiles` (id, email, display_name): one per auth user, created by a trigger. Lets the owner find someone by email.
- `documents` (id, owner_id, title, content, timestamps): `content` is HTML produced by Tiptap.
- `document_shares` (document_id, user_id, role): a share grants `viewer` or `editor` access.
- `document_invites` (document_id, email, role, token): pending shares for people without an account. The token is the email link.
- `access_requests` (document_id, requester_id, message, status): requests for edit access, one pending per person per document.

## Access control
Rules live in the database (row level security), so a bug in the UI cannot leak documents:
- Read: the owner, or anyone with a share row. Edit: the owner, or a share with role `editor`.
- Invites and requests: only the owner sees and manages them; a requester sees their own request and cannot approve it.
- Accepting an invite runs on the server and only works if the signed-in email matches the invited email, so a forwarded link can't be used by someone else.
- Delete, share and unshare: the owner only.
- A trigger blocks changing `owner_id`.

Server actions also check ownership before sharing, which gives friendlier error messages.

## Decisions and tradeoffs
- **HTML as storage format.** Tiptap reads and writes HTML, and imported files convert to HTML naturally. Tiptap's schema drops anything it doesn't support (such as scripts) when a document loads. Tiptap JSON would be stricter, but HTML kept the import path simple.
- **Autosave with debounce** (800 ms) rather than a Save button. Failed saves are kept and retried, and the page warns before you leave with unsaved changes.
- **Last write wins.** Two people editing the same document at the same moment can overwrite each other. Real-time collaboration (for example Yjs) was the biggest deliberate cut.
- **Two roles (viewer, editor)** rather than finer permissions such as commenter.
- **Emails never block sharing.** If Gmail fails, the share or invite is still saved and the owner sees the link to send by hand.
- **Import creates a new document** instead of merging into an existing one. It is the simplest useful behaviour.
- **Instant sign-up with email and password.** Accounts are created already confirmed on the server, so reviewers can make two accounts and test sharing in seconds without email round trips.

## What I'd build next with another 2-4 hours
1. Invite expiry and resend.
2. Real-time presence and conflict-free editing with Yjs and Supabase Realtime.
3. Export to Markdown and PDF.
4. Integration tests for the RLS policies against a local Supabase instance.
