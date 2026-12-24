Due days are built and committed on the local branch `feat/due-dates`, ready for you to merge. The repo has no remote, so I haven't pushed anything or opened a pull request.

**What works now**
- **Setting a due day:** `add ... --due 2026-03-05` works anywhere among the words of the title. Values like `2026-02-30`, `2026-3-5`, `tomorrow` or a missing date give an error, and no task is added.
- **Showing it:** `list` shows `(due 2026-03-05)` after the title.
- **Filtering:** `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out, and an invalid date is an error here too.
- **Old boards:** they work as they are, with no conversion.

I also added both options to the README.

**How it was checked:** all 6 tests pass. I broke six rules on purpose. Five were caught, and I added a test for the sixth, which now catches it. A separate review against the spec found no bugs.

**Not covered by what we agreed**
- Giving `--due` or `--due-by` twice in one command is an error. That was my choice, and it's easy to change.
- The `=` form isn't recognised. `add Buy --due=2026-03-05` keeps the option as part of the title, and `list --due-by=2026-03-05` shows the full list without a warning.

The last commit removes `SPEC.md`, and its message sums up the change for whoever reviews it. To merge, run `git switch main`, then `git merge feat/due-dates`.
