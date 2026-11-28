# Architecture note

## Stack
- **Next.js (App Router)** for UI and server logic in one deployable app. Writes go through server actions, so validation runs on the server.
- **Supabase** for Postgres and auth. Free tier, nothing for reviewers to pay for.
- **Tiptap** (ProseMirror) for the editor. It gives reliable rich-text behaviour and a strict schema.

## Data model
- `profiles` (id, email, display_name): one per auth user, created by a trigger. Lets the owner find someone by email.
- `documents` (id, owner_id, title, content, timestamps): `content` is HTML produced by Tiptap.
- `document_shares` (document_id, user_id): a share grants access.

## Access control
Rules live in the database (row level security), so a bug in the UI cannot leak documents:
- Read and edit: the owner, or anyone with a share row.
- Delete, share and unshare: the owner only.
- A trigger blocks changing `owner_id`.

Server actions also check ownership before sharing, which gives friendlier error messages.

## Decisions and tradeoffs
- **HTML as storage format.** Tiptap reads and writes HTML, and imported files convert to HTML naturally. Tiptap's schema drops anything it doesn't support (such as scripts) when a document loads. Tiptap JSON would be stricter, but HTML kept the import path simple.
- **Autosave with debounce** (800 ms) rather than a Save button. Failed saves are kept and retried, and the page warns before you leave with unsaved changes.
- **Last write wins.** Two people editing the same document at the same moment can overwrite each other. Real-time collaboration (for example Yjs) was the biggest deliberate cut.
- **One permission level for shared users (editor).** Viewer and editor roles would be the next step.
- **Import creates a new document** instead of merging into an existing one. It is the simplest useful behaviour.
- **Instant sign-up with email and password.** Accounts are created already confirmed on the server, so reviewers can make two accounts and test sharing in seconds without email round trips.

## What I'd build next with another 2-4 hours
1. Viewer/editor roles on shares.
2. Real-time presence and conflict-free editing with Yjs and Supabase Realtime.
3. Export to Markdown and PDF.
4. Integration tests for the RLS policies against a local Supabase instance.
