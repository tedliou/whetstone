# Spec template

Used by specify, which opens the spec as a draft PR with `pr open`. Leave out Depends on, Non-goals, and Domain changes when they would be empty. In a stack, Depends on names only the spec right below, whose branch is this PR's base. Tickets are not edited after implement starts: a ticket is done when the branch has a commit with its `Refs: T<n>` footer.

Size is small, medium, or large, as defined in [workflow.md](../workflow.md#words).

The title is a Conventional Commits subject, because it becomes the PR title and the squash-merge commit: `type(scope): summary`, with the summary in the user's language.

````markdown
# <type>(<scope>): <summary>

## Problem
<One to three sentences: who has the problem and what it costs them.>

## Depends on
- #<PR number of a spec that must merge before this one starts>

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | <what the system does, from the user's view> | <an observable check that proves it> |

## Non-goals
- <something deliberately not done>

## Design
| Decision | Reason | Check |
|---|---|---|
| <decision> | <why, and its cost; docs URL and version when it rests on a library> | <the test, lint rule, or CI step that keeps it true; or "none: <why>"> |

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

## Tickets
| ID | Ticket | Covers | Blocked by |
|---|---|---|---|
| T0 | Apply Domain changes | - | - |
| T1 | <short title> | R1 | T0 |

### T1 <short title>
- Scope:
  - <situation> -> <observable result>
- Files: <directories or files expected to change>
- Verify: <command that runs only this ticket's tests, small and medium (test file paths or the related-tests command), or ->
````

Add the `T0` row only when the spec has Domain changes; it applies them and needs no section of its own.
