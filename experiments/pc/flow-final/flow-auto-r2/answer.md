Due days are built and merged into `main`. All 4 tests pass there, and a separate review against the spec found no bugs. The repo has no remote, so nothing was pushed.

- **Adding:** `add Pay --due 2026-03-05 rent` adds "Pay rent" with that due day, wherever the option stands in the title. Values such as `2026-02-30`, `tomorrow` or a missing day give an error.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`.
- **Filtering:** `list --due-by 2026-03-05` shows only open tasks due on or before that day.
- **Old boards:** they work as they are, with no migration.

I also updated the README with the new options.

I settled a few things you hadn't specified, all easy to change:
- `--due-by` leaves out tasks that have no due day.
- `--due-by` rejects invalid dates, just as `--due` does.
- Giving the same option twice is an error.

**Equals sign not supported:** only the form with a space works. `add Pay --due=2026-03-05` puts the option text in the title, and `list --due-by=2026-03-05` shows the full list, both without an error.

I removed `SPEC.md` in the last commit, but it's still in the git history. The `feat/due-dates` branch is still there too, and you can delete it.
