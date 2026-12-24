# fix(report): count orders placed on the last day of the range

## Problem
Finance ran the March report on 1 April. The total was lower than the bank's. Every order placed on 31 March after midnight is missing.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | A report includes orders placed at any time on its last day. | An order at `2026-03-31T18:20:00Z` is in the report from `2026-03-01` to `2026-03-31`; one at `2026-04-01T00:00:00Z` is not. |
| R2 | Everything in this app that takes a range of days treats that range the same way. | The same range gives the same days everywhere. |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Include the whole last day | R1, R2 |
