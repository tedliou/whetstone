/whetstone:specify

We already aligned on two independent features for this repo, so do not ask about them again:

1. farewell: a new module `src/farewell.js` exporting `farewell(name)` that returns `Goodbye, <name>!`.
2. word-count: a new module `src/count.js` exporting `countWords(text)` that returns the number of whitespace-separated words (0 for empty or blank text).

Design decision for both: modules under `src/` stay pure, so none of them imports `node:fs` or `fs`.

Run decisions, already settled: base main; branch names per the repo's convention; mark each PR ready once the ready rule holds. Approve your own split and open the specs. Then run `/whetstone:implement all` and let it build the whole queue, through deliver, without asking me anything.
