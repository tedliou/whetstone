# whetstone

Personal Claude Code skills, forked from mattpocock/skills at tag `upstream-base`. GitHub only. Skills never write config files into the projects they run in and never write to memory. A spec lives in its draft PR; progress lives in git commits.

## Layout

- `skills/<name>/SKILL.md`: one folder per skill, flat. Reference files sit next to `SKILL.md`.
- `skills/_shared/`: rules, templates, and scripts used by more than one skill. `workflow.md` is the single source for specs, run decisions, branches, commits, PRs, unattended mode, questions, and output style. `scripts.md` documents the scripts. `templates/` holds the spec (tickets included), PR notes, ADR, and glossary templates. `scripts/` holds `context`, `pr`, `ci-wait`, and `ci-facts`, each as `.sh` and `.ps1`. GitHub calls go through `gh api` (REST) only.
- `scripts/`: repo tooling. `link.sh` / `link.ps1` install the skills into `~/.claude/skills`. `check.sh` runs the same checks as CI.
- `tests/scripts/`: offline tests that run every `_shared` script under bash, pwsh, and Windows PowerShell and compare the output.
- `tests/e2e/`: `run.sh <scenario>` runs a scenario end to end with headless Claude Code against a sandbox repo (default `tedliou/whetstone-sandbox`, private; pass another `owner/repo` as the second argument), opening real PRs there.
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
| spec | One feature, written as the title and body of a draft PR. (spec) |
| ticket | One independently shippable part of a spec; a row in its Tickets table. (票) |
| seam | The interface a test drives; where behaviour is observed. (seam) |
| base | The branch PRs target. (base) |
| slug | A spec's kebab-case name; names its branch. (slug) |
| size | What a test needs to run: small, medium, or large. (size) |
| stack | Two or three specs in a straight chain, each PR targeting the branch of the spec below, linked as a GitHub stack. (stack) |

Do not call a ticket a slice, task, or story. Do not call a spec a PRD.

## Writing a skill

Token cost and model confusion are the main enemies. Each rule below exists to cut one or the other.

- Fix the root cause, never the symptom. When a run fails or a rule needs a patch, find which design choice let it happen and change that, even if it means removing a file, a script, or a step.
- A design with no need behind it is redundancy. Add a skill, script, argument, file, or rule only for a need that exists now: a failure seen in use or in `tests/e2e`, or a request from the user. Remove what nothing uses.

- Follow Anthropic's skill authoring best practices: concise, one level of references, third-person descriptions, consistent terms.
- `SKILL.md`, reference files, scripts, and this file are English. Never tell the model which language to reply in; output follows the user's CLAUDE.md, else the user's message.
- Templates keep headings, table headers, and fixed labels in English as written; only the content follows the user's language.
- Keep the `SKILL.md` body under 5,000 tokens. After compaction only the first 5,000 tokens of a skill survive, so put the rules that must hold first and examples last.
- One fact lives in one place. Shared rules go in `_shared/workflow.md`; skills link to it one level deep and never restate it.
- `description` is third person, says what the skill does and when to use it, key words first. Main-flow skills (align, specify, implement, deliver) must say they trigger when asked by name or when continuing the previous step. Model-invocable descriptions together stay under 2,000 characters, a small share of Claude Code's skill listing budget (1% of the context window; 1,536 characters per skill).
- Skill names are single verbs (align, specify, deliver), so the set reads one way. Never reuse a built-in command or alias name (`ship`, `review`, `code-review`, ...): Claude Code then runs its own and ignores the skill.
- A skill only the user may start sets `disable-model-invocation: true` and an `argument-hint`. Today every skill is model-invocable.
- Say what to do and why. No MUST, CRITICAL, or capitals for emphasis.
- Questions to the user go through AskUserQuestion, as `_shared/workflow.md` describes.
- Deterministic GitHub or git operations go in a `_shared/scripts` script, not in prose the model turns into commands. `${CLAUDE_SKILL_DIR}` is substituted only in SKILL.md and its `allowed-tools`, never in reference files or the shell, so every SKILL.md that runs scripts carries the Shared scripts block with the full bash and PowerShell commands, and pre-approves them with `allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)`.
- Multi-line text for git or gh goes on stdin (`git commit -F -`, `--body-file -`), not in temp files: Windows temp paths can exceed git's path limit.
- Do not use `!` command injection in skills. It runs one fixed shell and a failure stops the skill from loading.
- Subagent briefs are fill-in templates in a reference file. A subagent sees only its brief, and cannot ask the user questions; so the rules for working unattended live in the dispatch brief, `skills/implement/briefs.md`.

## Scripts

- Each script has a `.sh` and a `.ps1` with the same arguments, the same output, and the same exit codes.
- Output is English plain text, one record per line, fields separated by a tab. Errors say how to fix them.
- Scripts exit 0 and print their state (for example `gh	not-logged-in`) unless the doc for that script says otherwise.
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

A release is a PR that bumps `version` in `.claude-plugin/plugin.json` and adds a `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`, usually together with the change it describes. Run the steps below only when the owner asks for a release; otherwise stop at a PR with green CI.

1. Wait for CI to pass on the PR head.
2. Squash merge. The squash commit subject is the PR title and ends with ` (#N)`, for example `feat(workflow): ... (#8)`; the repository builds it from the PR title and commit messages.
3. Tag the squash commit with a lightweight tag `vX.Y.Z` (not annotated, like `v0.2.0` to `v0.5.0`) and push that one tag: `git push origin refs/tags/vX.Y.Z`.
4. Create a GitHub Release named after the tag. Its body is the whole `CHANGELOG.md` section for that version, passed on stdin: `gh release create vX.Y.Z --title vX.Y.Z --notes-file -`.

Merging does not delete the head branch. Delete a remote feature branch only with the owner's approval. Cloud sessions cannot push tags, so they may squash-merge a green PR, then report the squash commit's full SHA, the version, and the commands for steps 3 and 4, for a session on the owner's computer to run.

## Following upstream

There is no upstream remote. To review what changed upstream since the fork:

```bash
git fetch https://github.com/mattpocock/skills main
git log --oneline upstream-base..FETCH_HEAD -- skills/engineering/tdd
```

Port ideas by rewriting, then record what was taken in `UPSTREAM.md` and `UPSTREAM.en.md`. Move `upstream-base` only when the whole tree has been reviewed.
