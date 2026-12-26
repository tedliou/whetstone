---
name: implement
description: Builds the spec on a git branch from start to finish in this session, with only the tests that are worth keeping, one fresh review, and a branch that is ready to merge. Use to implement or finish a spec written by align; not for ad hoc coding.
argument-hint: "[spec branch ... | all] [unattended]"
---

# Implement

Take the spec on a branch (`SPEC.md`, written by align), or what align has just agreed with the user in this conversation, to a branch that is ready to merge. Without a spec file, create the branch from the base, named the way the project names them, and wherever this skill says spec, read the agreed lines. One session builds all of it; do not split it over subagents. Several specs, or `all` branches that hold one, are built one after another.

## Build

Ticked tickets are done; go on with the next one. For each ticket: build it, add its tests, run the tests it touches, tick it in `SPEC.md`, and commit all of it together. Run all of the project's checks once after the last ticket.

Build what the spec asks and no more, in the simplest form that meets it and in the style of the code around it. Fix a bug at its cause, everywhere it occurs, starting from a test that shows it.

Where the spec leaves something open, take the choice that is easy to change and mention it at the end. Ask only when the answer would change a requirement; with `unattended`, stop there instead, and say what is needed.

## Tests

Tests run in CI for as long as the project lives, so each has to earn its place.

- Test each rule, boundary, and change of state the spec names, with the cases of one rule in one table and the expected values taken from the spec.
- Leave out wording, styles, constants, what the language or a library does, and what another test already covers. When a text depends on logic, check the part the logic decides, not the sentence.
- No real waiting. A process, server, or browser only for what cannot be seen without one.

## Finish

1. Have one subagent that has not seen the work review `git diff <base>...HEAD` against the spec (give it the agreed lines word for word when there is no file), for bugs, missing or wrong requirements, and unasked behaviour, not style or more tests. It runs the product and uses it the way its users do: what changed, and the older features it touches, with two people working at the same time where that can happen. Wait for its answer before you end your turn: an unattended session stops there, with the work unfinished. Check what it finds, and fix what is real. Fixes break things too: have another fresh subagent review only their diff, for whether each does its job and what it breaks that worked before.
2. Write the summary for the person who reviews as the message of the last commit, the one that removes `SPEC.md`; without a spec file, amend the last commit to carry it, with the agreed lines. It says what changed and why, how it was checked, what the spec left open, what to look at.
3. When there is a remote, push the branch. When the project works with pull or merge requests, open one with that summary and the spec, in whatever way works there; when none does, give the user the text and the link that `git push` printed. When CI runs, wait for it and fix what this change broke.
4. Merge only when the project's CLAUDE.md says `Merge: auto`, and then the way it merges changes. Otherwise stop here: the branch, and the request if there is one, wait for a person.

Never force-push, skip hooks, commit secrets or files this change does not own, or change the settings of the repository.
