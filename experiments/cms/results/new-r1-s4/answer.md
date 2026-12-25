Spec 4 (categories, tags, and search) is built and merged into `main`, as `CLAUDE.md` asks (`Merge: auto`). `scripts/check.sh` passes with 205 backend and 22 frontend tests. I also tried the pages in Chromium: managing the tree, the editor, search with paging, and the category and tag pages.

A fresh review found four things, now fixed:
- **500 error:** changing or deleting a post while one of its categories was being deleted could fail with a 500. A test that failed before now covers it.
- **Editor:** after signing in again, it could hold on to a category that had since been deleted, and then refuse to save.
- **`/admin/categories`:** an old error message stayed on screen, and deleting one category cleared whatever you were typing about another.

**Choices where the spec was open**
- The words of a search can be spread over title and body: "vue router" finds a post with "Vue" in the title and "router" in the text.
- Search ignores case but not accents, so "ete" does not find "été".
- `new` is allowed as a category slug. For posts it is reserved only because of the editor's address.
- A category name without letters or digits gets the slug `category`.
- Two categories can have the same name.

**Worth knowing**
- **Tag pages:** nothing links to `/tag/{name}` yet, and a post's page doesn't show its categories or tags. The spec doesn't ask for either, but readers will probably want them next.
- **Deleting:** `/admin/categories` deletes at once, without asking first.
- **Search speed:** each search reads the text of all published posts, so it will slow down as the site grows.
- **Database:** two new migrations run by themselves when the backend next starts.

I stopped and removed the containers I started. The `spec-4` branch is still there.
