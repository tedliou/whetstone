# PR notes template

Used by deliver, which passes the notes to `pr-sync <slug> <base> -` on stdin; they are not saved to a file. `pr-sync` puts them in the PR body after the spec. Keep headings and table headers as written.

````markdown
## Verification
- [x] `<command actually run>`: <result>
- [x] CI: <passed in N minutes, or "no CI in this repo">
- Left to CI: <large tests this machine could not run, or omit the line>
<before and after evidence when the change is visible>

## Review notes
| Axis | Note |
|---|---|
| <Code or Spec> | <a judgement finding left for a human> |
````

Write `None` under Review notes, instead of the table, when nothing is left.
