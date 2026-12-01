# Test first

Work in small cycles: one failing test, the least code that passes it, a tidy-up, repeat. Each test responds to what the last cycle taught you. Writing all the tests first and then all the code tests imagined behaviour, so do not.

## The loop

1. Red: write one test at an agreed seam. Run it and see it fail for the expected reason.
2. Green: write only enough code to pass it. No speculative features.
3. Refactor: with the tests green, tidy the code this cycle wrote or touched (names, duplication, the shape the tests reveal). Run the tests after each change. Smells in code you did not touch belong to inspect.

A seam is agreed when the spec's Testing section names it or the user confirmed it. Use GLOSSARY.md terms in test names, and respect the ADRs in the area.

## Test size

Sizes are defined in [workflow.md](../_shared/workflow.md#words). Small tests keep the loop and the PR fast; larger ones are slower and flakier, so use them only where a small test cannot observe the behaviour.

- Write each test at the size the spec's Testing section gives its seam, and never larger.
- A medium test starts and stops its own dependency (a stand-in or a throwaway container) and shares no state with other tests.
- Never sleep. Poll for the state change with a timeout.
- When a medium or large test finds a bug, add a small test that catches it.
- Mark medium and large tests the way the project already does (directory, file suffix, marker, tag), so its fast command leaves them out. With no convention, put them in a separate directory named after the size (`test/medium/`) and say so in your report.
- Dependencies by kind: in-process logic is tested small; a dependency with a local stand-in can be small or medium; remote and external services sit behind a port with a fake, so the test stays small.

## A good test

- Drives the public interface and checks what a caller can observe.
- Reads like a requirement: "user can check out with a valid cart".
- Survives a refactor that keeps behaviour the same.
- Gets its expected value from an independent source: a literal, a worked example, the spec. Recomputing it the way the code does proves nothing.
- Mocks only system boundaries: external APIs, time, randomness, sometimes the database or file system. Never your own modules.

If a test breaks on a refactor that keeps behaviour, it is coupled to the implementation: it mocks internals, tests private functions, counts calls, or checks through a side channel such as querying the database. Rewrite it against the interface.

## Examples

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
