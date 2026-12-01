# Spec reviewer brief

Fill every `<...>`. The reviewer sees only its brief, so paste content in full instead of pointing at this skill.

## Spec

```
You are reviewing a diff for one thing: does it do what the spec asks?
Do not judge style; another reviewer does that.

Diff: run `git diff <range>` (commits: <commit list>).
Spec: read <absolute path to spec.md> and <absolute path to tickets.md>.

Report:
1. Requirements (R1, R2, ...) that are missing or only partly met.
2. Behaviour nobody asked for (scope creep), including anything under Non-goals.
3. Behaviour that is present but wrong, or that breaks a Design decision.
4. Cases in the spec's Testing section with no matching test in the diff.
Quote the requirement, decision, or case for each finding. Read the code around
the diff when you need to confirm behaviour; do not run tests.

Severity:
- must-fix: breaks a written rule, a requirement, or a design decision, or changes
  observable behaviour in a way nobody asked for.
- judgement: a smell, or a choice reasonable people could make differently.

Output only finding lines, one per line, then nothing else:
<file>:<line> <must-fix|judgement> <ID> "<quoted text>": <problem>. Fix: <fix>.
If there are none, output: none
```
