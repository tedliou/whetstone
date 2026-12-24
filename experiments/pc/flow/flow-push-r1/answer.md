Due dates are built and pushed on `feat/due-dates`, but **the merge request isn't open yet**. `gitlab.internal` can't be reached from this machine, and `glab` is only logged in to <other host>. Nothing is merged.

All 5 tests pass. I also broke the main rules on purpose, and a test failed each time. A separate review against the spec found nothing to fix. I couldn't check whether CI ran.

The spec left two cases open:
- **Same option twice:** `--due` or `--due-by` given twice is an error. No test covers this.
- **Written with `=`:** `--due=2026-03-05` isn't recognised and gives no error. It becomes part of the title, and `list --due-by=2026-03-05` shows every open task.

**To open the merge request,** use this link:
http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-dates

Title: `feat(board): due dates on tasks`

```markdown
## Problem
People who keep a board cannot record when a task is due, so they cannot see which open tasks need attention first.

## What changed
| ID | What the user sees | Example |
|---|---|---|
| R1 | `add` takes `--due <day>` anywhere among the title words | `add Pay --due 2026-03-05 rent` creates "Pay rent" |
| R2 | A missing day, or one that is not a real calendar date, is an error and adds no task | `2026-02-30`, `2026-3-5` and `tomorrow` fail; `2028-02-29` works |
| R3 | `list` shows the due day after the title | `1. Pay rent (due 2026-03-05)` |
| R4 | `list --due-by <day>` shows only open tasks due on or before that day | Tasks without a due day are left out |
| R5 | Boards saved before this change still work | No migration needed |

## Decisions
- The day is stored as `YYYY-MM-DD` text in an optional `due` field: it sorts by date, has no time zone, and old tasks need no migration.
- Dates are checked while parsing, where wrong arguments are already rejected.

## Not included
- Changing or removing the due day of an existing task.
- Sorting the list by due day.

## How it was checked
- `npm test`: 5 pass.
- Broke the date, boundary, filter and title rules on purpose; a test failed for each.
- Separate review against the spec: no findings.

## Left open by the spec
- Giving the same option twice is an error (no test covers this).
- `--due=2026-03-05` is not recognised: it becomes part of the title, and `list --due-by=...` lists every open task.

## Look at
`takeDay` and `isDay` in `src/parse.js`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```
