# whetstone

[正體中文](README.md)

Personal Claude Code skills, GitHub only. Forked from [mattpocock/skills](https://github.com/mattpocock/skills) and rewritten. See [UPSTREAM.en.md](UPSTREAM.en.md) for what came from where.

Design points:

- No project config and no memory. Call a skill when you need it; repo facts come from scripts and project docs, and anything they cannot tell is asked.
- A spec is a draft PR: its title and body are the spec and its tickets. No GitHub issues and no files on disk, so every worktree, subagent, machine, and cloud session reads the same copy.
- Specs, tickets, PRs, ADRs, and the glossary have fixed templates: headings and structure stay in English, content is in whatever language you write.
- Questions use Claude Code's question tool, at most 4 per round, direction before details.
- Works locally and in Claude Code cloud sessions: GitHub operations live in scripts and use REST; only marking a PR ready falls back to the cloud sessions' own route.

## Install

You need Claude Code, git, and the GitHub CLI logged in (`gh auth login`).

Option 1, link into `~/.claude/skills`. Commands are short (`/align`) and `git pull` updates them:

```bash
git clone https://github.com/tedliou/whetstone.git
```

macOS and Linux get symlinks; Windows gets junctions (no admin rights needed), using the PowerShell script rather than Git Bash. A personal skill with the same name is skipped:

```bash
bash whetstone/scripts/link.sh
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File whetstone/scripts/link.ps1
```

Option 2, install as a Claude Code plugin. Commands carry a prefix, such as `/whetstone:align`:

```
/plugin marketplace add tedliou/whetstone
/plugin install whetstone@whetstone
```

## Main flow

```
/align -> /specify -> /implement -> /deliver -> merge
you decide  spec PR     build it       review, CI   repo setting
```

| Step | Result |
|---|---|
| align | Settles the direction with questions and ends with a table of decisions. This is where you are needed |
| specify | Writes the spec as a draft PR, with its tickets and the risks worth a test |
| implement | Builds it in this session from start to finish: settle the whole design, write the code, add the tests that earn their place, one commit per ticket |
| deliver | One review by a fresh reader, a push, the CI wait, and a ready PR |

Principles:

- One agent builds a spec. Several specs are built one after another, not by parallel subagents, so there are no conflicts to resolve.
- A test has to earn its place: rules, boundaries, data, permissions, fixed bugs. Wording, styles, constants, and the framework itself are not tested.
- The work is in the PR and the progress is in the commits. When a conversation gets long, `/clear` and run `/implement <PR number>`; another machine can go on the same way.
- Only the safety lines are fixed: no force-push, no skipped hooks, no secrets, no merging on its own. The rest is left to the model's judgement.

A spec that depends on another waits for its merge by default. To start sooner, build them as a [stack](skills/_shared/stacks.md) of GitHub's native stacked pull requests, with any number of layers.

## Who merges

There is one flow. Only the last step differs, and GitHub's settings decide it:

| Project | Who merges |
|---|---|
| Personal, experiment | Nobody: the [PR gate](docs/gate.md) merges what it approves and asks you only about high risk |
| A person keeps watch | You press merge; the gate can review without merging |
| Someone has to approve | A manager approves before it can merge |

How to set it up: [repo-setup.md](docs/repo-setup.md#who-merges).

## Skills

Start any of them with `/name`; Claude also invokes them when they fit:

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Question a plan until it is clear, direction before details |
| [specify](skills/specify/SKILL.md) | Write the outcome as a spec with tickets, in a draft PR |
| [implement](skills/implement/SKILL.md) | Build the spec in this session, one commit per ticket |
| [deliver](skills/deliver/SKILL.md) | One review, a push, the CI wait, then ready |
| [inspect](skills/inspect/SKILL.md) | A fresh reviewer checks a range of changes, and its fit with the spec |
| [commit](skills/commit/SKILL.md) | Stage only this change and write a Conventional Commits message |
| [define](skills/define/SKILL.md) | Maintain GLOSSARY.md and ADRs |
| [architect](skills/architect/SKILL.md) | Review architecture when asked; `/architect overhaul` plans a change of stack or architecture |
| [gate](skills/gate/SKILL.md) | Audit GitHub Actions and merge settings when asked, and find where CI spends its time |

## Unattended

`/implement all unattended` builds every open spec PR in order and takes each to ready without asking. It can run as a Claude Code scheduled task. Where it needs your decision it stops with `BLOCKED`, pushes what is finished, and goes on with the next spec.

## License

MIT. Matt Pocock's original copyright is kept; see [LICENSE](LICENSE).
