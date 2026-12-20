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
/align -> /specify -> /implement -> /deliver -> you merge on GitHub
```

| Step | Result |
|---|---|
| align | The plan questioned until clear, ending in a table of decisions |
| specify | One or more specs written, the split and run decisions settled in one question, each opened as a draft PR without a checkout |
| implement | The spec's branch checked out, each ticket built in order with the related checks only, one commit each, not pushed |
| deliver | Fast checks and inspect run and fixed, one push, CI's full run awaited in the background and failures triaged, PR marked ready once CI passes |

The run decisions (base and branches, which specs, whether dependent specs stack, mark ready, who builds) are settled once, before specify opens the PRs. implement then runs straight through deliver without stopping to ask.

### One spec

```
specify -> draft PR -> implement (this session) -> deliver -> ready
```

To keep this session free (for example to plan the next feature), choose a subagent builder in specify, or run `/implement <PR number> subagent`. The subagent builds in its own worktree through deliver and ends with `READY`, `DRAFT`, or `BLOCKED`; this session asks you a `BLOCKED` question and passes the answer on.

```
implement 12 subagent
  └─ subagent #12 (worktree) -> build -> deliver -> ready
```

### Several specs

`/implement 12 13 14` (PR numbers) starts one subagent per independent spec, each in its own worktree, which builds it and marks its PR ready once everything passes. The main session only dispatches and collects results. A spec that depends on another starts after that one is merged.

```
implement 12 13 14
  ├─ subagent #12 (worktree) -> build -> deliver -> ready
  ├─ subagent #13 (worktree) -> build -> deliver -> ready
  └─ #14 depends on #12: run /implement 14 after #12 is merged
```

### Stack

A spec that depends on another normally waits for it to merge. When that review will take a while, choose a stack in specify: two or more specs in a straight line (no limit on the number of layers), each PR targeting the branch of the spec below, linked with GitHub's native [stacked pull requests](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs). The upper specs start without waiting for the merge.

```
main
 └─ #21 export-core  (base main)
     └─ #22 export-csv (base export-core)
         └─ #23 export-ui (base export-csv)
implement 21 22 23 -> built in order, each layer pushed before the next starts -> CI awaited bottom first after the top push -> all three PRs ready
you merge bottom first on GitHub; GitHub moves the next PR onto main
```

- An upper layer does not wait for the CI of the layer below. When that CI fails, the fix is merged into the layers above, and their own CI checks them again.
- When the spec below gets new commits after review, run `/deliver <that PR>`: it merges them into the specs above. It never rebases or force-pushes.
- GitHub will not merge an upper PR before the ones below, so every layer can be marked ready.
- After the bottom merges, GitHub rebases the layers above on its servers. GitHub's docs disagree on whether those commits are signed, and in testing they were not; mind this if your project requires signatures.
- A tree of dependencies, GitHub Enterprise Server, or a stack that cannot be linked falls back to waiting for the merge.

You can also open separate sessions yourself, each running `/implement <PR number>`. This suits watching a spec in another window or on another machine, and answering questions along the way:

- Terminal: `claude --worktree <name>`, then `/implement <PR number>`.
- Agent view: enter `/implement <PR number>` in the dispatch input. Background sessions commit, push, and may open a draft PR on their own by default; the spec's PR already exists, so say in the prompt that whetstone manages the PR.

Progress lives in git: one commit per ticket with a `Refs: T<n>` footer, so any session picks up where the last one stopped. Ticket commits are pushed by deliver; a run that stops early (BLOCKED, DRAFT, a question) pushes first, so another machine can continue. If a session crashes, unpushed commits stay on its machine.

## Skills

Start any of them with `/name`; Claude also invokes them when they fit:

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Question a plan until it is clear, direction before details |
| [specify](skills/specify/SKILL.md) | Write the outcome as one or more specs with tickets, each a draft PR |
| [implement](skills/implement/SKILL.md) | Build each ticket test first on the spec's branch; several specs, or `subagent`, go to subagents |
| [deliver](skills/deliver/SKILL.md) | Run checks and inspect, update the PR, mark it ready once CI passes |
| [inspect](skills/inspect/SKILL.md) | Check a range of changes with the built-in `/code-review`, and against the spec with a subagent, reported separately |
| [commit](skills/commit/SKILL.md) | Stage only this change and write a Conventional Commits message |
| [define](skills/define/SKILL.md) | Maintain GLOSSARY.md and ADRs |
| [architect](skills/architect/SKILL.md) | Propose architecture refinements based on mainstream design principles; `/architect overhaul` plans a change of stack or architecture; runs on the changed area after deliver |
| [gate](skills/gate/SKILL.md) | Audit the project's GitHub Actions and merge settings so the PR gate is fast and stable; deliver calls it when CI is slow or missing |

## Unattended

You approve the direction (specs); the rest runs on its own, and you merge.

```
/implement all ─► builds every approved spec PR in dependency order, in parallel
   each ticket: TDD, related checks, commit (pushed in deliver)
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
