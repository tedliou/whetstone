Categories, tags, and search from `SPEC.md` are built and merged into `main`, and `SPEC.md` is deleted. `scripts/check.sh` passed in full, including the stack and database outage tests. I tested the pages only with simulated component tests, not in a real browser.

**What's there now**
- **API:** all of R1–R8, with a new migration (`0004`) and a regenerated client.
- **Reader pages:** the home page has the search box and the nested category list, and `/category/…` and `/tag/…` list their posts. Post pages also link to their categories and tags.
- **Editing:** the post editor has category checkboxes and a "Tags" field. `/admin/categories` manages the tree and is linked in the header for editors and admins.

**What I decided where the spec was open**
- **Search:** each word may be in either the title or the body, so a post matches even if its words are split between the two. Accents count: `ete` does not find "été".
- **Empty filters:** an empty `category` or `tag` counts as unknown and gives an empty list. Only an empty `q` filters nothing.
- **Slugs:** a category name without letters or digits gets the slug `category`. Renaming a category keeps its slug.
- **Moving to the top:** sending `parent_id: null` moves a category to the top of the tree.
- **ETags:** changing or deleting a category leaves its posts' ETags alone, so nobody editing such a post gets a conflict. If they had ticked a category that has since been deleted, the first save shows an error and unticks it, and the next one works.
- **Post counts:** these appear only on the admin page, because they leave out posts in the categories below.

Search reads the text of the posts without an index, so it will slow down as the site grows very large.
