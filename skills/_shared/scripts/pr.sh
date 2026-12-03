#!/usr/bin/env bash
# The one place whetstone reads and writes pull requests. A spec lives in its
# draft PR: the title is the spec's "# " heading, the body is the rest of the
# spec, then the notes deliver adds after a "<!-- whetstone:notes -->" line.
#
# Usage (markdown arrives on stdin where noted):
#   pr.sh open <branch> <base> [proposal]
#                                 spec on stdin; empty commit on origin/<base>, push, draft PR;
#                                 "proposal" adds the label that holds it out of the queue
#   pr.sh queue                   open draft spec PRs without the proposal label, oldest first
#   pr.sh view <branch|number>    prints the PR line, then the spec
#   pr.sh edit <number>           spec on stdin; replaces the spec, keeps the notes
#   pr.sh notes <number>          notes on stdin; replaces the notes, keeps the spec
#   pr.sh ready <number>          marks the PR ready for review
#   pr.sh stack                   prints whether GitHub's native stacked PRs work here
#   pr.sh stack <n> <n> [<n>]     links 2 or 3 PRs, bottom first, into a native stack
#   pr.sh restack <number>        merges each stack layer below into the one above,
#                                 from this PR up; aligns local branches with origin
# Output: "pr <number> <state> <base> <head> <url>", state one of draft, open,
# merged, closed; "pr none" when view finds nothing. Errors: "error <how to fix>",
# exit 1. GitHub calls are REST (gh api) only, except ready, which tries
# gh pr ready and then the REST route Claude Code cloud sessions offer.
# restack never rebases and never force-pushes: it merges and pushes normally.
# Test hook: WHETSTONE_OFFLINE=1 makes open, edit, notes, ready, and stack print
# what they would do, view read $WHETSTONE_FIXTURES/pr-view.tsv and pr-body.md,
# and restack read PRs from $WHETSTONE_FIXTURES/stack-prs.tsv (number, state,
# base, head) while still running git against origin.
set -u
export LC_ALL=C
marker='<!-- whetstone:notes -->'
offline="${WHETSTONE_OFFLINE:-}"
cmd="${1:-}"
arg="${2:-}"
fail() { printf 'error\t%s\n' "$1"; exit 1; }
oneline() { printf '%s' "$1" | tr '\n' ' '; }

# Reads stdin without BOM or CR, blank lines trimmed at both ends.
bom="$(printf '\357\273\277')"
read_md() {
    sed "1s/^$bom//" | tr -d '\r' | awk '
        { line[NR] = $0 }
        END {
            s = 1; while (s <= NR && line[s] ~ /^[ \t]*$/) s++
            e = NR; while (e >= s && line[e] ~ /^[ \t]*$/) e--
            for (i = s; i <= e; i++) print line[i]
        }
    '
}
# Splits a spec into $title and $body (the lines after the "# " heading).
split_spec() {
    title="$(printf '%s\n' "$1" | sed -n 's/^# //p' | head -n 1)"
    [ -n "$title" ] || fail 'the spec has no "# " title line'
    body="$(printf '%s\n' "$1" | awk '!t && /^# / { t = 1; next } t' | awk 'NF { p = 1 } p')"
}
# Prints the PR line for a PR number from its JSON fields.
pr_line() {
    gh api "repos/{owner}/{repo}/pulls/$1" \
        --jq '[.number, .state, .draft, .merged_at, .base.ref, .head.ref, .html_url] | @tsv' 2>/dev/null |
        awk -F '\t' '{
            s = $2; if ($4 != "") s = "merged"; else if (s == "open" && $3 == "true") s = "draft"
            printf "pr\t%s\t%s\t%s\t%s\t%s\n", $1, s, $5, $6, $7
        }'
}
# Prints the current body of a PR.
pr_body() { gh api "repos/{owner}/{repo}/pulls/$1" --jq '.body // empty' 2>/dev/null | tr -d '\r'; }
# Sends a title and body to a PR and prints its PR line.
patch_pr() {
    out="$(printf '%s\n' "$3" | gh api -X PATCH "repos/{owner}/{repo}/pulls/$1" -f title="$2" -F body=@- --jq .number 2>&1)" ||
        fail "updating PR $1 failed: $(oneline "$out")"
    pr_line "$1"
}
need_number() {
    case "$arg" in ''|*[!0-9]*) fail "usage: pr $cmd <number>" ;; esac
}
api_version='X-GitHub-Api-Version: 2026-03-10'
# Open PRs as "number<TAB>state<TAB>base<TAB>head" lines. $1: number, base=<b>, or head=<b>.
prs() {
    if [ -n "$offline" ]; then
        f="${WHETSTONE_FIXTURES:-}/stack-prs.tsv"
        [ -f "$f" ] || return 0
        tr -d '\r' < "$f" | awk -F '\t' -v q="$1" '
            q ~ /^base=/ { if ($2 == "open" && $3 == substr(q, 6)) print; next }
            q ~ /^head=/ { if ($2 == "open" && $4 == substr(q, 6)) print; next }
            $1 == q { print }'
        return 0
    fi
    jq_line='[.number, .state, .base.ref, .head.ref] | @tsv'
    case "$1" in
        base=*) gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100&base=${1#base=}" --jq ".[] | $jq_line" 2>/dev/null ;;
        head=*) gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100&head={owner}:${1#head=}" --jq ".[] | $jq_line" 2>/dev/null ;;
        *) gh api "repos/{owner}/{repo}/pulls/$1" --jq "$jq_line" 2>/dev/null ;;
    esac
}
# Commits on local branch $1 that origin never had: not reachable from any value
# its remote-tracking ref has held (the reflog), so a rewrite on GitHub is not one.
unpushed() {
    seen="$(git reflog show --format=%H "refs/remotes/origin/$1" 2>/dev/null; git rev-parse -q --verify "refs/remotes/origin/$1")"
    # shellcheck disable=SC2086
    git rev-list "refs/heads/$1" --not $seen 2>/dev/null | head -n 1
}

case "$cmd" in
open)
    branch="$arg"
    base="${3:-}"
    label="${4:-}"
    [ -n "$branch" ] && [ -n "$base" ] || fail 'usage: pr open <branch> <base> [proposal], with the spec on stdin'
    case "$label" in ''|proposal) ;; *) fail 'the only label pr open adds is proposal' ;; esac
    split_spec "$(read_md)"
    if [ -n "$offline" ]; then
        printf 'would\topen\t%s\t%s\t%s\t%s\n' "$branch" "$base" "${label:--}" "$title"
        printf 'body\n%s\n' "$body"
        exit 0
    fi
    out="$(git fetch -q origin "$base" 2>&1)" || fail "git fetch origin $base failed: $(oneline "$out")"
    if git ls-remote --exit-code --heads origin "$branch" >/dev/null 2>&1; then
        fail "branch $branch already exists on origin; pick another slug or use pr view"
    fi
    # An empty commit lets GitHub open the PR before any work exists, without a checkout.
    sha="$(git commit-tree "origin/$base^{tree}" -p "origin/$base" -m "chore: open $branch")" || fail 'git commit-tree failed'
    out="$(git push -q origin "$sha:refs/heads/$branch" 2>&1)" || fail "git push failed: $(oneline "$out")"
    num="$(printf '%s\n' "$body" | gh api "repos/{owner}/{repo}/pulls" -f title="$title" -f head="$branch" \
        -f base="$base" -F draft=true -F body=@- --jq .number 2>&1)" || fail "creating the PR failed: $(oneline "$num")"
    if [ -n "$label" ]; then
        out="$(gh api "repos/{owner}/{repo}/issues/$num/labels" -f "labels[]=$label" 2>&1)" ||
            fail "PR $num opened, but adding the $label label failed: $(oneline "$out")"
    fi
    pr_line "$num"
    ;;
queue)
    if [ -n "$offline" ]; then
        printf 'would\tqueue\n'
        exit 0
    fi
    # A spec PR is a draft whose body has a Tickets section; the proposal label holds it back.
    for n in $(gh api "repos/{owner}/{repo}/pulls?state=open&per_page=100" --jq '.[] | select(.draft) | .number' 2>/dev/null | sort -n); do
        gh api "repos/{owner}/{repo}/issues/$n/labels" --jq '.[].name' 2>/dev/null | grep -qx 'proposal' && continue
        pr_body "$n" | grep -q '^## Tickets' || continue
        pr_line "$n"
    done
    ;;
view)
    [ -n "$arg" ] || fail 'usage: pr view <branch|number>'
    if [ -n "$offline" ]; then
        line="$(tr -d '\r' < "${WHETSTONE_FIXTURES:-}/pr-view.tsv")"
        printf 'pr\t%s\n' "$(printf '%s' "$line" | cut -f 1-5)"
        title="$(printf '%s' "$line" | cut -f 6)"
        full="$(tr -d '\r' < "${WHETSTONE_FIXTURES:-}/pr-body.md")"
    else
        num="$arg"
        case "$arg" in
            *[!0-9]*) num="$(gh api "repos/{owner}/{repo}/pulls?state=all&head={owner}:$arg" --jq '.[0].number // empty' 2>/dev/null)" ;;
        esac
        [ -n "$num" ] || { printf 'pr\tnone\n'; exit 0; }
        line="$(pr_line "$num")"
        [ -n "$line" ] || { printf 'pr\tnone\n'; exit 0; }
        printf '%s\n' "$line"
        title="$(gh api "repos/{owner}/{repo}/pulls/$num" --jq .title 2>/dev/null)"
        full="$(pr_body "$num")"
    fi
    printf '# %s\n\n' "$title"
    printf '%s\n' "$full" | awk -v m="$marker" '$0 == m { exit } { print }' | read_md
    ;;
edit)
    need_number
    split_spec "$(read_md)"
    if [ -n "$offline" ]; then
        printf 'would\tedit\t%s\t%s\n' "$arg" "$title"
        printf 'body\n%s\n' "$body"
        exit 0
    fi
    notes="$(pr_body "$arg" | awk -v m="$marker" 'f { print } $0 == m { f = 1 }')"
    [ -n "$notes" ] && body="$body

$marker
$notes"
    patch_pr "$arg" "$title" "$body"
    ;;
notes)
    need_number
    notes="$(read_md)"
    if [ -n "$offline" ]; then
        printf 'would\tnotes\t%s\n' "$arg"
        printf 'notes\n%s\n' "$notes"
        exit 0
    fi
    title="$(gh api "repos/{owner}/{repo}/pulls/$arg" --jq .title 2>/dev/null)" || fail "cannot read PR $arg"
    spec="$(pr_body "$arg" | awk -v m="$marker" '$0 == m { exit } { print }' | read_md)"
    patch_pr "$arg" "$title" "$spec

$marker
$notes"
    ;;
ready)
    need_number
    if [ -n "$offline" ]; then
        printf 'would\tready\t%s\n' "$arg"
        exit 0
    fi
    if ! out="$(gh pr ready "$arg" 2>&1)"; then
        case "$out" in
            *GraphQL*) out="$(gh api -X POST "repos/{owner}/{repo}/pulls/$arg/ccr/ready_for_review" 2>&1)" ||
                fail "marking PR $arg ready failed: $(oneline "$out")" ;;
            *) fail "marking PR $arg ready failed: $(oneline "$out")" ;;
        esac
    fi
    pr_line "$arg"
    ;;
stack)
    shift
    if [ $# -eq 0 ]; then
        if [ -n "$offline" ]; then
            printf 'would\tstack\tcheck\n'
            exit 0
        fi
        if out="$(gh api -H "$api_version" "repos/{owner}/{repo}/stacks?per_page=1" 2>&1)"; then
            printf 'stack\tavailable\n'
        else
            printf 'stack\tunavailable\t%s\n' "$(oneline "$out")"
        fi
        exit 0
    fi
    [ $# -le 3 ] && [ $# -ge 2 ] || fail 'a stack has 2 or 3 PRs: pr stack <bottom> <next> [<top>]'
    for n in "$@"; do
        case "$n" in ''|*[!0-9]*) fail 'usage: pr stack <bottom> <next> [<top>], PR numbers' ;; esac
    done
    list="$(printf '%s,' "$@" | sed 's/,$//')"
    if [ -n "$offline" ]; then
        printf 'would\tstack\t%s\n' "$list"
        exit 0
    fi
    out="$(printf '{"pull_requests":[%s]}\n' "$list" | gh api -X POST -H "$api_version" "repos/{owner}/{repo}/stacks" --input - --jq .number 2>&1)" ||
        fail "linking the stack failed: $(oneline "$out"). Each PR's base must be the head branch of the one before it"
    printf 'stack\t%s\t%s\n' "$out" "$list"
    ;;
restack)
    need_number
    [ -z "$(git status --porcelain)" ] || fail 'the worktree has uncommitted changes; commit or stash them first'
    first="$(prs "$arg")"
    [ -n "$first" ] || fail "cannot read PR $arg"
    [ "$(printf '%s' "$first" | cut -f 2)" = open ] || fail "PR $arg is not open"
    lower="$(printf '%s' "$first" | cut -f 3)"
    # PR $arg merges its base only when that base is another open PR's head.
    [ -n "$(prs "head=$lower")" ] || lower=""
    # The chain from PR $arg up: each next PR targets the head of the one before.
    chain="$first"
    head="$(printf '%s' "$first" | cut -f 4)"
    while :; do
        above="$(prs "base=$head")"
        [ -n "$above" ] || break
        [ "$(printf '%s\n' "$above" | wc -l | tr -d ' ')" -eq 1 ] ||
            fail "more than one open PR targets $head; a stack is a straight chain"
        chain="$chain
$above"
        head="$(printf '%s' "$above" | cut -f 4)"
    done
    branches="$(printf '%s\n' "$chain" | cut -f 4)"
    # The first PR's base too, so context's done can tell its commits apart.
    # shellcheck disable=SC2086
    out="$(git fetch -q origin "$(printf '%s' "$first" | cut -f 3)" $branches 2>&1)" || fail "git fetch failed: $(oneline "$out")"
    orig="$(git branch --show-current)"
    [ -n "$orig" ] || orig="$(git rev-parse HEAD)"
    # Align each local branch with origin unless it holds commits origin never had.
    # Check every branch first, so an error changes nothing.
    for b in $branches; do
        git rev-parse -q --verify "refs/heads/$b" >/dev/null || continue
        [ -z "$(unpushed "$b")" ] || fail "local $b has commits that were never pushed; push them, then run restack again"
    done
    synced=""
    for b in $branches; do
        if ! git rev-parse -q --verify "refs/heads/$b" >/dev/null; then
            git branch -q "$b" "origin/$b" || fail "cannot create local branch $b"
            continue
        fi
        [ "$(git rev-parse "refs/heads/$b")" = "$(git rev-parse "origin/$b")" ] && continue
        if [ "$b" = "$(git branch --show-current)" ]; then
            git reset -q --hard "origin/$b" || fail "cannot align $b with origin"
        else
            out="$(git branch -f "$b" "origin/$b" 2>&1)" ||
                fail "cannot align $b with origin, probably checked out in another worktree: $(oneline "$out")"
        fi
        synced="$synced $b "
    done
    # Merge each layer's lower branch into it, bottom up, and push normally.
    back() { [ "$(git branch --show-current)" = "$orig" ] || git switch -q "$orig" 2>/dev/null || git checkout -q "$orig"; }
    tab="$(printf '\t')"
    while IFS="$tab" read -r num _ base b; do
        result=none
        case "$synced" in *" $b "*) result=synced ;; esac
        if { [ "$num" != "$arg" ] || [ -n "$lower" ]; } && ! git merge-base --is-ancestor "origin/$base" "refs/heads/$b"; then
            out="$(git switch -q "$b" 2>&1)" || { back; fail "cannot switch to $b, probably checked out in another worktree: $(oneline "$out")"; }
            if ! out="$(git merge -q --no-edit -m "chore(stack): merge $base" "origin/$base" 2>&1)"; then
                files="$(git diff --name-only --diff-filter=U | tr '\n' ' ' | sed 's/ $//')"
                git merge --abort 2>/dev/null
                back
                [ -n "$files" ] || fail "merging $base into $b failed: $(oneline "$out")"
                printf 'restack\t%s\tconflict\t%s\n' "$num" "$files"
                exit 0
            fi
            out="$(git push -q origin "$b" 2>&1)" || { back; fail "git push $b failed: $(oneline "$out")"; }
            result="merged$tab$(git rev-parse --short=7 HEAD)"
        fi
        printf 'restack\t%s\t%s\n' "$num" "$result"
    done <<EOF
$chain
EOF
    back
    ;;
*)
    fail 'usage: pr open|view|edit|notes|ready|queue|stack|restack ...'
    ;;
esac
exit 0
