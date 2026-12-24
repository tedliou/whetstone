#!/usr/bin/env bash
# Applies the standard settings to a GitHub repo, through gh api (REST):
#   - squash merge only, commit title from the PR title, auto-merge allowed,
#     head branches deleted after merge
#   - ruleset protect-main: the default branch cannot be deleted or
#     force-pushed, takes changes only through PRs, and needs the required
#     checks from GitHub Actions to pass
#   - ruleset protect-tags: tags v* cannot be deleted or moved
# A ruleset with the same name is replaced; other rulesets are listed, not
# touched. Run it again at any time; the result is the same.
# Usage: repo-setup.sh OWNER/REPO [required checks, comma-separated, default ci]
#                     [approvals a PR needs before it can merge, default 0]
#   e.g. repo-setup.sh OWNER/REPO 'ci,gate / gate'
#        repo-setup.sh OWNER/REPO ci 1
set -eu
repo="${1:-}"
check="${2:-ci}"
approvals="${3:-0}"
case "$repo" in */*) ;; *) echo "usage: repo-setup.sh OWNER/REPO [required-checks] [approvals]"; exit 2 ;; esac
case "$approvals" in [0-6]) ;; *) echo "approvals is a number from 0 to 6"; exit 2 ;; esac

gh api -X PATCH "repos/$repo" \
    -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
    -F allow_auto_merge=true -F delete_branch_on_merge=true \
    -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=COMMIT_MESSAGES \
    --jq '"settings\tsquash-only auto-merge delete-branch"'

# GitHub Actions' app id, so only Actions can report the required check.
actions=15368
checks=""
IFS=, read -ra names <<<"$check"
for c in "${names[@]}"; do
    checks="${checks:+$checks, }{ \"context\": \"$c\", \"integration_id\": $actions }"
done

main_rules="$(cat <<JSON
{
  "name": "protect-main",
  "target": "branch",
  "enforcement": "active",
  "bypass_actors": [],
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": $approvals,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false,
        "allowed_merge_methods": ["squash"] } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [$checks] } }
  ]
}
JSON
)"

tag_rules='{
  "name": "protect-tags",
  "target": "tag",
  "enforcement": "active",
  "bypass_actors": [],
  "conditions": { "ref_name": { "include": ["refs/tags/v*"], "exclude": [] } },
  "rules": [ { "type": "deletion" }, { "type": "update" }, { "type": "non_fast_forward" } ]
}'

upsert() {
    name="$1"; body="$2"
    id="$(gh api "repos/$repo/rulesets" --jq ".[] | select(.name == \"$name\") | .id")"
    if [ -n "$id" ]; then
        printf '%s\n' "$body" | gh api -X PUT "repos/$repo/rulesets/$id" --input - --jq '"ruleset\t" + .name + "\tupdated"'
    else
        printf '%s\n' "$body" | gh api -X POST "repos/$repo/rulesets" --input - --jq '"ruleset\t" + .name + "\tcreated"'
    fi
}
upsert protect-main "$main_rules"
upsert protect-tags "$tag_rules"

gh api "repos/$repo/rulesets" --jq '.[] | select(.name != "protect-main" and .name != "protect-tags") | "other\t\(.id)\t\(.name)\t(left as is; delete it if protect-main replaces it)"'
