# Workflow rules

The single source for files, branches, commits, PRs, questions, and output style in whetstone skills. Skills link here instead of restating these rules.

## Words

| Word | Meaning |
|---|---|
| spec | One feature, written down in `spec.md`. |
| ticket | One independently shippable part of a spec: a row in `tickets.md`, with an ID such as `T1`. |
| seam | The interface a test drives; where behaviour is observed. |
| base | The branch PRs target, such as `main` or `dev`. |
| slug | A spec's kebab-case name. It names the spec folder and the branch. |

Use these words and no synonyms (not slice, task, story, PRD). In Traditional Chinese output, ticket is 票; spec, seam, base, and slug stay in English.

## Files

```
<main worktree>/.local/          not versioned: /.local/ is in .git/info/exclude
  specs/<slug>/spec.md           written by specify
  specs/<slug>/tickets.md        written by specify; Status updated by implement
  specs/<slug>/pr-notes.md       written by ship
  architecture/<slug>.md         written by architect
```

- Every worktree reads and writes the main worktree's `.local/`, so a spec is visible from all of them. The `context` script prints the main worktree path; the `localdir` script creates a folder there and sets up the exclude.
- `spec.md` is the single source for a feature. When a decision changes, edit `spec.md`; the PR body is rebuilt from it.
- Templates are in [templates/](templates/). Keep every heading, table header, and fixed label exactly as written, in English. Fill the content in the language the user writes in.

## Scripts

Each skill that uses scripts states their folder with the path already filled in. Run them with whichever shell tool you have; both versions print the same output. Write the full path out: variables like `${CLAUDE_SKILL_DIR}` are not set in the shell.

```
bash "<scripts>/<name>.sh" <args>
powershell -NoProfile -ExecutionPolicy Bypass -File "<scripts>/<name>.ps1" <args>
```

Arguments and output: [scripts.md](scripts.md). Skip a run when this conversation already holds its current result.

## Repo facts

whetstone writes no config files into projects and nothing to memory. Find each fact in this order and stop at the first hit:

1. The project's CLAUDE.md, CONTRIBUTING.md, and similar docs.
2. The `context` script, package manifests, Makefile, and CI config.
3. Ask the user, offering your best guess.

| Fact | How |
|---|---|
| base | Docs, else `context`'s `base` line. Confirm it inside the question that pushes; do not ask about it separately. |
| branch name | `<prefix><slug>`. The prefix comes from docs, else from `context`'s `prefix` lines for this kind of change (`feat/`, `fix/`), else none. |
| check commands | The build, test, lint, and type-check commands. Skip a check the project does not have; ask only when no test command can be found. |

## Branches

- One spec gets one branch and one PR into base. Cut it from `origin/<base>` after `git fetch origin <base>`.
- Never force-push or rewrite pushed commits.
- To work on several specs at once, the user creates one worktree per spec before starting. Skills do not create worktrees.

## Commits

- Conventional Commits: `type(scope): summary`, imperative, under 72 characters. Type and scope stay in English; summary and body follow the user's language.
- One commit per ticket.
- The spec's Domain changes go in first, alone, as `docs(domain): <summary>`. When there are none and a PR is being opened, make an empty commit `chore: start <slug>` instead, because GitHub cannot open a PR with no commits.
- Stage only the paths this change touched, by name. Never `git add -A` in a tree with unrelated changes.
- Never skip hooks or signing. If a hook fails, fix the cause.
- Pass the message on stdin (`git commit -F -`). Keep any attribution lines the user or the harness asks for.

## Pull requests

- implement opens a draft PR, and ship updates it and marks it ready. Each asks first, and both go through the `pr-sync` script.
- Title: the spec's `#` heading. Body: the rest of `spec.md`, then `pr-notes.md`. Never write a PR body by hand; edit those files and run `pr-sync`.
- Merging is the user's step.

## Questions

Facts are your job; decisions are the user's. Look facts up in the code, docs, or tools; never ask the user something you could find out.

Ask with the AskUserQuestion tool when you have it:

- At most 4 questions per call, each about one decision.
- The dialog can hide earlier messages, so each question carries its own context in one sentence.
- 2 to 4 options. Put the recommended one first and end its label with "(Recommended)".
- A header of at most 12 characters.
- Use option previews to compare drafts, templates, or code shapes.

Without the tool, ask the same way in plain text: numbered questions, each with its options and a `Recommended:` line.

## Output style

- Replies follow the user's language setting (their CLAUDE.md), else the language of their messages.
- Prefer tables, lists, and diagrams to paragraphs: a table when items have two or more attributes, a list for parallel items, Mermaid in spec and PR files, plain-text diagrams in the terminal.
- Plain words and short complete sentences. Explain a term in one sentence the first time it appears.
- No emoji. No bold or italic for emphasis. No em-dashes.
