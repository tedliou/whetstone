---
name: commit
description: Commits only the files a change touched, with a Conventional Commits message passed on stdin. Use when asked to commit, and by implement and deliver.
argument-hint: "[what the change is about]"
allowed-tools: Bash(git status *) Bash(git diff *) Bash(git add *) Bash(git commit *)
---

# Commit

1. Read `git status --porcelain` and the diff. Stage only this change's paths, by name, and mention what you left alone. Ask before staging a file that mixes in unrelated edits.
2. `git commit -F -` with the message on stdin, which avoids quoting and path-length problems on Windows. When a hook fails, fix the cause and commit again.
3. Report the short hash and subject.

```
type(scope): summary

Why the change was needed, when the diff does not make it obvious.

Refs: T2
```

- type: feat, fix, refactor, perf, test, docs, build, ci, chore. A breaking change adds `!` and a `BREAKING CHANGE:` footer.
- summary: imperative, no full stop, under 72 characters. Type, scope, and footer keys stay in English; the rest follows the user's language.
- `Refs: T<n>` and attribution lines go in one last block with no blank line inside, or git does not read them as trailers and the ticket does not count as done.
