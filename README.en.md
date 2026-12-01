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
| specify | One or more specs written, the split and run decisions settled in one question, each opened as a draft PR without a checkout |
| implement | The spec's branch checked out, each ticket built in order, one commit each, pushed |
| deliver | Full checks and inspect run and fixed, CI awaited in the background and failures triaged, PR marked ready once CI passes |

The run decisions (which specs, base and branch, mark ready) are settled once at the end of specify. implement then runs straight through deliver without stopping to ask.

### One spec

```
specify -> draft PR -> implement (this session) -> deliver -> ready
```

### Several specs

`/implement 12 13 14` (PR numbers) starts one subagent per independent spec, each in its own worktree, which builds it and marks its PR ready once everything passes. The main session only dispatches and collects results. A spec that depends on another starts after that one is merged.

```
implement 12 13 14
  ├─ subagent #12 (worktree) -> build -> deliver -> ready
  ├─ subagent #13 (worktree) -> build -> deliver -> ready
  └─ #14 depends on #12: run /implement 14 after #12 is merged
```

You can also open worktrees yourself, or dispatch local background sessions with `claude agents`, each running `/implement <PR number>`. Progress lives in git: one commit per ticket with a `Refs: T<n>` footer.

## Skills

Claude can also invoke these:

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Question a plan until it is clear, direction before details |
| [specify](skills/specify/SKILL.md) | Write the outcome as one or more specs with tickets, each a draft PR |
| [implement](skills/implement/SKILL.md) | Build each ticket test first on the spec's branch; several specs run in parallel subagents |
| [deliver](skills/deliver/SKILL.md) | Run checks and inspect, update the PR, mark it ready once CI passes |
| [inspect](skills/inspect/SKILL.md) | Check a range of changes with the built-in `/code-review` and against the spec, reported separately |
| [commit](skills/commit/SKILL.md) | Stage only this change and write a Conventional Commits message |
| [define](skills/define/SKILL.md) | Maintain GLOSSARY.md and ADRs |

| [architect](skills/architect/SKILL.md) | Propose architecture refinements based on mainstream design principles; `/architect overhaul` plans a change of stack or architecture; runs on the changed area after deliver |
| [gate](skills/gate/SKILL.md) | Audit the project's GitHub Actions and merge settings so the PR gate is fast and stable; deliver calls it when CI is slow or missing |

## Unattended

You approve the direction (specs); the rest runs on its own, and you merge.

```
/implement all ─► builds every approved spec PR in dependency order, in parallel
   each ticket: TDD, fast checks (design checks included), commit, push
   a fix that will not converge ─► root cause ─► still stuck ─► BLOCKED, next spec
deliver ─► ready ─► architect on the changed area, gate when needed
              └─► findings open as spec PRs labelled proposal, built only after you remove the label
```

- Every design decision a tool can check gets a check in CI (an architectural fitness function), so later agents cannot quietly break it.
- Before starting, the fast checks run once; a branch that was already broken is reported, not fixed inside the spec.
- Library and API usage follows the official docs for the version in use, with URL and version in the spec.
- `/implement all` can run as a Claude Code scheduled task.

Once a PR is ready, Claude Code's built-in `/steward` can keep handling review comments.

## License

MIT. Matt Pocock's original copyright is kept; see [LICENSE](LICENSE).
