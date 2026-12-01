---
name: inspect
description: Inspects a commit range on two separate axes, repo standards and spec fit, with one subagent each. Use when asked to inspect or check a branch, PR, or commit range against its spec, and by deliver.
argument-hint: "[range or PR number] [spec slug]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Inspect

Two independent reviews of one diff, reported side by side and never merged:

- Standards: does the code follow the repo's written rules (plus a small smell baseline)?
- Spec: does the code do what the spec asks, no more and no less?

A change can pass one and fail the other, so neither report may hide the other.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## 1. Pin the range

- Run `context`.
- From the argument: a ref (`main`, a SHA, a tag) means `<ref>...HEAD`; `A..B` is used as given; a PR number: read its base with `gh pr view <n> --json baseRefName`, run `git fetch origin <base> pull/<n>/head:refs/remotes/origin/pr/<n>`, and use `origin/<base>...origin/pr/<n>`. Without an argument use `origin/<base>...HEAD`, with base from `context`.
- Check the range resolves and the diff is not empty before spawning anything. Note `git diff --stat` and `git log --oneline` for it.

## 2. Find the spec

The slug argument, else the `current` line. The spec is `<main>/.local/specs/<slug>/spec.md` with `tickets.md` beside it. With no spec, skip the Spec review and say so; for a correctness review without a spec, point the user to the built-in `/code-review`.

## 3. Find the standards

Collect the files that say how code should be written: CLAUDE.md files (root and nested), CONTRIBUTING.md, style or standards docs, and the ADRs that touch the changed areas. Rules a linter or formatter already enforces do not count.

## 4. Run both reviewers in parallel

Fill the briefs in [briefs.md](briefs.md) and send both Agent calls in one message:

| Reviewer | model | Gets |
|---|---|---|
| Standards | `haiku` | range, commit list, standards file paths, smell baseline |
| Spec | `sonnet` | range, commit list, spec and tickets paths |

Wait for both before writing anything.

## 5. Report

```
## Standards
- src/export.ts:42 must-fix CLAUDE.md "no default exports": default export added. Fix: named export.
- src/order.ts:10 judgement Feature Envy: reads five fields of Order. Fix: move to Order.

## Spec
- src/cli.ts:30 must-fix R2 "100k rows start downloading within 5 s": loads every row first. Fix: stream rows.

Standards: 2 (1 must-fix). Spec: 1 (1 must-fix).
```

- One finding per line: location, `must-fix` or `judgement`, the rule or requirement quoted, the problem, the fix.
- Keep the headings, `must-fix`, and `judgement` as written. Do not rerank or merge across the two axes. "No findings" is a valid result.
- Called by the user: end by asking which findings to fix. Called by deliver: return the report and let deliver act.
