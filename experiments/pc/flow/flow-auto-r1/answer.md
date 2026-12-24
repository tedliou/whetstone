Due days are built and merged into your local `main`. All 8 tests pass there, and an independent review found no defects. The repo has no remote, so nothing was pushed.

- **Adding:** `add Pay --due 2026-03-05 rent` adds "Pay rent" with that due day, wherever the option stands among the words. A missing day or one that isn't a real date, like `2026-02-30`, is an error and nothing is added.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`.
- **Filtering:** `list --due-by 2026-03-05` shows open tasks due on or before that day. Tasks without a due day are left out, and a bad day is an error here too.
- **Old boards:** they work as they are, with no conversion.

You hadn't specified what happens when `--due` or `--due-by` is given twice. I made that an error instead of silently picking one, and no test covers it.

I also updated the README with the new options. `SPEC.md` was removed in the last commit, as the workflow does, but it is still in the git history. The `feat/due-dates` branch is still there and can be deleted.
