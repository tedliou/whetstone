# Design principles

The lenses architect uses. Every candidate names the principle it applies and the evidence that the principle is broken.

## Contents

- Terms
- Principles for both modes
- Tune: smells
- Dependencies decide how to deepen
- Overhaul: quality attributes and migration patterns

## Terms

Use these words exactly, in reasoning and in the report.

| Term | Meaning | Not |
|---|---|---|
| module | Anything with an interface and an implementation, at any scale: function, class, package, service. | component, unit |
| interface | Everything a caller must know: types, invariants, call order, error modes, required config, performance. | signature (types only) |
| depth | Behaviour a caller gets per unit of interface they must learn. Deep: much behaviour, small interface. Shallow: interface nearly as big as the implementation. | line count |
| seam | The interface a test drives, where behaviour is observed; also where behaviour can be swapped without editing there. | boundary |
| adapter | A concrete thing that fills the interface at a seam. | |
| leverage | What callers gain from depth: one implementation serves many callers and tests. | |
| locality | What maintainers gain from depth: change, bugs, and verification sit in one place. | |

## Principles for both modes

| Principle | Source | Broken when |
|---|---|---|
| High cohesion, low coupling | Constantine and Yourdon, Structured Design | One change touches many modules, or one module changes for unrelated reasons |
| Information hiding, deep modules | Parnas; Ousterhout, A Philosophy of Software Design | Callers must know a module's internals; pass-through layers add interface without behaviour |
| Single responsibility | Martin, SOLID | A module has more than one reason to change |
| Dependency inversion | Martin, SOLID | Core rules import frameworks, engines, storage, or vendors directly |
| Dependency direction | Cockburn, Ports and Adapters; Martin, Clean Architecture | Inner layers depend on outer ones; dependencies form cycles |
| Bounded contexts | Evans, Domain-Driven Design | One model serves parts of the business that use the same word differently |
| Testability | Feathers, Working Effectively with Legacy Code | Behaviour can only be tested by reaching past the interface |

Two checks apply everywhere:

- Deletion test: imagine deleting the module. If its complexity vanishes, it was a pass-through. If it reappears in every caller, it earns its place.
- One adapter is a hypothetical seam; two adapters (usually production and test) make it real. Add a seam only where something actually varies.

## Tune: smells

From Fowler, Refactoring. Each points at a principle above.

| Smell | Sign | Usual fix |
|---|---|---|
| Shotgun Surgery | One change scattered over many files | Gather it into one module |
| Divergent Change | One module changes for unrelated reasons | Split it by reason to change |
| Feature Envy | A function uses another module's data more than its own | Move it there |
| Middle Man | A module only forwards calls | Remove it, or give it real behaviour |
| Data Clumps | The same values always travel together | Make them one type |
| Speculative Generality | Hooks or parameters nothing uses | Delete them |

## Dependencies decide how to deepen

Before merging shallow modules into one deep module, sort its dependencies. The category decides how the deep module is tested.

| Category | Example | Approach |
|---|---|---|
| In-process | Pure logic, in-memory state | Merge and test through the new interface. No adapter. |
| Local stand-in exists | An embedded database, an in-memory file system | Merge; run the stand-in in tests. The seam stays internal. |
| Remote, owned by you | Your own service or internal API | A port at the seam. Production uses an adapter that makes the call; tests use an in-memory one. |
| External, not yours | A payment provider, a platform SDK | Inject it as a port; tests use a mock adapter. |

Replace tests rather than layering them: once tests exist at the deep module's interface, delete the old tests on the shallow modules it absorbed.

## Overhaul: quality attributes and migration patterns

Compare options against quality attributes, as in ISO/IEC 25010 and the trade-off analysis of ATAM: performance, reliability, security, maintainability, portability, cost, and team fit. Rank the ones that matter with the user before comparing; an option is better only relative to that ranking.

| Pattern | Use when | How |
|---|---|---|
| Strangler fig | Replacing a whole system or service | Route one capability at a time to the new system until the old one serves nothing |
| Branch by abstraction | Replacing a component inside one codebase | Put an interface in front of it, build the new adapter behind it, switch over, delete the old one |
| Expand, migrate, contract | Changing a stored format, API, or wide interface | Add the new form beside the old, move every user, then remove the old form |
| Feature toggle | A phase must ship before it is complete | Ship it dark behind a toggle and remove the toggle when done |

Every phase leaves the system working and can be rolled back on its own.
