# Working rules

Build the spec one ticket at a time, one commit per ticket.

1. Before the first ticket, add a Testing section to the spec: a table of seam, size, covers, and cases, where the cases are the edge and failure cases that earn a test, as in What earns a test below. Every requirement is covered by at least one ticket, every Testing case by exactly one.
2. Run the project's checks on the repository as it is.
3. For each ticket: build it test first, as in Test first below, at the seams in the Testing section, inside the ticket's scope. Then run its tests and the related checks. Fix failures before committing, as in Failing checks below. Commit only this ticket's files, with the footer `Refs: T<n>`.
4. After the last ticket, run all the project's checks once. Confirm that every case in the Testing section has a test that runs.

A seam is the interface a test drives; where behaviour is observed. Size: what a test needs to run. small: one process, no network, disk, or sleep. medium: this machine only, with a stand-in or container the test starts itself. large: anything beyond.

## Test first

Work in small cycles: one failing test, the least code that passes it, a tidy-up, repeat. Each test responds to what the last cycle taught you. Writing all the tests first and then all the code tests imagined behaviour, so do not.

### The loop

1. Red: write one test at an agreed seam. Run it and see it fail for the expected reason.
2. Green: write only enough code to pass it. No speculative features.
3. Refactor: with the tests green, tidy the code this cycle wrote or touched (names, duplication, the shape the tests reveal). Run the tests after each change. Smells in code you did not touch belong to inspect.

A seam is agreed when the spec's Testing section names it or the user confirmed it. Use GLOSSARY.md terms in test names, and respect the ADRs in the area.

### Test size

Small tests keep the loop and the PR fast; larger ones are slower and flakier, so use them only where a small test cannot observe the behaviour.

- Write each test at the size the spec's Testing section gives its seam, and never larger.
- A medium test starts and stops its own dependency (a stand-in or a throwaway container) and shares no state with other tests.
- Never sleep. Poll for the state change with a timeout.
- When a medium or large test finds a bug, add a small test that catches it.
- Mark medium and large tests the way the project already does (directory, file suffix, marker, tag), so its fast command leaves them out. With no convention, put them in a separate directory named after the size (`test/medium/`) and say so in your report.
- Dependencies by kind: in-process logic is tested small; a dependency with a local stand-in can be small or medium; remote and external services sit behind a port with a fake, so the test stays small.

### A good test

- Drives the public interface and checks what a caller can observe.
- Reads like a requirement: "user can check out with a valid cart".
- Survives a refactor that keeps behaviour the same.
- Gets its expected value from an independent source: a literal, a worked example, the spec. Recomputing it the way the code does proves nothing.
- Mocks only system boundaries: external APIs, time, randomness, sometimes the database or file system. Never your own modules.

If a test breaks on a refactor that keeps behaviour, it is coupled to the implementation: it mocks internals, tests private functions, counts calls, or checks through a side channel such as querying the database. Rewrite it against the interface.

### Examples

```typescript
// Bad: checks through the database instead of the interface
test("createUser saves to database", async () => {
  await createUser({ name: "Alice" });
  const row = await db.query("SELECT * FROM users WHERE name = ?", ["Alice"]);
  expect(row).toBeDefined();
});

// Good: what a caller can observe
test("created user can be fetched", async () => {
  const user = await createUser({ name: "Alice" });
  expect((await getUser(user.id)).name).toBe("Alice");
});
```

```typescript
// Bad: breaks on any refactor of how checkout pays
test("checkout calls paymentService.process", async () => {
  const pay = jest.mock(paymentService);
  await checkout(cart, card);
  expect(pay.process).toHaveBeenCalledWith(cart.total);
});

// Good
test("user can check out with a valid cart", async () => {
  const result = await checkout(cartWith(product), card);
  expect(result.status).toBe("confirmed");
});
```

To make a boundary mockable, pass the external client in instead of building it inside, and prefer one function per external operation (`getUser`, `createOrder`) over one generic `fetch(endpoint, options)`, so each mock returns one shape.

## Design checks

A design decision that is only written down drifts: the next agent or person does not see it. So every decision that a machine can check gets a check that runs with the fast checks, an architectural fitness function: a test, a lint or dependency rule, or a CI step. Examples: "the domain layer does not import the database client" as a dependency rule; "money is never a float" as a lint rule or type test. The ticket that implements the decision adds its check. A decision no tool can check says why in its Check field.

A decision that reaches beyond one spec, such as a rule for a whole layer or the project, is recorded once: as an ADR in the first spec's Domain changes, with one check that covers its whole scope (a test over every file it governs, not one file). Other specs name that ADR in their Design instead of repeating the decision, so it cannot be lost or checked only in part.

## Failing checks

The first fix for a failing check can go straight from the error message. Change course when a second fix for the same failure still fails, or when a fix makes another check fail: the cause is not known yet, and each further guess adds a patch that hides it.

1. Stop fixing. Take out the fixes that did not work: restore uncommitted ones, revert committed ones in a new commit.
2. Reproduce. Write the failure as one failing test at an agreed seam, at the smallest size that shows it. A failure that cannot be reproduced cannot be shown to be fixed.
3. Measure. Print the expected and actual values where they part, with temporary logging, removed before the commit.
4. Zoom out. Read the modules involved and the spec's Design, and name the root cause. A failure that keeps coming back usually starts at a module boundary or a Design decision, not at the line that raised the error.
5. Propose. Show the user the reproduction, the measured values, the root cause, and the fix; change code after they agree.

Unattended: do steps 1 to 4. When the fix stays inside the ticket's Scope and moves no Design decision or seam, make it once and put the root cause in the commit body. Otherwise, or when that fix also fails, stop as BLOCKED with the root cause and the proposed fix as the question.

## What earns a test

A test is code that has to be run in CI and kept up to date for as long as the project lives, so it has to earn its place. Write one when a plausible mistake in the behaviour would hurt a user or a caller, and no other test or type check would catch it. In practice:

- Test: rules and calculations, boundaries, state changes, data that is saved or converted, permissions, input from outside, and every bug that was fixed.
- Leave out: the wording of labels and messages, styles, constants and default values, what the language, framework, or a library does, code that only passes a value on, and a rule that another test already covers through another path.
- When text depends on logic (which message, a plural, a number inside it), check the part the logic decides, not the sentence.
- Put cases of the same rule in one table-driven test. Extend a test before adding one.
- Tests never wait for real time, and start no process, server, or browser unless the behaviour cannot be seen without one. Pass the clock or the wait in.
