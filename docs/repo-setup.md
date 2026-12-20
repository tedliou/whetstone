# Repo setup

The standard setup for a repo developed with whetstone. Every repo the owner maintains uses it, so they all work the same way.

## The flow

```
branch -> PR -> ci (required) -> squash merge (auto-merge) -> head branch deleted
                                        |
main: ci again -> release job -> tag vX.Y.Z + GitHub Release, only when the version is new
```

- Changes reach the default branch only through a PR. Nobody can push to it, force-push it, or delete it, the owner included (no bypass).
- One job named `ci` is the only required check. It needs every other PR job, so adding a job never changes the ruleset.
- A PR merges by squash, and the commit subject is the PR title. With auto-merge on, `gh pr merge <n> --auto --squash` merges it once `ci` passes.
- Merging is releasing. A release PR bumps the version in the project's manifest and adds its `CHANGELOG.md` section. After the merge, the `release` job runs on main once `ci` passes there. When tag `vX.Y.Z` does not exist yet, it creates the tag on that commit and a GitHub Release with the CHANGELOG section as notes, plus any build artifacts. A merge that does not change the version releases nothing.
- Version tags cannot be deleted or moved, so a published version never changes. Fix a mistake with a new version.

## Apply the settings

`scripts/repo-setup.sh` applies the merge settings and the two rulesets with `gh api` (REST). It needs `gh auth login` with admin rights on the repo. Run it after the repo's `ci` job exists on the default branch, because a required check that never reports blocks every PR.

```bash
bash scripts/repo-setup.sh OWNER/REPO        # required check: ci
bash scripts/repo-setup.sh OWNER/REPO test   # another job name
```

It prints one line per change, then the repo's other rulesets. Delete those it replaces: `gh api -X DELETE repos/OWNER/REPO/rulesets/<id>`.

Check the result:

```bash
gh ruleset check main -R OWNER/REPO
gh api repos/OWNER/REPO --jq '{allow_squash_merge, allow_merge_commit, allow_rebase_merge, allow_auto_merge, delete_branch_on_merge}'
```

## The CI shape

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  check:          # build, lint, tests: whatever the project needs
    ...
  ci:             # the only required check
    if: ${{ !cancelled() }}
    needs: [check]
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: |
          case "$RESULTS" in *failure*|*cancelled*) exit 1 ;; esac
        env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
  release:        # merging is releasing
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    needs: [ci]
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: write
    steps:
      - uses: actions/checkout@<sha> # v<version>
        with:
          persist-credentials: false
      - run: bash scripts/release.sh
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
```

`scripts/release.sh` in this repo is the reference: read the version, stop if the tag exists, take the CHANGELOG section, run `gh release create vX.Y.Z --target <sha> --notes-file -`. A project with build artifacts builds them in the release job and passes them to `gh release create` as files. `gh release create` with `--target` creates the tag through the API, so no one pushes tags by hand and cloud sessions release the same way.

## For an agent

A prompt that sets up a repo this way:

```
Set up OWNER/REPO with whetstone's repo setup (https://github.com/tedliou/whetstone/blob/main/docs/repo-setup.md).
1. Read the repo's workflows and manifest. Add a ci aggregate job and a release job as the CI shape shows,
   with a release script that reads this project's version. Open a PR, wait for ci, and merge it.
2. Run scripts/repo-setup.sh OWNER/REPO, then delete the rulesets it lists as replaced.
3. Check with gh ruleset check and report what changed.
```
