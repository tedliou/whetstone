#!/usr/bin/env bash
# Usage: localdir.sh <path>
# Creates <main worktree>/.local/<path> and keeps .local/ out of version
# control through .git/info/exclude. <path> is lowercase kebab-case segments
# joined by "/", for example specs/csv-export.
# Prints the directory and the exclude state. Exits 1 with an error line on
# bad input or outside a non-bare git repo.
set -u
export LC_ALL=C

sub="${1:-}"
if ! printf '%s' "$sub" | grep -Eq '^[a-z0-9][a-z0-9-]*(/[a-z0-9][a-z0-9-]*)*$'; then
    printf 'error\tusage: localdir <path>, lowercase kebab-case segments such as specs/csv-export\n'
    exit 1
fi
if ! git rev-parse --git-dir >/dev/null 2>&1; then
    printf 'error\tnot a git repository; run from inside the project\n'
    exit 1
fi
main="$(git worktree list --porcelain | awk '
    NR == 1 { path = substr($0, 10) }
    /^bare$/ { bare = 1 }
    /^$/ { exit }
    END { if (bare) print ""; else print path }
')"
if [ -z "$main" ]; then
    printf 'error\tbare repository; run from a repo with a main worktree\n'
    exit 1
fi

dir="$main/.local/$sub"
if [ -d "$dir" ]; then
    printf 'dir\t%s\texists\n' "$dir"
else
    mkdir -p "$dir"
    printf 'dir\t%s\tcreated\n' "$dir"
fi

common="$(git rev-parse --git-common-dir)"
exclude="$common/info/exclude"
if [ -f "$exclude" ] && tr -d '\r' < "$exclude" | grep -Eqx '/?\.local/?'; then
    printf 'exclude\tpresent\n'
else
    mkdir -p "$common/info"
    if [ -s "$exclude" ] && [ -n "$(tail -c 1 "$exclude")" ]; then
        printf '\n' >> "$exclude"
    fi
    printf '/.local/\n' >> "$exclude"
    printf 'exclude\tadded\n'
fi
exit 0
