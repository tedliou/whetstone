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
# PowerShell and compares it to bash, including the exit code.
check() {
    label="$1"; expected="$2"; name="$3"; shift 3
    bash "$scripts/$name.sh" "$@" 2>&1 | normalize > "$tmp/out.sh"
    code_sh="${PIPESTATUS[0]}"
    echo "exit $code_sh" >> "$tmp/out.sh"
    if [ -n "$expected" ] && ! diff -u "$expected" "$tmp/out.sh"; then
        echo "FAIL $label: bash output differs from $(basename "$expected")"; fail=1
    fi
    for sh in $shells; do
        "$sh" -NoProfile -ExecutionPolicy Bypass -File "$(native "$scripts/$name.ps1")" "$@" 2>&1 | normalize > "$tmp/out.ps"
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
git commit -q --allow-empty -m "feat: stream rows" -m "Refs: T1"
echo x > notes.txt
git worktree add -q "$tmp/repo-wt" -b feat/other

export WHETSTONE_OFFLINE=1
export WHETSTONE_FIXTURES
WHETSTONE_FIXTURES="$(native "$here/fixtures")"

# localdir: first run creates, later runs find everything in place.
check "localdir bad arg" "" localdir 'Specs/../x'
bash "$scripts/localdir.sh" specs/csv-export | normalize > "$tmp/first.txt"
printf 'dir\tTMP/repo/.local/specs/csv-export\tcreated\nexclude\tadded\n' | diff -u - "$tmp/first.txt" || { echo "FAIL localdir first run"; fail=1; }
check "localdir again" "$here/expected-localdir.txt" localdir specs/csv-export
cd "$tmp/repo-wt" || exit 1
check "localdir from worktree" "$here/expected-localdir.txt" localdir specs/csv-export
cd "$repo" || exit 1
if [ "$(grep -c '^/\.local/$' .git/info/exclude)" != 1 ]; then
    echo "FAIL localdir: .git/info/exclude should hold /.local/ once"; cat .git/info/exclude; fail=1
fi
if [ -n "$(git status --porcelain -- .local)" ]; then
    echo "FAIL localdir: .local is not ignored"; fail=1
fi

# A spec with a BOM, CRLF lines, Chinese text, and PR notes.
spec_dir="$repo/.local/specs/csv-export"
printf '\357\273\277\r\n# CSV \345\214\257\345\207\272\r\n\r\n## Problem\r\n\344\275\277\347\224\250\350\200\205\347\204\241\346\263\225\345\214\257\345\207\272\343\200\202\r\n\r\n' > "$spec_dir/spec.md"
printf '| ID | Ticket | Covers | Blocked by |\n|----|----|----|----|\n| T1 | a | R1 | - |\n| T2 | b | R2 | T1 |\n' > "$spec_dir/tickets.md"
mkdir -p "$repo/.local/specs/archive-projects"

check "context" "$here/expected-context.txt" context
check "pr-sync" "$here/expected-pr-sync.txt" pr-sync csv-export dev
# Notes on stdin, the way deliver passes them.
# The Chinese word is written as octal escapes because scripts are ASCII only.
notes='\n## Verification\n- [x] npm test: \351\200\232\351\201\216\n\n'
printf '%b' "$notes" | bash "$scripts/pr-sync.sh" csv-export dev - 2>&1 | normalize > "$tmp/notes.sh"
diff -u "$here/expected-pr-sync-notes.txt" "$tmp/notes.sh" || { echo "FAIL pr-sync notes: bash"; fail=1; }
for sh in $shells; do
    printf '%b' "$notes" | "$sh" -NoProfile -ExecutionPolicy Bypass -File "$(native "$scripts/pr-sync.ps1")" csv-export dev - 2>&1 | normalize > "$tmp/notes.ps"
    diff -u "$tmp/notes.sh" "$tmp/notes.ps" || { echo "FAIL pr-sync notes: $sh differs from bash"; fail=1; }
done
echo "ran pr-sync notes"
check "pr-sync no base" "" pr-sync csv-export
check "pr-sync no spec" "" pr-sync nope dev
WHETSTONE_FIXTURES="$(native "$here/fixtures/ci")" check "ci-wait" "$here/expected-ci-wait.txt" ci-wait 7
check "ci-wait bad arg" "" ci-wait abc
check "ci-facts" "" ci-facts
cd "$tmp/repo-wt" || exit 1
check "pr-sync from worktree" "$here/expected-pr-sync-wt.txt" pr-sync csv-export dev

exit $fail
