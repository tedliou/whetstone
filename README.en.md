# whetstone

[正體中文](README.md)

Personal Claude Code skills, GitHub only. Forked from [mattpocock/skills](https://github.com/mattpocock/skills) and rewritten. See [UPSTREAM.en.md](UPSTREAM.en.md) for what came from where.

Design points:

- No project config and no memory. Call a skill when you need it; repo facts come from scripts and project docs, and anything they cannot tell is asked.
- Specs and tickets live in the main worktree's `.local/specs/<slug>/`, outside version control, not in GitHub issues. Every worktree reads and writes the same copy.
- Specs, tickets, PRs, ADRs, and the glossary have fixed templates: headings and structure stay in English, content is in whatever language you write.
- Questions use Claude Code's question tool, at most 4 per round, direction before details.

## Install

Once per machine:

```bash
gh auth login
git clone git@github.com:tedliou/whetstone.git
```

Link the skills into `~/.claude/skills`. macOS and Linux get symlinks; Windows gets junctions (no admin rights needed):

```bash
bash whetstone/scripts/link.sh
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File whetstone/scripts/link.ps1
```

A `git pull` in the repo updates every skill.

## Main flow

```
/align -> /specify -> /implement -> /deliver -> you merge on GitHub
```

| Step | Result |
|---|---|
| align | The plan questioned until clear, ending in a table of decisions |
| specify | One or more specs (`spec.md` and `tickets.md`) written, the split and run decisions settled in one question; no git changes |
| implement | Branch created, each ticket built in order, one commit each, pushed; draft PR opened after the first ticket |
| deliver | Full checks and inspect run and fixed, CI awaited in the background and failures triaged, PR marked ready once CI passes |

The run decisions (base, branch, draft PR, mark ready) are settled once at the end of specify. implement then runs straight through deliver without stopping to ask.

```
<main worktree>/.local/
  specs/<slug>/spec.md       written by specify
  specs/<slug>/tickets.md    written by specify, status updated by implement
  specs/<slug>/pr-notes.md   written by deliver, appended to the PR body after the spec
  architecture/<slug>.md     written by architect
```

### One spec

```
specify -> implement (this session) -> draft PR -> deliver -> ready
```

### Several specs

`/implement a b c` starts one subagent per independent spec, each in its own worktree, which builds it, opens its PR, and marks it ready once everything passes. The main session only dispatches and collects results. A spec that depends on another starts after that one is merged.

```
implement a b c
  ├─ subagent a (worktree) -> draft PR -> deliver -> ready
  ├─ subagent b (worktree) -> draft PR -> deliver -> ready
  └─ c depends on a: run /implement c after a is merged
```

You can also open worktrees yourself, or dispatch local background sessions with `claude agents`, each running `/implement <slug>`; they all read and write the main worktree's `.local/`.

## Skills

Claude can also invoke these:

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Question a plan until it is clear, direction before details |
| [specify](skills/specify/SKILL.md) | Write the outcome as one or more specs with tickets |
| [implement](skills/implement/SKILL.md) | Build each ticket test first and open a draft PR; several specs run in parallel subagents |
| [deliver](skills/deliver/SKILL.md) | Run checks and inspect, update the PR, mark it ready once CI passes |
| [inspect](skills/inspect/SKILL.md) | Check a range of changes with the built-in `/code-review` and against the spec, reported separately |
| [commit](skills/commit/SKILL.md) | Stage only this change and write a Conventional Commits message |
| [define](skills/define/SKILL.md) | Maintain GLOSSARY.md and ADRs |

Only you can invoke these:

| Skill | Purpose |
|---|---|
| [architect](skills/architect/SKILL.md) | Propose architecture refinements based on mainstream design principles; `/architect overhaul` plans a change of stack or architecture |
| [gate](skills/gate/SKILL.md) | Audit the project's GitHub Actions and merge settings so the PR gate is fast and stable; fixes go through specify |

Once a PR is ready, Claude Code's built-in `/steward` can keep handling review comments.

## License

MIT. Matt Pocock's original copyright is kept; see [LICENSE](LICENSE).
