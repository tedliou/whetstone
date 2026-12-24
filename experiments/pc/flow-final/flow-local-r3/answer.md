Due days are built and ready to merge on the local branch `feat/due-dates`. The repo has no remote, so I haven't pushed anything or opened a pull request, and I haven't merged it into `main`.

- **`add ... --due 2026-03-05`** sets a due day, wherever it stands among the title words. Dates that don't exist, such as `2026-02-30`, are an error.
- **`list`** shows `(due 2026-03-05)` after the title of a task that has one.
- **`list --due-by 2026-03-05`** shows only open tasks due on or before that day.
- **Older boards** work as they are, with no conversion.

All 5 tests pass on the final commit, and an independent review against the spec found nothing to fix. I only ran it on Node 26, not on Node 20, the oldest version the project supports.

You hadn't specified these cases, so I chose:
- `--due-by` leaves out tasks that have no due day.
- An invalid date after `--due-by` is an error too, as is giving either option twice or without a value.
- Dates must be written in full, so `2026-3-5` is rejected.
- `--due=2026-03-05` with an equals sign isn't supported. In `add` it becomes part of the title, and `list` ignores `--due-by=...` and shows every open task.

I also updated the README with the new options. The last commit removes `SPEC.md` and summarises the change for whoever reviews it; the spec itself stays in the branch history. To merge, run `git switch main` and then `git merge feat/due-dates`.
