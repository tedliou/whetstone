# PR gate

A reusable workflow that decides whether a PR merges without the owner. Rules run first, then a Claude review. When both pass, the gate turns on auto-merge and GitHub merges once every required check is green. Agents open PRs and mark them ready; they never merge. The review runs on Opus at medium effort, to keep it within the owner's usage limits.

## What it decides

| Result | When | Effect |
|---|---|---|
| approve | Rules pass and the review approves, tier L0 to L2 | auto-merge on; the run passes |
| request_changes | The review finds a blocking problem, gitleaks finds a secret in the PR's commits, or a Dependabot update is larger than `dependabot-max` | auto-merge off; the run fails; inline comments on the PR |
| needs_ted | Tier L3: a sensitive path, a private term, an author not on the trusted list, or the review says the owner must decide | label `needs-ted`, one mention of the owner per head commit; the run fails |
| hold | The PR has the `hold` label | the run fails |

- A draft passes without review and never merges; `ready_for_review` runs the gate again.
- A PR whose base is not the default branch (an upper layer of a stack) is reviewed but not merged. When the layer below merges, GitHub retargets it to the default branch and the gate runs again.
- The owner approves a needs_ted PR by adding the `ted-ok` label. It clears needs_ted only; blocking problems still block. It covers one head commit: it counts on the run that adding it starts and afterwards only for the commit it was accepted on; a new push or a cancelled run removes it.
- Dependabot PRs skip the review: secrets are not available to them. Patch and minor updates merge on rules alone; Dependabot updates to sensitive paths (for example action pins in `.github/workflows/`) still need the owner.
- PRs from forks get no secrets and never merge through the gate.
- claude-code-action does not run when the PR changes the calling workflow file (it requires the file to match the default branch). Such a PR is needs_ted and merges once the owner adds `ted-ok`.

## Secret scan

Every non-draft PR is scanned with gitleaks (pinned version, checksum verified) over its own commits, using the repo's `.gitleaks.toml` when it has one. A finding blocks the PR whatever else was decided, `ted-ok` included. This gives every repo that calls the gate the same scan without another required check.

## Decision tiers

The review picks a tier and the gate takes the highest of the tier the PR body claims (`Decision tier: L1`, `決策等級：L1`, or that phrase as a heading with `L1` on the next line), the review's tier, and the rules' floor (L3 for sensitive paths and untrusted authors). A tier can only go up. A repo defines what each tier covers in `docs/org.md`; without one, the review uses the defaults in the workflow's prompt.

Every run labels the PR `decision:L0` to `decision:L3` and updates one comment with the tier, who decided, the review summary, the head commit, the time, and the run link. The labels and comments are the audit record.

## Merging

A merge done with the workflow's own `GITHUB_TOKEN` starts no push workflows (deploys, releases), and the Claude app token from claude-code-action is revoked when that step ends. So the gate turns on auto-merge with `MERGE_TOKEN`, a fine-grained token of the owner limited to the repos that call the gate, with Contents and Pull requests set to read and write. The merge then counts as the owner's and starts the push workflows. Without `MERGE_TOKEN` the gate falls back to the workflow token and warns. It merges with a merge commit when the repo allows one, else by squash. The job needs `contents: write` for that fallback.

## Calling it

The repo needs the `CLAUDE_CODE_OAUTH_TOKEN` secret (`claude setup-token`), the `MERGE_TOKEN` secret, the Claude GitHub App installed, and auto-merge allowed. Add `.github/workflows/gate.yml`:

```yaml
name: gate
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review, labeled, unlabeled, edited]
permissions: {}
concurrency:
  group: gate-${{ github.event.pull_request.number }}
  cancel-in-progress: true
jobs:
  gate:
    permissions:
      contents: write
      pull-requests: write
      issues: write
      id-token: write
    uses: tedliou/whetstone/.github/workflows/gate.yml@<sha> # pin a commit
    secrets:
      CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
      MERGE_TOKEN: ${{ secrets.MERGE_TOKEN }}
      PRIVATE_TERMS: ${{ secrets.PRIVATE_TERMS }}
```

Optional secret `PRIVATE_TERMS`: words that must never enter the repo, such as private project names, one per line. The rules search the PR title, body, and added lines for them; a match makes the PR L3 and the term is never printed. Without the secret the audit comment says the scan was not run. Keeping the list in a secret means a public repo never has to name what it hides.

Inputs: `merge` (`auto`, the default, or `manual`: the gate still reviews and its check passes, but a person merges), `sensitive-paths` (one prefix per line; a prefix ending in `/` matches a folder), `trusted-authors` (space-separated logins, default the repo owner), `dependabot-max` (`patch` or `minor`), `runs-on` (runner label, default `ubuntu-latest`; a private repo may pass a self-hosted Linux runner that has `gh`, `jq`, `git`, `curl` and `unzip`, a public repo must not, because a fork's PR would run on that machine). The check is named `gate / gate`; make it a required check in the default branch's ruleset once a run has passed.

The review reads the repo's CLAUDE.md, so repo-specific rules for what blocks and what needs the owner belong there.
