Accounts, sign-in and roles (R1–R9) are built and merged into `main`, and `SPEC.md` is deleted. `scripts/check.sh` passes. I also ran the site itself: after two restarts there was still one admin and an old token still worked. In a real browser, registering, signing in and out, changing a password and changing roles all worked.

**How it works**
- **Password changes:** each token carries a version number kept on the user. Changing the password raises it, so all earlier tokens stop working, even ones issued in the same second.
- **Roles:** the role is read from the database on every request, so a change counts at once. Role changes wait for each other, so two admins demoting each other can't leave the site without one.
- **First admin:** it is created when the backend starts and there is no admin.

**Where the spec left it open**
- Registering in the web app also signs the person in. Changing the password on `/account` signs them in again with the new one.
- If someone has already registered `ADMIN_EMAIL` when the first admin is needed, that account becomes the admin. Its password is reset to `ADMIN_PASSWORD` and its old tokens stop working.
- A password change without `current_password` gets the same 403 `wrong_password` as a wrong one.
- Passwords can have at most 1024 characters.
- Email addresses only get a basic format check, so `name@localhost` is accepted.
- If the database is down, these endpoints answer 503 `database_unavailable`.

**Good to know**
- `Location` after registering is `/api<home> That address only accepts `PATCH` for now, because the spec has no endpoint for reading a single user.
- Changing `PUBLIC_URL` signs everybody out, because it is part of every token. I added this to the README.

I stopped and removed the containers I started, along with this copy's local test data.
