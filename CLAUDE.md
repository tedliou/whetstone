# whetstone

Personal Claude Code skills, forked from mattpocock/skills at tag `upstream-base`. The flow needs nothing but git: a project may have no remote, an old self-hosted GitLab, or GitHub. Skills never write config files into the projects they run in and never write to memory. A change that fits one session is agreed in the conversation and built at once; otherwise the spec is `SPEC.md` on its own branch until the work is done, and progress is the ticked tickets in it.

## Layout

- `skills/<name>/SKILL.md`: one folder per skill, flat. Reference files sit next to `SKILL.md`. The flow is `align`, then `implement`; `define`, `architect`, and `gate` are used when asked for.
- `scripts/`: repo tooling. `link.sh` / `link.ps1` install the skills into `~/.claude/skills`. `check.sh` runs the same checks as CI. `release.sh` publishes a new version from CI. `repo-setup.sh` applies the standard settings of a GitHub repo (`docs/repo-setup.md`).
- `tests/e2e/`: `run.sh local|push|github` runs the whole flow with headless Claude Code on a small project: with no remote, with a remote that only takes a push, and against a private sandbox repo on GitHub.
- `experiments/lean-workflow/`: the tasks and scripts that compare versions of the building rules. Run them before adding a rule.
- `CHANGELOG.md`: release notes, Keep a Changelog format, one section per version tag.
- `evals/`: trigger tests in the `claude plugin eval` format. Run them with `claude plugin eval .` after changing a description.

## Keeping lists in sync

A skill exists when its folder has a `SKILL.md`. Every such skill must appear in:

- `.claude-plugin/plugin.json` `skills`
- the skill tables in `README.md` and `README.en.md`, linked to its `SKILL.md`

`scripts/check.sh` fails when these drift. Run `claude plugin validate .` after touching a manifest. `--strict` also fails on warnings this repo accepts on purpose: CLAUDE.md is for working on the repo, not plugin context, and there is no icon.

## Vocabulary

Use these words and no synonyms, in skills and in output. Chinese output uses the fixed translation in brackets.

| Term | Meaning |
|---|---|
| spec | One feature, written as `SPEC.md` on its own branch. (spec) |
| ticket | One part of a spec that works on its own; a checkbox in its Tickets list. (票) |
| base | The branch the work is merged into. (base) |

Do not call a ticket a slice, task, or story. Do not call a spec a PRD.

## Writing a skill

Token cost and model confusion are the main enemies. Each rule below exists to cut one or the other.

- Fix the root cause, never the symptom. When a run fails or a rule needs a patch, find which design choice let it happen and change that, even if it means removing a file, a script, or a step.
- State the goal and the limits, not every step. The model already knows how to build software; a skill holds only what it cannot know or gets wrong without being told. Fix an order of steps only where the order matters.
- A rule about how to build needs evidence: run `experiments/lean-workflow` with and without it. When the result is the same, the rule goes.
- A rule has to hold for most kinds of project: a client, a game, a command-line tool, a library, a backend. What holds for one kind goes in the CLAUDE.md of the projects of that kind, never in a skill, and examples in a skill do not lean on one kind either.
- A design with no need behind it is redundancy. Add a skill, script, argument, file, or rule only for a need that exists now: a failure seen in use or in `tests/e2e`, or a request from the user. Remove what nothing uses.

- Follow Anthropic's skill authoring best practices: concise, one level of references, third-person descriptions, consistent terms.
- `SKILL.md`, reference files, scripts, and this file are English. Never tell the model which language to reply in; output follows the user's CLAUDE.md, else the user's message.
- Templates keep headings, table headers, and fixed labels in English as written; only the content follows the user's language.
- Keep the `SKILL.md` body under 5,000 tokens. After compaction only the first 5,000 tokens of a skill survive, so put the rules that must hold first and examples last.
- One fact lives in one place. A skill never restates another one.
- Do not write a branch of the text per platform. Say what has to be true at the end, and let the model use what the project has: `gh`, `glab`, a link that `git push` prints, or nothing.
- `description` is third person, says what the skill does and when to use it, key words first. Model-invocable descriptions together stay under 2,000 characters, a small share of Claude Code's skill listing budget (1% of the context window; 1,536 characters per skill).
- Skill names are single verbs (align, implement, define), so the set reads one way. Never reuse a built-in command or alias name (`ship`, `review`, `code-review`, ...): Claude Code then runs its own and ignores the skill.
- A skill only the user may start sets `disable-model-invocation: true` and an `argument-hint`. Today every skill is model-invocable.
- Say what to do and why. No MUST, CRITICAL, or capitals for emphasis.
- Questions to the user go through AskUserQuestion.
- Do not use `!` command injection in skills. It runs one fixed shell and a failure stops the skill from loading.
- A subagent sees only its brief. Use one for a review by a fresh reader or a search that would fill the context, not for splitting one piece of work.

## Scripts

- `link` has a `.sh` and a `.ps1` with the same output. The other scripts run in bash.
- Output is English plain text, one record per line, fields separated by a tab. Errors say how to fix them.
- Use `gh --jq`; do not require `jq`.
- `.ps1` must run on Windows PowerShell 5.1: no `&&`, `||`, ternary, or `??`. Start with `[Console]::OutputEncoding = [System.Text.Encoding]::UTF8`.
- Scripts contain ASCII only, including comments.
- All files are UTF-8 without BOM, LF line endings. Paths use forward slashes.

## Prose style

Applies to skills, READMEs, and everything skills produce (replies, specs, PRs, commits).

- No emoji.
- Plain words and short complete sentences. Shorten by cutting repetition and filler, not by compressing into jargon or abbreviations.
- Prefer a diagram to a long paragraph: plain-text diagrams in the terminal, Mermaid in specs and PRs.
- Lists for parallel items; a table when items have two or more attributes to compare.
- No bold or italic for emphasis. Headings and code formatting are fine.
- Explain a term in one sentence the first time it appears.
- No em-dashes. Rewrite the sentence with a comma, colon, period, or parentheses.

## Releasing

Merging is releasing. A release is a PR that bumps `version` in `.claude-plugin/plugin.json` and adds a `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`, usually together with the change it describes. Open such a PR only when the owner asks for a release; otherwise leave the version alone.

After the merge, the `release` job in `.github/workflows/ci.yml` runs once `ci` passes on main. When tag `vX.Y.Z` does not exist yet, `scripts/release.sh` creates it on the merge commit and publishes a GitHub Release named after the tag, with that version's CHANGELOG section as its notes. No one pushes tags by hand, so cloud sessions release the same way.

Repository settings (rulesets, merge options) and how to apply them to another repo: `docs/repo-setup.md`.

## Following upstream

There is no upstream remote. To review what changed upstream since the fork:

```bash
git fetch https://github.com/mattpocock/skills main
git log --oneline upstream-base..FETCH_HEAD -- skills/engineering/tdd
```

Port ideas by rewriting, then record what was taken in `UPSTREAM.md` and `UPSTREAM.en.md`. Move `upstream-base` only when the whole tree has been reviewed.
