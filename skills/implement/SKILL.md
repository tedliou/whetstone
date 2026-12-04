---
name: implement
description: Builds spec PRs ticket by ticket, test first, one commit per ticket, in parallel subagents when there are several, then hands each to deliver. Use only to implement specs by PR number or all, or after specify; not for ad hoc coding.
argument-hint: "[spec PR number ... | all] [unattended] [subagent]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git fetch *) Bash(git switch *) Bash(git push)
---

# Implement

Build specs one ticket at a time, one commit per ticket. Progress lives in the `Refs: T<n>` commit footers, so a new session picks up where the last one stopped.

Specs, run decisions, branches, commits, PRs, unattended mode, and the question format: [workflow.md](../_shared/workflow.md). With `unattended` in the argument, follow the rules in the dispatch brief, [briefs.md](briefs.md), and never ask. With `subagent` in the argument, or the subagent [Builder](../_shared/workflow.md#run-decisions) settled in this conversation, a single spec is dispatched like several, so this session stays free.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## 1. Load

1. Run `context`. Stop if `git` or `gh` is not `ok`.
2. Specs: the PR numbers or branches in the argument; with `all`, the PRs `pr queue` lists; else the current branch; else ask.
3. Run `pr view` for each to read its spec. A spec whose Depends on names a PR that is not `merged` waits: report it and leave it out of this run. Except in a [stack](../_shared/workflow.md#stacks): when the spec's base is that PR's branch, it stays in the run if that PR is in this run too or is no longer a draft.
4. Use the [run decisions](../_shared/workflow.md#run-decisions) settled in this conversation, else their defaults; do not ask.
5. Find the related, fast, and full check commands ([repo facts](../_shared/workflow.md#repo-facts)).
6. Group the specs into units: specs whose PR base is another spec's branch join that spec's unit, bottom first. Every other spec is a unit of its own.

Then go to section 2 for several units or the subagent builder, or build the one unit here: sections 3 to 5 for each of its specs, bottom first.

## 2. Dispatch

Do no ticket work in this session; it only coordinates.

1. Git checks a branch out in one worktree at a time, so if this worktree is on one of the spec branches, switch it to the base first (stop and ask if `context` shows uncommitted changes).
2. For each unit, fill the brief in [briefs.md](briefs.md). Send all Agent calls in one message, each with `isolation: "worktree"` and in the background.
3. When a subagent reports `BLOCKED`, ask the user its question, then send the answer to that subagent with SendMessage so it continues.
4. A reply without one of the brief's result lines counts as `DRAFT`: the work so far is in the spec branch's commits, pushed or only local, and `/implement <number>` on this machine continues from them.
5. When all have reported, show one table: spec, PR, result (`READY`, `DRAFT` and why, or `BLOCKED` and why). List the worktrees left behind; the user removes them after merging.

## 3. One spec: branch and resume

1. If the current branch is not the spec's branch: if `context` shows uncommitted changes, stop and ask what to do with them. Otherwise `git fetch origin <branch>` and `git switch <branch>`.
2. Done tickets are the IDs on `context`'s `done` line. Uncommitted changes on the branch belong to the next ticket; continue from them.
3. If the spec's base is another spec's branch, run `pr restack <number>`. On `conflict`, follow the Stacks rules in workflow.md.
4. Before the first ticket of this run, run the fast checks on the branch as it is. A failure there existed before your work: report it, or stop as BLOCKED when unattended, instead of fixing it inside this spec.

## 4. Tickets

Repeat until every ticket is done:

1. Take the first ticket that is not done and whose Blocked by are all done. If every open ticket is blocked, report the cycle and stop.
2. T0: write the spec's Domain changes into GLOSSARY.md and the ADR folder, following the [define](../define/SKILL.md) rules. Any other ticket: build it test first, as in [tdd.md](tdd.md), at the seams in the spec's Testing section, inside the ticket's Scope. If it needs more or a new seam, ask the user (extend the ticket, add a ticket, or drop the extra), or in unattended mode stop as BLOCKED.
3. Run the ticket's Verify command and the related checks. Run the fast checks instead when the ticket's Files touch shared core code, an interface between layers, or global config, or when the ticket upgrades a dependency or is a large refactor, rename, or migration: its effects reach past the changed files. Fix failures before committing, following [failing checks](../_shared/workflow.md#failing-checks). Tests that need an environment this machine lacks are left to CI; note them for deliver. The full checks run once, in CI after deliver's push.
4. Commit with the [commit](../commit/SKILL.md) skill: only this ticket's files, footer `Refs: T<n>`. This commit is what marks the ticket done. Do not push; when the run stops before deliver, push first, as the [pull request rules](../_shared/workflow.md#pull-requests) say.

## 5. Finish

When every ticket is done, invoke the deliver skill with the PR number (and `unattended` when you are unattended). In a stack, deliver each layer below the top through step 9, its push and the background CI wait, then go on to the next spec of the unit; after the top layer's push, finish deliver from step 10 for each layer, bottom first ([Stacks](../_shared/workflow.md#stacks)). Report a short table of ticket, status, and commit, plus anything left: blocked tickets, skipped checks, uncommitted files.
