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

exit $fail
