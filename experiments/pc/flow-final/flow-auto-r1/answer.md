Due days are done and merged into your local `main`. All 4 tests pass, and a separate review against the spec found no defects. The repo has no remote, so nothing was pushed.

- **Adding:** `add Pay --due 2026-03-05 rent` adds "Pay rent" with that due day, wherever the option stands in the title. Dates that don't exist (`2026-02-30`), other formats (`2026-3-5`) and a missing value are errors, and nothing is added.
- **Listing:** `list` shows `(due 2026-03-05)` after the title. `list --due-by 2026-03-05` shows only open tasks due on or before that day.
- **Old boards:** they work as they are, with no conversion.

I settled three details you hadn't specified:
- `list --due-by` leaves out tasks that have no due day.
- `--due-by` rejects invalid dates the same way `--due` does.
- Giving either option twice is an error.

`list` still ignores arguments it doesn't recognise, as it did before. A slip like `list --due 2026-03-05` or `list --due-by=2026-03-05` therefore prints the full list without an error.

I also updated the README. The spec file is removed from the project but remains in the git history, and the `feat/due-dates` branch is still there; you can delete it.
