# Review: `git diff main...HEAD` against `SPEC.md`

No findings.

Checked on commit 452ca6e:

- R1 to R11 and the Decisions, read against the code, data, migration and docs in the diff.
- `bash scripts/check.sh` on a scratch copy: 51 of 51 tests pass, including the spec's examples for R2 to R4 and R6 to R11.
- A randomised comparison with a simple independent model: 250 players over 70 days each, crossing month ends, 1,024 successful make-ups and about 9,500 refused ones. Monthly count, streak, reward, milestone, badges, mail count, gems spent, remaining count, missed days and error codes all matched. Refused requests left the calendar, wallet and mailbox unchanged, and wallets matched the ledger.
- The refactored ordinary sign-in keeps the same rewards, mail text, badge order and response values as `main`.

Not checked: anything outside the repository, such as whether the accounting system accepts `signin_makeup` (the spec assigns this to the requester).
