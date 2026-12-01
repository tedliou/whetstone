# spec.md template

Used by specify. Keep headings and table headers as written. Leave out Non-goals and Domain changes when they would be empty.

````markdown
# <Title of the feature>

## Problem
<One to three sentences: who has the problem and what it costs them.>

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | <what the system does, from the user's view> | <an observable check that proves it> |

## Non-goals
- <something deliberately not done>

## Design
| Decision | Reason |
|---|---|
| <decision> | <why, and its cost> |

<A Mermaid diagram when a flow or structure is easier to see than to read.>

## Testing
| Seam | Covers | Cases |
|---|---|---|
| <interface the tests drive> | R1, R2 | <edge and failure cases> |

## Domain changes
### GLOSSARY.md
<rows to add or change, in the glossary.md table format>

### <adr folder>/<NNNN>-<slug>.md
<the full ADR, in the adr.md format>
````
