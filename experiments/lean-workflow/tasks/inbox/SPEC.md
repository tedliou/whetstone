# feat(inbox): render the inbox panel

## Problem
The inbox only has single items. Users need the whole panel, with a count and clear loading, empty, and error states.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | `renderInbox(state, now)` in `src/inbox.js` returns the panel HTML: `<section class="inbox">` with an `<h2>` that holds the title "Inbox". `state` is `{ status, items, error }`; `now` is a Date. | The heading is always there, whatever the status. |
| R2 | `status: 'loading'` shows "Loading your notifications…" in `<p class="loading">`. | No list and no badge. |
| R3 | `status: 'error'` shows "We couldn't load your notifications." in `<p class="error">`, then the text of `state.error` if there is one, and a `<button data-action="retry">` that says "Try again". `state.error` comes from the server and is not trusted. | An error text with HTML in it is shown as text. |
| R4 | `status: 'ready'` with no items shows "You're all caught up" in `<p class="empty">`. | No list and no badge. |
| R5 | `status: 'ready'` with items shows them in `<ul>`, newest first, each through `renderItem`. The given array is not changed. | Items given oldest first come out newest first. |
| R6 | When there are unread items, the heading has `<span class="badge">` with their number, or "99+" above 99, and an `aria-label` that says "1 unread notification" or "12 unread notifications" with the exact number. | 100 unread: badge "99+", label "100 unread notifications". No unread: no badge. |
| R7 | Each item shows its age in `<time datetime="<at>">`: "Just now" under 1 minute, "5 min ago" under 1 hour, "3 hr ago" under 24 hours, else the date as `2026-03-02` (UTC). Numbers are rounded down. | 59 minutes is "59 min ago", 60 minutes is "1 hr ago". |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Panel with loading, error, and empty states | R1, R2, R3, R4 |
| T2 | List, badge, and item age | R5, R6, R7 |
