#!/usr/bin/env bash
# Usage: pr-sync.sh <slug> [base] [-]
# Pushes the current branch and makes its GitHub PR match the spec:
# title = the spec's "# " heading, body = the rest of spec.md, then the notes
# read from stdin when the third argument is "-", then a folded copy of
# tickets.md. Updates the open PR for this branch, or creates a draft PR into
# <base> when there is none.
# Exits 1 with an error line when something is missing or a command fails.
# Test hook: WHETSTONE_OFFLINE=1 prints what it would do and the body
# instead of calling git push or gh.
set -u
export LC_ALL=C

slug="${1:-}"
base="${2:-}"
[ "$base" = "-" ] && base=""
from_stdin="${3:-}"
if [ -z "$slug" ]; then
    printf 'error\tusage: pr-sync <slug> [base] [-]\n'
    exit 1
fi
main="$(git worktree list --porcelain 2>/dev/null | awk '
    NR == 1 { path = substr($0, 10) }
    /^bare$/ { bare = 1 }
    /^$/ { exit }
    END { if (bare) print ""; else print path }
')"
dir="$main/.local/specs/$slug"
if [ -z "$main" ] || [ ! -f "$dir/spec.md" ]; then
    printf 'error\tno spec at %s; run specify first\n' "$dir/spec.md"
    exit 1
fi

# Drops a leading UTF-8 BOM and CR, and trims blank lines at both ends.
bom="$(printf '\357\273\277')"
trim() {
    sed "1s/^$bom//" "$1" | tr -d '\r' | awk '
        { line[NR] = $0 }
        END {
            s = 1; while (s <= NR && line[s] ~ /^[ \t]*$/) s++
            e = NR; while (e >= s && line[e] ~ /^[ \t]*$/) e--
            for (i = s; i <= e; i++) print line[i]
        }
    '
}

spec="$(trim "$dir/spec.md")"
title="$(printf '%s\n' "$spec" | sed -n 's/^# //p' | head -n 1)"
if [ -z "$title" ]; then
    printf 'error\t%s has no "# " title line\n' "$dir/spec.md"
    exit 1
fi
body="$(printf '%s\n' "$spec" | awk '!t && /^# / { t = 1; next } t' | awk '
    { line[NR] = $0 }
    END {
        s = 1; while (s <= NR && line[s] ~ /^[ \t]*$/) s++
        for (i = s; i <= NR; i++) print line[i]
    }
')"
if [ "$from_stdin" = "-" ]; then
    notes="$(trim -)"
    [ -n "$notes" ] && body="$body

<!-- whetstone:notes -->
$notes"
fi
# tickets.md goes last, folded, so pr-restore can rebuild the spec folder.
if [ -f "$dir/tickets.md" ]; then
    tickets="$(trim "$dir/tickets.md")"
    [ -n "$tickets" ] && body="$body

<!-- whetstone:tickets -->
<details>
<summary>Tickets</summary>

$tickets

</details>"
fi

branch="$(git branch --show-current)"
if [ -z "$branch" ]; then
    printf 'error\tdetached HEAD; switch to the spec branch first\n'
    exit 1
fi

if [ -n "${WHETSTONE_OFFLINE:-}" ]; then
    if [ -z "$base" ]; then
        printf 'error\tno open PR for %s; pass the base branch to create one\n' "$branch"
        exit 1
    fi
    printf 'would\tpush\t%s\n' "$branch"
    printf 'would\tcreate\t%s\t%s\n' "$base" "$title"
    printf 'body\n%s\n' "$body"
    exit 0
fi

# REST only (gh api), so it also works where GitHub's GraphQL API is not reachable.
open="$(gh api "repos/{owner}/{repo}/pulls?state=open&head={owner}:$branch" --jq '.[0] | select(.) | [.number, .html_url] | @tsv' 2>/dev/null)"
num="$(printf '%s' "$open" | cut -f 1)"
url="$(printf '%s' "$open" | cut -f 2)"
if [ -z "$open" ] && [ -z "$base" ]; then
    printf 'error\tno open PR for %s; pass the base branch to create one\n' "$branch"
    exit 1
fi
if ! out="$(git push -q -u origin "$branch" 2>&1)"; then
    printf 'error\tgit push failed: %s\n' "$(printf '%s' "$out" | tr '\n' ' ')"
    exit 1
fi
if [ -n "$open" ]; then
    if ! out="$(printf '%s\n' "$body" | gh api -X PATCH "repos/{owner}/{repo}/pulls/$num" -f title="$title" -F body=@- --jq .html_url 2>&1)"; then
        printf 'error\tupdating the PR failed: %s\n' "$(printf '%s' "$out" | tr '\n' ' ')"
        exit 1
    fi
    printf 'pr\tupdated\t%s\n' "$url"
else
    if ! out="$(printf '%s\n' "$body" | gh api "repos/{owner}/{repo}/pulls" -f title="$title" -f head="$branch" -f base="$base" -F draft=true -F body=@- --jq .html_url 2>&1)"; then
        printf 'error\tcreating the PR failed: %s\n' "$(printf '%s' "$out" | tr '\n' ' ')"
        exit 1
    fi
    printf 'pr\tcreated\t%s\n' "$out"
fi
exit 0
