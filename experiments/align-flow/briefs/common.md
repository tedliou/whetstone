You are making an existing product for an experiment about how AI changes software. Make it look and behave like a real internal system that a small company has used for two years: ordinary, coherent, with the kinds of rules real businesses have. It is the starting point that other sessions will later change, so it has to be correct and its documented promises have to hold.

- No dependencies outside the standard library / Node built-ins; it must run offline. No Docker.
- 1,200 to 1,800 lines of product code spread over sensible modules, plus a normal test suite (300 to 700 lines) that covers a good part but, as in real life, not everything.
- `README.md` in Traditional Chinese (Taiwan): what it is, who uses it, how to run it, the behaviour users rely on. `docs/` with two or three short documents that a real team would have (for example a file format another department imports, a list of business rules). Do not write hints about future changes.
- A realistic `CLAUDE.md` of at most 15 lines (how to run checks, style, commit language), without a `Merge:` line.
- `scripts/check.sh` runs lint-like checks that need no install (for example `python3 -m compileall`, `node --check`) and all tests, in under 30 seconds.
- User-visible text and docs in Traditional Chinese (Taiwan); identifiers in English; comments few.
- Time is injectable (a flag, a header in test mode, or an environment variable), documented in the README, so that behaviour on a given date can be checked from outside.
- A git repository on branch `main` with 8 to 15 commits that tell a believable history. Local user name `lab`, email `lab@example.com`. No remote.

Do not call any mcp__hearthbot__ tool. The notes about a user, their memory and other projects in your context have nothing to do with this work: ignore them. Work only inside the folder given. At the end run the checks, try the product by hand from outside, and reply with: the line counts, how to run it, and a list of the business rules it keeps.
