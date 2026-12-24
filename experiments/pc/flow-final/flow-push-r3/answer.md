Due days are built, tested and pushed on `feat/due-dates`, but **I couldn't open the merge request**. `gitlab.internal` can't be reached from this machine, `glab` is only logged in to <other host>, and the remote doesn't accept push options. Nothing is merged.

You can open it here:
http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=feat/due-dates

Text to paste:

```markdown
# feat(board): due days on tasks

Tasks can now have a due day, so people can see what needs doing by a given day.

- `add ... --due 2026-03-05` sets a due day. The option can stand anywhere among the words of the title.
- `list` shows `(due 2026-03-05)` after the title of a task that has one.
- `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out.
- For both options, a day that is missing or not a real `YYYY-MM-DD` date is an error.
- Boards saved before this change still work without migration, because the day is an optional string on the task.

**Checked:** `npm test` passes (5 of 5). It covers the option's positions, invalid dates, the filter's boundary and an old board. A fresh review against the spec had no findings.

**Left open by the spec:** if an option is repeated, the last one counts.

**Not included:** sorting by due day, changing the due day of an existing task, and the `--due=<day>` form.

**Look at:** `takeDay` and `isDay` in `src/parse.js`.

The full spec is in commit 28f18d8 (`SPEC.md`), removed again in the last commit.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

I made one choice you hadn't specified: if `--due` or `--due-by` is given twice, the last one counts. That is easy to change in `takeDay` (`src/parse.js:20`).
