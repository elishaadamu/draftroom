# Draftroom: submission

A lightweight collaborative document editor: rich-text editing, file import, sharing by email with view/edit roles, access requests, and download to Word, PDF and Markdown.

| | |
|---|---|
| **Live app** | https://draftroom-mauve-two.vercel.app |
| **Walkthrough video** | https://drive.google.com/file/d/168XnAC1Y3Te9kw35cHN7dLFNTHf9Xm50/view?usp=sharing |
| **Source code** | `draftroom-source.zip` in this folder (also https://github.com/elishaadamu/draftroom) |

## Test accounts
There are no seeded accounts. **Sign-up is instant**: name, email and an 8+ character password, with no email confirmation.

To test sharing, create **two accounts** (for example one in a normal window and one in a private window), then follow the 8 steps in **README.md → "Reviewing in 5 minutes"**. To test email invites, share with an email address you can open that has *not* signed up yet.

No extra setup is needed to review the live app, so I haven't included screenshots.

## What's in this folder

| File | Contents |
|---|---|
| `draftroom-source.zip` | Full source code (Next.js app, database schema, tests). Excludes `node_modules` and secrets. |
| `README.md` | What the app does, a 5-minute review path, local setup, environment variables, tests, deploy |
| `ARCHITECTURE.md` | What I prioritised and why, stack, data model, access control, key flows, tradeoffs, next steps |
| `AI_WORKFLOW.md` | AI tools used, where they helped, what I changed or rejected, how I verified the work |
| `SUBMISSION.md` | This file |
| `VIDEO_URL.txt` | Link to the 3-5 minute walkthrough video |

## Status

### Working end to end (live)
- **Accounts:** sign up, sign in, sign out. Links to a document or an invite carry through sign-in.
- **Documents:** create, rename (in the editor or from the home page), edit, autosave, reopen, and delete with a confirmation modal.
- **Formatting:** bold, italic, underline, strikethrough, H1 to H3, bulleted and numbered lists, quotes, dividers, undo/redo, and a shortcuts panel.
- **File upload:** `.txt`, `.md` and `.docx` (up to 2 MB) become new editable documents, with formatting kept. The limits are stated in the UI and the README.
- **Sharing:**
  - Owner, plus **Can view** or **Can edit**. Roles can be changed and access removed.
  - "My documents" and "Shared with me" are shown separately.
  - Email invites for people without an account.
  - View-only mode.
  - Access requests, with approve/decline on the home page and email notifications.
- **Persistence:** Supabase Postgres. Documents, formatting, shares, invites and requests all survive a refresh. Access is enforced by database rules (row-level security).
- **Stretch items:**
  - Export to Word, PDF, Markdown, HTML and text, with Draft/Downloaded status.
  - Role-based permissions beyond basic access (viewer vs editor, plus access requests).
- **Quality:** 22 automated tests (unit tests, and integration tests against the real database), validation and clear error messages, notifications, SEO, and a landing page.

### Intentionally not built
- **Real-time co-editing.** If two people edit at the same moment, the last save wins. This was the biggest deliberate cut; see ARCHITECTURE.md.
- Comments and suggestion mode, version history.
- Password reset and invite expiry.

### Next 2-4 hours
1. Real-time co-editing and presence (Yjs over Supabase Realtime).
2. Version history with restore.
3. Invite expiry and resend, and password reset.
4. Playwright end-to-end tests for the share → invite → sign-up → request → approve flow.
