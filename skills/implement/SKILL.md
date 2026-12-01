---
name: implement
description: Implements a spec's tickets in order on the spec branch, test first, one commit per ticket, after opening the branch and a draft PR. Use only when asked to implement a spec by slug or when continuing from specify, not for ad hoc coding.
argument-hint: "[spec slug]"
---

# Implement

Build one spec's tickets on its branch, one at a time, one commit per ticket. Progress lives in `tickets.md`, so running this again later picks up where it stopped.

Files, branches, commits, PRs, and the question format: [workflow.md](../_shared/workflow.md). Shared scripts: `${CLAUDE_SKILL_DIR}/../_shared/scripts/` (how to run them: [workflow.md](../_shared/workflow.md#scripts)).

## 1. Load

1. Run `context`. Stop if `git` is not `ok`.
2. Pick the spec: the argument; else the `spec` line whose slug the current branch name ends with; else ask, listing the `spec` lines.
3. Read `<main>/.local/specs/<slug>/spec.md` and `tickets.md`.
4. Find the check commands ([repo facts](../_shared/workflow.md#repo-facts)).

## 2. Branch and draft PR

Skip this step when the current branch is already the spec branch.

Work out the base and branch name ([repo facts](../_shared/workflow.md#repo-facts)), then ask one question with these options:

- Create `<branch>` from `origin/<base>`, push it, and open a draft PR into `<base>` (recommended when `gh` is `ok`).
- Create the branch only; open the PR later with ship.
- Stay on the current branch.

When `context` shows uncommitted changes, name them in the question: they come along to the new branch.

Then, as approved:

1. `git fetch origin <base>` and `git switch -c <branch> origin/<base>`.
2. If the spec has Domain changes, write them into GLOSSARY.md and the ADR folder following the [define](../define/SKILL.md) rules, and commit only those files as `docs(domain): <summary>`. With no Domain changes and a PR to open, make the empty `chore: start <slug>` commit ([why](../_shared/workflow.md#commits)).
3. For the PR: `pr-sync <slug> <base>`. Report the URL.

## 3. Tickets

Repeat until no ticket is `todo`:

1. Take the first `todo` ticket whose Blocked by tickets are all `done`. If every `todo` ticket is blocked, report the cycle and stop.
2. Implement it test first, as in [tdd.md](tdd.md), at the seams in the spec's Testing section. Stay inside the ticket's Scope. If it needs more, or a new seam, stop and ask: extend this ticket, add a new ticket, or drop the extra work.
3. Run the ticket's Verify command, then the full test suite and the other checks. Fix failures before committing.
4. Commit with the [commit](../commit/SKILL.md) skill: only this ticket's files, one commit.
5. Set the ticket's Status to `done` in `tickets.md`.

Do not push during this loop; ship pushes once at the end.

## 4. Finish

Report a short table:

| Ticket | Status | Commit |
|---|---|---|

Add anything left: blocked tickets, uncommitted files, skipped checks. If every ticket is `done`, ask whether to continue with ship. On yes, invoke it; that answer also approves the push.
