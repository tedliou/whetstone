---
name: define
description: Maintains the project's GLOSSARY.md terms and its ADRs (architecture decision records). Use when a domain term is disputed or settled, or a hard-to-reverse decision needs recording.
argument-hint: "[term or decision]"
---

# Define

Keep the project's domain language and its decisions written down. Reading GLOSSARY.md or ADRs does not need this skill; changing them does.

| File | Holds | Format |
|---|---|---|
| `GLOSSARY.md` at the repo root | Domain terms: what each is, its name in code, words to avoid | [templates/glossary.md](../_shared/templates/glossary.md) |
| `<adr folder>/<NNNN>-<slug>.md` | One hard-to-reverse decision and why | [templates/adr.md](../_shared/templates/adr.md) |

The ADR folder is the one the project already uses: `docs/adr`, `docs/decisions`, `doc/adr`, or `doc/architecture/decisions`. Use `docs/adr` when none exists. Create a file only when there is something to write.

## Where edits go

| Called from | What to do |
|---|---|
| The user directly | Edit the files in the working tree. Leave them uncommitted unless the user asks to commit. |
| align or specify | Do not edit files. Produce the rows and the full ADR text for the spec's Domain changes. |
| implement (ticket T0) | Write the spec's Domain changes into the files on the spec branch. |

## Glossary rules

- One word per concept. List the other words people use for it under Avoid.
- Definition: one or two sentences saying what it is, not what it does.
- Code: the identifier the code uses for it, or `-` before it exists. A term that has no code name yet is fine; a code name that drifts from the term is a finding.
- Only terms specific to this domain. General programming ideas (timeout, retry, error type) stay out even if the code uses them a lot.
- Split into `## <Context>` sections only when the same word means different things in different parts of the business.
- While talking with the user: when they use a term differently from the glossary, say so at once and settle it; when a word is vague, propose one precise term; when they describe behaviour, check it against the code and raise any contradiction.

## ADR rules

Write an ADR only when all three hold:

1. Hard to reverse: changing your mind later costs real effort.
2. Surprising without context: a future reader would ask why.
3. A real trade-off: there were genuine options and one was picked for a reason.

Typical cases: architectural shape, how two parts of the system talk, technology with lock-in, who owns which data, a deliberate departure from the obvious approach, a constraint the code does not show, and a rejected option someone is likely to propose again.

- One decision per ADR. Its Confirmation names the check that enforces it, as in [design checks](../_shared/workflow.md#design-checks).
- Number it one above the highest file in the folder, starting at `0001`. When implement applies an ADR whose number base has taken since, it uses the next free number and `pr edit`s the spec to match.
- An `accepted` ADR is never edited. To change a decision, write a new ADR and set the old one's status to `superseded by ADR-<NNNN>`; that status line is the only edit an old ADR gets.

## Older formats

If GLOSSARY.md is not in the table format, ask once before your first edit whether to convert it, in its own commit. Leave existing ADRs in their old format; only new ADRs use the template.
