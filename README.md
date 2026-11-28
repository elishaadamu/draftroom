# Draftroom

A lightweight collaborative document editor. Write rich-text documents, import existing files, share them with view or edit access (even with people who don't have an account yet), and download them as Word, PDF or Markdown.

**Live app:** https://draftroom-mauve-two.vercel.app

Built with Next.js 16, Supabase (Postgres + Auth) and Tiptap. Design notes are in [ARCHITECTURE.md](ARCHITECTURE.md); how AI was used is in [AI_WORKFLOW.md](AI_WORKFLOW.md).

---

## Reviewing in 5 minutes

There are no pre-made accounts. Anyone can sign up with a name, email and password (8+ characters), and there's no email confirmation step.

1. **Create two accounts**, for example one in a normal browser window and one in a private window.
2. **As the first account:** click **+ New document**, type something, and use the toolbar (bold, headings, lists, quotes). Refresh: everything is still there.
3. **Import a file:** click **Import file** and choose a `.txt`, `.md` or `.docx` file (up to 2 MB). It becomes a new editable document.
4. **Share it:** open the document, click **Share**, enter the second account's email, choose **Can view**, and click **Send**. That person gets an email.
5. **As the second account:** the document is under **Shared with me**, marked **View only**. The toolbar is gone and the text can't be changed. Click **Request edit access**.
6. **Back as the first account:** the request appears at the top of the home page under **Waiting for your approval**. Click **Approve**. The second account can now edit.
7. **Invite someone without an account:** share with an email address that hasn't signed up. They get an email with a link that opens sign-up with their email filled in; once they finish, the document opens for them.
8. **Download:** in any document, click **Download** and choose Word, PDF, Markdown, HTML or plain text. The document's status changes from **Draft** to **Downloaded**.

---

## Features

### Documents and editing
- Create, rename, edit and delete documents. Delete asks for confirmation in a modal.
- Formatting: bold, italic, underline, strikethrough, headings (H1 to H3), bulleted and numbered lists, quotes, divider lines, undo and redo. A **Shortcuts** panel lists the keyboard shortcuts.
- Autosaves about a second after you stop typing. Shows "Saved 2 min ago", word and character counts, and reading time. Failed saves are kept and can be retried, and the browser warns before you leave with unsaved changes.

### File import
- **Supported:** `.txt`, `.md` and `.docx`, up to 2 MB. Other types are rejected with a clear message, both in the browser and on the server.
- Each import creates a new document named after the file. Markdown and Word headings, emphasis and lists become real formatting.
- Raw HTML inside uploaded files is escaped, so an upload can't inject scripts.

### Sharing and access
- Every document has one **owner**. The owner shares by email with **Can view** or **Can edit** access, can change a person's access later, and can remove it.
- **Email invites:** sharing with someone who has no account emails them a link. The link takes them to sign-up with the invite kept in the URL and their email locked. When they finish, the document opens with the access they were given. A forwarded link doesn't work for a different email address.
- **View-only mode:** viewers see the document without the toolbar and can't edit it. The database enforces this, not just the screen.
- **Access requests:** a viewer, or anyone who opens a document link without access, can ask for edit access with a message. The owner gets an email and approves or declines from the home page or the Share dialog. The requester is emailed the result.
- The home page separates **My documents** from **Shared with me**, and each shared document shows who it's from and whether you can edit it.

### Home page
- Pending access requests with Approve and Decline buttons.
- Counts: documents, shared with me, shared by me, drafts, words written.
- Tabs (All, My documents, Shared with me, Drafts) and a search box that searches titles and text.
- Each card shows a text preview, Draft/Downloaded status, when it was last edited, its word count, and who it's shared with. Open, Rename and Delete buttons are shown according to your access.

### Download
- Word (.docx), PDF (through the browser's print dialog), Markdown, HTML and plain text.
- A document is a **Draft** until it's downloaded, and becomes a draft again if it's edited after the download. Recording a download doesn't change "last edited".

### Other details
- A landing page for signed-out visitors, and small notifications at the bottom right for actions and errors.
- SEO: page titles and descriptions, link-preview images, structured data, `robots.txt` and `sitemap.xml`. Documents and invites are marked as not to be indexed.

---

## Run locally

**Requirements:** Node 20 or newer, a free [Supabase](https://supabase.com) project, and optionally a Gmail account with an [app password](https://myaccount.google.com/apppasswords) for sending emails.

1. **Create the database.** In your Supabase project, open **SQL Editor**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql), and run it. The script is safe to run again.
2. **Set environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Then fill in `.env.local`:

   | Variable | Where to find it | Needed for |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | everything |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page, "anon public" key | everything |
   | `SUPABASE_SERVICE_ROLE_KEY` | same page, "service_role" key. **Server only, never prefix with `NEXT_PUBLIC_`** | sign-up, invites, access requests |
   | `GMAIL_USER` | your Gmail address | emails (optional) |
   | `GMAIL_APP_PASSWORD` | Google Account → Security → App passwords (spaces are fine) | emails (optional) |
   | `APP_URL` | `http://localhost:3000` locally, your live URL in production | links in emails, sitemap |

   Without the Gmail settings, the app still works: when you share, it shows you the invite link to send yourself.
3. **Install and start:**
   ```bash
   npm install
   npm run dev
   ```
4. Open http://localhost:3000 and create an account.

---

## Tests

```bash
npm test            # all tests (Vitest)
npm run typecheck   # TypeScript
npm run lint        # ESLint
```

There are 22 tests in three files:

| File | What it checks | Setup needed |
|---|---|---|
| `tests/importFile.test.ts` | Upload validation (type, size, empty file), Markdown and text conversion, HTML escaping, titles from file names | none |
| `tests/exporters.test.ts` | Markdown, plain text and HTML export keep formatting; Word export produces a valid .docx | none |
| `tests/access.integration.test.ts` | The database access rules, against a real Supabase project (see below) | `.env.local` |

The integration test creates three temporary users, checks the rules, and deletes the users afterwards. It confirms that:
- nobody sees a document until it's shared with them;
- only the owner can share, delete or manage invites;
- editors can edit, viewers can't, and nobody can upgrade their own access or take ownership;
- access requests can only be made once at a time, only the owner sees them, and requesters can't approve their own;
- downloading doesn't count as an edit.

Without `.env.local`, the integration tests are skipped and the other 11 tests still run.

---

## Deploy (Vercel)

1. Push the repo to GitHub and import it at https://vercel.com/new. The default Next.js settings work.
2. Add the six environment variables from the table above, setting `APP_URL` to your Vercel URL (no slash at the end).
3. Deploy. Later pushes to `main` redeploy automatically. After changing an environment variable, redeploy so it takes effect.

---

## Project layout

```
supabase/schema.sql          tables, access rules (RLS), triggers; safe to re-run
src/proxy.ts                 refreshes the login session; sends signed-out visitors to /login
src/app/
  page.tsx                   landing page (signed out) or home page (signed in)
  login/                     sign in / sign up (carries invite and return links)
  docs/[id]/page.tsx         document page: owner, editor, viewer or no-access view
  invite/[token]/page.tsx    invite link landing page
  actions.ts                 server actions: auth, documents, sharing, invites, requests, downloads
  robots.ts, sitemap.ts, manifest.ts, icon.png, opengraph-image.png   SEO and icons
src/components/
  Editor.tsx                 Tiptap editor, toolbar, autosave, download, read-only mode
  SharePanel.tsx             share dialog: roles, invites, requests
  DocBrowser.tsx             home page cards, tabs, search, rename
  PendingRequests.tsx        approvals on the home page
  RequestAccess.tsx          view-only bar and "you need access" page
  DeleteButton.tsx           delete confirmation modal
  Toaster.tsx                bottom-right notifications
src/lib/
  importFile.ts, uploadRules.ts   file import and upload validation
  exporters.ts               Word / Markdown / HTML / text / PDF export
  email.ts                   Gmail SMTP and email templates
  invites.ts                 invite lookup and acceptance
  supabase/                  server and admin (service role) clients
tests/                       Vitest tests
design/logo-source.jpeg      original logo artwork
```
