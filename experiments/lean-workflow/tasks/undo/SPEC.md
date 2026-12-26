# feat(undo): undo and redo

## Problem
A wrong edit cannot be taken back.

## Requirements
| ID | Requirement | Acceptance |
|---|---|---|
| R1 | `undo(doc)` and `redo(doc)` are exported from `src/index.js`. Undo takes back the last step, redo does it again. With nothing to undo or redo they return the same document. | |
| R2 | Undo brings back the text, the selection from just before the step, and marks the step had removed or shortened. Redo brings back the state right after the step. | Select "world", type "x", undo: "world" is there and selected. |
| R3 | One call of `type`, `backspace`, or `replaceAll` is one step, with one exception: single characters typed directly after each other form one step. A new step starts after a space or a line break was typed, after the selection was moved, and after any other command. | Typing `a`, `b`, space, `c` and then undo leaves `ab `. |
| R4 | A new edit after an undo clears what could be redone. Moving the selection or adding a mark does not. | |
| R5 | Marks added after a step stay when that step is undone or redone, moved with the text as usual. | Type "abc", mark "b" in the older text behind it, undo: the mark is still on its "b". |
| R6 | Everything the README says about documents stays true. | |
| R7 | At most 100 steps are kept; the oldest go first. A document can still be saved with `JSON.stringify` and used after `JSON.parse`, undo included. | |

## Tickets
| ID | Ticket | Covers |
|---|---|---|
| T1 | Undo and redo | R1, R2, R4, R5, R6, R7 |
| T2 | Typing as one step | R3 |
