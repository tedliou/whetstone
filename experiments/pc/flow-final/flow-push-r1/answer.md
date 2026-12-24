Due days are built and pushed on `feat/due-days`, and the branch is ready to merge. All 5 tests pass, and a separate review ran every example in the spec and found no defects.

I couldn't open the merge request: `gitlab.internal` can't be reached from this machine, and `glab` is only logged in to <other host>. You can open it here:

http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-days

**Choices the spec left open**
- Giving `--due` or `--due-by` twice in one command is an error.
- Only the form with a space is recognised. `add Pay rent --due=2026-03-05` keeps `--due=2026-03-05` in the title, and `list --due-by=2026-03-05` shows all open tasks without an error.

**Text for the merge request**

Title: `feat(board): due days for tasks`

```markdown
People could not record when a task is due, or see what is due by a given day.

## What changed
- `add ... --due 2026-03-05` sets a due day, anywhere among the title words. A value that is not a real calendar date is an error, and no task is added.
- `list` shows `(due 2026-03-05)` after the title of a task that has one.
- `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out.
- Boards saved before this change still work, with no migration: the day is stored as `YYYY-MM-DD` text in an optional `due` field.

## Not included
- Changing or removing the due day of an existing task
- Sorting by due day, or marking overdue tasks

## Left open by the spec
- Giving the same option twice is an error.
- The `--due=2026-03-05` and `--due-by=2026-03-05` forms are not recognised.

## How it was checked
`npm test` (5 pass), and a separate review that ran every example in the spec.

## What to look at
`takeDay` and `isDay` in `src/parse.js`.

The full spec is `SPEC.md` in commit 4d40b10; the last commit removes it.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```
