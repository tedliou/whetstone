Posts can now be written, published, edited and deleted, and `spec-3` is merged into `main`. `scripts/check.sh` passes. I also tried the running site in a real browser, including two people saving the same post.

**What's there**
- **API:** all of `/api/posts` as specified, with a new `posts` table. Simultaneous posts with the same title each get their own slug.
- **Safe HTML:** only the Markdown is stored. The HTML is made and cleaned each time a post is read. This adds two backend dependencies, `markdown-it-py` and `nh3`.
- **Pages:** the home page list, the post page, "Your posts" and the editor. The system message is now in the footer of every page.

**Where the spec left it open**
- Items in the list leave out `body` and `html`; you get those by reading a single post.
- Drafts are listed with the most recently changed first.
- Asking for the slug `new` gives 409 `slug_taken`.
- `If-Match: *` gives 412, because it would overwrite a version nobody has looked at.
- A body can have at most 1,000,000 characters; the web server's existing limit of about 1 MB per request still applies.
- A sign-in token that has expired gives 401 even on public reads. The web app then signs the person out and loads the page again as a visitor.

**Added to the editor**
- When someone else saved first, it shows their version next to your text and lets you continue with yours or take theirs.
- If your sign-in ends while you write, your text is still there after you sign in again.

**Not in the web pages**
- Deleting a post works only through the API, because the spec lists no button for it.
- `/admin/posts` shows only your own posts. Editors can open other people's drafts by address, but only the API lists them.
