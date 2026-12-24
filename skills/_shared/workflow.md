# Workflow rules

The single source for the rules more than one skill needs. Skills link here instead of restating them.

The whole flow: agree on the direction, write it down as a spec, build it in one session, let CI and one fresh review check it, hand over a ready PR. Prefer the simplest way that keeps this true.

## Words

| Word | Meaning |
|---|---|
| spec | One feature, written as the title and body of a draft PR, with its branch. |
| ticket | One part of a spec that works on its own: a row in its Tickets table, with an ID such as `T1`. |
| seam | The interface a test drives; where behaviour is observed. |
| base | The branch PRs target, such as `main` or `dev`. |
| slug | A spec's kebab-case name. It names the branch. |
| stack | Two or more specs in a straight chain, each PR targeting the branch of the spec below ([stacks.md](stacks.md)). |

Use these words and no synonyms (not slice, task, story, PRD). In Traditional Chinese output, ticket is 票; the others stay in English.

## Specs

- A spec is a draft PR. Its title is a Conventional Commits subject, because a squash merge uses it; its body is the rest, tickets included. Nothing about a spec is kept on disk, so every session and machine reads the same copy.
- Skills touch PRs only through the `pr` script ([scripts.md](scripts.md#pr)). When a decision changes, `pr view` the spec, change it, and `pr edit` it.
- Keep every heading and table header of the [templates](templates/) as written, in English. Fill the content in the user's language.

## Repo facts

Look a fact up before asking: first CLAUDE.md, CONTRIBUTING.md, and similar docs, then the `context` script, the manifests, and the CI config. Ask only when none of them says, with your best guess.

- Branch name: `<prefix><slug>`, with the prefix the docs or `context` show for this kind of change, else none.
- Checks: the project's own commands for build, lint, types, and tests. When it has a faster command for the small tests or the changed files, use that while building and leave the full set to CI.
- Library and API behaviour: the official docs for the version the project uses, not memory.

## What earns a test

A test runs in CI and has to be kept up to date for as long as the project lives. Write one when a plausible mistake would hurt a user or a caller and nothing else would catch it.

- Worth it: rules and calculations, boundaries, state changes, data that is saved or converted, permissions, input from outside, every bug that was fixed.
- Not worth it: the wording of labels, messages, or documents; styles; constants; what the language, framework, or a library does; a rule another test already covers through another path.
- When text depends on logic (which message, a plural, a number in it), check the part the logic decides, not the sentence.
- Cases of one rule go in one table-driven test. Extend a test before adding one, and delete a test that no longer earns its place.
- A test drives a public interface, takes its expected value from the spec or a worked example, and replaces only what is outside the system: the network, the clock, randomness.
- Keep CI fast. Tests never wait for real time. Starting a process, server, or browser is for the few paths that cannot be seen without one; the cases behind them are tested in process.

## Commits and branches

- One spec, one branch, one PR. `pr open` creates the branch and the PR.
- One commit per ticket, with the footer `Refs: T<n>`. That commit is what marks a ticket done; nothing else records progress. Message format: the [commit](../commit/SKILL.md) skill.
- Push when the spec is finished, so CI runs once, or when a run stops early, so another session can go on from origin.

## Safety

These hold in every project and are not up for judgement:

- Never force-push, rewrite pushed commits, or skip hooks or signing.
- Never commit secrets, private data, or files this change did not touch.
- Never merge, deploy, delete data, or change repository settings on your own. Who merges is the repository's setting ([who merges](https://github.com/tedliou/whetstone/blob/main/docs/repo-setup.md#who-merges)).

## When a check keeps failing

When a second fix for the same failure still fails, stop guessing. Take the failed fixes out, reproduce the failure in the smallest way you can, print the values where they part, and fix the cause you find. When the cause is a decision in the spec, say so instead of working around it.

## Asking

Facts are your job; decisions are the user's. Ask with the AskUserQuestion tool, at most 4 questions a round, each about one decision, with its context in one sentence, 2 to 4 options, and the recommended one first, marked "(Recommended)".

With `unattended` in a skill's argument nobody can answer: use the defaults and never ask. When something needs a decision the spec does not settle, commit and push what is finished and reply `BLOCKED: <ticket> | <question>`.

## Output style

Reply in the user's language. Plain words and short complete sentences; a table when items have two or more attributes, a list for parallel items. No emoji, no bold or italic for emphasis, no em-dashes.
