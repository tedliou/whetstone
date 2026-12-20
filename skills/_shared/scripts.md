# Script reference

Run from inside the repo or any of its worktrees, with the command in the skill's Shared scripts line. Write the path out in full: `${CLAUDE_SKILL_DIR}` is substituted in SKILL.md, not in the shell. Output is one record per line, fields separated by a tab.

## context

No arguments. Always exits 0.

| Line | Fields | Notes |
|---|---|---|
| `gh` | `ok <login>`, `missing <fix>`, `not-logged-in <fix>` | Anything but `ok`: tell the user the fix before any GitHub step |
| `git` | `ok <toplevel>` or `not-a-repo` | Nothing follows `not-a-repo` |
| `repo` | `<owner/name> <default-branch>`, `none <why>`, `not-github <url>` | `-` when the default branch is unknown |
| `base` | `<branch> <source>` | Guessed PR target. Source `merged-prs`: the most common target of the merged PRs among the last 30 closed ones. `default`: no merged PRs, so the default branch. `- -`: unknown |
| `prefix` | `<prefix> <count>/<total>` or `-` | Up to three branch-name prefixes (`feat/`) seen in merged PRs, most common first |
| `branch` | `<name>` | `detached` when HEAD is detached |
| `changes` | `<count>` | Uncommitted paths, untracked included |
| `done` | `<IDs>` or `-` | Comma-separated tickets with a `Refs: T<n>` commit after the branch's opening commit (`chore: open <branch>`, made by `pr open`), following first parents only, so commits merged in from base or a lower stack layer do not count. When that commit is gone (GitHub drops it when it rebases a stack's upper layers after the bottom merges), the commits on no other origin branch, except branches that contain this one |

## pr

The one way skills read and write pull requests. Results are PR lines, `pr <number> <state> <base> <head> <url>`, with state `draft`, `open`, `merged`, or `closed`. Errors print `error <how to fix>` and exit 1.

| Subcommand | Stdin | Does |
|---|---|---|
| `open <branch> <base> [proposal]` | the spec, starting with its `# ` title | Adds an empty commit on `origin/<base>`, pushes it as `<branch>` (no checkout), opens a draft PR with the spec as title and body. `proposal` adds the label that keeps it out of the queue until the user removes it |
| `queue` | | One PR line per approved spec: open drafts with a `## Tickets` section and no `proposal` label, oldest first |
| `view <branch or number>` | | Prints the PR line, then the spec: `# <title>` and the body up to the notes. `pr none` when there is no PR |
| `edit <number>` | the spec | Replaces the title and spec; keeps the notes |
| `notes <number>` | the notes | Replaces the notes, after a `<!-- whetstone:notes -->` line; keeps the spec |
| `ready <number>` | | Marks the PR ready. Uses `gh pr ready`, and the REST route Claude Code cloud sessions offer where GitHub's GraphQL API is blocked |
| `stack` | | Prints `stack available`, or `stack unavailable <why>`, from `GET /repos/{owner}/{repo}/stacks`. Always exits 0 |
| `stack <n> <n> [<n>...]` | | Links 2 or more PRs, bottom first, into a GitHub native stack (`POST /repos/{owner}/{repo}/stacks`). Each PR's base must be the head branch of the one before. Prints `stack <stack number> <n,n,...>` |
| `restack <number>` | | For that PR and every open PR stacked above it, bottom up: moves the local branch to origin when it holds nothing origin never had (GitHub rewrites the layers above after the bottom merges), then merges the branch below into it unless it already contains it, and pushes normally. The PR's own base is merged only when it is another open PR's head. Never rebases, never force-pushes. Needs a clean worktree; returns to the branch it started on |

`restack` prints one line per layer, then exits 0:

```
restack  <number>  none                 already contains the branch below
restack  <number>  synced               local branch moved to origin; nothing to merge
restack  <number>  merged    <sha>      merged the branch below and pushed
restack  <number>  conflict  <files>    merge aborted, nothing pushed for this layer or those above; stops here
```

It prints `error` and exits 1, changing nothing, when the worktree has uncommitted changes, a local branch holds commits never pushed, or two open PRs target the same branch.

## ci-wait <pr number>

Waits until every workflow run and check run on the PR's head commit has finished (at most 30 minutes, and never a pass in the first 30 seconds, while checks are still being created), then prints its result and exits 0 (1 only for a bad argument). Run it as a background command.

```
ci  pass      <seconds>
ci  fail      <check name>  <url>     one line per failed check
ci  none                              no checks appeared within 2 minutes: the repo has no CI
ci  conflict                          merge conflict: pull_request workflows cannot run
ci  timeout   <seconds>
```

## ci-facts [base]

The GitHub facts behind the PR gate, for the gate skill. Base defaults to the repo's default branch. Always exits 0.

```
base      <branch>
required  <check name>                one per required status check, or -
queue     yes|no                      merge queue required on base
settings  auto_merge=<b> delete_branch=<b> squash_title=<value>
workflow  <name>  <median seconds>  <failed>/<runs>     last 20 completed pull_request runs each
```

All scripts call GitHub through `gh api` (REST), so they also work where GitHub's GraphQL API is blocked; `pr ready` is the one exception and falls back as described. The stacks endpoints are called with the header `X-GitHub-Api-Version: 2026-03-10`.
