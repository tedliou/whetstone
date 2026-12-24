/whetstone:specify

We already aligned on two features for this repo that depend on each other, so do not ask about them again:

1. farewell: a new module `src/farewell.js` exporting `farewell(name)` that returns `Goodbye, <name>!`. Small unit tests only. No CLI change.
2. farewell-all: in the same module, add `farewellAll(names)` that returns one `farewell` line per name, joined with a newline (empty string for an empty list). It uses `farewell`, so it depends on spec 1. Small unit tests only.

Settled already: base main; branch names per the repo's convention; stack the two specs, so spec 2 starts before spec 1 is merged; mark each PR ready when it is done. Go all the way through implement and deliver without asking me anything.
