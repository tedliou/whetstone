# feat(client): retry requests that can succeed later

## Problem
One short outage of the API makes the nightly import fail.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | `getJson` tries again when `fetch` itself rejects, or the status is 429 or 5xx. Any other status throws at once. | A 503 followed by a 200 returns the body. A 404 is asked once. |
| R2 | At most 4 attempts in total. After the last one, the last error is thrown: the `HttpError`, or what `fetch` rejected with. | Always 500: `fetch` is called 4 times, then `HttpError` 500. |
| R3 | It waits 1 s before the 2nd attempt, 2 s before the 3rd, and 4 s before the 4th. | The waits are 1000, 2000, 4000 ms. |
| R4 | A 429 or 503 with a `Retry-After` header in whole seconds waits that long instead, but never more than 30 s. A header in any other form is ignored. | `Retry-After: 7` waits 7000 ms; `Retry-After: 120` waits 30000 ms. |
| R5 | `options.signal` is passed to `fetch`. When it aborts, no further attempt is made, a wait that is running ends right away, and the promise rejects with the signal's reason. | Aborting during a wait rejects at once. |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Retry with backoff | R1, R2, R3 |
| T2 | Retry-After and abort | R4, R5 |
