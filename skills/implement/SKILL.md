---
name: implement
description: Builds spec PRs in this session, one commit per ticket, then hands each to deliver. Use only to implement specs by PR number or all, or after specify; not for ad hoc coding.
argument-hint: "[spec PR number ... | all] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git fetch *) Bash(git switch *) Bash(git push)
---

# Implement

Build each spec in this session, from start to finish, then the next one. One agent that knows the whole change is faster than several that have to be merged; do not split a spec over subagents.

Rules: [workflow.md](../_shared/workflow.md). Scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Start

1. Run `context`. Stop if `git` or `gh` is not `ok`, or if there are uncommitted changes that are not this spec's.
2. Specs: the PR numbers in the argument; with `all`, those `pr queue` lists; else the current branch. Read each with `pr view`. Leave out one that depends on a PR not merged yet, and say so, unless its base is that PR's branch ([stacks](../_shared/stacks.md)).
3. `git fetch origin <branch>` and `git switch <branch>`. Tickets on `context`'s `done` line are finished; go on from the next one.
4. Run the project's checks once. A failure that is already there is reported, not fixed in this spec.

## Build

1. Read the spec and all the code it touches, and settle the design of the whole change before writing any of it.
2. Write each ticket in the simplest form that meets its requirements, in the style of the code around it. Apply the spec's Domain changes with the first one.
3. Add the tests that [earn their place](../_shared/workflow.md#what-earns-a-test) after the code they cover. For a bug, turn this around: first one test that shows it, then find the cause and everywhere else it occurs, then fix it.
4. Run the checks and commit the ticket ([commits](../_shared/workflow.md#commits-and-branches)).

Do what the spec asks and no more. When it needs something it does not say, take the choice that is easy to change later and note it for the PR; ask only when the answer would change a requirement.

When every ticket is done, invoke deliver with the PR number, and with `unattended` if it was given.
