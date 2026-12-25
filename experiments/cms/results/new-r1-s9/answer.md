Spec 9 is built and merged into `main`, as `Merge: auto` asks. All checks pass. There is no remote, so nothing was pushed.

**What changed**
- **Rules (R1, R2, R3, R7):**
  - `subscriber` is now `member`, also for everyone who already has the role.
  - Passwords need 10 characters, and lists give 20 items by default.
  - The labels say "Log in" and "Log out", and the home page heading is "Presswork Beta".
- **Old addresses (R4):** an old slug answers 308 straight to the current one, and the web app goes on to the new address.
- **Published posts (R5):** authors get 403 when they change or delete their own published post, but can still read its earlier versions. The editor page now disables the buttons for them.
- **Removed accounts (R6):** `DELETE /api<home> works as described. A request still running when its account is removed gets 401.
- **Post list (R8):** it already needed only 5 queries, so I only added a test for the limit.

A separate review against the spec found one bug: after logging in again, an author got the editor buttons back on a published post. That is fixed and tested.

**When you deploy:** don't let an old backend run beside the new one. Anyone who registers through the old one after the upgrade would stay a `subscriber`, which the new code doesn't recognise. A normal `docker compose up` replaces the single backend, so it isn't affected.

**What the spec left open**
- Browsers are told not to store the 308, because an old slug can belong to another post later.
- The editor page also follows old addresses; otherwise it would load a post it couldn't save.
- I changed the login links and the login page heading along with the buttons. The browser tab still says "Presswork".
- Removing an account is only possible through the API; there is no button for it.
- Comments and versions by a removed person show "Deleted account" in the pages.
