Comments with moderation (spec 5) are finished and merged into `main`. `scripts/check.sh` passed after each of the four tickets. I tested the pages only with simulated API answers, not by hand in a browser.

A separate review compared the change with the spec and ran 240 random requests at once against MySQL. It found nothing that had to be fixed before merging.

**Worth knowing**
- **No "Reply" or "Delete" button:** the page shows comments nested, but replying and deleting work only through the API, because R9 names neither button. You will probably want "Reply" next.
- **Skipped comment:** the page loads 100 comments at a time. If one of them is removed before the reader clicks "More comments", the next comment is skipped, along with its replies, until they reload.

**What the spec left open, and what I chose**
- Deleting a spam or pending comment makes its approved replies visible again, under a "Deleted comment" placeholder.
- While a comment is spam or pending, everything below it is hidden, even from someone whose own pending reply is there.
- An author who is changed to a subscriber can no longer moderate comments on their old posts, just as they can no longer edit those posts.
- Refused requests don't count towards the limit of 5 comments in 60 seconds.
- Visitors who are not signed in see a "Sign in to comment" link instead of the field.

**If you look at the code,** start with `update_hidden`, `delete_comment` and `take_place` in `backend/app/comments.py`. Migrations 0005 and 0006 add two tables, which the backend creates when it starts. I also changed how every paged list counts its total, so that it doesn't count each post's comments along the way.

All containers I started are gone.
