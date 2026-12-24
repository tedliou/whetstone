Due days are finished on the branch `feat/due-dates`, which is ready for you to merge. The repo has no remote, so nothing was pushed and there is no pull request.

- **`add ... --due 2026-03-05`** sets a due day, wherever the option stands among the words of the title. A missing value or a date that isn't real, such as `2026-02-30`, is an error and adds nothing.
- **`list`** shows `1. Pay rent (due 2026-03-05)`. Tasks without a due day look the same as before.
- **`list --due-by 2026-03-05`** shows only open tasks due on or before that day. Tasks without a due day are left out.
- **Boards saved before this change** work as they are, with no conversion.

All 5 tests pass on Node 26; I didn't run them on Node 20, the oldest version the project supports. A separate review against the spec found no bugs. I also added both options to the README.

**Worth knowing:**
- Giving `--due` or `--due-by` twice in one command is an error. The spec didn't cover this, so I chose that over silently picking one of the days.
- `list` still ignores options it doesn't know, as before. If you type `list --due` instead of `--due-by`, you get the full list with no warning.

The last commit removes `SPEC.md`, and its message is a summary for whoever reviews the branch. The spec itself is still in the branch history.
