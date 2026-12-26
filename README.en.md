# whetstone

[正體中文](README.md)

Personal Claude Code skills. Forked from [mattpocock/skills](https://github.com/mattpocock/skills) and rewritten. See [UPSTREAM.en.md](UPSTREAM.en.md) for what came from where.

Two steps: agree first, then build it to the end. It needs nothing but git; a project with no remote, an old self-hosted GitLab, and GitHub all work the same way.

## Install

Needs Claude Code and git.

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

## Flow

```
/align                          /implement                        merge
agree on what to build     ->   build, test, one review      ->   project setting
you decide                      runs on its own                   automatic, or a person
```

| Step | Result |
|---|---|
| align | Settles the direction with questions. A change that fits one session is agreed in at most ten lines and built at once; one that is built later, by somebody else, or after an approval is written as `SPEC.md` on its own branch |
| implement | Builds it in one session: follows the spec, adds the tests worth keeping, has a fresh reviewer read the change once, and leaves a branch ready to merge with a summary |

- When there is a spec, it and the progress are on the branch. When a conversation gets long, `/clear` and run `/implement <branch>`; another machine can go on the same way.
- `SPEC.md` exists only while the work goes on. It is removed at the end and never stays in your project.
- A test has to earn its place: rules, boundaries, changes of state, fixed bugs. Wording, styles, constants, and the framework itself are not tested, so CI stays fast.
- One agent builds a spec, and several specs are built one after another. There are no conflicts between parallel agents to resolve.
- With a remote it pushes; where the project uses pull or merge requests it opens one; where it cannot, it gives you the text and the link.
- What only your project needs checked, such as several people working at once, going to the background and back, or old save files, goes in that project's `CLAUDE.md`, and the review follows it.
- Only the safety lines are fixed: no force-push, no skipped hooks, no secrets, no changed repository settings, no merging on its own.

`/implement all unattended` builds every branch that holds a spec, one after another, without asking. It can run as a scheduled task.

## Who merges

One setting per project. With this line in the project's `CLAUDE.md`, finished work is merged automatically:

```
Merge: auto
```

Without it, the work stops at a finished branch and waits for a person. Who reviews is the project's own rule.

A GitHub project can also use the [PR gate](docs/gate.md), which reviews and merges on its own. It is optional.

## Skills

| Skill | Purpose |
|---|---|
| [align](skills/align/SKILL.md) | Agree on the direction and write the spec |
| [implement](skills/implement/SKILL.md) | Take a spec to a branch that is ready to merge |
| [define](skills/define/SKILL.md) | When needed: maintain GLOSSARY.md and ADRs |
| [architect](skills/architect/SKILL.md) | When needed: review architecture; `/architect overhaul` plans a big change |
| [gate](skills/gate/SKILL.md) | When needed: audit GitHub Actions and find where CI spends its time |

## Where the rules come from

The building rules were chosen by experiment: the same tasks with the rules, with fewer, and with none. Method and data are in [issue #27](https://github.com/tedliou/whetstone/issues/27) and [experiments](experiments/).

## License

MIT. Matt Pocock's original copyright is kept; see [LICENSE](LICENSE).
