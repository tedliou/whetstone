The spec is built and merged into `main`, and `SPEC.md` is deleted. In a fresh clone, the one-command start and `scripts/check.sh` both passed. GitHub Actions has never actually run, because there is no remote. I only linted the workflow and ran its gitleaks step here, which found no leaks.

**What you have**
- **One address:** nginx (`web`) serves the Vue app and passes `/api/` to the FastAPI backend (`api`), which uses MySQL (`db`). Migrations run when the backend starts, and a database lock makes several copies take turns.
- **Health check:** it answers 503 in about 3 seconds when the database is stopped or frozen, and recovers by itself. It also answers 503 when the backend is down.
- **Home page:** in a real browser it showed "All systems working", and "Something is wrong" with the database stopped.
- **Errors:** they are all `application/problem+json`, including those nginx gives for `/api/` when the backend is down or a request is too large.
- **Generated client:** `scripts/generate-client.sh` regenerates it. I changed the API description without regenerating, and the checks failed as they should. A lint rule also blocks direct `fetch` calls in the web app.
- **Checks:** they run in a separate Compose project, so they don't touch a running site or its data.

**What I decided where the spec was open**
- The site listens on `127.0.0.1` only, since the default secrets are for local use.
- I added a `DB_PASSWORD` setting, which only takes effect when the database is first created.
- Unknown pages in the web app show "Page not found".
- Missing files under `/assets/` give a 404 instead of the web app, a small exception to R1.
- The first migration is empty, because there are no tables yet.
- TypeScript stays on 6.0, because the lint tools don't support 7 yet.

The containers I started are stopped and removed. The built images are still there, along with the `alpine`, `actionlint`, `shellcheck` and `gitleaks` images I downloaded for testing.
