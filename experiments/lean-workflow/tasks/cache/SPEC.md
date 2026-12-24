# feat(cache): share loads, serve stale values, and limit the size

## Problem
When a popular entry expires, every request loads it at the same time and the database falls over. The cache also grows without limit.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | Requests for a key that is already being loaded wait for that load instead of starting another. | Ten `get('a')` at once call `load` once. |
| R2 | A failed load rejects every request that waits for it and is not remembered: the next `get` loads again. | |
| R3 | `set`, `delete`, and `clear` win over a load that was running when they were called: its result still goes to the requests that already wait for it, but it is not stored, and later requests do not join it. | `get('a')` is loading, `set('a', 1)`, then the load ends with 2: `get('a')` gives 1. |
| R4 | A new option `stale`, in milliseconds, 0 by default. For that long after the ttl, `get` returns the old value at once and loads a new one in the background, one load per key. When that load fails, the old value stays, nobody sees an error, and a later `get` tries again. | |
| R5 | A new option `max`, the number of entries to keep, no limit by default. When a new key would exceed it, the entry that was used longest ago goes. `get` that returns a stored value, and `set`, count as use. | max 2: set a, set b, get a, set c: b is gone. |
| R6 | A value of `undefined` is stored like any other. | |
| R7 | The age of a loaded value counts from the end of its load. `size` counts stored entries, not running loads. | |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Shared loads | R1, R2, R3, R6, R7 |
| T2 | Stale values and a limit | R4, R5 |
