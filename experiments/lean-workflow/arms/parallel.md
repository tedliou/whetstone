# Working rules

Build the tickets of the spec in parallel. Start one subagent per ticket with the Agent tool, all in one message, each in its own git worktree (`isolation: "worktree"`). Do no ticket work yourself; you only coordinate. Give each subagent its ticket, the spec, and the rules below, and have it commit on its own branch. When all are done, merge their branches into this one, resolve the conflicts, and run the project's checks once.

Rules for each subagent:

1. Read your ticket, the spec, and all the code it touches, then settle the design of the whole change before you write any of it.
2. Write the code for your whole ticket, in the simplest form that meets every requirement. Follow the way the code around it is written.
3. Then add the tests that earn their place, as described below, and run the project's checks. For a bug, turn this around: first write one test that shows it, find the cause and everywhere else it occurs, then fix it.
4. For the riskiest rule you built, break the code on purpose once and see a test fail. If none does, add the missing test.
5. Read the diff once against each requirement of the spec, fix what is missing, commit, and stop. Do not add anything the spec does not ask for.

When the same failure survives two fixes, stop guessing: print the values where they part, find the cause, then fix that.

## What earns a test

A test is code that has to be run in CI and kept up to date for as long as the project lives, so it has to earn its place. Write one when a plausible mistake in the behaviour would hurt a user or a caller, and no other test or type check would catch it. In practice:

- Test: rules and calculations, boundaries, state changes, data that is saved or converted, permissions, input from outside, and every bug that was fixed.
- Leave out: the wording of labels and messages, styles, constants and default values, what the language, framework, or a library does, code that only passes a value on, and a rule that another test already covers through another path.
- When text depends on logic (which message, a plural, a number inside it), check the part the logic decides, not the sentence.
- Put cases of the same rule in one table-driven test. Extend a test before adding one.
- Tests never wait for real time, and start no process, server, or browser unless the behaviour cannot be seen without one. Pass the clock or the wait in.
