---
name: inspect
description: Reviews a commit range with a fresh reviewer, for bugs and for fit with its spec. Use when asked to inspect a branch, PR, or commit range against its spec, and by deliver.
argument-hint: "[range or PR number]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git fetch *) Bash(git diff *) Bash(git log *)
---

# Inspect

One review by a reader who has not seen how the code was written.

1. The range: the argument, a PR's base and head, else `origin/<base>...HEAD`. The spec: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/pr.sh" view <n>` (PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/pr.ps1" view <n>`), if there is one.
2. Send one subagent this brief, filled in:

```
Review `git diff <range>` in this repository. You did not write it. Edit nothing.
Spec: <the full text from pr view, or "none">

Report only problems that matter to someone using or maintaining this:
- a bug, a security hole, or data that can be lost or leaked;
- a requirement that is missing or wrong, or behaviour nobody asked for;
- a rule in CLAUDE.md that is broken;
- a test that does not earn its place: it checks wording, constants, or the
  implementation, repeats another test, or makes CI slow without need;
- a serious risk that no test and no type check would catch.
Skip style. Do not ask for tests of cases that cannot happen. Confirm each finding in the code.

One line each: <file>:<line> <must-fix|judgement> <problem>. Fix: <fix>.
Nothing found: none
```

3. Return the lines. Called by the user, ask which to fix.
