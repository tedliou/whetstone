---
name: align
description: Settles a feature or change with the user through short rounds of questions and writes it as a spec on its own git branch. Use when asked to align on, clarify, stress-test, plan, or spec a change before it is built.
argument-hint: "[topic, or the branch of a spec to revise]"
---

# Align

Agree with the user on what to build, and write it down so that a session that knows nothing else can build it. This is where the user decides; after it, the work runs on its own. Build nothing yet.

## Agree

- Look facts up in the code and the docs yourself. Ask only what is the user's to decide, with the AskUserQuestion tool and your recommendation first.
- Direction before details: the goal, who it is for, what is left out, and the approach; then only details whose answer would change the spec. The rest is decided while building.
- Say so when the plan has a hole, a simpler way exists, or a word means something else in GLOSSARY.md.

## Settle it

When this session can build it in one go, write no file. Tell the user what you will build in at most ten lines: what they decided, what you decided for them, and what stays as it is. Ask one question: change something, or build it now? On build, invoke implement.

Write a spec instead when the work needs more than one session, when somebody else builds or approves it, or when the user wants one.

## Write the spec

Create a branch from the base, named the way the project names them, and commit the spec to it as `SPEC.md`. Leave the user's uncommitted changes where they are.

```markdown
# <type>(<scope>): <summary>

## Problem
<Who has it, and what it costs them.>

## Requirements
| ID | What the user sees | How to check it, with real values |
|---|---|---|

## Decisions
- <a choice that limits how it may be built>, because <reason>

## Not included
- <what is left out on purpose>

## Tickets
- [ ] T1 <a part that works on its own> (R1, R2)
```

- Write the content in the user's language, and leave out sections that would be empty.
- One spec by default, with as few tickets as it needs. Split it only when the parts are worth reviewing or releasing apart.

Show the user the spec and ask one question: change something, or build it now? On build, invoke implement. When the conversation is long, suggest `/clear` and `/implement <branch>`; the spec carries everything.
