---
name: inspect
description: Inspects a commit range on two separate axes, code quality through the built-in /code-review and spec fit through a subagent. Use when asked to inspect a branch, PR, or commit range against its spec, and by deliver.
argument-hint: "[range or PR number] [spec slug]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Inspect

Two independent reviews of one diff, reported side by side and never merged:

- Code: correctness bugs and CLAUDE.md rules, by Claude Code's built-in `/code-review`.
- Spec: does the code do what the spec asks, no more and no less? Nothing else checks this, so whetstone keeps its own reviewer for it.

A change can pass one and fail the other, so neither report may hide the other.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## 1. Pin the range

- Run `context`.
- From the argument: a ref (`main`, a SHA, a tag) means `<ref>...HEAD`; `A..B` is used as given; a PR number: read its base with `gh api repos/{owner}/{repo}/pulls/<n> --jq .base.ref`, run `git fetch origin <base> pull/<n>/head:refs/remotes/origin/pr/<n>`, and use `origin/<base>...origin/pr/<n>`. Without an argument use `origin/<base>...HEAD`, with base from `context`.
- Check the range resolves and the diff is not empty before starting anything. Note `git log --oneline` for it.

## 2. Find the spec

The slug argument, else the `current` line. The spec is `<main>/.local/specs/<slug>/spec.md` with `tickets.md` beside it. With no spec, skip the Spec review and say so.

## 3. Run both reviews in parallel

In one message:

- Code: invoke the `code-review` skill with the range as its target. If it is not available, say so and continue with the Spec review alone.
- Spec: an Agent call with `model: "sonnet"` and the brief in [briefs.md](briefs.md). Without the Agent tool (inside a subagent), do the Spec review yourself with the same brief, after the code review, and say so in the report.

Wait for both before writing anything.

## 4. Report

```
## Code
- src/export.ts:42 must-fix Off-by-one: the last row is never written. Fix: loop to rows.length.
- src/order.ts:10 judgement Duplicates formatPrice in money.ts. Fix: reuse it.

## Spec
- src/cli.ts:30 must-fix R2 "100k rows start downloading within 5 s": loads every row first. Fix: stream rows.

Code: 2 (1 must-fix). Spec: 1 (1 must-fix).
```

- One finding per line: location, `must-fix` or `judgement`, the rule, requirement, or bug, the problem, the fix.
- Code findings: a correctness bug or a broken CLAUDE.md rule is `must-fix`; reuse, simplification, and efficiency cleanups are `judgement`.
- Keep the headings, `must-fix`, and `judgement` as written. Do not rerank or merge across the two axes. "No findings" is a valid result.
- Called by the user: end by asking which findings to fix. Called by deliver: return the report and let deliver act.
