Due days are built and ready to merge on the local branch `feat/due-dates`. All 4 tests pass, and an independent review against the spec found nothing to fix. The repo has no remote, so nothing was pushed and there is no pull request.

- **Adding:** `add Pay --due 2026-03-05 rent` adds "Pay rent" with that due day, wherever the option stands among the words.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`.
- **Filtering:** `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out.
- **Errors:** a missing value or an impossible date such as `2026-02-30` is an error, for both `--due` and `--due-by`. Dates must be written in full, so `2026-3-5` is an error too.
- **Old boards:** they work as they are, with no conversion.

I also added the new options to the README.

Two cases you hadn't specified:
- **Repeated option:** if `--due` or `--due-by` is given twice, the last one counts.
- **Equals sign:** only the form with a space works. `--due=2026-03-05` silently becomes part of the title, and `list --due-by=2026-03-05` shows every open task.

The spec was removed in the last commit, whose message is the summary for whoever reviews it. To merge, run `git switch main`, then `git merge feat/due-dates`.
