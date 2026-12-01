#!/usr/bin/env bash
# Usage: ci-facts.sh [base]
# Prints the GitHub facts that decide how fast and safe the PR gate is.
# Uses REST only (gh api). Always exits 0.
#   base      <branch>
#   required  <check name>           (one per required status check; none: -)
#   queue     yes|no                 (merge queue required on base)
#   settings  auto_merge=<b> delete_branch=<b> squash_title=<value>
#   workflow  <name> <median seconds> <failed>/<runs>   (last 20 completed pull_request runs each)
# Test hook: WHETSTONE_OFFLINE=1 prints only "gh skipped".
set -u
export LC_ALL=C
if [ -n "${WHETSTONE_OFFLINE:-}" ]; then
    printf 'gh\tskipped\n'
    exit 0
fi
# gh api prints the error body on stdout when a call fails (404: no rules), so keep output only on success.
api() { out="$(gh api "$@" 2>/dev/null)" && [ -n "$out" ] && printf '%s\n' "$out"; }
base="${1:-}"
[ -n "$base" ] || base="$(api "repos/{owner}/{repo}" --jq .default_branch)"
printf 'base\t%s\n' "${base:--}"

types="$(api "repos/{owner}/{repo}/rules/branches/$base" --jq '.[].type')"
required="$( {
    api "repos/{owner}/{repo}/rules/branches/$base" --jq '.[].parameters.required_status_checks[]?.context'
    api "repos/{owner}/{repo}/branches/$base/protection/required_status_checks" --jq '.contexts[]'
} | sort -u)"
if [ -n "$required" ]; then
    printf '%s\n' "$required" | sed 's/^/required\t/'
else
    printf 'required\t-\n'
fi
if printf '%s\n' "$types" | grep -qx 'merge_queue'; then
    printf 'queue\tyes\n'
else
    printf 'queue\tno\n'
fi

api "repos/{owner}/{repo}" --jq '[.allow_auto_merge, .delete_branch_on_merge, .squash_merge_commit_title] | @tsv' |
    awk -F '\t' '{ printf "settings\tauto_merge=%s delete_branch=%s squash_title=%s\n", $1, $2, $3 }'

api "repos/{owner}/{repo}/actions/runs?status=completed&event=pull_request&per_page=100" \
    --jq '.workflow_runs[] | [.name, ((.updated_at | fromdateiso8601) - (.run_started_at | fromdateiso8601)), .conclusion] | @tsv' |
    awk -F '\t' '
        !($1 in seen) { seen[$1] = 1; order[++k] = $1 }
        n[$1] < 20 { n[$1]++; d[$1, n[$1]] = $2; if ($3 == "failure") f[$1]++ }
        END {
            for (i = 1; i <= k; i++) {
                w = order[i]; m = n[w]
                for (a = 1; a <= m; a++) for (b = a + 1; b <= m; b++) if (d[w, b] < d[w, a]) { t = d[w, a]; d[w, a] = d[w, b]; d[w, b] = t }
                printf "workflow\t%s\t%d\t%d/%d\n", w, d[w, int((m + 1) / 2)], f[w] + 0, m
            }
        }
    '
exit 0
