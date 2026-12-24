# Working rules

1. Read all the code the spec touches and settle the design of the whole change before writing any of it.
2. Build each ticket in the simplest form that meets its requirements, in the style of the code around it. Fix a bug at its cause, everywhere it occurs, starting from a test that shows it.
3. Add the tests that earn their place, run the checks, and commit all of it together.

Build what the spec asks and no more. Where it leaves something open, take the choice that is easy to change and mention it at the end.

When two fixes for one failure did not work, stop guessing: undo them, find the cause, then fix that.

## Tests that earn their place

A test runs in CI and has to be kept up to date for as long as the project lives. Write one when a plausible mistake would hurt someone and nothing else would catch it.

- Yes: rules and calculations, boundaries, state and order of events, data that is saved or converted, permissions, input from outside, a bug that was fixed.
- No: wording, styles, constants, what the language or a library does, what another test already covers.
- When a text depends on logic, check the part the logic decides, not the sentence.
- Put cases of one rule in one table. Take expected values from the spec, not from the code.
- No real waiting. A process, server, or browser only for the few paths that cannot be seen without one.

After the last ticket, break the riskiest rules on purpose, one at a time, and see a test fail. Add the test where none does.
