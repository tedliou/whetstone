Due days are built and merged into your local `main`; the repo has no remote, so nothing was pushed. All 4 tests pass on `main`, and an independent review against the spec found no bugs.

- **Setting a due day:** `add Pay --due 2026-03-05 rent` works with the option anywhere in the title. A missing value or a date that isn't real, such as `2026-02-30`, is an error.
- **Listing:** `list` shows `1. Pay rent (due 2026-03-05)`.
- **Filtering:** `list --due-by 2026-03-05` shows only open tasks due on or before that day. Tasks without a due day are left out, and a bad date is an error here too.
- **Old boards:** they work as they are, with no conversion.

I also updated the command list in the README.

The agreement left two cases open:
- **Repeated option:** giving `--due` or `--due-by` twice is an error, so no date gets dropped silently.
- **Equals sign:** only `--due <day>` with a space is recognised. `--due=2026-03-05` stays in the title as plain text, with no warning.

The `feat/due-dates` branch is still there and can be deleted. The spec was removed at the end, but it's still in the git history at `a65689c`.
