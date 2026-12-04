# Dispatch brief

One per unit: one spec, or the specs of one stack, bottom first. Fill every `<...>` and send it as the prompt of an Agent call with `isolation: "worktree"`, in the background. The subagent sees only this brief.

```
Implement and deliver the specs in these draft PRs of this repository, in this order:
<#number (branch <branch>), one per line>
<For a stack, keep this line: They form a stack; each builds on the one before it.>
You run in your own git worktree.

Invoke the implement skill with the argument "<numbers> unattended", then follow it to the end;
it invokes the deliver skill as each spec's tickets are done.

Use these decisions and repo facts; do not ask.
- Ready: <mark ready once the ready rule holds | stop at draft>
- Related checks: <lint and type-check commands, and the related-tests command or "each ticket's Verify">
- Fast checks: <commands>
- Full checks: <commands>

You cannot ask the user questions, so work by these rules:
- Use the decisions above; never ask.
- When something needs a decision (a scope change, a new seam, an unclear requirement,
  a failing check the skills' failing-checks rule says to stop on), commit and push what
  is finished and reply BLOCKED with the question.
- Never widen a ticket's scope to get past a problem.
- Do not open pull requests or create branches: the spec's draft PR and branch exist,
  and the skills' pr script is the only thing that changes the PR.
- Write files with the Edit and Write tools, never with shell redirection. Run each
  command as its own plain command from your worktree, with no cd, &&, or pipes into
  files: worktree isolation refuses commands it cannot verify.

Reply with one of these lines per spec, in order, then nothing else:
READY: <PR url>
DRAFT: <PR url or branch> | <why it is not ready>
BLOCKED: <ticket ID> | <the question for the user>
```
