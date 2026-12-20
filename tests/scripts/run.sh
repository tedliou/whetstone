#!/usr/bin/env bash
# Runs the _shared scripts offline against a throwaway git repo and checks
# that the .sh and .ps1 versions print the same thing, and that the output
# matches the expected-*.txt files. PowerShell versions run when pwsh or
# powershell is on PATH. Exits 1 on any difference.
set -u
here="$(cd "$(dirname "$0")" && pwd -P)"
scripts="$(cd "$here/../../skills/_shared/scripts" && pwd -P)"
fail=0
tmp="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$tmp"' EXIT

native() {
    if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi
}
# Replaces the temp dir, in any spelling git may print it, with TMP.
mixed="$tmp"
command -v cygpath >/dev/null 2>&1 && mixed="$(cygpath -m "$tmp")"
normalize() { tr -d '\r' | sed -e "s#$mixed#TMP#g" -e "s#$tmp#TMP#g"; }

shells=""
command -v pwsh >/dev/null 2>&1 && shells="$shells pwsh"
command -v powershell >/dev/null 2>&1 && shells="$shells powershell"

# check <label> <expected-file or ""> <script> [args...]
# Runs the bash version, compares it to the expected file, then runs every
# PowerShell and compares it to bash, including the exit code. Stdin comes
# from $STDIN_FILE, or is empty.
check() {
    label="$1"; expected="$2"; name="$3"; shift 3
    in="${STDIN_FILE:-/dev/null}"
    bash "$scripts/$name.sh" "$@" < "$in" 2>&1 | normalize > "$tmp/out.sh"
    code_sh="${PIPESTATUS[0]}"
    echo "exit $code_sh" >> "$tmp/out.sh"
    if [ -n "$expected" ] && ! diff -u "$expected" "$tmp/out.sh"; then
        echo "FAIL $label: bash output differs from $(basename "$expected")"; fail=1
    fi
    for sh in $shells; do
        "$sh" -NoProfile -ExecutionPolicy Bypass -File "$(native "$scripts/$name.ps1")" "$@" < "$in" 2>&1 | normalize > "$tmp/out.ps"
        echo "exit ${PIPESTATUS[0]}" >> "$tmp/out.ps"
        if ! diff -u "$tmp/out.sh" "$tmp/out.ps"; then
            echo "FAIL $label: $sh output differs from bash"; fail=1
        fi
    done
    echo "ran $label"
}

repo="$tmp/repo"
git init -q -b main "$repo"
cd "$repo" || exit 1
git config user.email t@example.com
git config user.name test
git config commit.gpgsign false
git commit -q --allow-empty -m init
git remote add origin git@github.com:octo/demo.git
git update-ref refs/remotes/origin/main HEAD
git update-ref refs/remotes/origin/dev HEAD
git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/main
git checkout -q -b feat/csv-export
git commit -q --allow-empty -m "chore: open feat/csv-export"
git commit -q --allow-empty -m "feat: stream rows" -m "Refs: T1"
# A merged-in branch (a stack's lower spec, or base) brings its own Refs; they
# are not this spec's tickets, so done stays T1.
git checkout -q -b feat/lower main
git commit -q --allow-empty -m "feat: lower spec" -m "Refs: T2"
git checkout -q feat/csv-export
git merge -q --no-ff --no-edit -m "chore(stack): merge feat/lower" feat/lower
git branch -q -D feat/lower
echo x > notes.txt

export WHETSTONE_OFFLINE=1
export WHETSTONE_FIXTURES
WHETSTONE_FIXTURES="$(native "$here/fixtures")"

check "context" "$here/expected-context.txt" context

# A spec with a BOM, CRLF lines, and Chinese text. Chinese is written as octal
# escapes because scripts are ASCII only.
printf '\357\273\277\r\n# feat: CSV \345\214\257\345\207\272\r\n\r\n## Problem\r\nslow\r\n\r\n' > "$tmp/spec.md"
printf '\n## Verification\n- [x] npm test: \351\200\232\351\201\216\n\n' > "$tmp/notes.md"
STDIN_FILE="$tmp/spec.md" check "pr open" "$here/expected-pr-open.txt" pr open feat/csv-export dev
STDIN_FILE="$tmp/spec.md" check "pr edit" "" pr edit 7
STDIN_FILE="$tmp/notes.md" check "pr notes" "" pr notes 7
check "pr view" "$here/expected-pr-view.txt" pr view feat/csv-export
check "pr ready" "" pr ready 7
check "pr queue" "" pr queue
STDIN_FILE="$tmp/spec.md" check "pr open proposal" "" pr open feat/x dev proposal
STDIN_FILE="$tmp/spec.md" check "pr open bad label" "" pr open feat/x dev other
check "pr bad usage" "" pr edit x
check "pr no title" "" pr open b main

WHETSTONE_FIXTURES="$(native "$here/fixtures/ci")" check "ci-wait" "$here/expected-ci-wait.txt" ci-wait 7
check "ci-wait bad arg" "" ci-wait abc
check "ci-facts" "" ci-facts

check "pr stack check" "" pr stack
check "pr stack" "" pr stack 21 22 23
check "pr stack four" "" pr stack 21 22 23 24
check "pr stack too few" "" pr stack 1
check "pr stack bad number" "" pr stack 1 x

# restack runs real git against a local bare origin; PRs come from a fixture.
# Each shell gets a fresh copy of the same setup, and fixed dates keep SHAs equal.
export GIT_AUTHOR_DATE="2026-01-01T00:00:00Z" GIT_COMMITTER_DATE="2026-01-01T00:00:00Z"
g() { git -c user.email=t@example.com -c user.name=test -c commit.gpgsign=false "$@"; }
# setup_stack <dir>: origin with main, feat/a (PR 21, base main), feat/b (PR 22,
# base feat/a), feat/c (PR 23, base feat/b); a work clone on feat/a.
setup_stack() {
    rm -rf "$1"; mkdir -p "$1"
    git init -q --bare -b main "$1/origin.git"
    git init -q -b main "$1/work"
    (
        cd "$1/work" || exit 1
        git config user.email t@example.com; git config user.name test; git config commit.gpgsign false
        git config core.autocrlf false
        git remote add origin "$(native "$1/origin.git")"
        printf 'base\n' > f.txt; git add f.txt; git commit -q -m init
        # As pr open makes them: an empty opening commit, then a ticket each.
        for l in a:T3 b:T1 c:T2; do
            b="${l%%:*}"
            git switch -q -c "feat/$b"; git commit -q --allow-empty -m "chore: open feat/$b"
            printf '%s\n' "$b" > "$b.txt"; git add "$b.txt"; git commit -q -m "feat: $b" -m "Refs: ${l#*:}"
        done
        git push -q origin main feat/a feat/b feat/c
        git switch -q feat/a
    )
    printf '21\topen\tmain\tfeat/a\n22\topen\tfeat/a\tfeat/b\n23\topen\tfeat/b\tfeat/c\n' > "$1/stack-prs.tsv"
}
# A second clone that changes origin the way a reviewer or GitHub would.
other() { rm -rf "$1/other"; git clone -q "$(native "$1/origin.git")" "$1/other"; }
case_merge() {  # a review fix on feat/a: restack 21 merges it into feat/b and feat/c
    setup_stack "$1"
    ( cd "$1/work" && printf 'a2\n' > a.txt && git commit -q -am "fix: a" && git push -q origin feat/a )
}
case_synced() { # feat/a was squash-merged; GitHub rebased feat/b and feat/c onto main,
                # dropping their empty opening commits
    setup_stack "$1"; other "$1"
    (
        cd "$1/other" || exit 1
        git switch -q main; git merge -q --squash origin/feat/a; g commit -q -m "feat: a (#21)" -m "Refs: T3"
        git switch -q -c feat/b origin/feat/b; g rebase -q --no-keep-empty main
        git switch -q -c feat/c origin/feat/c; g rebase -q --no-keep-empty feat/b
        git push -q --force origin main feat/b feat/c
    )
    printf '21\tclosed\tmain\tfeat/a\n22\topen\tmain\tfeat/b\n23\topen\tfeat/b\tfeat/c\n' > "$1/stack-prs.tsv"
}
case_unpushed() { # like case_synced, but local feat/c has a commit never pushed
    case_synced "$1"
    ( cd "$1/work" && git switch -q feat/c && printf 'c2\n' > c.txt && git commit -q -am "feat: c2" && git switch -q feat/a )
}
case_conflict() { # a fix on feat/a and a change on feat/b touch the same line
    setup_stack "$1"
    (
        cd "$1/work" || exit 1
        git switch -q feat/b; printf 'from b\n' > f.txt; git commit -q -am "feat: b edits f"; git push -q origin feat/b
        git switch -q feat/a; printf 'from a\n' > f.txt; git commit -q -am "fix: a edits f"; git push -q origin feat/a
    )
}
setup_case() {
    case "$1" in
        merge) case_merge "$2" ;;
        synced) case_synced "$2" ;;
        unpushed) case_unpushed "$2" ;;
        conflict) case_conflict "$2" ;;
    esac
}
# check_restack <label> <expected> <case> <pr>: runs restack in a fresh setup per
# shell, then prints where HEAD is and each local branch, so a run that leaves
# the clone somewhere else fails too.
check_restack() {
    label="$1"; expected="$2"; setup="$3"; num="$4"
    for sh in bash $shells; do
        d="$tmp/restack-$sh"
        setup_case "$setup" "$d" >/dev/null 2>&1
        (
            cd "$d/work" || exit 1
            fx="$(native "$d")"
            if [ "$sh" = bash ]; then
                WHETSTONE_FIXTURES="$fx" bash "$scripts/pr.sh" restack "$num" < /dev/null 2>&1
            else
                WHETSTONE_FIXTURES="$fx" "$sh" -NoProfile -ExecutionPolicy Bypass -File "$(native "$scripts/pr.ps1")" restack "$num" < /dev/null 2>&1
            fi
            echo "exit $?"
            echo "head $(git branch --show-current)"
            git for-each-ref --format='%(refname:short) %(objectname:short=7)' refs/heads
            # Tickets context counts as done on each layer afterwards.
            for b in feat/a feat/b feat/c; do
                git switch -q "$b" 2>/dev/null || continue
                if [ "$sh" = bash ]; then
                    WHETSTONE_FIXTURES="$fx" bash "$scripts/context.sh" < /dev/null 2>&1 | grep '^done' | sed "s|^|$b |"
                else
                    WHETSTONE_FIXTURES="$fx" "$sh" -NoProfile -ExecutionPolicy Bypass -File "$(native "$scripts/context.ps1")" < /dev/null 2>&1 | grep '^done' | sed "s|^|$b |"
                fi
            done
        ) | normalize > "$tmp/out.$sh"
        if [ "$sh" = bash ]; then
            if [ -n "$expected" ] && ! diff -u "$expected" "$tmp/out.bash"; then
                echo "FAIL $label: bash output differs from $(basename "$expected")"; fail=1
            fi
        elif ! diff -u "$tmp/out.bash" "$tmp/out.$sh"; then
            echo "FAIL $label: $sh output differs from bash"; fail=1
        fi
    done
    echo "ran $label"
}
check_restack "pr restack merge" "$here/expected-restack-merge.txt" merge 21
check_restack "pr restack synced" "$here/expected-restack-synced.txt" synced 22
check_restack "pr restack unpushed" "$here/expected-restack-unpushed.txt" unpushed 22
check_restack "pr restack conflict" "$here/expected-restack-conflict.txt" conflict 21

exit $fail
