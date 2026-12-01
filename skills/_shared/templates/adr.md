# ADR template

Used by define, and by specify for the Domain changes section. It is the minimal MADR template with an options table. Numbering and when to write one: the [define](../../define/SKILL.md) skill.

````markdown
---
status: accepted
date: <YYYY-MM-DD>
---

# <The decision as a short imperative phrase>

## Context and Problem Statement
<Two or three sentences: the problem and the forces behind the decision.>

## Considered Options
| Option | Pros | Cons |
|---|---|---|
| <option> | <pro> | <con> |

## Decision Outcome
Chosen option: "<option>", because <reason>.

### Consequences
- Good, because <what improves>
- Bad, because <what it costs>

### Confirmation
<The check that keeps this decision true, a test, lint rule, or CI step, and where it runs; or "Manual review: <why no tool can check it>".>
````

`status` is one of `proposed`, `accepted`, `deprecated`, `superseded by ADR-<NNNN>`.
