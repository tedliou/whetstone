Spec 3 is built and merged into `main`: people can write, publish, list, edit and delete posts through the API, and all but deleting also works in the web pages. `scripts/check.sh` passes. I also tried writing, publishing, a two-person conflict and paging in Chromium against the running site. There is no remote, so nothing was pushed.

The independent review found one bug: two posts swapping slugs at the same moment could give a 500, because of a database deadlock. I fixed it with a test that failed before the fix.

**Not in the spec**
- If the sign-in has ended when someone saves, the editor keeps their text and shows it again after they sign back in. Tokens last 15 minutes, so longer writing would otherwise be lost.

**Choices where the spec was open**
- **Slugs:** accents and vowel signs count as part of a letter, which Hindi needs, for example. Asking for the slug `new` gives 409 `slug_taken`.
- **`If-Match: *`:** this is refused with 412, because it would overwrite someone's work unseen.
- **Draft order:** the most recently changed draft comes first.
- **Demoted authors:** an author who becomes a subscriber can no longer edit their own posts.
- **System message:** it is in the footer of the home page only, not on every page.
- **Header link:** everyone who may write sees a "Posts" link.

**Worth knowing**
- The web pages have no delete button and no link from a post to its editor, because R9 lists neither. Editors can open other people's posts only by typing the address `/admin/posts/{slug}`.
- Posts can show images from other sites.

I removed the containers, volumes and browser image I used for checking. The `spec-3` branch is still there.
