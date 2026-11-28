# AI workflow note

## Tools used
- **Claude Code** (in VS Code): planning, writing code, running commands, testing against the real database, and drafting docs.
- **Gemini** (image generation): the logo, from a prompt describing the mint-and-black document icon.
- **Supabase dashboard** and **Vercel**: setup and deployment, done by me.

## How I worked with it
I treated the AI as a fast pair programmer and kept the product decisions to myself. I set the direction step by step after trying each version in the browser:
- First I asked for a throwaway clickable prototype, to agree on the product shape before writing real code.
- Then a minimal working core (create, edit, import, share), deployed early.
- Then each extension, driven by what I saw when I used it:
  - I removed the seeded demo accounts in favour of real sign-up.
  - Sharing started as typing an email. When that failed for unregistered people, I first had it changed to picking from registered users, and later to real email invites with a sign-up flow.
  - I added view/edit roles, access requests, Draft/Downloaded status with downloads, a delete confirmation modal, and toast notifications.

## Where AI materially sped things up
- **Database schema and access rules:** a first version of the Postgres tables, row-level security policies and triggers in minutes.
- **Boilerplate across the stack:** Supabase auth with Next.js 16 (which renamed middleware to "proxy"; the AI read the bundled Next.js docs instead of relying on older patterns), server actions with validation, and the Tiptap toolbar.
- **File conversion in both directions:** Markdown, .docx and text import, and Word, Markdown, HTML and text export.
- **Tests and checks:** integration tests that create temporary users in the real database, check the access rules, and delete the users afterwards.
- **Assets:** cropping the icon out of my logo image, removing the JPEG background haze, and generating the favicon, app icons and social preview image.

## What I changed or rejected
- **Rejected the demo accounts.** The first version seeded alice/bob/chen. I had them deleted and replaced with real sign-up, so reviewers test the real thing.
- **Rejected the first sharing UX.** Typing an email for someone without an account just failed. That led to email invites that keep the invite in the URL through sign-up.
- **Changed email confirmation.** Supabase's default confirmation email would have blocked reviewers (its free email service only sends a few an hour), so accounts are created already confirmed on the server.
- **Changed the storage format.** Document content went from Tiptap JSON to HTML, to keep import and export simple. The tradeoff is written up in ARCHITECTURE.md.
- **Changed a greeting.** "Good morning / afternoon" used the server's clock, which would be wrong for many users, so it became "Welcome back".

## How I verified correctness, UX and reliability
Several AI-written pieces were wrong at first. Each was caught by running the code, not by reading it:
- **Access-rule bug:** testing the rules against the real database showed that creating a document failed, because of how the rules saw a row in the middle of being inserted. It was fixed, and a test now covers it.
- **Login check blocking public files:** checking HTTP responses showed the favicon, icons, robots.txt and sitemap were being redirected to the login page. Fixed.
- **Lost settings during rewrites:** when files were rewritten, a required Next.js setting was dropped from some pages. The production build caught it.
- **Email failing only on Vercel:** I confirmed the Gmail credentials worked locally, which pointed to the Vercel settings (quotes pasted into a value). The app now tolerates quotes and says why an email failed.

Checks that ran on every change:
- **22 automated tests:** unit tests for import and export, and integration tests for the access rules (viewer vs editor, no self-upgrade, owner-only requests and invites).
- **Type checking, lint and a production build** before each push.
- **Page checks as different users** (owner, editor, viewer, no access, signed out), using temporary accounts that were deleted afterwards.

For UX, I used the deployed app myself in two browsers, with my own two email accounts. That's where most product changes came from: the back button, the approvals on the home page, the delete modal, and the notifications.
