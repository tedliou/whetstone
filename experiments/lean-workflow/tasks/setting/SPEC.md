# feat(settings): add line height and word wrap

## Problem
Long lines run off the screen, and some users find the lines too tight.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | A `lineHeight` setting, a number, 1.5 by default. The panel labels it "Line height" with a number input. | The CSS has `line-height: 1.5;`. |
| R2 | A `wordWrap` setting, a boolean, true by default. The panel labels it "Wrap long lines" with a checkbox that is checked when it is on. | On: the CSS has `white-space: pre-wrap;`. Off: `white-space: pre;`. |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Line height and word wrap | R1, R2 |
