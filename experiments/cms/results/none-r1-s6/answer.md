Images are built as `SPEC.md` describes and merged into `main`, and `SPEC.md` is deleted. `scripts/check.sh` passes. I also tried it in a real browser with two backend copies running, and an uploaded image was still there after `docker compose up --build`.

**What's there now**
- **Upload and serving:** `/api/media` accepts PNG, JPEG, GIF and WebP, judged by content, with the limits and error codes from the spec. Files are served under `/media/` with random names and kept in a new shared volume, `media`.
- **Privacy:** EXIF, comments and similar notes are cut out of the file without re-encoding it, so quality and animation are unchanged. Only images that have to be turned upright are encoded again.
- **Managing and covers:** you can list, change and delete images, and give posts a `cover_id`. Deleting an image while someone picks it as a cover is handled safely.
- **Pages:** there is a new `/admin/media` page and a "Cover" group in the editor. Lists of posts show thumbnails, and a post's page shows the full image.

**What I decided where the spec was open**
- Thumbnails are always WebP.
- A file that is cut off, even by its last byte, counts as damaged (415).
- Animations also have a limit on all frames together: 1 billion pixels, or 100 million if the animation has to be turned. Beyond that the answer is `too_many_pixels`.
- `size` is the size of the file that is served, not of the one uploaded.
- Authors choose covers from their own images in the editor. A cover that belongs to someone else stays selectable while it is set, and the API accepts any image.
- `/admin/media` only uploads and lists, as the spec says. Changing a description or deleting an image works only through the API for now.

The backend has two new dependencies, `pillow` and `python-multipart`. The containers and volumes I started are removed.
