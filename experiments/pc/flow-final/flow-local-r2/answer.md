Due days are finished on the `feat/due-day` branch, which is ready to merge. All 5 tests pass, and a separate review against the spec found nothing to fix.

- **Setting a due day:** `add Pay --due 2026-03-05 rent` adds "Pay rent" with that due day, wherever the option stands. A missing or impossible date such as `2026-02-30` is an error, and no task is added.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`, and `list --due-by 2026-03-05` shows only open tasks due on or before that day.
- **Older boards:** they work unchanged, because the due day is an optional extra field on each task.

I decided three things you hadn't specified:
- `--due-by` leaves out tasks that have no due day.
- `--due-by` rejects invalid dates, just as `--due` does.
- Giving the same option twice is an error.

I also updated the README. The repository has no remote, so nothing was pushed and there is no pull request. I haven't merged it; to do that, run `git switch main && git merge feat/due-day`. The last commit message has the summary for whoever reviews it, and the date handling in `src/parse.js` is the part most worth a look.
