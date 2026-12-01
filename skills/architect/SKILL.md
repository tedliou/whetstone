---
name: architect
description: Proposes architecture improvements grounded in mainstream design principles; tune finds deepening and decoupling refactors, overhaul plans a stack or architecture change. Use when asked to review or improve architecture, and by deliver after each spec.
argument-hint: "[overhaul | proposal <files>] [area, module, pain point, or goal]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Architect

Find where the design fights the people changing it, and propose fixes grounded in the principles in [principles.md](principles.md). Use its terms exactly, and name domain concepts as GLOSSARY.md does. Treat accepted ADRs as settled unless the friction is strong enough to reopen one, and mark that conflict when you do.

The question format is in [workflow.md](../_shared/workflow.md#questions).

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

| Mode | When | Output | Next step |
|---|---|---|---|
| tune (default) | Local friction: shallow or tangled modules, hard-to-test code | Ranked candidates | The user picks one, then align and specify |
| overhaul (first argument `overhaul`) | Changing a stack, a platform, or the overall architecture | Options compared, an ADR, a phased roadmap | Each phase goes through align and specify on its own |
| proposal (first argument `proposal`, then files) | deliver stepping back after a spec, nobody asked | Tune, limited to those files and their direct neighbours | Strong candidates go to specify with `proposal`; nothing is asked |

Both modes write one report with [report.md](report.md) to the OS temp directory (`$TMPDIR`, else `/tmp`; `%TEMP%` on Windows) as `architect-<slug>.md`, outside the repo, and give the user its path. Change no code; what is decided reaches the repo through specs.

## Tune

1. Scope: the area the user named. Otherwise run `git log --since=6.months --name-only --format=` and start where files change most, because deepening pays off where code keeps changing.
2. Read GLOSSARY.md and the ADRs for the area. Send an Explore subagent with the tune brief in [briefs.md](briefs.md).
3. Check each candidate yourself against the code before keeping it. Drop any you cannot back with evidence.
4. Write the report: the candidates table, then a before and after Mermaid diagram for the top three. End with the one you would do first and why.
5. Ask which candidate to pursue. Do not design interfaces before the user picks.
6. Invoke the align skill on the chosen candidate. Settle the shape of the deep module, what sits behind each seam, and which tests survive. Then continue into specify as usual.

## Proposal

Run Tune steps 2 to 4 on the given files, without asking. Keep only `Strong` candidates that no accepted ADR rules out. Invoke specify with `proposal` once for all of them, as one spec of up to three tickets, so the user approves or drops it in one place. With no `Strong` candidate, report that and open nothing.

## Overhaul

1. Goal and constraints: ask, in the align question format, what forces the change and which quality attributes matter most (for example performance, cost, maintainability, team skills, time to market). Rank them with the user; the ranking decides the comparison.
2. Map the current state: send an Explore subagent with the overhaul brief in [briefs.md](briefs.md). Draw it as a Mermaid diagram with the parts that must change marked.
3. Options: two or three target architectures, always including "improve what exists" as a baseline. Compare them in one table against the ranked quality attributes, with cost and risk. Recommend one.
4. Once the user chooses, write the decision as an ADR in the [define](../define/SKILL.md) format inside the report. It reaches the repo through the first phase's spec, in its Domain changes.
5. Roadmap: phases that each ship on their own and leave the system working, using the migration patterns in [principles.md](principles.md). For each phase give its goal, what it changes, what it depends on, and how to roll it back. Keep each phase small enough to be one spec.
6. Ask whether to start the first phase. On yes, invoke align with that phase.
