Due days are built on the branch `feat/due-dates`, which is ready to merge. The repo has no remote, so nothing is pushed and there is no pull request. I haven't merged it.

- **Adding:** `add Pay rent --due 2026-03-05` works with the option anywhere among the words of the title. Values like `2026-02-30`, `2026-3-5` or `2026-03`, or no value at all, are errors.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`. `list --due-by 2026-03-05` shows only open tasks due on or before that day, so tasks without a due day are left out. It rejects bad dates the same way.
- **Old boards:** they work without any conversion.

All 5 tests pass, 4 of them new. I also broke the main rules on purpose. One break went unnoticed, so I added a test case that catches it. A separate review against the spec found no bugs.

The agreement left two cases open:
- **Option given twice:** this is an error, rather than silently picking one of the days.
- **Written with `=`:** `--due=2026-03-05` is not recognised, and there is no warning. `add` keeps it as part of the title, and `list --due-by=2026-03-05` shows every open task.

I updated the README. The spec was removed in the last commit, whose message is the summary for whoever reviews the branch. To merge, run `git switch main`, then `git merge feat/due-dates`.
