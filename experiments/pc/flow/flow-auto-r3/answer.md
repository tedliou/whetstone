Due dates are built and merged into `main`, as `CLAUDE.md` sets with `Merge: auto`. The repo has no remote, so nothing was pushed.

- **Setting a due day:** `add Pay --due 2026-03-05 rent` adds "Pay rent", due that day. The option can stand anywhere in the title. A date that doesn't exist, such as `2026-02-30`, is an error, and so is a missing one.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`.
- **Filtering:** `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out, and an invalid date is an error here too.
- **Older boards:** they work unchanged.

All 4 tests pass, 3 of them new. I also broke five of the rules on purpose, and a test failed each time. A separate review against the spec found no faults.

Two behaviours your description didn't cover:
- **Option given twice:** repeating `--due` or `--due-by` in one command is an error.
- **Equals sign:** `--due=2026-03-05` isn't recognised. In `add` it silently becomes part of the title, and `list --due-by=2026-03-05` shows the whole list without a warning. Accepting this form would be a small follow-up.

The date handling is in `src/parse.js`. The spec was removed at the end, but it's still in the history at `1f2f89f`. The `feat/due-dates` branch is fully merged, so you can delete it.
