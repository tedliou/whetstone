# feat(board): due dates, priorities, and tags

## Problem
The list is flat. People with many tasks cannot see what to do first.

## Requirements
`execute(board, argv)` keeps its shape. In `add`, the options below can stand anywhere among the words of the title and are not part of the title. A list line is `<id>. <title>` followed by the marks below, in the order R1, R2, R3, each after one space.

| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Due dates. `add ... --due 2026-03-05` sets the due day; a value that is not a real calendar date throws. A task with one shows `(due 2026-03-05)`. `list --due-by 2026-03-05` shows only tasks due on or before that day. | `--due 2026-02-30` throws. |
| R2 | Priorities. `add ... --priority high` (`high`, `normal`, or `low`; `normal` when not given; anything else throws). High shows `!`, low shows `~`, normal shows nothing. `list` puts high first, then normal, then low, and keeps the id order inside each. | |
| R3 | Tags. Each word that starts with `#` in `add` is a tag, stored in lower case, once each. Tags show as `#home #urgent` in the order given. `list --tag home` shows only tasks with that tag, in any letter case. | `add Fix sink #Home` has the title `Fix sink`. |
| R4 | Filters can be combined, and a task must pass all of them. Boards saved before this change (tasks without the new fields) still list and work. An unknown option throws. | `list --tag home --due-by 2026-03-05` |
| R5 | The README lists the new options. | |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Due dates | R1, R4, R5 |
| T2 | Priorities | R2, R4, R5 |
| T3 | Tags | R3, R4, R5 |
