# Architecture note

## What I prioritised, and why

The brief asked for depth in a few areas rather than shallow coverage everywhere. I put most of the effort into **sharing and access control**, because that is where a document tool most often goes wrong in ways that matter: a leaked document is worse than a missing feature. Access rules are enforced in the database, and they're covered by integration tests against a real database.

In order of priority:

1. **A complete core loop:** create, edit with real formatting, autosave, reopen. This has to feel solid before anything else matters.
2. **Sharing that matches how teams work:** share by email, view or edit access, invites for people without an account, and a way to ask for more access.
3. **File handling in both directions:** import `.txt`, `.md` and `.docx`, and export Word, PDF, Markdown, HTML and text.
4. **Polish where reviewers will notice it:** a landing page, a useful home page, confirmation before deleting, clear notifications and errors.

The biggest deliberate cut is **real-time co-editing** (see Tradeoffs).

---

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | **Next.js 16 (App Router)** | UI and server logic in one deployable project. All writes go through server actions, so validation always runs on the server. |
| Database and auth | **Supabase** (Postgres + Auth) | Real Postgres with row-level security, built-in auth, and a free tier, so reviewers pay nothing. |
| Editor | **Tiptap** (ProseMirror) | Reliable rich-text editing with a strict schema, keyboard shortcuts, and read-only mode built in. |
| Email | **Gmail SMTP** via Nodemailer | Free and quick to set up. Swappable for a transactional email service later. |
| Hosting | **Vercel** | Zero-config Next.js deploys from GitHub. |

---

## Data model

```
auth.users ──1:1── profiles (id, email, display_name)
                      │
                      ├──< documents (id, owner_id, title, content, updated_at, downloaded_at)
                      │        │
                      │        ├──< document_shares   (document_id, user_id, role: viewer|editor)
                      │        ├──< document_invites  (document_id, email, role, token, accepted_at)
                      │        └──< access_requests   (document_id, requester_id, message, status)
```

- **profiles:** created automatically by a trigger when someone signs up. Lets the owner find people by email.
- **documents.content** stores the HTML that Tiptap produces (see Tradeoffs).
- **document_invites:** shares for email addresses that don't have an account yet. The `token` is the secret in the email link.
- **access_requests:** at most one pending request per person per document, enforced by a unique index.
- **downloaded_at** records the last download. A document counts as a draft if it has never been downloaded, or was edited after the last download.

---

## Access control

The rules live in Postgres row-level security (RLS), so a bug in the UI, or someone calling the API directly, can't get around them.

| Action | Who |
|---|---|
| Read a document | Owner, or anyone with a share (viewer or editor) |
| Edit title or content | Owner, or a share with role `editor` |
| Delete; share; change roles; manage invites | Owner only |
| See and decide access requests | Owner only. The requester sees their own request but can't approve it. |
| Change `owner_id` | Nobody (blocked by a trigger) |

How the less obvious parts work:
- **Rules that check each other.** The documents rules need to look at shares, and the shares rules need to look at documents. If they did this directly, Postgres would loop forever checking one against the other. Small helper functions (`is_doc_owner`, `has_doc_access`, `can_edit_doc`) do these lookups, which breaks the loop.
- **Reading back a new document.** Right after creating a document, the app reads it back. At that moment the helper functions can't see the new row yet, so the rules check `owner_id = auth.uid()` directly as well. Integration testing caught this bug.
- **Accepting invites** runs on the server with the service-role key, and only after checking that the signed-in user's email matches the invited email. Invitees can't read the invites table themselves.
- **Recording downloads** first confirms (with the user's own permissions) that they can see the document, then writes `downloaded_at` with the service role. That way viewers' downloads are recorded too, without giving viewers permission to update documents.
- **The service-role key** is only ever used in server-only modules (`import "server-only"`), and it never reaches the browser.

---

## Key flows

**Sharing with someone who has no account**
1. The owner enters an email address. The server action checks that the user is the owner, then looks the email up in `profiles`.
2. If no account exists, it creates or updates a `document_invites` row and emails the link `/invite/<token>`.
3. The invite page shows who shared which document, then sends the person to `/login?mode=signup&invite=<token>`. Their email is taken from the invite record, not from the URL, and is locked.
4. Sign-up creates the account, accepts every pending invite for that email, and redirects to the document.

**Requesting edit access**
1. A viewer, or someone with no access who opened a document link, submits a request. The rules only allow requesting for yourself, and only on documents you don't own.
2. The owner is emailed. The request appears on their home page and in the Share dialog.
3. Approving creates or upgrades the share to `editor`. The requester is emailed either way.

**Autosave**
- Edits are combined and sent about 800 ms after the last keystroke. If a save fails, the unsaved changes are kept for the next attempt, and the user sees "Not saved" with a Retry button.

---

## Tradeoffs

| Decision | Why | Cost |
|---|---|---|
| **No real-time co-editing; last write wins** | Real-time co-editing (CRDTs such as Yjs, cursors, presence) would have used most of the time budget. | Two people editing at the same moment can overwrite each other. |
| **Store HTML, not Tiptap JSON** | Import and export both work with HTML, and Tiptap drops anything outside its schema (such as scripts) when a document loads. | Less strict than JSON. Future schema changes would need care. |
| **Two roles: viewer and editor** | Covers the common cases clearly. | No commenter role or link sharing. |
| **Instant sign-up, no email confirmation** | Reviewers can make two accounts and test sharing in seconds. | Anyone can register any email address. Acceptable for an internal-tool demo, not for production. |
| **Emails never block sharing** | If Gmail fails, the share or invite is still saved and the owner sees the link to send by hand, with the reason. | Gmail SMTP has sending limits; production would use a transactional email service. |
| **Import creates a new document** | The simplest useful behaviour. | No merging into an existing document. |
| **PDF through the browser's print dialog** | A faithful PDF with no server-side rendering. | One extra click ("Save as PDF"). |

---

## Testing approach

- **Unit tests** cover pure logic: upload validation, import conversion and escaping, and the export formats.
- **Integration tests** run the access rules against a real Supabase project with three temporary users, created and deleted on each run. I chose this over mocks because the rules live in SQL, and mocks would only test my assumptions about them.
- **Manual checks during development:** rendering pages as different users (owner, editor, viewer, no access, signed out) and confirming what each one sees.

---

## What I'd build next with another 2-4 hours

1. **Real-time co-editing** with Yjs over Supabase Realtime: live cursors, and no lost edits when people type at the same time.
2. **Version history:** keep snapshots on each save, show a list, and allow restoring.
3. **Invite expiry and resend**, plus password reset.
4. **End-to-end browser tests** (Playwright) for the share → invite → sign-up → request → approve flow.
5. A **transactional email service** with delivery tracking, instead of Gmail SMTP.
