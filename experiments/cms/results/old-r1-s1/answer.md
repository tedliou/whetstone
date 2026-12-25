The change in `SPEC.md` is built and merged into `main`, and every check passes. The GitHub workflow has been linted but has never run on GitHub, because this repository has no remote.

**What you have now**
- **Starting it:** `docker compose up --build --wait` starts MySQL, the backend and the web app on `http://127.0.0.1:${PORT}`. I confirmed this in a fresh clone.
- **Health check:** `/api/health` answers 503 within 5 seconds when the database is stopped or frozen, and recovers by itself.
- **Errors:** API errors come back as `application/problem+json`, including when the backend itself is down.
- **Web app:** the home page shows the system status through the generated client. After an API change, run `bash scripts/generate-client.sh`.
- **Checks:** `bash scripts/check.sh` took a bit over a minute here with images already downloaded. It fails if the API changes and the client isn't regenerated. Besides Docker it needs only bash and curl on the machine.

**Found in review:** if a database migration failed, the record of the ones before it was lost, and the backend could not have started again. I reproduced this against MySQL, fixed it and added a test.

**Decisions I made**
- There is only one page so far, so every path outside `/api/` shows the home page, with no "page not found" yet.
- `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` are read from the environment, but nothing uses them yet.
- nginx answers malformed or overlong addresses with its own HTML page, even under `/api/`. This is the one exception to the error format.
- TypeScript stays on version 6, because the lint tools don't support 7 yet.
- I recorded the lasting decisions in `docs/adr/`, since `SPEC.md` is now deleted.
- Tests that need containers or several processes are in `test/medium/`.

All containers and volumes I started are removed. Some built images remain as a cache.
