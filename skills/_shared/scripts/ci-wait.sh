#!/usr/bin/env bash
# Usage: ci-wait.sh <pr-number> [timeout-minutes]
# Waits until every check run on the PR's head commit has finished, then
# prints one result line. Uses REST only (gh api). Always exits 0 with:
#   ci pass <seconds>
#   ci fail <check name> <url>      (one line per failed check)
#   ci none                         (no checks appeared within 2 minutes)
#   ci conflict                     (merge conflict: pull_request CI cannot run)
#   ci timeout <seconds>
# Test hook: WHETSTONE_OFFLINE=1 reads $WHETSTONE_FIXTURES/ci-pr.tsv
# (sha, mergeable_state) and ci-runs.tsv (name, status, conclusion, url)
# once instead of polling.
set -u
pr="${1:-}"
limit="${2:-30}"
case "$pr" in
    ''|*[!0-9]*) printf 'error\tusage: ci-wait <pr-number> [timeout-minutes]\n'; exit 1 ;;
esac
start=$(date +%s)
offline="${WHETSTONE_OFFLINE:-}"
fx="${WHETSTONE_FIXTURES:-}"
while :; do
    elapsed=$(( $(date +%s) - start ))
    if [ -n "$offline" ]; then
        info="$(tr -d '\r' < "$fx/ci-pr.tsv")"
        runs="$(tr -d '\r' < "$fx/ci-runs.tsv")"
    else
        info="$(gh api "repos/{owner}/{repo}/pulls/$pr" --jq '[.head.sha, .mergeable_state] | @tsv' 2>/dev/null)"
        sha="$(printf '%s' "$info" | cut -f 1)"
        runs=""
        [ -n "$sha" ] && runs="$(gh api "repos/{owner}/{repo}/commits/$sha/check-runs?per_page=100" \
            --jq '.check_runs[] | [.name, .status, .conclusion, .html_url] | @tsv' 2>/dev/null)"
    fi
    state="$(printf '%s' "$info" | cut -f 2)"
    if [ "$state" = "dirty" ]; then
        printf 'ci\tconflict\n'
        exit 0
    fi
    if [ -n "$runs" ] && ! printf '%s\n' "$runs" | cut -f 2 | grep -qv '^completed$'; then
        failed="$(printf '%s\n' "$runs" | awk -F '\t' '$3 ~ /^(failure|timed_out|cancelled|action_required|startup_failure)$/ { printf "ci\tfail\t%s\t%s\n", $1, $4 }')"
        if [ -n "$failed" ]; then
            printf '%s\n' "$failed"
        else
            printf 'ci\tpass\t%s\n' "$elapsed"
        fi
        exit 0
    fi
    if [ -z "$runs" ] && [ "$elapsed" -ge 120 ]; then
        printf 'ci\tnone\n'
        exit 0
    fi
    if [ "$elapsed" -ge $(( limit * 60 )) ] || [ -n "$offline" ]; then
        printf 'ci\ttimeout\t%s\n' "$elapsed"
        exit 0
    fi
    sleep 15
done
