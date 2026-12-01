# pr-notes.md template

Used by deliver. `pr-sync` appends this file to the PR body after the spec. Keep headings and table headers as written.

````markdown
## Verification
- [x] `<command actually run>`: <result>
- [x] CI: <passed, or "no CI in this repo">
<before and after evidence when the change is visible>

## Review notes
| Axis | Note |
|---|---|
| <Standards or Spec> | <a judgement finding left for a human> |
````

Write `None` under Review notes, instead of the table, when nothing is left.
