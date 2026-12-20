# Workflow rules

The single source for specs, decisions, branches, commits, PRs, questions, and output style in whetstone skills. Skills link here instead of restating these rules.

## Words

| Word | Meaning |
|---|---|
| spec | One feature, written as the title and body of a draft PR, with its branch. |
| ticket | One independently shippable part of a spec: a row in its Tickets table, with an ID such as `T1`. |
| seam | The interface a test drives; where behaviour is observed. |
| base | The branch PRs target, such as `main` or `dev`. |
| slug | A spec's kebab-case name. It names the branch. |
| size | What a test needs to run. small: one process, no network, disk, or sleep. medium: this machine only, with a stand-in or container the test starts itself. large: anything beyond, such as deployed services or a browser against a real stack. |
| stack | Two or more specs in a straight chain, each PR targeting the branch of the spec below, linked as a GitHub stack. |

Use these words and no synonyms (not slice, task, story, PRD). In Traditional Chinese output, ticket is 票; spec, seam, base, slug, size, and stack stay in English.

## Specs live in draft PRs

- A spec is a draft PR. Its title is the spec's `#` heading, a Conventional Commits subject because a squash merge uses it. Its body is the rest of the spec, tickets included. Specify opens it; nothing about a spec is kept on disk, so every worktree, subagent, machine, and cloud session reads the same copy.
- The `pr` script is the only way skills touch PRs: `open`, `view`, `edit`, `notes`, `ready`, `queue` ([scripts.md](scripts.md#pr)). Never call `gh pr` or write a PR body by hand.
- When a decision changes, `pr view` the spec, change it, and `pr edit` it. deliver's notes go after the spec with `pr notes` and survive edits.
- A spec PR is approved when the user agreed to it in specify. A spec opened by a skill on its own (architect or gate after deliver) carries the `proposal` label instead: nothing builds it until the user removes the label. `pr queue` lists the approved ones; `/implement all` builds them.
- Templates are in [templates/](templates/). Keep every heading, table header, frontmatter key, and fixed label exactly as written, in English. Fill the content in the language the user writes in.

## Design checks

A design decision that is only written down drifts: the next agent or person does not see it. So every decision that a machine can check gets a check that runs with the fast checks, an architectural fitness function: a test, a lint or dependency rule, or a CI step. Examples: "the domain layer does not import the database client" as a dependency rule; "money is never a float" as a lint rule or type test. The ticket that implements the decision adds its check. A decision no tool can check says why in its Check field.

A decision that reaches beyond one spec, such as a rule for a whole layer or the project, is recorded once: as an ADR in the first spec's Domain changes, with one check that covers its whole scope (a test over every file it governs, not one file). Other specs name that ADR in their Design instead of repeating the decision, so it cannot be lost or checked only in part.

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
| related checks | Lint, type-check, and the tests of the changed files, with the project's own command for that from docs, manifests, or scripts (for example a `test:related` script running `vitest related <files>`, `pytest <paths>`, or `pytest --testmon`). With no such command, the ticket's Verify is the tests part; do not invent one. |
| full checks | Everything the project's PR CI runs. Skip a check the project does not have; ask only when no test command can be found. |
| library, tool, or API behaviour | The official docs for the version the project uses (from its lockfile or manifest), not memory. Put the URL and version in the Design reason that rests on it. |

## Run decisions

Five decisions cover a whole run from implement to a ready PR. Specify asks them once, together with the split, before it opens the PRs. Implement never asks them again: it uses what this conversation settled, else the defaults, so a scheduled `/implement all` runs straight through.

| Decision | Options |
|---|---|
| Base and branches | State them in the plan. Ask only when the base came from `context` source `default` or `-`, because then it is a guess. |
| Specs to run now | Which PRs implement takes next. Several independent specs run in parallel, one subagent each. |
| Ready | Mark the PR ready on its own once the ready rule below holds (default), or stop at draft. |
| Dependent specs | Ask only when the split has a spec that depends on another and `pr stack` prints `stack available`. Wait for the merge (default), or stack them (see [Stacks](#stacks)). |
| Builder | Who builds a single spec or one stack: this session (default), or a subagent in its own worktree, so this session stays free for other work. Several specs always go to subagents, one each. |

A cleared conversation loses these decisions, so `subagent` in implement's argument also chooses the subagent builder.

## Branches

- One spec gets one branch and one PR into base. `pr open` creates both, with an empty first commit, so no checkout is needed. To work on it: `git fetch origin <branch>` then `git switch <branch>`.
- A spec whose Depends on lists another spec's PR starts only after that PR is merged, so its PR targets base directly. In a [stack](#stacks) its PR targets the branch of the spec below instead.
- Never force-push or rewrite pushed commits.

## Stacks

A stack lets a spec start before the spec it depends on is merged. It uses GitHub's native stacked pull requests (https://docs.github.com/en/pull-requests/get-started/about-stacked-prs): GitHub merges a stack only from the bottom up, runs the base branch's PR checks on every layer, and after the bottom merges it moves the next PR onto the base and rewrites the layers above on its own.

- Shape: a straight chain of two or more specs, one spec per layer. There is no limit on the number of layers. A spec with more than one unmerged Depends on, or two specs on the same one, is a tree: those wait for the merge instead.
- Open: specify opens the PRs bottom first, each with the branch of the spec below as its base, then links them with `pr stack <bottom> <next> [<more>...]`. When `pr stack` prints `stack unavailable`, or linking fails, the specs wait for the merge as usual.
- Build: the specs of one stack are built in order, by one session or one subagent. A layer starts once the layer below has every ticket done and is pushed: in this run, once its deliver has pushed; before this run, once its PR is not a draft any more. The layers do not wait for each other's CI: after the top layer is pushed, deliver finishes each layer from its CI result, bottom first. A fix to a lower layer reaches the layers above through `pr restack`, and each layer it merged into waits for its CI again.
- Keep up: `pr restack <number>` merges each layer's lower branch into it, from that PR up, and pushes normally. It never rebases or force-pushes, so the Branches rule above holds. It also moves each local branch to origin when origin was rewritten by GitHub and the local branch holds nothing unpushed. Implement runs it before a layer's first ticket; deliver runs it after its push, so this layer gets any new commits from below and the layers above get this layer's. It refuses a branch that holds commits never pushed, so deliver runs it only after its push.
- Conflict: `restack ... conflict <files>` leaves everything as it was. Merge the lower branch into that layer yourself, resolve, run the fast checks, commit, push, and run `pr restack` again. Unattended: stop as BLOCKED with the files.
- CI: `ci none` on a PR whose base is another spec's branch means CI did not run for it; it is not a pass.
- Merge: the user merges the stack on GitHub, bottom first, or several layers at once from the bottom. Every layer can be marked ready, because GitHub will not merge a layer before the ones below it.

## Commits

Message format: the [commit](../commit/SKILL.md) skill.

- One commit per ticket, with the footer `Refs: T<n>`. A ticket is done when the spec branch has its commit; `context`'s `done` line lists those IDs. Nothing else records progress.
- Domain changes from the spec are ticket `T0`, committed first as `docs(domain): <summary>`.
- Stage only the paths this change touched, by name. Never `git add -A` in a tree with unrelated changes.
- Never skip hooks or signing. If a hook fails, fix the cause.

## Pull requests

- Tickets are committed, not pushed. Deliver pushes once, after inspect and its fixes, so the PR's CI runs the full checks once, on the finished spec.
- Push earlier only when a run stops before deliver's push (BLOCKED, DRAFT, a stop to ask, a handoff) or the user asks, so another session or machine can continue from origin. Sessions on this machine see local commits without a push.
- Ready rule: every ticket is done; the fast checks pass locally, and the related checks after each inspect fix; inspect leaves no unresolved must-fix; and the `ci-wait` script reports `ci pass`. Where CI did not run (`ci none`), the full checks pass locally instead (large tests that need an environment this machine lacks are listed as such): a repo with no CI can be ready, a stack layer whose base is another spec's branch stays draft.
- Merging is the user's step.

## Failing checks

The first fix for a failing check can go straight from the error message. Change course when a second fix for the same failure still fails, or when a fix makes another check fail: the cause is not known yet, and each further guess adds a patch that hides it.

1. Stop fixing. Take out the fixes that did not work: restore uncommitted ones, revert committed ones in a new commit.
2. Reproduce. Write the failure as one failing test at an agreed seam, at the smallest size that shows it. A failure that cannot be reproduced cannot be shown to be fixed.
3. Measure. Print the expected and actual values where they part, with temporary logging, removed before the commit.
4. Zoom out. Read the modules involved and the spec's Design, and name the root cause. A failure that keeps coming back usually starts at a module boundary or a Design decision, not at the line that raised the error.
5. Propose. Show the user the reproduction, the measured values, the root cause, and the fix; change code after they agree.

Unattended: do steps 1 to 4. When the fix stays inside the ticket's Scope and moves no Design decision or seam, make it once and put the root cause in the commit body. Otherwise, or when that fix also fails, stop as BLOCKED with the root cause and the proposed fix as the question.

## Unattended mode

A subagent cannot ask the user questions, and it sees only its brief. So the rules for working unattended live in the dispatch brief, [implement/briefs.md](../implement/briefs.md), which every subagent receives in full, whether it builds one spec of several, the only one, or a whole stack. With `unattended` in their argument, implement and deliver follow that brief and never ask.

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
- Prefer tables, lists, and diagrams to paragraphs: a table when items have two or more attributes, a list for parallel items, Mermaid in specs and PRs, plain-text diagrams in the terminal.
- Plain words and short complete sentences. Explain a term in one sentence the first time it appears.
- No emoji. No bold or italic for emphasis. No em-dashes.
