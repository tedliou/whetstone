#!/usr/bin/env bash
# Usage: context.sh
# Prints gh, repo, base, branch, and ticket state. Always exits 0.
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
printf 'branch\t%s\n' "${branch:-detached}"

status="$(git status --porcelain -uall)"
if [ -z "$status" ]; then
    printf 'changes\t0\n'
else
    printf 'changes\t%s\n' "$(printf '%s\n' "$status" | wc -l | tr -d ' ')"
fi

# Tickets done on this branch: "Refs: T<n>" commits after the spec's opening
# commit ("chore: open <branch>", made by pr open), so no base guess is involved.
# First parent only: commits merged in from base or a lower stack layer carry
# their own Refs, which are not this spec's tickets.
# When the bottom of a stack merges, GitHub rebases the layers above and drops
# the empty opening commit. Then count the commits no other origin branch has,
# leaving out branches that contain HEAD (the layers above this one).
done_ids=""
if [ -n "$branch" ]; then
    open_sha="$(git log --format='%H %s' -F --grep="chore: open $branch" HEAD 2>/dev/null |
        awk -v s="chore: open $branch" 'substr($0, 42) == s { print $1; exit }')"
    if [ -n "$open_sha" ]; then
        done_ids="$(git log --first-parent --format='%(trailers:key=Refs,valueonly)' "$open_sha..HEAD" | grep -E '^T[0-9]+$' | sort -u | tr '\n' ',' | sed 's/,$//')"
    elif [ "$branch" != "$base" ]; then
        others=""
        for r in $(git for-each-ref --format='%(refname)' refs/remotes/origin); do
            case "$r" in refs/remotes/origin/HEAD | "refs/remotes/origin/$branch") continue ;; esac
            git merge-base --is-ancestor HEAD "$r" 2>/dev/null && continue
            others="$others $r"
        done
        if [ -n "$others" ]; then
            # shellcheck disable=SC2086
            done_ids="$(git log --first-parent --format='%(trailers:key=Refs,valueonly)' HEAD --not $others | grep -E '^T[0-9]+$' | sort -u | tr '\n' ',' | sed 's/,$//')"
        fi
    fi
fi
printf 'done\t%s\n' "${done_ids:--}"
exit 0
