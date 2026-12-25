Scheduled posts and earlier versions (spec 8) are built and merged into `main`. There is no remote, so nothing was pushed.

**How it works:** nothing runs when a post's time comes. Each read works out from the database clock whether the post is published.

**Checks**
- `scripts/check.sh` passes.
- **Restart check from R2:** I scheduled a post 3 seconds ahead, stopped the backend over that moment and started it again. The post was published, with the same `ETag`.
- **Pages:** I scheduled, edited and restored a post in Chromium, set to another time zone.
- **Independent review:** it found no serious bugs, and I fixed two of its findings:
  - Text typed in the editor was lost if the sign-in ended while a list was loading.
  - Undoing the database migration turned posts that were already live by schedule back into drafts.

**Choices where the spec was open**
- A `publish_at` sent with `draft` or `published` is ignored, not refused.
- Changing a scheduled post without sending `publish_at` keeps its time.
- A visitor who tries to restore gets 401, even on a draft, as with other changes.
- Restoring a version identical to the current text makes no revision and doesn't change its author.
- For posts that already exist, the first saved version shows the post's author and its last change, because the real writer was never recorded.
- The editor asks before a restore replaces an unsaved title or body.
- "Save draft" and "Publish" clear the "Publish at" field.

**Worth knowing**
- **Speed:** post lists now read the whole table, because MySQL can't use an index on a status worked out from the clock. The review measured about 50 ms with 3,000 posts, so this only matters if the site gets much bigger.
- **Undoing the migrations:** this deletes all saved versions and turns posts still waiting for their time into drafts.

I removed the containers I started. The `cmslab-new-r1-rev` containers were already running, so I left them alone.
