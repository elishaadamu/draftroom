# Draftroom

A lightweight collaborative document editor: create and edit rich-text documents, import files, and share documents with teammates.

**Live app:** _add your Vercel URL here_

## Accounts

There are no pre-made accounts. Create one on the sign-in page with a name, email and password (8+ characters); there's no email confirmation.

To test sharing: create two accounts (for example in a normal and a private browser window). As the first, create a document, click **Share** and pick the second person. Signed in as the second person, the document appears under **Shared with me**.

## Features

- Landing page for signed-out visitors; dashboard with search, filters, document previews and stats.
- Create, rename, edit and delete documents. Autosaves as you type, with word count, reading time and last-saved time.
- Formatting: bold, italic, underline, strikethrough, headings (H1 to H3), bulleted and numbered lists, quotes, divider lines, undo and redo, plus a keyboard-shortcuts panel.
- **File import:** `.txt`, `.md` and `.docx` files up to 2 MB become a new editable document. Markdown headings, emphasis and lists are kept as formatting.
- **Sharing:** every document has one owner. The owner shares with any email address as **Can view** or **Can edit**, can change a person's access later, and can remove it. The home page separates **My documents** from **Shared with me**.
- **Email invites:** sharing with someone who has no account emails them a link (Gmail SMTP). The link takes them to sign-up with the invite kept in the URL and their email locked; once they finish, the document opens with the access they were given.
- **View-only mode:** viewers see the document without the toolbar and can't change it (enforced in the database too).
- **Access requests:** a viewer, or someone who opens a document link without access, can ask for edit access with an optional message. The owner gets an email, sees the request in the Share dialog, and approves or declines; the requester is emailed the result.
- Access is enforced in the database with Supabase row level security, not only in the UI.

## Run locally

Requirements: Node 20 or newer, and a free Supabase project.

1. Create a project at https://supabase.com.
2. In the Supabase dashboard, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it.
3. Copy the environment file and fill in the values from **Project Settings > API**:
   ```bash
   cp .env.example .env.local
   ```
4. Install and start the app:
   ```bash
   npm install
   npm run dev
   ```
5. Open http://localhost:3000.

## Tests

```bash
npm test          # all tests
npm run typecheck
npm run lint
```

- `tests/importFile.test.ts`: file import and upload validation (unit tests, no setup needed).
- `tests/access.integration.test.ts`: sharing rules against the real Supabase database, including viewer vs editor, access requests and invites. Signs in as the demo accounts and checks that only the owner and shared users can see a document, only the owner can share or delete it, and nobody can take ownership. It creates three temporary users with the service role key and deletes them afterwards. Runs when `.env.local` is set up; skipped otherwise.

## Deploy (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` and `APP_URL` (your Vercel URL, used in email links) as environment variables. The service role key is used only on the server, to create confirmed accounts at sign-up. Never prefix it with `NEXT_PUBLIC_`.
3. Deploy.

## Project layout

```
supabase/schema.sql        tables, row level security policies, triggers
src/proxy.ts               refreshes the session, redirects signed-out users to /login
src/app/actions.ts         server actions: sign in/up, create, import, save, share, invite, requests
src/app/invite/[token]     invite link landing page
src/lib/email.ts           Gmail SMTP and email templates
src/lib/invites.ts         invite lookup and acceptance
src/app/page.tsx           landing page (signed out) or dashboard (signed in)
src/app/docs/[id]/page.tsx document page
src/components/Editor.tsx  Tiptap editor, toolbar, autosave
src/lib/importFile.ts      file to HTML conversion
tests/                     Vitest tests
```

See `ARCHITECTURE.md` and `AI_WORKFLOW.md` for design notes.
