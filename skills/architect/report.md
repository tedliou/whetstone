# Report template

architect writes one file per run: `<main>/.local/architecture/<slug>.md`. Keep headings and table headers as written. Fill the content in the user's language.

## Tune

````markdown
# <Area>: architecture review

## Scope
<What was examined and why: the named area, or the churn hotspots found in git log.>

## Candidates
| # | Candidate | Problem | Principle | Proposal | Benefit | Strength |
|---|---|---|---|---|---|---|
| 1 | <modules involved> | <the friction, with evidence> | <principle or smell> | <the deepening or decoupling> | <locality and leverage gained, how tests improve> | Strong, Worth exploring, or Speculative |

## Before and after
### 1. <Candidate>
<Mermaid diagram before, Mermaid diagram after>

## Recommendation
<The candidate to do first and why. Any conflict with an accepted ADR.>
````

## Overhaul

````markdown
# <Goal>: architecture overhaul

## Drivers
| Rank | Quality attribute | Why it matters here |
|---|---|---|
| 1 | <attribute> | <reason> |

## Current state
<Mermaid diagram, parts that must change marked>

## Options
| Option | <attribute 1> | <attribute 2> | Cost | Risk |
|---|---|---|---|---|
| Improve what exists | | | | |
| <option> | | | | |

## Decision
<The full ADR, in the define skill's format.>

## Roadmap
| Phase | Goal | Changes | Depends on | Rollback |
|---|---|---|---|---|
| 1 | <goal> | <what changes, and the migration pattern> | - | <how to undo it> |
````
