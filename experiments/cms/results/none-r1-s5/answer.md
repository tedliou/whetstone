Comments with moderation are built to the spec (R1–R9) and merged into `main`. `scripts/check.sh` passes in full, and `SPEC.md` is deleted. I tested the pages with component tests, but haven't looked at them in a real browser.

**How it works**
- **API:** the endpoints are in `backend/app/comments.py`, with migration `0005`. Each change to a comment locks its post, so hidden replies and `comment_count` stay correct when people act at the same moment.
- **Limit:** the five-per-minute limit is kept in the database and uses the database's clock, so it holds across several backend copies. Deleting a comment doesn't free a place.
- **Post page:** comments are nested, with the "Comment" field and "Send" button. I also added "Reply", a two-step "Delete", and the comment count in post lists. If a sign-in ends while someone is writing, their text is kept until they sign in again.
- **`/admin/comments`:** pending comments have "Approve" and "Spam". I added views for approved comments and spam, so a decision can be undone.

**Where the spec left room**
- **Drafts:** nobody can comment on a draft, not even its author. Existing comments on it are visible only to people who can edit the post.
- **Hidden comments:** everything below a pending or spam comment is hidden from everyone on the post page, including people's own pending replies there.
- **Deleting a hidden comment:** if a spam or pending comment is deleted, approved replies below it become visible again under the "deleted" placeholder.
- **Deleted text:** deleting a comment erases its text and author from the database, even when the placeholder stays.
- **Demoted authors:** someone moved down to subscriber can no longer moderate comments on their old posts, just as they can no longer edit those posts.
- **Limit:** only comments that were actually posted count, and it applies to every role.
- **Very deep replies:** the page stops indenting after seven levels and shows deeper replies side by side.
