Due days now work as you described. The change is pushed on `feat/due-dates` but not merged. I couldn't open the merge request because `glab` on this machine is only logged in to <other host>, not `gitlab.internal`.

**Open it here:** http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-dates

All 4 tests pass. I also broke five of the rules on purpose, and a test failed each time. A separate review against the spec found nothing to fix. I haven't seen any CI run for this branch.

I made two choices the spec didn't cover:
- **Repeated option:** giving `--due` or `--due-by` twice is an error.
- **Equals form:** only `--due 2026-03-05` with a space is recognised. `--due=2026-03-05` ends up in the title, and `list --due-by=2026-03-05` is ignored, so every open task is listed.

Text for the merge request:

```markdown
# feat(board): due days for tasks

People who keep tasks on the board could not record when a task is due, so they could not see which tasks need attention first.

## What changed
- `add ... --due 2026-03-05` sets a due day. The option can stand anywhere among the words of the title.
- A value that is not a real calendar date in the form YYYY-MM-DD is an error, for `--due` and `--due-by`.
- `list` shows `(due 2026-03-05)` after the title of a task that has one.
- `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out.
- Boards saved before this change still work. The day is stored as text in an optional `due` field, so there is no migration.

## How it was checked
- The test suite passes (4 tests).
- Five rules were broken on purpose, and a test failed each time.
- A separate review against the spec found no defects.

## Left open by the spec
- Giving the same option twice is an error.
- Only the form with a space is recognised. `--due=<day>` stays in the title, and `list --due-by=<day>` is ignored and lists every open task.

## Not included
- Changing or removing the due day of an existing task.
- Sorting the list by due day.

## Where to look
`takeDay` and `isCalendarDay` in `src/parse.js`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```
