---
name: specify
description: Writes a settled plan as one or more specs, each opened as a draft PR whose title and body are the spec and its tickets, then settles how to run them. Use when asked to write a spec or split one into tickets, or when continuing from align.
argument-hint: "[PR number of a spec to revise] [proposal]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Specify

Turn what is already settled (this conversation, the code, an existing spec) into specs, each a draft PR. Do not interview again.

Specs, run decisions, and the question format: [workflow.md](../_shared/workflow.md).

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok`: a spec lives in a PR.
2. Explore the code you have not seen yet. Use GLOSSARY.md terms and respect the ADRs in the area.
3. Split the plan into specs and each spec into tickets (rules below). When a spec depends on another, run `pr stack` with no numbers to learn whether the [stack](../_shared/workflow.md#stacks) decision can be offered. To revise an existing spec, `pr view` it, change only what moved, `pr edit` it, and stop.
4. Ask once, in one AskUserQuestion call, with your recommendation for each:
   - the split: specs, their Depends on, and each spec's tickets table (use option previews);
   - the test seams, unless align settled them;
   - the [run decisions](../_shared/workflow.md#run-decisions).
   Iterate on whatever the user changes.
5. For each spec, write it from [templates/spec.md](../_shared/templates/spec.md) and run `pr open <branch> <base>` with it on stdin. Open a spec before the ones that depend on it, so their Depends on can name its PR number. In a stack, each spec's base is the branch of the spec below; after opening them, run `pr stack <bottom> <next> [<top>]`. If linking fails, retarget nothing: say so, and the upper specs wait for the merge.
6. Report the PR links. If this conversation is already long, suggest `/clear` and then `/implement <PR numbers>`, since the PRs carry everything; add `subagent` to that command when the Builder decision is a subagent. Otherwise invoke implement with the PR numbers, and `subagent` when that was the decision.

With `proposal` in the argument (architect or gate calling on their own), skip step 4: decide the split by the rules below, open each spec with `pr open <branch> <base> proposal`, and only report the links. Nothing builds a proposal until the user removes its label.

## Writing a spec

- Say each fact once, in the section it belongs to, with its reason next to it.
- One Requirement per user-visible behaviour. Each has an Acceptance a person or a test can check. Edge and failure cases go in Testing, not as extra Requirements.
- Design holds only decisions that constrain implementation: module boundaries, interfaces, schema and API contracts, existing behaviour that must stay. Mention a rejected alternative only inside the reason of the decision that beat it. Fill each Check as [design checks](../_shared/workflow.md#design-checks) says.
- No file paths or code; they go stale. A short type shape or a Mermaid diagram is fine when prose would be less exact.
- Testing: give each seam the smallest size that can prove its cases. Use a medium or large seam only for what a small one cannot observe, such as a real query or a full user path.
- Do not restate rules the project's CLAUDE.md already sets.
- Domain changes: the full text of every glossary row and ADR collected during align, following the [define](../define/SKILL.md) rules. When several specs add ADRs, give each a different number.

## Splitting

Into specs:

- One spec is one PR, reviewed once, so keep each to about three tickets. Split a bigger plan into several specs.
- Specs without Depends on run in parallel, so their tickets' Files must not overlap. When two would touch the same files, merge them or make one depend on the other.
- Specs in one stack are built in order, so their Files may overlap. A stack is a straight chain of at most three specs; split a longer plan so the rest waits for a merge.

Into tickets:

- Each ticket cuts through every layer it needs (data, logic, interface, tests) and can be verified on its own. Never one ticket per layer.
- Each ticket fits in one fresh context window.
- Prefactoring that makes the rest easier becomes the first ticket after T0.
- When the repo has no test command, or the spec adds medium or large tests and the repo has no command that runs only the small ones, the first ticket after T0 adds it: the stack's standard runner and conventional script names (for example `test` for the fast checks and `test:all` for everything), recorded in Design. The project's CI is then a finding for `/gate`, not part of this spec.
- When the runner can select the tests of changed files (for example `vitest related`, `pytest --testmon`) and the repo has no command for it, the first ticket after T0 adds `test:related`, recorded in Design. A runner that cannot gets none.
- Verify never runs the whole suite (`npm test`, `pytest`): implement runs it after every ticket.
- Blocked by only when a ticket truly cannot start before another is done.
- A wide mechanical change (a rename across the codebase) goes expand, migrate, contract: add the new form beside the old, migrate callers in tickets that each stay green, then delete the old form in a ticket blocked by all of them.
- Every Requirement is covered by at least one ticket, every Testing case by exactly one, and every Design Check by the ticket that implements its decision.
- Scope items are checkable from the diff or by running something. Do not list what the project's normal test run already covers.
