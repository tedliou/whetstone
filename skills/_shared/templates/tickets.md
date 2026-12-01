# tickets.md template

Used by specify; implement moves Status from `todo` to `doing` to `done`. Keep headings, table headers, and the `Scope`, `Files`, `Verify` labels as written. Status is always the last column, because the `context` script counts it there.

Add the `T0` row only when the spec has Domain changes; it applies them and needs no section of its own.

````markdown
# Tickets

| ID | Ticket | Covers | Blocked by | Status |
|---|---|---|---|---|
| T0 | Apply Domain changes | - | - | todo |
| T1 | <short title> | R1 | T0 | todo |
| T2 | <short title> | R2 | T1 | todo |

## T1 <short title>
- Scope:
  - [ ] <situation> -> <observable result>
- Files: <directories or files expected to change>
- Verify: <command that runs only this ticket's tests, small and medium, or ->
````
