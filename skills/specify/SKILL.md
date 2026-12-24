---
name: specify
description: Writes a settled plan as one or more specs, each opened as a draft PR whose title and body are the spec and its tickets. Use when asked to write a spec or split one into tickets, or when continuing from align.
argument-hint: "[PR number of a spec to revise]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Specify

Write what is already settled as a spec in a draft PR. Do not interview again. A session that knows nothing else has to be able to build from it.

Rules: [workflow.md](../_shared/workflow.md). Scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok`. Read the code the plan touches.
2. Write the spec from [templates/spec.md](../_shared/templates/spec.md). To revise one, `pr view` it, change what moved, `pr edit` it, and stop.
3. Ask once: is this the right split and spec, and should the PR go ready on its own when it is done (default) or stop at draft? Name the base only when `context` had to guess it.
4. `pr open <branch> <base>` with the spec on stdin, dependencies first.
5. Report the links and invoke implement with the PR numbers. When this conversation is long, suggest `/clear` and `/implement <PR numbers>` instead, since the PRs carry everything.

## Writing it

- One Requirement per behaviour the user sees, each with an Acceptance that someone can check.
- Design holds only decisions that limit how it may be built, each with its reason. Leave the rest to the builder. No file paths or code; they go stale.
- Checks names the few rules that [earn a test](../_shared/workflow.md#what-earns-a-test) and what is checked by running it instead. It is a pointer to the risk, not a list of every case.
- Name a check for a design decision only when a later change could break it without anyone noticing.

## Splitting it

- Default to one spec, built in one session. Split when the parts are worth reviewing or releasing apart.
- A ticket goes through every layer it needs and works on its own. One is often enough; about three is a full spec.
- A spec that needs another one waits for its merge. If the user wants to start before that, use a [stack](../_shared/stacks.md).
- A wide mechanical change goes in steps that each stay green: add the new form, move the callers, remove the old form.
