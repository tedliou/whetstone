Spec 9 is built and merged into `main`, and `SPEC.md` is deleted. `scripts/check.sh` passes, including the upgrade of a database that holds subscribers. None of my containers are still running.

**What changed**
- **Rules (R1, R2, R3, R7):**
  - `subscriber` is now `member` everywhere, and migration `0009` converts existing people.
  - Passwords need 10 characters, and lists give 20 items by default.
  - The buttons say "Log in" and "Log out", and the site is called "Presswork Beta".
- **Old addresses (R4):** an old slug answers 308 straight to the current one, and the web app moves on to the new address. The answer is sent with `no-store`, so a browser won't remember it after another post takes the slug.
- **Published posts (R5):** authors get 403 when they change, delete or restore their own published post. In the editor they now see a notice and the earlier versions, read-only.
- **Removed accounts (R6):** `DELETE /api<home> works as described. The users page also has a "Remove" button that asks for confirmation.
- **Fewer queries (R8):** `GET /api/posts` stays within 6 queries, also with a login and filters. This is tested with 12 full posts at `per_page=100`.

**Where the spec left something open**
- The new name appears in the page header and the home page heading. The browser tab title and the name shown to connected applications are still "Presswork".
- The `search_posts` tool for assistants also gives 20 results now, like the other lists.
- The `get_post` tool does not follow old slugs.
- The current text of a removed person's post counts as theirs, so it has no author once it becomes an earlier version. The pages show "Removed account" there and on their comments.

**For users of the API:** the role name `subscriber` is no longer accepted, and `author` can now be null on earlier versions and on comments that were not deleted.
