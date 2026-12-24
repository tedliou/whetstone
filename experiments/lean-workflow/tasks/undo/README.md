# undo

The document model of a text editor. A document is plain data; every edit goes through `apply`, which returns a new document. `npm test` runs the tests.

- Positions are offsets into `text`.
- `selection` is `{ start, end }` with `start <= end`; both always lie inside the text.
- `marks` are ranges with a name, such as search hits and comments: `{ name, start, end }`. They move with the text around them. Text typed at the start of a mark goes before it, text typed at its end goes after it. A mark whose text is deleted completely disappears.
- `revision` goes up by one with every change of the text and never goes down. The autosave uses it to see whether there is something new.
