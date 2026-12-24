Due days are built and pushed on `feat/due-dates`, but **the merge request isn't open yet**. This machine can't reach `gitlab.internal`, and `glab` is only signed in to <other host>. All 5 tests pass, and a separate review against the spec found no defects. I haven't merged anything.

Open it here: http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-dates

The spec didn't cover these cases, so I chose:
- **Repeated option:** giving `--due` or `--due-by` twice is an error, so no day is silently dropped.
- **Tasks without a due day:** `list --due-by` leaves them out.
- **Date format:** only `YYYY-MM-DD` works, so `2026-3-5` is an error.

Text for the merge request:

````markdown
feat(board): due days on tasks

## Why
People could not record when a task must be finished, or see what is due soon.

## What changed
- `add ... --due 2026-03-05` sets a due day, from anywhere among the words of the title.
- `list` shows `(due 2026-03-05)` after the title of a task that has one.
- `list --due-by 2026-03-05` shows only open tasks due on or before that day.
- A missing date, or one that is not a real calendar date, is an error for both options.
- Boards saved before this change work without conversion.

## Decisions
- The due day is stored as `YYYY-MM-DD` text: it has no time zone and sorts in date order.
- A task without a due day has no due field, and `list --due-by` leaves it out.
- Giving `--due` or `--due-by` twice is an error. The spec left this open.

## Not included
- Changing or removing the due day of an existing task.
- Sorting the list by due day.

## How it was checked
`npm test` passes (5 tests), and a separate review against the spec found no defects.

## What to look at
`takeDay` and `isDay` in `src/parse.js`.

The full spec is in commit 0ba98ba (`git show 0ba98ba:SPEC.md`).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
````
