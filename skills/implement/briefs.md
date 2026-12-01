# Dispatch brief

One per spec. Fill every `<...>` and send it as the prompt of an Agent call with `isolation: "worktree"`, in the background. The subagent sees only this brief.

```
Implement and deliver the spec "<slug>" in this repository. You run in your own git worktree.

Invoke the implement skill with the argument "<slug> unattended", then follow it to the end;
it invokes the deliver skill when every ticket is done. The spec is in
<main worktree>/.local/specs/<slug>/.

The user already made these run decisions. Use them; do not ask.
- Base: <base>
- Branch: <branch>
- Ready: <mark ready once the ready rule holds | stop at draft>
- Fast checks: <commands>
- Full checks: <commands>

You cannot ask the user questions. When something needs a decision, commit and push
what is finished and stop, as the skills' unattended rules say.
Work only inside your own worktree: never cd elsewhere, and read the spec files by
the absolute paths above.

Reply with exactly one of these lines, then nothing else:
READY: <PR url>
DRAFT: <PR url or branch> | <why it is not ready>
BLOCKED: <ticket ID> | <the question for the user>
```
