Spec 2 is built and merged into `main`: people can register, sign in, manage their account, and admins can change roles. The full `scripts/check.sh` run passes. There is no remote, so nothing was pushed and the GitHub workflow has not run.

**How it was checked**
- **Automated:** the backend tests now run against a real MySQL. The check script also signs in, restarts the backend, and confirms that the token still works and there is one user, the admin.
- **By hand:** I went through the pages in Chromium and restarted the backend twice, which still left one admin.
- **Fresh review:** it found two problems, both fixed with a test:
  - An admin who had just been demoted could still get one waiting role change through.
  - A slow answer could show the previous person's name in the header after someone else signed in.
- **Found while testing:** malformed Unicode in a password or sign-in email gave a 500. It is now a 422.

**Choices the spec left open**
- Registering signs the person in, and changing the password keeps them signed in.
- An email only has to be plain ASCII characters around one `@`.
- If there is no admin and `ADMIN_EMAIL` already has an account, that account becomes the admin and its password is replaced with `ADMIN_PASSWORD`.
- If the backend has to create an admin and `ADMIN_PASSWORD` is shorter than 12 characters, it does not start.
- The `Location` header names `/api<home> which can be changed but not read yet.

**Before real use**
- Set your own `JWT_SECRET` and `ADMIN_PASSWORD`, because everyone knows the defaults.
- Nothing limits repeated sign-in attempts yet.

T1 to T3 went into one commit instead of one each, because I built the backend in one go. I stopped this copy's containers and deleted its local database, which held only test accounts. The next `docker compose up --build --wait` starts with an empty one.
