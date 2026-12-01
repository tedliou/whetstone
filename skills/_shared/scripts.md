# Script reference

Run from inside the repo or any of its worktrees, with the command in the skill's Shared scripts line. Write the path out in full: `${CLAUDE_SKILL_DIR}` is substituted in SKILL.md, not in the shell. Output is one record per line, fields separated by a tab.

## context

No arguments. Always exits 0.

| Line | Fields | Notes |
|---|---|---|
| `gh` | `ok <login>`, `missing <fix>`, `not-logged-in <fix>` | Anything but `ok`: tell the user the fix before any GitHub step |
| `git` | `ok <toplevel>` or `not-a-repo` | Nothing follows `not-a-repo` |
| `main` | `<path>` or `none <why>` | The main worktree, where `.local/` lives |
| `repo` | `<owner/name> <default-branch>`, `none <why>`, `not-github <url>` | `-` when the default branch is unknown |
| `base` | `<branch> <source>` | Guessed PR target. Source `merged-prs`: the most common target of the merged PRs among the last 30 closed ones. `default`: no merged PRs, so the default branch. `- -`: unknown |
| `prefix` | `<prefix> <count>/<total>` or `-` | Up to three branch-name prefixes (`feat/`) seen in merged PRs, most common first |
| `branch` | `<name> <ahead>` | `ahead` is commits ahead of `origin/<base>`, or `-` |
| `changes` | `<count>` | Uncommitted paths, untracked included, `.local/` excluded |
| `spec` | `<slug> <tickets>` | One per folder in `.local/specs/` |
| `current` | `<slug> <done IDs>` | The spec whose slug the branch name is, alone or after a `prefix/`, and the comma-separated ticket IDs that have a `Refs: T<n>` commit on the branch, or `-` |
| `worktree` | `<path> <branch>` | One per other worktree |

## localdir <path>

`<path>` is lowercase kebab-case segments joined by `/`, such as `specs/csv-export`. Creates `<main>/.local/<path>` and adds `/.local/` to `.git/info/exclude` when missing.

```
dir      <absolute path>  created|exists
exclude  added|present
```

Exits 1 with an `error <how to fix>` line on a bad path or outside a non-bare repo.

## pr-sync <slug> [base] [-]

Pushes the current branch, then updates its open PR from `.local/specs/<slug>/`: title from the `#` heading of `spec.md`; body from the rest of `spec.md`, then, with `-` as the third argument, the notes read from stdin after a `<!-- whetstone:notes -->` line, then `tickets.md` folded in a `<details>` block after a `<!-- whetstone:tickets -->` line. With no open PR, it creates a draft PR into `<base>`; without `<base>` that is an error. It never marks the PR ready.

```
pr  created|updated  <url>
```

Exits 1 with an `error <how to fix>` line when the spec is missing, HEAD is detached, or git or gh fails.

## ci-wait <pr number>

Waits until every workflow run and check run on the PR's head commit has finished (at most 30 minutes, and never a pass in the first 30 seconds, while checks are still being created), then prints its result and exits 0. Run it as a background command.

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

All scripts call GitHub through `gh api` (REST) only, so they also work where GitHub's GraphQL API is blocked.
