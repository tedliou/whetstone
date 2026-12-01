#!/usr/bin/env bash
# Usage: context.sh
# Prints gh, repo, branch, spec, and worktree state. Always exits 0.
# Output format is documented in skills/_shared/scripts.md.
# GitHub calls use REST only (gh api), which works where GraphQL does not.
# Test hooks: WHETSTONE_OFFLINE=1 skips every gh call and reads merged PRs
# from $WHETSTONE_FIXTURES/merged-prs.tsv (base<TAB>head per line).
set -u
export LC_ALL=C

offline="${WHETSTONE_OFFLINE:-}"
gh_ok=""
if [ -n "$offline" ]; then
    printf 'gh\tskipped\n'
elif ! command -v gh >/dev/null 2>&1; then
    printf 'gh\tmissing\tinstall from https://cli.github.com then run: gh auth login\n'
elif ! login="$(gh api user --jq .login 2>/dev/null)"; then
    printf 'gh\tnot-logged-in\trun: gh auth login\n'
else
    printf 'gh\tok\t%s\n' "$login"
    gh_ok=1
fi

if ! top="$(git rev-parse --show-toplevel 2>/dev/null)"; then
    printf 'git\tnot-a-repo\n'
    exit 0
fi
printf 'git\tok\t%s\n' "$top"

# The main worktree is the first entry; .local/ lives there.
main="$(git worktree list --porcelain | awk '
    NR == 1 { path = substr($0, 10) }
    /^bare$/ { bare = 1 }
    /^$/ { exit }
    END { if (bare) print ""; else print path }
')"
if [ -n "$main" ]; then
    printf 'main\t%s\n' "$main"
else
    printf 'main\tnone\tbare repository; specs need a main worktree\n'
fi

url="$(git remote get-url origin 2>/dev/null)"
default="$(git symbolic-ref --short -q refs/remotes/origin/HEAD 2>/dev/null)"
default="${default#origin/}"
if [ -z "$default" ] && [ -n "$gh_ok" ]; then
    default="$(gh api "repos/{owner}/{repo}" --jq .default_branch 2>/dev/null)"
fi
case "$url" in
    '') printf 'repo\tnone\tno origin remote\n' ;;
    *github.com[:/]*)
        slug="${url#*github.com[:/]}"
        slug="${slug%.git}"
        printf 'repo\t%s\t%s\n' "$slug" "${default:--}"
        ;;
    *) printf 'repo\tnot-github\t%s\n' "$url" ;;
esac

# Recent merged PRs show which branch PRs target and how branches are named.
prs=""
if [ -n "$offline" ]; then
    f="${WHETSTONE_FIXTURES:-}/merged-prs.tsv"
    [ -f "$f" ] && prs="$(tr -d '\r' < "$f")"
elif [ -n "$gh_ok" ]; then
    prs="$(gh api "repos/{owner}/{repo}/pulls?state=closed&per_page=30" \
        --jq '.[] | select(.merged_at) | [.base.ref, .head.ref] | @tsv' 2>/dev/null)"
fi
base=""
if [ -n "$prs" ]; then
    base="$(printf '%s\n' "$prs" | cut -f 1 | sort | uniq -c | sort -k1,1nr -k2,2 | head -n 1 | awk '{ print $2 }')"
    printf 'base\t%s\tmerged-prs\n' "$base"
    total="$(printf '%s\n' "$prs" | wc -l | tr -d ' ')"
    prefixes="$(printf '%s\n' "$prs" | cut -f 2 | grep '/' | sed 's#/.*#/#' | sort | uniq -c | sort -k1,1nr -k2,2 | head -n 3)"
    if [ -n "$prefixes" ]; then
        printf '%s\n' "$prefixes" | awk -v t="$total" '{ printf "prefix\t%s\t%s/%s\n", $2, $1, t }'
    else
        printf 'prefix\t-\n'
    fi
elif [ -n "$default" ]; then
    base="$default"
    printf 'base\t%s\tdefault\n' "$base"
    printf 'prefix\t-\n'
else
    printf 'base\t-\t-\n'
    printf 'prefix\t-\n'
fi

branch="$(git branch --show-current)"
ahead="-"
if [ -n "$base" ] && git rev-parse -q --verify "origin/$base" >/dev/null; then
    ahead="$(git rev-list --count "origin/$base..HEAD")"
fi
printf 'branch\t%s\t%s\n' "${branch:-detached}" "$ahead"

status="$(git status --porcelain -uall)"
if [ -z "$status" ]; then
    printf 'changes\t0\n'
else
    printf 'changes\t%s\n' "$(printf '%s\n' "$status" | wc -l | tr -d ' ')"
fi

if [ -n "$main" ] && [ -d "$main/.local/specs" ]; then
    for d in "$main"/.local/specs/*/; do
        [ -d "$d" ] || continue
        name="$(basename "$d")"
        total=0
        [ -f "$d/tickets.md" ] && total="$(tr -d '\r' < "$d/tickets.md" | grep -cE '^\| *T[0-9]+ *\|')"
        printf 'spec\t%s\t%s\n' "$name" "$total"
    done
    # The spec this branch belongs to (branch is <slug> or <prefix>/<slug>), with
    # its tickets done: those with a "Refs: T<n>" commit on this branch.
    for d in "$main"/.local/specs/*/; do
        [ -d "$d" ] || continue
        name="$(basename "$d")"
        case "$branch" in
            "$name"|*/"$name")
                done_ids="-"
                if [ "$ahead" != "-" ]; then
                    done_ids="$(git log --format='%(trailers:key=Refs,valueonly)' "origin/$base..HEAD" | grep -E '^T[0-9]+$' | sort -u | tr '\n' ',' | sed 's/,$//')"
                    [ -n "$done_ids" ] || done_ids="-"
                fi
                printf 'current\t%s\t%s\n' "$name" "$done_ids"
                ;;
        esac
    done
fi

git worktree list --porcelain | awk -v top="$top" '
    /^worktree / { path = substr($0, 10); br = "-" }
    /^branch / { br = substr($0, 8); sub("^refs/heads/", "", br) }
    /^$/ { if (path != "" && path != top) printf "worktree\t%s\t%s\n", path, br; path = "" }
    END { if (path != "" && path != top) printf "worktree\t%s\t%s\n", path, br }
'
exit 0
