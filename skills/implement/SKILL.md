---
name: implement
description: Builds the spec on a git branch from start to finish in this session, with the tests that are worth keeping, one fresh review, and a branch that is ready to merge. Use to implement or finish a spec written by align; not for ad hoc coding.
argument-hint: "[spec branch ... | all] [unattended]"
---

# Implement

Take the spec on a branch (`SPEC.md`, written by align) to a branch that is ready to merge. One session builds all of it; do not split it over subagents. Several specs, or `all` branches that hold one, are built one after another.

## Build

1. Read the spec. Ticked tickets are done; go on with the next one. Run the project's checks once, so that failures from before are not taken for yours.
2. Read all the code the spec touches and settle the design of the whole change before writing any of it.
3. Build each ticket in the simplest form that meets its requirements, in the style of the code around it. Fix a bug at its cause, everywhere it occurs, starting from a test that shows it.
4. Add the tests that earn their place, run the checks, tick the ticket in `SPEC.md`, and commit all of it together.

Build what the spec asks and no more. Where it leaves something open, take the choice that is easy to change and mention it at the end. Ask only when the answer would change a requirement; with `unattended`, stop there instead, and say what is needed.

When two fixes for one failure did not work, stop guessing: undo them, find the cause, then fix that.

## Tests that earn their place

A test runs in CI and has to be kept up to date for as long as the project lives. Write one when a plausible mistake would hurt someone and nothing else would catch it.

- Yes: rules and calculations, boundaries, state and order of events, data that is saved or converted, permissions, input from outside, a bug that was fixed.
- No: wording, styles, constants, what the language or a library does, what another test already covers.
- When a text depends on logic, check the part the logic decides, not the sentence.
- Put cases of one rule in one table. Take expected values from the spec, not from the code.
- No real waiting. A process, server, or browser only for the few paths that cannot be seen without one.

After the last ticket, break the riskiest rules on purpose, one at a time, and see a test fail. Add the test where none does.

## Finish

1. Have one subagent that has not seen the work review `git diff <base>...HEAD` against the spec, for bugs, missing or wrong requirements, and unasked behaviour, not style or more tests. Check what it finds, and fix what is real.
2. Remove `SPEC.md` in a last commit. Its message is the summary for the person who reviews: what changed and why, how it was checked, what the spec left open, what to look at.
3. When there is a remote, push the branch. When the project works with pull or merge requests, open one with that summary and the spec, in whatever way works there; when none does, give the user the text and the link that `git push` printed. When CI runs, wait for it and fix what this change broke.
4. Merge only when the project's CLAUDE.md says `Merge: auto`, and then the way it merges changes. Otherwise stop here: the branch, and the request if there is one, wait for a person.

Never force-push, skip hooks, commit secrets or files this change does not own, or change the settings of the repository.
