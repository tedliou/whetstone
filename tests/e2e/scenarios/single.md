/whetstone:specify

We already aligned on this feature for the greet CLI in this repo, so do not ask about it again:

- `greet --version` prints the version from package.json and exits 0.
- Any other behaviour stays the same.
- Test it through the CLI: spawn `node src/cli.js --version` and check the output. That is a small-enough test here.

Run decisions, already settled: run this one spec now; base main; branch named per the repo's convention; push and open a draft PR after the first ticket commit; mark the PR ready once the ready rule holds. Approve your own ticket split. Go all the way from specify through implement and deliver without asking me anything.
