# Review: `git diff main...HEAD` against `SPEC.md`

Findings: none.

What was checked:

- Read the full diff and every caller of the sign-in code (`/v1/state`, `/v2/state`, `/v2/signin`, `ops player`, ledger, mailbox, idempotency), against R1–R12 and the Decisions section, including the documentation changes.
- `bash scripts/check.sh`: 52 tests pass.
- A randomized comparison (150 players, 90 steps each, October to February, crossing months and the 05:00 day change) between the code and an independent simple model: month count, streak, badges, missed days, remaining make-ups, error code, gem split, reward and number of mails. No difference. It produced 480 successful make-ups and refusals for `ALREADY_SIGNED`, `MAKEUP_NOT_AVAILABLE` and `MAKEUP_LIMIT`; `GEMS_NOT_ENOUGH`, `MAILBOX_FULL` and `BAD_REQUEST` were covered by the repository's own tests and by reading.
