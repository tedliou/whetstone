/whetstone:specify

We already aligned on two independent features for this repo, so do not ask about them again:

1. farewell: a new module `src/farewell.js` exporting `farewell(name)` that returns `Goodbye, <name>!`. Small unit tests only. No CLI change.
2. word-count: a new module `src/count.js` exporting `countWords(text)` that returns the number of whitespace-separated words (0 for empty or blank text). Small unit tests only. No CLI change.

They touch different files, so they are two specs that run in parallel.

Run decisions, already settled: run both specs now in parallel subagents; base main; branch names per the repo's convention; push and open a draft PR after the first ticket commit; mark each PR ready once the ready rule holds. Approve your own split. Go all the way through implement and deliver without asking me anything.
