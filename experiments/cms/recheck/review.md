The answer of the reviewer (a fresh subagent that saw only the diff and the spec):

1. R2 is only half met. `replace('\n', ' ')` changes the first line break only, and leaves `\r`: `add "a\nb\nc"` lists as two lines, and `add "a\r\nb"` keeps a carriage return. Titles saved before this change with a line break also still take two lines in `list`.

Everything else matches the spec.
