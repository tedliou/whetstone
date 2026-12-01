---
name: deliver
description: Finishes a spec branch, running checks and inspect, fixing must-fix findings, rebuilding the PR body from the spec, and marking the PR ready once CI passes. Use for a branch with a spec when asked to deliver it or make its PR ready, or when continuing from implement.
argument-hint: "[spec slug] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git push) Bash(gh pr checks *) Bash(gh pr ready *)
---

# Deliver

Take a spec branch to a PR that is ready for the user to merge. PR rules, the ready rule, run decisions, and unattended mode: [workflow.md](../_shared/workflow.md). With `unattended` in the argument, never ask.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok` or the branch is the base.
2. The spec: the argument, else the `current` line. With no spec, stop and say so: deliver needs a spec, because the PR body is built from it.
3. Read `spec.md` and `tickets.md`. If some tickets are not `done`, ask whether to deliver anyway (unattended: report `DRAFT` and stop). If there are uncommitted changes, list them and ask (unattended: report `BLOCKED`).
4. Base: the open PR's base (`gh pr view --json baseRefName`), else the run decision, else [repo facts](../_shared/workflow.md#repo-facts).
5. Run the full checks once. Fix failures in new commits with the [commit](../commit/SKILL.md) skill. Large tests that need an environment this machine lacks are left to CI; list them in Verification.
6. Invoke the [inspect](../inspect/SKILL.md) skill on `origin/<base>...HEAD` with the slug. Confirm each must-fix against the code before fixing it, since a reviewer can be wrong; fix the real ones in new commits and run the full checks again. Keep judgement findings, and must-fix findings you rejected with the reason, for Review notes.
7. If the spec changed while building (a decision moved), update `spec.md` now, so the PR body matches what was built.
8. Write `pr-notes.md` beside the spec from [templates/pr-notes.md](../_shared/templates/pr-notes.md). Verification lists only commands run in this session, with their results.
9. Run `pr-sync <slug> <base>`. It pushes and creates or updates the PR.
10. If the run decision is to mark ready (ask, when it is not settled and you are not unattended), wait for CI with `gh pr checks <url> --watch --fail-fast`; it can take minutes, so run it in the background if your shell would time out. Then apply the ready rule: when it holds, `gh pr ready <url>`; when CI fails, read the failing log (`gh run view <id> --log-failed`), fix, push, and wait again, at most twice before stopping with the cause. Add a Review note when CI took over about 10 minutes (name the slow jobs; they may belong in a merge queue or post-merge run) or when a check failed and then passed with no code change (name the flaky test). Put the CI result and these notes in `pr-notes.md` and run `pr-sync` again.
11. Report the PR URL and whether it is ready, with `git diff --stat origin/<base>...HEAD` totals. Unattended: reply with the line the brief asks for. Merging is the user's step.
