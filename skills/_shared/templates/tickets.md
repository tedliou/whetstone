# tickets.md template

Used by specify, and not edited after implement starts: a ticket is done when the branch has a commit with its `Refs: T<n>` footer. Keep headings, table headers, and the `Scope`, `Files`, `Verify` labels as written.

Add the `T0` row only when the spec has Domain changes; it applies them and needs no section of its own.

````markdown
# Tickets

| ID | Ticket | Covers | Blocked by |
|---|---|---|---|
| T0 | Apply Domain changes | - | - |
| T1 | <short title> | R1 | T0 |
| T2 | <short title> | R2 | T1 |

## T1 <short title>
- Scope:
  - [ ] <situation> -> <observable result>
- Files: <directories or files expected to change>
- Verify: <command that runs only this ticket's tests, small and medium, or ->
````
