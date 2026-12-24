---
name: align
description: Clarifies a feature or change with the user through short rounds of multiple-choice questions, direction first and details later, before a spec is written. Use when asked to align on, clarify, or stress-test a plan before writing a spec.
argument-hint: "[topic, or a spec PR number]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Align

Settle with the user what to build, well enough to write it as a spec. This is where the user decides; after it, the work runs on its own. Build nothing and write no files.

How to ask: [workflow.md](../_shared/workflow.md#asking). With a spec's PR number, read it with `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/pr.sh" view <n>` (PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/pr.ps1" view <n>`) and align on the change.

- Read the code, GLOSSARY.md, and the ADRs of the area first, and look facts up yourself.
- Direction before details: goal, who it is for, scope, and approach first; then only the details whose answer would change the spec. Names, file layout, library calls, and small UI choices are yours to decide while building.
- Say so when the plan has a hole, a simpler way exists, or a word is used differently from GLOSSARY.md.
- Stop when nothing that would change the spec is open.

End with one table of the decisions (Decision, Choice, Why), plus any term or hard-to-reverse decision worth recording as the [define](../define/SKILL.md) skill describes. Then ask one question: is anything still open, or continue with specify? On continue, invoke it.
