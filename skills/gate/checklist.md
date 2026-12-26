# PR gate checklist

## Tiers

| Trigger | Runs | Rule |
|---|---|---|
| `pull_request` | build, lint, type-check, and every test that runs on one machine in seconds, one OS and version | Under 10 minutes. One job named `ci` is the only required check |
| `push` to base | the full matrix and the tests that need the whole product running or something outside the runner | Not required; a failure is fixed forward |
| `schedule` | tests too slow for every merge | Not required |
| `merge_group` | the same jobs as `pull_request` | Only when the base requires a merge queue |

## Rows

Each row: what passes, and the source. Sources are GitHub's Actions and repository docs, the actions' own READMEs, and DORA's continuous integration and test automation capabilities.

| Row | Pass when | Source |
|---|---|---|
| triggers | `pull_request` plus `push` to base; no `pull_request_target` or `workflow_run` running untrusted code | Actions secure use |
| concurrency | a group per workflow and ref, with `cancel-in-progress` true for PRs only | Actions concurrency |
| timeout | every job sets `timeout-minutes` (the default is 360) | Workflow syntax |
| permissions | top-level `permissions: contents: read`; more only per job that needs it | Workflow syntax, secure use |
| pinning | third-party actions pinned to a full commit SHA with a version comment | Actions secure use |
| updates | Dependabot updates the `github-actions` ecosystem, since SHA pins do not update themselves | Actions secure use |
| cache | the `setup-*` action's own cache, keyed on the lockfile; no hand-rolled dependency cache | Dependency caching, setup-node |
| checkout | `persist-credentials: false` unless a step pushes | actions/checkout README |
| required check | the `ci` job from the tier table runs unless the run was cancelled (`if: ${{ !cancelled() }}`, `needs` on the others), so a run superseded by a newer push is not reported red; no path, branch, or message skip on a required workflow, because a skipped required check stays pending | Troubleshooting required status checks |
| slow tests | no test waits for real time; tests that start the whole program, or anything else that is slow to start, cover only the few paths that need it, and the rest run in process. Evidence: the runner's own timing (`--durations`, `--reporter`) or the step times of a slow and a fast run | Test size, Software Engineering at Google |
| tiers | checks run where the tier table puts them, and the project has a command that runs only the fast tests | DORA CI: about 10 minutes at most |
| matrix | the PR gate runs one OS and version unless the product itself is cross-platform | Workflow syntax |
| parallel | over about 10 minutes, the gate's checks run as parallel jobs (lint, type-check, tests) and the test job is split with the runner's own sharding (for example `--shard`), joined by the `ci` job | Workflow syntax (jobs run in parallel by default) |
| design checks | the project's design checks (dependency rules, architecture tests) run in the PR gate | Thoughtworks Tech Radar, architectural fitness function |
| flaky | no test retried until green; a job that failed and then passed on rerun is named | DORA test automation |
| queue | `merge_group` present if and only if the base requires a merge queue | Managing a merge queue |
| settings | delete head branches on merge; squash commit title is the PR title; auto-merge allowed only when required checks exist | Repository settings docs |
| injection | no `${{ github.event.* }}` text inside `run:`; pass it through `env` | Actions secure use |

## Target shape

Fill every `<...>` with what the project uses, and leave out a step it does not have. Resolve every SHA when writing the file.

```yaml
name: ci
on:
  pull_request:
  push:
    branches: [main]
  schedule:
    - cron: "17 3 * * *"
permissions:
  contents: read
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  fast:                       # build, lint, small and medium tests
    runs-on: ubuntu-latest    # or the system the product needs
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@<sha> # v<version>
        with:
          persist-credentials: false
      - uses: <setup action of the stack>@<sha> # v<version>, with its own cache on
      - run: <install dependencies>
      - run: <build, lint, type-check>
      - run: <fast tests>
  large:                      # push to main and nightly only
    if: github.event_name != 'pull_request'
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@<sha> # v<version>
        with:
          persist-credentials: false
      - uses: <setup action of the stack>@<sha> # v<version>, with its own cache on
      - run: <install dependencies>
      - run: <the other tests>
  ci:                         # the only required check
    if: ${{ !cancelled() }}
    needs: [fast, large]
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: |
          case "$RESULTS" in
            *failure*|*cancelled*) exit 1 ;;   # a needed job failed or was cancelled
          esac
        env:
          RESULTS: ${{ join(needs.*.result, ' ') }}
```
