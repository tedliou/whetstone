---
name: align
description: Clarifies a feature or change with the user through short rounds of multiple-choice questions, direction first and details later, before a spec is written. Use when asked to align on, clarify, or stress-test a plan before writing a spec.
argument-hint: "[topic or spec slug]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Align

Ask the user questions until you both understand the plan the same way and it can be written as a spec. Nothing is built or written to files during align.

Question format and the "facts are yours, decisions are theirs" rule are in [workflow.md](../_shared/workflow.md#questions). Use the AskUserQuestion tool whenever you have it.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## What to ask

Work top down. A detail question waits until the direction it depends on is settled.

| Level | Covers | Ask when |
|---|---|---|
| Direction | Goal, who it is for, scope, overall approach | First |
| Details | Requirements, design decisions, test seams | After the direction is settled |

Ask a detail only if a different answer would change the spec's Requirements, Design, or Testing. Everything else (names, file layout, library calls, small UI choices) is decided during implement, so do not ask.

Each round:

- Ask only questions whose prerequisites are settled, and at most 4.
- One decision per question. Put background in one sentence, not a paragraph. If a question needs more than that to make sense, the direction above it is not settled yet.
- When a fact is missing, look it up (read code, or send an Explore subagent) and ask the questions that do not depend on it meanwhile.

After each round, recompute what is now askable. Stop when nothing that would change the spec is open.

## Starting point

- If the argument is a spec slug, read `<main>/.local/specs/<slug>/spec.md` (the `context` script prints `main`) and align on the change the user wants.
- Otherwise start from the conversation and the code.

## Domain language

Read GLOSSARY.md and the ADRs in the area. Follow the [define](../define/SKILL.md) rules for what counts as a term or an ADR, but do not edit files during align:

- When the user uses a term differently from GLOSSARY.md, or uses a vague word, say so and settle one term.
- Collect settled terms and ADR-worthy decisions. specify writes them into the spec's Domain changes, and implement applies them on the spec branch. This keeps uncommitted edits out of the main worktree, where other worktrees cannot see them.

## Ending

Show the decisions as one table:

| Decision | Choice | Why |
|---|---|---|

List any terms and ADRs collected. Then ask one question: is anything still open, or continue with specify? On continue, invoke it.
