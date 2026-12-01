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
# Output: "pr <number> <state> <base> <head> <url>", state one of draft, open,
# merged, closed; "pr none" when view finds nothing. Errors: "error <how to fix>",
# exit 1. GitHub calls are REST (gh api) only, except ready, which tries
# gh pr ready and then the REST route Claude Code cloud sessions offer.
# Test hook: WHETSTONE_OFFLINE=1 makes open, edit, notes, and ready print what
# they would do, and view read $WHETSTONE_FIXTURES/pr-view.tsv and pr-body.md.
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
*)
    fail 'usage: pr open|view|edit|notes|ready|queue ...'
    ;;
esac
exit 0
