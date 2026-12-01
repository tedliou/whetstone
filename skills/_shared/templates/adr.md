# ADR template

Used by define, and by specify for the Domain changes section. Based on the minimal MADR template. Keep the frontmatter keys and headings as written. Name the file `<NNNN>-<slug>.md`, numbered one above the highest existing file, starting at `0001`.

````markdown
---
status: accepted
date: <YYYY-MM-DD>
---

# <The decision as a short imperative phrase>

## Context
<Two or three sentences: the problem and the forces behind the decision.>

## Options
| Option | Pros | Cons |
|---|---|---|
| <option> | <pro> | <con> |

## Decision
<Chosen option, because <reason>.>

## Consequences
- <what follows from it, good and bad>
````

`status` is one of `proposed`, `accepted`, `deprecated`, `superseded by ADR-<NNNN>`.
