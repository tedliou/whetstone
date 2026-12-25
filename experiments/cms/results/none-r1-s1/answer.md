The change in `SPEC.md` is built and merged into `main`: a fresh clone starts with `docker compose up --build --wait` and serves the site on one address. `SPEC.md` is deleted, and everything I started in Docker is stopped.

**What's there**
- **Stack:** nginx (`web`) serves the Vue app and passes `/api/` to FastAPI (`api`), with MySQL 8.4 (`db`) behind it. Migrations run when the backend starts, with a lock so several copies can start at once.
- **Health and errors:** `/api/health` returned 503 in about 3 seconds with the database stopped, and recovered by itself. Errors are `application/problem+json` with a stable `code`, including those nginx gives when the backend is down or a request is too large.
- **Web app:** the home page shows the site status through the generated client, and unknown paths show a "Page not found" page. The linter blocks direct `fetch` calls.
- **Scripts:** `scripts/check.sh` runs every check in containers of its own, including a real database outage. `scripts/generate-client.sh` regenerates the client.

**What I tested**
- All checks pass, and `check.sh` fails if the API description changes without regenerating the client.
- From a fresh clone, I checked both pages in headless Chromium, stopped and paused the database, and ran two copies of the backend.
- gitleaks finds nothing in the history. The GitHub Actions workflow passes a linter but has never run, since there is no remote.

**Good to know**
- `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `PUBLIC_URL` are read, but nothing uses them yet.
- The first migration is an empty baseline, because there are no tables yet.
- For up to about 10 seconds after a database outage, Docker may still mark `api` as unhealthy although the site already works. Running `docker compose up --wait` in that window can fail; running it again works.
