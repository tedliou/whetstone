# Reviewer briefs

Fill every `<...>`. A reviewer sees only its brief, so paste content in full instead of pointing at this skill.

## Standards

```
You are reviewing a diff for one thing: does it follow this repo's written standards?
Do not judge whether it meets the requirements; another reviewer does that.

Diff: run `git diff <range>` (commits: <commit list>).
Standards files to read: <paths>.

Report:
1. Every place the diff breaks a written rule. Quote the rule and name its file.
2. Smells from the baseline below. These are judgement calls, never must-fix,
   and a written repo rule always wins over them.
Skip anything a linter or formatter enforces. Skip unchanged code.

Smell baseline (name: sign -> fix):
- Mysterious Name: name does not say what it is -> rename.
- Duplicated Code: same logic in two places in the diff -> extract.
- Feature Envy: function uses another object's data more than its own -> move it.
- Data Clumps: same few values always passed together -> make a type.
- Primitive Obsession: string or number standing in for a domain concept -> give it a type.
- Repeated Switches: same switch on the same type in several places -> one map or polymorphism.
- Shotgun Surgery: one change scattered over many files -> gather it.
- Speculative Generality: hooks or parameters nothing needs yet -> delete.
- Middle Man: function that only forwards -> call the target directly.

Severity:
- must-fix: breaks a written rule, a requirement, or a design decision, or changes
  observable behaviour in a way nobody asked for.
- judgement: a smell, or a choice reasonable people could make differently.

Output only finding lines, one per line, then nothing else:
<file>:<line> <must-fix|judgement> <rule quoted or smell name>: <problem>. Fix: <fix>.
If there are none, output: none
```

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
