# Draftroom

A lightweight collaborative document editor: create and edit rich-text documents, import files, and share documents with teammates.

**Live app:** _add your Vercel URL here_

## Accounts

Anyone can create an account on the sign-in page (name, email, password of 8+ characters; no email confirmation). Or use the demo accounts:

| Email | Password |
|---|---|
| alice@draftroom.test | draftroom-demo |
| bob@draftroom.test | draftroom-demo |
| chen@draftroom.test | draftroom-demo |

To test sharing: sign in as Alice, create a document, click **Share**, add `bob@draftroom.test`. Sign out, sign in as Bob, and the document appears under **Shared with me**.

## Features

- Create, rename, edit and delete documents. Autosaves as you type.
- Formatting: bold, italic, underline, headings (H1 to H3), bulleted and numbered lists, undo and redo.
- **File import:** `.txt`, `.md` and `.docx` files up to 2 MB become a new editable document. Markdown headings, emphasis and lists are kept as formatting.
- **Sharing:** every document has one owner. The owner shares by email and can remove access. Shared users can read and edit, but cannot share or delete. The home page separates **My documents** from **Shared with me**.
- Access is enforced in the database with Supabase row level security, not only in the UI.

## Run locally

Requirements: Node 20 or newer, and a free Supabase project.

1. Create a project at https://supabase.com.
2. In the Supabase dashboard, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it.
3. Copy the environment file and fill in the values from **Project Settings > API**:
   ```bash
   cp .env.example .env.local
   ```
4. Install, create the demo accounts, and start the app:
   ```bash
   npm install
   npm run seed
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
- `tests/access.integration.test.ts`: sharing rules against the real Supabase database. Signs in as the demo accounts and checks that only the owner and shared users can see a document, only the owner can share or delete it, and nobody can take ownership. Runs when `.env.local` is set up and `npm run seed` has been run; skipped otherwise.

## Deploy (Vercel)

1. Push the repo to GitHub and import it in Vercel.
2. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` as environment variables. The service role key is used only on the server, to create confirmed accounts at sign-up. Never prefix it with `NEXT_PUBLIC_`.
3. Deploy.

## Project layout

```
supabase/schema.sql        tables, row level security policies, triggers
scripts/seed-users.mjs     creates the demo accounts
src/proxy.ts               refreshes the session, redirects signed-out users to /login
src/app/actions.ts         server actions: sign in, create, import, save, share
src/app/page.tsx           document list (owned / shared)
src/app/docs/[id]/page.tsx document page
src/components/Editor.tsx  Tiptap editor, toolbar, autosave
src/lib/importFile.ts      file to HTML conversion
tests/                     Vitest tests
```

See `ARCHITECTURE.md` and `AI_WORKFLOW.md` for design notes.
