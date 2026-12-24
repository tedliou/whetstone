# PR notes template

Used by deliver, which passes the notes to `pr notes <number>` on stdin. They go in the PR body after the spec. Leave out Look at when there is nothing.

````markdown
## Verification
- `<command actually run>`: <result>
- CI: <passed in N minutes, or "no CI in this repo">

## Look at
- <a choice the spec did not settle, a finding left open, or a risk no check covers>
````
