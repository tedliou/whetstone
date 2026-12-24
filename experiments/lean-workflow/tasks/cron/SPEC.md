# feat(cron): find the next time a job runs

## Problem
Jobs are started by hand because nothing works out when a cron expression is due.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | `nextRun(expression, after, timeZone)` is exported from `src/index.js` and returns the first Date later than `after` at which the job runs, or `null` when there is none in the next 5 years. The expression is about the wall clock in `timeZone`. A run is always at second 0. | `0 9 * * *` after 09:00:00 exactly is the next day at 09:00. |
| R2 | Five fields: minute 0-59, hour 0-23, day of month 1-31, month 1-12, weekday 0-7, where 0 and 7 are both Sunday. Each is a comma-separated list of `*`, `n`, `a-b`, `*/s`, or `a-b/s`. Months and weekdays can also be written `jan`..`dec` and `sun`..`sat`, in any letter case, also in ranges. | `*/15 8-10 * jan,jul mon-fri` |
| R3 | When both the day of month and the weekday are restricted (neither is `*`), the job runs on days that match either one. When one of them is `*`, only the other counts. | `0 0 13 * 5` runs on every 13th and on every Friday. |
| R4 | Anything else is an error: a wrong number of fields, a value out of range, a range that runs backwards, a step of 0, text that is not in the list above. The message names the field. | `61 * * * *` throws an error with `minute` in it. |
| R5 | When the clocks go forward, a run whose wall time is skipped does not happen that day, unless the job has `*` or a step as its hour: then it simply goes on with the next time that exists. | `30 2 * * *` in Europe/Berlin has no run on 2026-03-29. |
| R6 | When the clocks go back, a wall time that happens twice counts once, at its first occurrence, unless the hour field is `*` or has a step: then both count. | `30 2 * * *` in Europe/Berlin runs once on 2026-10-25, at 00:30 UTC. `30 * * * *` runs at 00:30 and 01:30 UTC. |
| R7 | It answers within a second, also for `0 0 29 2 *` and for expressions that never match, such as `0 0 31 2 *`. | |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Read the expression | R2, R4 |
| T2 | Find the next run | R1, R3, R5, R6, R7 |
