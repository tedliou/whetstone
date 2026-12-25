Scheduled posts and earlier versions are built, and `spec-8` is merged into `main`. `scripts/check.sh` passes. I haven't looked at the new editor fields and lists in a real browser; only the component tests cover them.

**Scheduling (R1–R4)**
- Nothing has to run when a post's time comes. The database works out the status on every read, using its own clock, so lists, search, counts, comments and the MCP tools all agree.
- I scheduled a post 3 seconds ahead on the real stack, stopped the backend and started it again. The post was published with the right `published_at` and the same `ETag`.

**Earlier versions (R5–R7)**
- They can be listed, read and restored through the new endpoints, and at most 50 are kept per post.
- Migration `0008` adds the tables and columns. I ran it up and down on a database with a post in it.

**Pages (R8)**
- The editor has "Publish at" with "Schedule", and "Earlier versions" with "Restore".
- `/admin/posts` has a "Scheduled" section showing when each post will appear, in the reader's own time zone.

**Where the spec left something open**
- A `publish_at` sent with any status other than `scheduled` is ignored, not refused.
- A change that leaves out `publish_at` keeps the post's current time.
- "Save draft" on a scheduled post takes it off the schedule. To change its text and keep the time, press "Schedule" again.
- If the editor holds unsaved title or body text, "Restore" asks for a second click before replacing it.
- For existing posts, nobody recorded who last changed the text. The post's author and its last change date stand in for that.

The README describes both features, and I removed the containers and volumes I started.
