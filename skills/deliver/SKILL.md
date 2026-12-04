---
name: deliver
description: Finishes a spec PR with fast checks, inspect, must-fix fixes, one push, a CI wait, marking it ready, and an architecture step-back. Use when asked to deliver a spec or make its PR ready, or when continuing from implement.
argument-hint: "[spec PR number] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git push) Bash(git merge *) Bash(gh run view *) Bash(gh run rerun *)
---

# Deliver

Take a spec branch to a PR that is ready for the user to merge. PR rules, the ready rule, run decisions, and unattended mode: [workflow.md](../_shared/workflow.md). With `unattended` in the argument, never ask.

Shared scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context`. Stop if `gh` is not `ok` or the branch is the base.
2. The spec: `pr view` the argument, else the current branch. With `pr none`, stop and say so: deliver works on a spec's PR.
3. If `context`'s `done` line does not list every ticket in the spec, ask whether to deliver anyway (unattended: report `DRAFT` and stop). If there are uncommitted changes, list them and ask (unattended: report `BLOCKED`).
4. Base: the base on the PR line.
5. Run the fast checks once, or the full checks when the project has no PR CI (no workflow runs on pull requests). Fix failures in new commits with the [commit](../commit/SKILL.md) skill, following [failing checks](../_shared/workflow.md#failing-checks). Confirm that every test written for the spec's Testing cases runs under a project command: small ones appear in this output, medium and large ones are selected by a command CI runs. A test that no project command runs is a must-fix. Large tests that need an environment this machine lacks are left to CI; list them in Verification.
6. Invoke the [inspect](../inspect/SKILL.md) skill on `origin/<base>...HEAD` with the PR number. Confirm each must-fix against the code before fixing it, since a reviewer can be wrong; fix the real ones in new commits and run the related checks after each (the full checks with no PR CI). Keep judgement findings, and must-fix findings you rejected with the reason, for Review notes.
7. If a decision moved while building, `pr edit` the spec so the PR matches what was built.
8. `git push`: the spec's tickets and fixes go up together, so CI runs once. In a [stack](../_shared/workflow.md#stacks), run `pr restack <number>`, which merges the layer below if it moved and passes these commits to the layers above; on `conflict`, follow the Stacks rules. List what it merged in the report.
9. Start `ci-wait <pr number>` as a background command, so the session is woken when it ends, and draft the PR notes from [templates/pr-notes.md](../_shared/templates/pr-notes.md) while it runs. Verification lists only commands run in this session, with their results. In a stack that implement is building, a layer below the top stops here; implement finishes it from step 10 after the top layer's push.
10. Act on its line:
    - `ci pass`: record the time in Verification.
    - `ci fail`: read the failing log (`gh run view <id> --log-failed`) and reproduce the failure locally. If it reproduces or the diff touches it, fix it under [failing checks](../_shared/workflow.md#failing-checks) and go back to step 8. If not, rerun once (`gh run rerun <id> --failed`); a pass on rerun is a flaky test, named in Review notes; a second failure stops with the cause.
    - `ci none`: CI did not run. If step 5 ran the fast checks, run the full checks now; when they need fixes, go back to step 8. Say so in Verification. In a stack, when the base is another spec's branch, stop at draft and say so.
    - `ci conflict`: merge `origin/<base>` into the branch, run the fast checks, and go back to step 8.
    - `ci timeout`: stop and report the checks still running.
11. Run `pr notes <number>` with the notes on stdin. If the ready rule holds and the run decision is to mark ready (ask, when it is not settled and you are not unattended), `pr ready <number>`.
12. Step back. Invoke the [architect](../architect/SKILL.md) skill with `proposal` and the files this PR changed (`git diff --name-only origin/<base>...HEAD`). When CI took over about 10 minutes or there is none, also invoke the [gate](../gate/SKILL.md) skill with `proposal`. Both open what they find as proposal specs and change nothing else.
13. Report the PR URL and whether it is ready, with `git diff --stat origin/<base>...HEAD` totals. Unattended: reply with the line the brief asks for. Merging is the user's step.
