---
name: ship
description: Reviews a finished spec branch, fixes must-fix findings, then pushes, rebuilds the PR body from the spec, and marks the PR ready. Use when asked to ship or open the PR, or when continuing from implement.
argument-hint: "[spec slug]"
---

# Ship

Turn a finished spec branch into a PR ready for the user to merge. PR rules: [workflow.md](../_shared/workflow.md#pull-requests).

Shared scripts: `${CLAUDE_SKILL_DIR}/../_shared/scripts/` (how to run them: [workflow.md](../_shared/workflow.md#scripts)).

## Steps

1. Run `context`. Stop if `gh` is not `ok`, or if the current branch is the base.
2. Pick the spec: the argument, else the `spec` line whose slug the branch name ends with. Read its `spec.md` and `tickets.md`.
3. If some tickets are not `done`, list them and ask whether to ship anyway.
4. If there are uncommitted changes, list them and ask. Do not commit them silently.
5. Find the base: the open PR's base (`gh pr view --json baseRefName`), else as in [repo facts](../_shared/workflow.md#repo-facts).
6. Invoke the [review](../review/SKILL.md) skill on `origin/<base>...HEAD` with the slug.
   - Fix each must-fix finding in a new commit with the [commit](../commit/SKILL.md) skill, then run the full test suite and checks again.
   - Keep judgement findings for Review notes.
7. Write `pr-notes.md` beside the spec from [templates/pr-notes.md](../_shared/templates/pr-notes.md). Verification lists only commands actually run in this session, with their results.
8. Ask once: push, update the PR, and mark it ready? Skip the question if the user already said yes in this conversation, for example by accepting implement's offer to continue.
9. Run `pr-sync <slug> <base>`, then `gh pr ready <url>` when the PR is still a draft.
10. Report the PR URL. Merging is the user's step.

If the spec changed while implementing (a decision moved), update `spec.md` before step 9, so the PR body matches what was built.
