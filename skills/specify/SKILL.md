---
name: specify
description: Writes the settled plan as spec.md and tickets.md under .local/specs/<slug>/ in the main worktree. Use when asked to write a spec or split one into tickets, or when continuing from align.
argument-hint: "[slug of a spec to revise]"
---

# Specify

Turn what is already settled (this conversation, the code, an existing spec) into one spec folder with two files. Do not interview again; the only questions are the seam check and the ticket split below. specify touches no git state: implement creates the branch and the PR.

Files, words, and the question format: [workflow.md](../_shared/workflow.md). Shared scripts: `${CLAUDE_SKILL_DIR}/../_shared/scripts/` (how to run them: [workflow.md](../_shared/workflow.md#scripts)).

## Steps

1. Run `context`. Stop if `git` is not `ok` or `main` is `none`.
2. Pick the slug: short kebab-case from the feature title. If a `spec` line already has it, the user is revising that spec: read both files and change only what moved.
3. Explore the code you have not seen yet. Use GLOSSARY.md terms and respect the ADRs in the area.
4. Seams: choose where the feature is tested. Prefer existing seams and the highest one possible; fewer is better, one is ideal. If align settled them, state them; otherwise propose them and wait for the user.
5. Draft the ticket split (rules below) and show it as the tickets.md summary table. Ask once whether the split is right, with your recommendation. Iterate until approved.
6. Run `localdir specs/<slug>`. Write `spec.md` from [templates/spec.md](../_shared/templates/spec.md) and `tickets.md` from [templates/tickets.md](../_shared/templates/tickets.md) into the folder it prints.
7. Report both paths, then ask whether to continue with implement. On yes, invoke it with the slug.

## Writing the spec

- Say each fact once, in the section it belongs to, with its reason next to it.
- One Requirement per user-visible behaviour. Each has an Acceptance a person or a test can check. Edge and failure cases go in Testing, not as extra Requirements.
- Design holds only decisions that constrain implementation: module boundaries, interfaces, schema and API contracts, existing behaviour that must stay. Mention a rejected alternative only inside the reason of the decision that beat it.
- No file paths or code; they go stale. A short type shape or a Mermaid diagram is fine when prose would be less exact.
- Do not restate rules the project's CLAUDE.md already sets.
- Domain changes: the full text of every glossary row and ADR collected during align, in the formats of [templates/glossary.md](../_shared/templates/glossary.md) and [templates/adr.md](../_shared/templates/adr.md), following the [define](../define/SKILL.md) rules. Number a new ADR one above the highest existing file. Leave the section out when nothing changed.

## Splitting into tickets

- Each ticket cuts through every layer it needs (data, logic, interface, tests) and can be verified on its own. Never one ticket per layer.
- Each ticket fits in one fresh context window.
- Prefactoring that makes the rest easier becomes the first ticket.
- Blocked by only when a ticket truly cannot start before another is done.
- A wide mechanical change (a rename across the codebase) goes expand, migrate, contract: add the new form beside the old, migrate callers in tickets that each stay green, then delete the old form in a ticket blocked by all of them.
- Every Requirement is covered by at least one ticket, and every Testing case by exactly one.
- Scope items are checkable from the diff or by running something. Do not list what the project's normal test run already covers.
- The spec becomes one PR, reviewed once. When the split passes about five tickets, suggest splitting the spec into two specs instead.
