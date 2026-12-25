---
name: implement
description: Builds the spec on a git branch from start to finish in this session, with only the tests that are worth keeping, one fresh review, and a branch that is ready to merge. Use to implement or finish a spec written by align; not for ad hoc coding.
argument-hint: "[spec branch ... | all] [unattended]"
---

# Implement

Take the spec on a branch (`SPEC.md`, written by align) to a branch that is ready to merge. One session builds all of it; do not split it over subagents. Several specs, or `all` branches that hold one, are built one after another.

## Build

Ticked tickets are done; go on with the next one. For each ticket: build it, add its tests, run the project's checks, tick it in `SPEC.md`, and commit all of it together.

Build what the spec asks and no more, in the simplest form that meets it and in the style of the code around it. Fix a bug at its cause, everywhere it occurs, starting from a test that shows it.

Where the spec leaves something open, take the choice that is easy to change and mention it at the end. Ask only when the answer would change a requirement; with `unattended`, stop there instead, and say what is needed.

## Tests

Tests run in CI for as long as the project lives, so each has to earn its place.

- Test each rule, boundary, and change of state the spec names, with the cases of one rule in one table and the expected values taken from the spec.
- Leave out wording, styles, constants, what the language or a library does, and what another test already covers. When a text depends on logic, check the part the logic decides, not the sentence.
- No real waiting. A process, server, or browser only for what cannot be seen without one.

## Finish

Run all of the project's checks. Stop there: somebody else reviews the branch before it is merged. Leave `SPEC.md` in place and do not merge.
