Spec 2 is built and merged into `main`: people can register, sign in and manage their account, and admins can give out roles. `SPEC.md` is deleted. All the project's checks passed on the branch right before the merge. I also clicked through the main flows in a real browser before the review fixes; those fixes are covered by tests only.

**What's there now**
- **API:** registration, sign-in with 15-minute tokens, your own account with name and password changes, the paged list of users, and role changes. The first admin is created when the backend starts.
- **Web app:** `/register`, `/login`, `/account` and `/admin/users`, and a header with the person's name and "Sign out".
- **Rules for later work:** three new decision records cover tokens, lists and passwords, each with an automated check.
- **Tests:** the backend checks now also run against a real MySQL, including requests that arrive at the same moment.

**What the review caught**
Two independent reviewers read the finished change. They found a burst of requests that could stall the backend for 30 seconds, a just-demoted admin who could undo the demotion, and three smaller session bugs in the web app. All are fixed, each with a test that failed first.

**Choices I made where the spec was open**
- Tokens carry one extra field, `ver`, which goes up with each password change. That is how older tokens stop working even within the same second.
- Registering signs the person in, and so does changing the password.
- The backend refuses to start if there is no admin yet and `ADMIN_PASSWORD` has fewer than 12 characters.
- If there is no admin and `ADMIN_EMAIL` belongs to an ordinary account, that account becomes the admin and its password is set to `ADMIN_PASSWORD`.

Before running this anywhere but locally, set your own `JWT_SECRET` and `ADMIN_PASSWORD`; the defaults are for local use only.
