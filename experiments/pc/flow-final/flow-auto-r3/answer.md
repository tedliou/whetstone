Due days are built and merged into your local `main`, and all 4 tests pass there. A separate review against the spec found no bugs. The repo has no remote, so nothing was pushed.

- **`add ... --due 2026-03-05`** sets a due day, wherever the option stands among the title words. A missing value or a day that isn't a real calendar date, such as `2026-02-30`, is an error.
- **`list`** shows `(due 2026-03-05)` after the title of a task that has one.
- **`list --due-by 2026-03-05`** shows only open tasks due on or before that day. It checks the date the same way.
- **Boards saved before this change** work as they are, because the due day is just an optional extra field on a task.

I made three choices you hadn't specified:
- Dates must be written in full, so `2026-3-5` is an error.
- `--due-by` leaves out tasks that have no due day.
- Giving the same option twice is an error.

I also added the new options to the README. I removed `SPEC.md` once the work was done, but it is still in the git history. The merged branch `feat/due-dates` is still there, and you can delete it.
