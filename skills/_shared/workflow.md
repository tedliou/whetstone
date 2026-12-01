# Workflow rules

The single source for files, decisions, branches, commits, PRs, questions, and output style in whetstone skills. Skills link here instead of restating these rules.

## Words

| Word | Meaning |
|---|---|
| spec | One feature, written down in `spec.md`; it becomes one branch and one PR. |
| ticket | One independently shippable part of a spec: a row in `tickets.md`, with an ID such as `T1`. |
| seam | The interface a test drives; where behaviour is observed. |
| base | The branch PRs target, such as `main` or `dev`. |
| slug | A spec's kebab-case name. It names the spec folder and the branch. |
| size | What a test needs to run. small: one process, no network, disk, or sleep. medium: this machine only, with a stand-in or container the test starts itself. large: anything beyond, such as deployed services or a browser against a real stack. |

Use these words and no synonyms (not slice, task, story, PRD). In Traditional Chinese output, ticket is 票; spec, seam, base, slug, and size stay in English.

## Files

```
<main worktree>/.local/          not versioned: /.local/ is in .git/info/exclude
  specs/<slug>/spec.md           written by specify
  specs/<slug>/tickets.md        written by specify
  architecture/<slug>.md         written by architect
```

- Every worktree, including a subagent's, reads the main worktree's `.local/`. Only specify writes there (and align or specify when revising a spec); a subagent in a worktree cannot. Progress lives in git, not in these files. The `context` script prints the main worktree path; the `localdir` script creates a folder there and sets up the exclude.
- `spec.md` is the single source for a feature. When a decision changes, edit `spec.md`; the PR body is rebuilt from it.
- Templates are in [templates/](templates/). Keep every heading, table header, and fixed label exactly as written, in English. Fill the content in the language the user writes in.

## Repo facts

whetstone writes no config files into projects and nothing to memory. Find each fact in this order and stop at the first hit:

1. The project's CLAUDE.md, CONTRIBUTING.md, and similar docs.
2. The `context` script, package manifests, Makefile, and CI config.
3. Ask the user, offering your best guess.

| Fact | How |
|---|---|
| base | Docs, else `context`'s `base` line. |
| branch name | `<prefix><slug>`. The prefix comes from docs, else from a `context` `prefix` line that names this kind of change (`feat/` for a feature, `fix/` for a fix), else none. A prefix for another kind of work, such as `test/`, does not apply. |
| fast checks | Build, lint, type-check, and the small tests. Look for the project's own split: scripts such as `test:unit`, Make targets, test markers or tags, separate CI jobs. With no split, fast checks are the full checks; say so instead of inventing one. |
| full checks | Everything the project's PR CI runs. Skip a check the project does not have; ask only when no test command can be found. |

## Run decisions

Four decisions cover a whole run from implement to a ready PR. Ask them once, together with the last question of specify; implement asks only those not settled in this conversation.

| Decision | Options |
|---|---|
| Specs to run now | Which slugs. Several independent specs run in parallel, one subagent each. |
| Base and branch | State them in the plan. Ask only when the base came from `context` source `default` or `-`, because then it is a guess. |
| Draft PR | Push and open a draft PR after the first ticket commit (default), or keep the branch local. |
| Ready | Mark the PR ready on its own once the ready rule below holds (default), or stop at draft. |

## Branches

- One spec gets one branch and one PR into base. Create it with `git fetch origin <base>` then `git switch --no-track -c <branch> origin/<base>`.
- A spec whose Depends on lists another spec starts only after that spec's PR is merged, so every PR targets base directly.
- Never force-push or rewrite pushed commits.

## Commits

Message format: the [commit](../commit/SKILL.md) skill.

- One commit per ticket, with the footer `Refs: T<n>`. A ticket is done when the spec branch has its commit; `context`'s `current` line lists those IDs. Nothing else records progress.
- Domain changes from the spec are ticket `T0`, committed first as `docs(domain): <summary>`.
- Stage only the paths this change touched, by name. Never `git add -A` in a tree with unrelated changes.
- Never skip hooks or signing. If a hook fails, fix the cause.

## Pull requests

- After the first ticket commit, `pr-sync` pushes the branch and opens a draft PR. After every later ticket commit, `git push`, so CI runs while work continues.
- Title: the spec's `#` heading, a Conventional Commits subject, because a squash merge uses it. Body: the rest of `spec.md`, then the notes deliver passes on stdin, then `tickets.md` folded. Never write a PR body by hand; change `spec.md` or the notes and run `pr-sync`.
- The PR is the only copy outside this machine. When `.local/specs/<slug>/` is missing but the branch has a PR (another machine, a cloud session), rebuild the folder from it: `# <title>` plus the body up to the first `<!-- whetstone:` line is `spec.md`; the content of the Tickets block is `tickets.md`.
- Ready rule: every ticket is `done`, the full checks pass locally (large tests that need an environment this machine lacks are left to CI and listed as such), inspect leaves no unresolved must-fix, and the `ci-wait` script reports `ci pass`, or `ci none` for a repo with no CI.
- Merging is the user's step.

## Unattended mode

A subagent cannot ask the user questions. When implement or deliver runs in a subagent, the brief carries the run decisions, and:

- Use the decisions given; never ask.
- When something needs a decision (a scope change, a new seam, an unclear requirement, a check that cannot be fixed), commit and push what is finished and stop with `BLOCKED: <the question>`.
- Run each git command as its own plain command, from the worktree, with no `cd` or `&&` chains: worktree isolation refuses commands it cannot verify.
- Never edit `.local/`; isolation blocks it. A spec decision that moved goes into the Review notes instead.
- Never widen a ticket's scope to get past a problem.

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
