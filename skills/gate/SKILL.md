---
name: gate
description: Audits a project's GitHub Actions and merge settings against a checklist so the PR gate is fast and stable, and hands fixes to specify. Use when asked about CI speed, flakiness, or setup.
argument-hint: "[workflow file, or a concern such as slow or flaky]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*)
---

# Gate

The PR gate is the set of checks a PR must pass before it merges. Find what makes it slow, flaky, or unsafe, and propose fixes. Change no files and no repo settings: workflow fixes go through specify, so the PR that changes CI is also the run that proves it.

Words and how to ask: [workflow.md](../_shared/workflow.md).

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok` or `repo` is not a GitHub repo.
2. Read every file in `.github/workflows/`, `.github/dependabot.yml`, and the test commands in the manifests. Run `ci-facts <base>`. With an argument, audit that workflow or concern first and report it at the top.
3. Place every check the project has in the tier table in [checklist.md](checklist.md). When CI is slow, find which steps and which tests take the time before proposing anything: a few tests that start processes or wait often cost more than hundreds of others.
4. Go through the checklist rows. Give each row `pass`, `fail`, or `n/a`, with evidence: a file and line, or a `ci-facts` line.
5. Report (format below). With no workflows at all, say so and propose the target shape from checklist.md.
6. Ask which findings to fix, in one question. Invoke specify with the chosen ones as one spec titled `ci: <summary>`. Print settings findings as `gh` commands for the user to run; do not run them.

## The spec gate hands to specify

- Checks: the PR's own CI run is the proof; no other test is needed.
- The `ci` aggregate job comes in the first ticket. Changing which check is required is a settings step after merge; done earlier, every open PR waits on a check that never reports.
- Resolve action SHAs with `git ls-remote https://github.com/<owner>/<action> <tag>` during implement, never from memory.

## Report

```
Gate: 14 minutes median, 3 of 20 runs failed. Required: test (should be: ci)

| Row | Result | Evidence | Fix |
|---|---|---|---|
| concurrency | fail | ci.yml: no concurrency key | Cancel superseded PR runs |

Tiers: <the tier table, filled with this project's checks>
Settings: <gh commands, or None>
```

Keep `pass`, `fail`, and `n/a` as written. Show only `fail` rows unless asked for all.
