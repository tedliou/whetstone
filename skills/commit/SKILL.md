---
name: commit
description: Commits only the files a change touched, with a Conventional Commits message passed on stdin. Use when asked to commit, and by implement and deliver.
argument-hint: "[what the change is about]"
allowed-tools: Bash(git status *) Bash(git diff *) Bash(git add *) Bash(git commit *)
---

# Commit

The single home of the commit message format. When to commit and what goes in each commit: [workflow.md](../_shared/workflow.md#commits).

## Steps

1. Read `git status --porcelain` and `git diff` (staged and unstaged). Decide which paths belong to this change. Leave unrelated changes alone and mention them in your report. If nothing belongs to this change, say so and stop.
2. Stage those paths by name: `git add -- <path> ...`. If a file mixes this change with unrelated edits, ask the user before staging it.
3. Commit with the message on stdin: `git commit -F -`, fed by a bash here-doc or a piped PowerShell here-string. This avoids quoting problems and over-long temp file paths on Windows.
4. If a hook fails, read its output, fix the cause, stage again, and make a new commit. Never pass `--no-verify`, and never amend a commit that is already pushed.
5. Report one line: short hash and subject.

## Message

```
type(scope): summary

Why the change was needed, when the diff does not make it obvious.

Refs: T2
```

| Part | Rule |
|---|---|
| type | feat, fix, refactor, perf, test, docs, build, ci, chore. A breaking change adds `!` after the type and a `BREAKING CHANGE:` footer. |
| scope | The module or area; optional. |
| summary | Imperative, no trailing period, under 72 characters. |
| body | Wrapped at 72. Skip it for small, obvious changes. |
| footers | `Refs: T<n>` for a ticket commit, then any attribution lines the user or the harness asks for, all in one final block with no blank line inside it. Git reads only the last paragraph as trailers, so a blank line before the attribution lines hides `Refs`. |

Type, scope, and footer keys stay in English; summary and body follow the user's language.
