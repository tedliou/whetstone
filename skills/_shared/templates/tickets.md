# tickets.md template

Used by specify; implement changes Status from `todo` to `done`. Keep headings, table headers, and the `Scope`, `Files`, `Verify` labels as written. Status is always the last column, because the `context` script counts it there.

````markdown
# Tickets

| ID | Ticket | Covers | Blocked by | Status |
|---|---|---|---|---|
| T1 | <short title> | R1 | - | todo |
| T2 | <short title> | R2 | T1 | todo |

## T1 <short title>
- Scope:
  - [ ] <situation> -> <observable result>
- Files: <directories or files expected to change>
- Verify: <command that runs only this ticket's tests, or ->
````
