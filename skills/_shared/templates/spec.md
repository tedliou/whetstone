# spec.md template

Used by specify. Keep headings and table headers as written. Leave out Depends on, Non-goals, and Domain changes when they would be empty.

Size is small, medium, or large, as defined in [workflow.md](../workflow.md#words).

The title is a Conventional Commits subject, because it becomes the PR title and the squash-merge commit: `type(scope): summary`, with the summary in the user's language.

````markdown
# <type>(<scope>): <summary>

## Problem
<One to three sentences: who has the problem and what it costs them.>

## Depends on
- <slug of a spec whose PR must merge before this one starts>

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
| Seam | Size | Covers | Cases |
|---|---|---|---|
| <interface the tests drive> | small | R1, R2 | <edge and failure cases> |

## Domain changes
### GLOSSARY.md
<rows to add or change, in the glossary.md table format>

### <adr folder>/<NNNN>-<slug>.md
<the full ADR, in the adr.md format>
````
