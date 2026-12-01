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
/align -> /specify -> /implement -> /ship -> you merge on GitHub
```

Each step ends by asking whether to continue; say yes and it does. Any step can also be called on its own.

| Step | Result |
|---|---|
| align | The plan questioned until clear, ending in a table of decisions |
| specify | `spec.md` and `tickets.md` written; no git changes |
| implement | After asking you: branch, domain changes applied, push, draft PR. Then each ticket in order, one commit each |
| ship | Review and fixes, PR body rebuilt from the spec, then after asking you, push and mark ready |

```
<main worktree>/.local/
  specs/<slug>/spec.md       written by specify
  specs/<slug>/tickets.md    written by specify, status updated by implement
  specs/<slug>/pr-notes.md   written by ship, appended to the PR body after the spec
  architecture/<slug>.md     written by architect
```

To work on several features at once, open one worktree per feature and run the flow in each. You can also write several specs in the main worktree first and let each worktree implement one.

## Skills

Claude can also invoke these:

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Question a plan until it is clear, direction before details |
| [specify](skills/specify/SKILL.md) | Write the outcome as a spec and tickets |
| [implement](skills/implement/SKILL.md) | Open the branch and draft PR, then build each ticket test first |
| [ship](skills/ship/SKILL.md) | Review, update the PR, and mark it ready |
| [review](skills/review/SKILL.md) | Check a range of changes against standards and the spec |
| [commit](skills/commit/SKILL.md) | Stage only this change and write a Conventional Commits message |
| [define](skills/define/SKILL.md) | Maintain GLOSSARY.md and ADRs |

Only you can invoke these:

| Skill | Purpose |
|---|---|
| [architect](skills/architect/SKILL.md) | Propose architecture refinements based on mainstream design principles; `/architect overhaul` plans a change of stack or architecture |

## License

MIT. Matt Pocock's original copyright is kept; see [LICENSE](LICENSE).
