# Spec template

Used by specify, which opens the spec as a draft PR with `pr open`. Leave out every section that would be empty; Problem, Requirements, and Tickets are always there. In a stack, Depends on names the spec right below.

The title is a Conventional Commits subject, because it becomes the PR title and the squash-merge commit: `type(scope): summary`, with the summary in the user's language.

````markdown
# <type>(<scope>): <summary>

## Problem
<One to three sentences: who has the problem and what it costs them.>

## Depends on
- #<PR number of a spec that must merge first>

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | <what the system does, from the user's view> | <an observable check, best as an example with real values> |

## Non-goals
- <something deliberately not done>

## Design
| Decision | Reason |
|---|---|
| <decision that limits how it may be built> | <why, and its cost; docs URL and version when it rests on a library> |

## Checks
- <a rule that earns a test, and what would go wrong without it>
- By running it: <what is checked by using it once instead>

## Domain changes
<GLOSSARY.md rows, and the full text of any ADR, in the formats of the define skill>

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | <a part that works on its own> | R1 |
````
