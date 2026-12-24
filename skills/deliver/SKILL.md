---
name: deliver
description: Finishes a spec PR with checks, one fresh review, a push, a CI wait, and marking it ready. Use when asked to deliver a spec or make its PR ready, or when continuing from implement.
argument-hint: "[spec PR number] [unattended]"
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/*) Bash(git push) Bash(git merge *) Bash(gh run view *) Bash(gh run rerun *)
---

# Deliver

Take a built spec to a PR that is ready to merge. Rules: [workflow.md](../_shared/workflow.md). Scripts, output described in [scripts.md](../_shared/scripts.md):

- bash: `bash "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.sh" <args>`
- PowerShell: `powershell -NoProfile -ExecutionPolicy Bypass -File "${CLAUDE_SKILL_DIR}/../_shared/scripts/<name>.ps1" <args>`

## Steps

1. Run `context` and `pr view`. Stop when there is no PR, a ticket is not done, or changes are uncommitted, and say which.
2. Review once, by someone who did not write it. When the repo's PR gate already reviews with Claude ([gate.md](https://github.com/tedliou/whetstone/blob/main/docs/gate.md)), that is the review; otherwise invoke [inspect](../inspect/SKILL.md). Check each finding against the code, fix the real must-fix ones in a new commit, and run the checks. Do not review again after the fixes.
3. If a decision moved while building, `pr edit` the spec to match. Then `git push`. In a [stack](../_shared/stacks.md), `pr restack <number>`.
4. Run `ci-wait <number>` as a background command and act on its result:
   - `ci pass`: go on.
   - `ci fail`: read the log (`gh run view <id> --log-failed`). Fix what this change caused and push. When it has nothing to do with this change, rerun it once (`gh run rerun <id> --failed`) and name the flaky test in the notes.
   - `ci none`: run the project's full checks here instead; without them the PR stays a draft.
   - `ci conflict`: merge `origin/<base>` into the branch, run the checks, and push.
   - `ci timeout`: stop and say what is still running.
5. `pr notes <number>` with [templates/pr-notes.md](../_shared/templates/pr-notes.md) on stdin: only checks that were really run, choices the spec did not settle, and what a person should look at.
6. `pr ready <number>`, unless the user chose to stop at draft. Report the URL. What happens next is the repository's setting: the gate merges it, the user does, or a reviewer approves it first.
