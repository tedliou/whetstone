# feat(fee): calculate the parking fee

## Problem
The car park still works out fees by hand at the exit.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | `parkingFee(entry, exit, options)` is exported from `src/index.js` and returns the fee in whole dollars. `entry` and `exit` are Dates; all times are UTC. | A stay from 09:00 to 10:30 costs 80. |
| R2 | The first 15 minutes are free. A stay longer than 15 minutes is charged from its first minute. | 15 minutes costs 0, 16 minutes costs 40. |
| R3 | Each started hour costs 40, counted from the entry time. | 60 minutes costs 40, 61 minutes costs 80. |
| R4 | A UTC calendar day never costs more than 200. An hour belongs to the calendar day in which it starts. | 08:00 to 20:00 on one day costs 200. |
| R5 | A stay across midnight is capped per calendar day. | 20:00 to 06:00 the next day: 4 hours before midnight cost 160, 6 hours after cost 200 (capped), total 360. |
| R6 | `options.member` gives 10% off the total after caps, rounded down to a whole dollar. | A member staying 09:00 to 10:00 pays 36. |
| R7 | An exit before the entry throws a `RangeError`. | `parkingFee(later, earlier)` throws. |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Fee for one day | R1, R2, R3, R4, R7 |
| T2 | Stays across midnight and member discount | R5, R6 |
