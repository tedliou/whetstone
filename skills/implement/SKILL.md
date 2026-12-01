---
name: implement
description: Builds one or more specs ticket by ticket, test first, one commit per ticket, pushing to a draft PR as it goes, then hands each spec to deliver. Several independent specs run in parallel subagents. Use only when asked to implement specs by slug or when continuing from specify, not for ad hoc coding.
argument-hint: "[spec slug ...] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git fetch *) Bash(git switch *) Bash(git push)
---

# Implement

Build specs one ticket at a time, one commit per ticket. Progress lives in `tickets.md` and in the `Refs: T<n>` commit footers, so a new session picks up where the last one stopped.

Files, run decisions, branches, commits, PRs, unattended mode, and the question format: [workflow.md](../_shared/workflow.md). With `unattended` in the argument, follow its unattended rules and never ask.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## 1. Load

1. Run `context`. Stop if `git` is not `ok`.
2. Specs: the slugs in the argument; else the `current` line; else ask, listing the `spec` lines.
3. Read each spec's `spec.md` and `tickets.md`, rebuilding them from the branch's PR when they are missing ([how](../_shared/workflow.md#pull-requests)). A spec whose Depends on names a spec with no merged PR (`gh api "repos/{owner}/{repo}/pulls?state=closed&head={owner}:<that branch>" --jq '.[0].merged_at'` prints nothing) waits: report it and leave it out of this run.
4. Settle the [run decisions](../_shared/workflow.md#run-decisions) not already settled in this conversation, in one question.
5. Find the fast and full check commands ([repo facts](../_shared/workflow.md#repo-facts)).

Then go to section 2 for several specs, or section 3 for one.

## 2. Several specs: dispatch

Do no ticket work in this session; it only coordinates.

1. For each spec, fill the brief in [briefs.md](briefs.md). Send all Agent calls in one message, each with `isolation: "worktree"` and in the background.
2. When a subagent reports `BLOCKED`, ask the user its question, then send the answer to that subagent with SendMessage so it continues.
3. When all have reported, show one table: spec, PR, result (`READY`, `DRAFT` and why, or `BLOCKED` and why). List the worktrees left behind; the user removes them after merging.

## 3. One spec: branch and resume

1. If the current branch is not this spec's branch: if `context` shows uncommitted changes, stop and ask what to do with them. Otherwise create the branch ([branches](../_shared/workflow.md#branches)).
2. Reconcile `tickets.md` with git. List the ticket commits with `git log --format="%h %(trailers:key=Refs,valueonly)" origin/<base>..HEAD`, then:
   - a ticket with a commit is `done`;
   - a `done` ticket with no commit goes back to `todo`;
   - a `doing` ticket with uncommitted changes continues from them.

## 4. Tickets

Repeat until no ticket is `todo` or `doing`:

1. Take the `doing` ticket, else the first `todo` ticket whose Blocked by are all `done`. If every open ticket is blocked, report the cycle and stop. Set it to `doing`.
2. T0: write the spec's Domain changes into GLOSSARY.md and the ADR folder, following the [define](../define/SKILL.md) rules. Any other ticket: build it test first, as in [tdd.md](tdd.md), at the seams in the spec's Testing section, inside the ticket's Scope. If it needs more or a new seam, ask the user (extend the ticket, add a ticket, or drop the extra), or in unattended mode stop as BLOCKED.
3. Run the ticket's Verify command, then the fast checks. Fix failures before committing. The full checks run once, in deliver.
4. Commit with the [commit](../commit/SKILL.md) skill: only this ticket's files, footer `Refs: T<n>`.
5. Set the ticket to `done`.
6. Push: after the first ticket commit, `pr-sync <slug> <base>` opens the draft PR; after later ones, `git push`. Skip when the run decision keeps the branch local.

## 5. Finish

When every ticket is `done`, invoke the deliver skill with the slug (and `unattended` when you are unattended). Report a short table of ticket, status, and commit, plus anything left: blocked tickets, skipped checks, uncommitted files.
