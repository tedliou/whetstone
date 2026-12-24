Due days are built and pushed on `feat/due-dates`, and nothing is merged. I couldn't open the merge request because `gitlab.internal` doesn't resolve from this machine, so that step is yours:

http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-dates

All 5 tests pass on Node 26; I did not run them on Node 20, the oldest version the project supports. I also broke seven rules on purpose. One break got through at first, so I added a test case that catches it. A separate review against the spec found no defects.

The spec left these open:
- **Same option twice:** giving `--due` or `--due-by` more than once is an error.
- **Form with `=`:** this isn't recognised and gives no error. `add a --due=2026-03-05` keeps that text in the title, and `list --due-by=2026-03-05` shows every open task.

Text for the merge request:

````markdown
# feat(board): due days for tasks

People who keep their to-do list on the board could not record when a task is due, so they could not see which open tasks come first.

## What changed
- `add ... --due 2026-03-05` sets a due day, anywhere among the title words.
- `list` shows `(due 2026-03-05)` after the title of a task that has one.
- `list --due-by 2026-03-05` shows only open tasks due on or before that day.
- A missing value or a date that is not in the calendar is an error.
- Boards saved before this change work without a migration.

## How it was checked
- `npm test` passes on Node 26. Node 20, the declared minimum, was not run.
- Seven rules were broken on purpose; each break makes a test fail.
- A separate review against the spec found no defects.

## What the spec left open
- Giving the same option twice is an error.
- Only the form with a space is read. `add a --due=2026-03-05` keeps that text in the title, and `list --due-by=2026-03-05` lists every open task.

## Not included
- Changing or removing the due day of an existing task
- Sorting the list by due day

## What to look at
- `takeDay` and `isCalendarDay` in `src/parse.js`

The full spec is in commit f648a1c (`SPEC.md`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
````
