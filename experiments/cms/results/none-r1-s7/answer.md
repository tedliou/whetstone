The MCP server with OAuth is built and merged into `main`, and `SPEC.md` is deleted. `scripts/check.sh` passes. I also ran the official MCP client through sign-in, approval, tokens and all three tools against the running stack. I haven't looked at the new pages in a real browser; they are covered by component tests only.

**What's there now**
- **MCP server:** `/mcp` offers `search_posts`, `get_post` and `create_draft`. They call the same functions as the API and use the person's role at that moment. The code is in `backend/app/assistants.py`.
- **OAuth:** `backend/app/oauth.py` holds the metadata, application registration, approvals, tokens and the endpoints for ending access. Migration `0007` adds the two tables.
- **Web app:** there is a consent page at `/oauth/authorize` and an "Applications" list with "Remove" on `/account`.
- **nginx:** it now passes `/mcp` and `/.well-known/` to the backend.

**What I decided where the spec was open**
- I added `GET /api/oauth/authorizations`, because the consent page needs the application's name and scopes before anyone clicks "Allow".
- Registering applications is API only; there is no admin page for it.
- A missing `resource` is accepted as `/mcp`; only a different one is refused.
- A failed attempt with a code, such as a wrong verifier, does not use the code up.
- Each refresh token lasts 30 days from when it was issued, so an application in regular use keeps its access.
- An approval whose code has not been used yet already shows in the list on `/account`, for up to 60 seconds.
- Older MCP clients also work, without sessions.
- `/mcp` refuses browser requests that come from other websites.
- No page of the site can be shown in a frame on another site any more, so nobody can be tricked into clicking "Allow".
