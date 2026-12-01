---
name: specify
description: Writes a settled plan as one or more specs, each a spec.md and tickets.md under .local/specs/<slug>/ in the main worktree, then settles how to run them. Use when asked to write a spec or split one into tickets, or when continuing from align.
argument-hint: "[slug of a spec to revise]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Specify

Turn what is already settled (this conversation, the code, an existing spec) into spec folders. Do not interview again. specify touches no git state: implement creates branches and PRs.

Files, words, run decisions, and the question format: [workflow.md](../_shared/workflow.md).

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `git` is not `ok` or `main` is `none`.
2. Explore the code you have not seen yet. Use GLOSSARY.md terms and respect the ADRs in the area.
3. Split the plan into specs and each spec into tickets (rules below). A slug that already has a `spec` line means the user is revising that spec: read its files and change only what moved.
4. Ask once, in one AskUserQuestion call, with your recommendation for each:
   - the split: specs, their Depends on, and each spec's tickets as the tickets.md summary table (use option previews);
   - the test seams, unless align settled them;
   - the [run decisions](../_shared/workflow.md#run-decisions), which together form the plan for implement.
   Iterate on whatever the user changes.
5. For each spec, run `localdir specs/<slug>`, then write `spec.md` from [templates/spec.md](../_shared/templates/spec.md) and `tickets.md` from [templates/tickets.md](../_shared/templates/tickets.md) into the folder it prints.
6. Report the paths. If this conversation is already long, suggest `/clear` and then `/implement <slugs>`, since the files carry everything. Otherwise invoke implement with the chosen slugs.

## Writing a spec

- Say each fact once, in the section it belongs to, with its reason next to it.
- One Requirement per user-visible behaviour. Each has an Acceptance a person or a test can check. Edge and failure cases go in Testing, not as extra Requirements.
- Design holds only decisions that constrain implementation: module boundaries, interfaces, schema and API contracts, existing behaviour that must stay. Mention a rejected alternative only inside the reason of the decision that beat it.
- No file paths or code; they go stale. A short type shape or a Mermaid diagram is fine when prose would be less exact.
- Testing: give each seam the smallest size that can prove its cases. Use a medium or large seam only for what a small one cannot observe, such as a real query or a full user path.
- Do not restate rules the project's CLAUDE.md already sets.
- Domain changes: the full text of every glossary row and ADR collected during align, following the [define](../define/SKILL.md) rules. When several specs add ADRs, give each a different number.

## Splitting

Into specs:

- One spec is one PR, reviewed once, so keep each to about three tickets. Split a bigger plan into several specs.
- Specs without Depends on run in parallel, so their tickets' Files must not overlap. When two would touch the same files, merge them or make one depend on the other.

Into tickets:

- Each ticket cuts through every layer it needs (data, logic, interface, tests) and can be verified on its own. Never one ticket per layer.
- Each ticket fits in one fresh context window.
- Prefactoring that makes the rest easier becomes the first ticket after T0.
- When the repo has no test command, or the spec adds medium or large tests and the repo has no command that runs only the small ones, the first ticket after T0 adds it: the stack's standard runner and conventional script names (for example `test` for the fast checks and `test:all` for everything), recorded in Design. The project's CI is then a finding for `/gate`, not part of this spec.
- Blocked by only when a ticket truly cannot start before another is done.
- A wide mechanical change (a rename across the codebase) goes expand, migrate, contract: add the new form beside the old, migrate callers in tickets that each stay green, then delete the old form in a ticket blocked by all of them.
- Every Requirement is covered by at least one ticket, and every Testing case by exactly one.
- Scope items are checkable from the diff or by running something. Do not list what the project's normal test run already covers.
