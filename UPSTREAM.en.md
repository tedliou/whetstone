# Upstream

[正體中文](UPSTREAM.md)

whetstone is a fork of [mattpocock/skills](https://github.com/mattpocock/skills) at commit `5beb35b` (v1.3.1, 2026-10-19), tagged `upstream-base` here. The full git history is kept, but the repo is outside GitHub's fork network and has no upstream remote.

## Where each skill came from

| whetstone | Upstream | Change |
|---|---|---|
| align | grill-me, grill-with-docs, grilling | Merged and renamed; asks through the question tool, direction before details |
| specify | to-spec, to-tickets | Merged and renamed; each spec is a draft PR instead of GitHub issues |
| implement | implement, implement-spec, tdd | Merged; tickets in order, one commit each; TDD dropped after 0.6.0 in favour of tests that earn their place ([experiment](https://github.com/tedliou/whetstone/issues/27)) |
| deliver | pr | Renamed and rewritten; the PR body is the spec, marked ready once CI passes |
| inspect | code-review | Renamed and rewritten: one fresh reviewer looks at the code and the spec |
| commit | none | New |
| define | domain-modeling | Renamed and rewritten; glossary table and MADR-based ADRs |
| architect | improve-codebase-architecture, codebase-design | Merged and renamed; tune and overhaul modes |
| gate | none | New |

## Not carried over

- Skills: ask-matt, wayfinder, teach, to-questionnaire, wizard, triage, prototype, research, wait-what, and everything under misc, in-progress, and deprecated.
- Skills kept in 0.1.0 and dropped in 0.2.0: diagnosing-bugs, writing-for-agents, handoff, retro, setup-whetstone.
- GitLab and local-file issue trackers.
- Triage labels and the `docs/agents/` config files.
- Other agent harness config (`agents/openai.yaml`), the docs site, changesets, and release tooling.

## Following upstream

The repo owner watches mattpocock/skills releases. When a new one lands:

```bash
git fetch https://github.com/mattpocock/skills main
git log --oneline upstream-base..FETCH_HEAD
```

Port anything worth taking by rewriting it, and record it below.

## Upstream changes adopted

(none yet)
