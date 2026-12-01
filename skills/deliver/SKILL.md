---
name: deliver
description: Finishes a spec branch, running checks and inspect, fixing must-fix findings, rebuilding the PR body from the spec, and marking the PR ready once CI passes. Use for a branch with a spec when asked to deliver it or make its PR ready, or when continuing from implement.
argument-hint: "[spec slug] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git push) Bash(gh run view *) Bash(gh run rerun *) Bash(gh pr ready *)
---

# Deliver

Take a spec branch to a PR that is ready for the user to merge. PR rules, the ready rule, run decisions, and unattended mode: [workflow.md](../_shared/workflow.md). With `unattended` in the argument, never ask.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok` or the branch is the base.
2. The spec: the argument, else the `current` line. With no spec, stop and say so: deliver needs a spec, because the PR body is built from it.
3. Read `spec.md` and `tickets.md`. If `context`'s `current` line does not list every ticket as done, ask whether to deliver anyway (unattended: report `DRAFT` and stop). If there are uncommitted changes, list them and ask (unattended: report `BLOCKED`).
4. Base: the open PR's base (`gh api "repos/{owner}/{repo}/pulls?state=open&head={owner}:<branch>" --jq '.[0].base.ref'`), else the run decision, else [repo facts](../_shared/workflow.md#repo-facts).
5. Run the full checks once. Fix failures in new commits with the [commit](../commit/SKILL.md) skill, following [failing checks](../_shared/workflow.md#failing-checks). Confirm that the tests written for the spec's Testing cases appear in the output; a test that no project command runs is a must-fix. Large tests that need an environment this machine lacks are left to CI; list them in Verification.
6. Invoke the [inspect](../inspect/SKILL.md) skill on `origin/<base>...HEAD` with the slug. Confirm each must-fix against the code before fixing it, since a reviewer can be wrong; fix the real ones in new commits and run the full checks again. Keep judgement findings, and must-fix findings you rejected with the reason, for Review notes.
7. If a decision moved while building, update `spec.md` so the PR body matches what was built (unattended: record it in Review notes instead).
8. Run `pr-sync <slug> <base>`. It pushes and creates or updates the PR.
9. Start `ci-wait <pr number>` as a background command, so the session is woken when it ends, and draft the PR notes from [templates/pr-notes.md](../_shared/templates/pr-notes.md) while it runs. Verification lists only commands run in this session, with their results.
10. Act on its line:
    - `ci pass`: record the time in Verification. Over about 10 minutes, add a Review note: "CI took N minutes; run /gate".
    - `ci fail`: read the failing log (`gh run view <id> --log-failed`) and reproduce the failure locally. If it reproduces or the diff touches it, fix it under [failing checks](../_shared/workflow.md#failing-checks), push, and go back to step 9. If not, rerun once (`gh run rerun <id> --failed`); a pass on rerun is a flaky test, named in Review notes; a second failure stops with the cause.
    - `ci none`: the repo has no CI; say so in Verification, rely on the local checks, and add a Review note: "No CI; run /gate".
    - `ci conflict`: merge `origin/<base>` into the branch, run the full checks, push, and go back to step 9.
    - `ci timeout`: stop and report the checks still running.
11. Run `pr-sync <slug> <base> -` with the notes on stdin, so the PR body carries them. If the ready rule holds and the run decision is to mark ready (ask, when it is not settled and you are not unattended), `gh pr ready <url>`.
12. Report the PR URL and whether it is ready, with `git diff --stat origin/<base>...HEAD` totals. Unattended: reply with the line the brief asks for. Merging is the user's step.
