# AI workflow note

_Fill this in honestly with your own experience. Points to cover:_

## Tools used
- Claude Code (in VS Code) for scaffolding, writing code and drafting docs.

## Where AI sped things up
- e.g. writing the SQL schema and RLS policies, Tiptap toolbar, Markdown import, test cases.

## What I changed or rejected
- e.g. switched content storage from JSON to HTML to simplify import.
- e.g. moved upload validation to a separate module so the browser bundle doesn't include the server-only .docx parser.
- e.g. replaced recursive RLS policies with security-definer helper functions.
- _Add your own examples here._

## How I verified it
- Unit tests (`npm test`), typecheck and lint.
- Manual test of the full flow with two accounts in two browsers: create, format, refresh, import, share, unshare.
- Tried to open a document I don't have access to by URL (should show 404).
