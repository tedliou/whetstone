Spec 7 is built and merged into `main` in this repository (there is no remote). An AI assistant can now find posts and write drafts at `/mcp`, after a person allows it at `/oauth/authorize`. `/account` lists the applications with access and removes them.

**How it was checked**
- `scripts/check.sh` passes, with 391 backend tests, the frontend tests and the whole-site check.
- I ran the whole flow through nginx. The official MCP SDK client signed in with OAuth and called the tools, while Chromium went through sign-in, "Allow" and "Remove".
- A fresh review found one real problem: a malformed form at the token endpoint got the site's own error format instead of the OAuth one. It is fixed, with a test that failed before.

**What the spec left open, and what I chose**
- **Older MCP versions are refused.** An assistant that only speaks a version before 2026-07-28 cannot connect.
- **Assistants running in a web page on another site cannot connect.** `/mcp` refuses any browser origin other than `PUBLIC_URL`.
- **A missing `resource` is accepted** when an application asks for approval, because `/mcp` is the only one there is.
- **Refreshing a token needs the `client_id`.**
- **The list on `/account` shows an approval as soon as it is given,** even before its code is used. `created_at` is that of the oldest approval that still counts.

**Additions the spec did not ask for**
- `GET /api/oauth/clients/{client_id}` works for anyone signed in, because the approval page has to show the application's name.
- Other sites can no longer show the web app's pages in a frame, so nobody can be tricked into clicking "Allow".
- The README has a short section on registering an application. That is only possible through the API, as there is no page for it.

**Worth a look**
- `backend/app/oauth.py` holds the codes and tokens.
- `backend/app/mcp_server.py` holds the tools and the scope check.
- Migration 0009 adds two tables, and `mcp` is a new dependency.

I removed the containers and volumes I started, and left the running `cmslab-new-r1-rev` containers alone because they are not mine.
