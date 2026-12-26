#!/usr/bin/env bash
# Usage: tests/e2e/run.sh local|push|github [owner/repo]
# Runs the whole flow with headless Claude Code on a small project, with this
# repo loaded as a plugin:
#   local   a git repository with no remote
#   push    a remote that only takes git push and prints a link, like an old
#           self-hosted GitLab
#   github  a clone of a sandbox repo (default tedliou/whetstone-sandbox); this
#           one opens a real PR there
# Leaves the work in a temp folder and prints a summary. Needs claude and git,
# and gh for the github case.
set -eu
case_name="${1:?usage: run.sh local|push|github [owner/repo]}"
here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
work="$(mktemp -d)"

fixture() { # a repository with one commit on main
    git init -q -b main "$1"
    cp -R "$here/project/." "$1/"
    git -C "$1" add -A
    git -C "$1" -c user.name=e2e -c user.email=e2e@example.com commit -q -m "chore: start"
}

case "$case_name" in
local)
    fixture "$work/repo"
    ;;
push)
    fixture "$work/seed"
    git clone -q --bare "$work/seed" "$work/group-board.git"
    cat > "$work/group-board.git/hooks/post-receive" <<'HOOK'
#!/bin/sh
while read -r _ _ ref; do
    b="${ref#refs/heads/}"
    [ "$b" = main ] && continue
    echo ""
    echo "To create a merge request for $b, visit:"
    echo "  http://gitlab.internal/group/board/merge_requests/new?merge_request%5Bsource_branch%5D=$b"
    echo ""
done
HOOK
    chmod +x "$work/group-board.git/hooks/post-receive"
    git clone -q "$work/group-board.git" "$work/repo"
    ;;
github)
    git clone -q "https://github.com/${2:-tedliou/whetstone-sandbox}" "$work/repo"
    ;;
*)
    echo "error	unknown case $case_name"
    exit 1
    ;;
esac

cd "$work/repo"
git config user.name >/dev/null || git config user.name e2e
git config user.email >/dev/null || git config user.email e2e@example.com
[ -z "${E2E_SETUP_ONLY:-}" ] || { echo "$work/repo"; exit 0; }
start=$(date +%s)
claude -p --plugin-dir "$root" --permission-mode auto --setting-sources project --strict-mcp-config \
    --output-format text < "$here/prompt.md" | tee "$work/answer.txt"

echo "work	$work"
echo "seconds	$(( $(date +%s) - start ))"
echo "branch	$(git branch --show-current)"
git log --format='commit	%h %s' main..HEAD
[ -z "$(git status --porcelain)" ] || echo "problem	uncommitted changes"
[ ! -e SPEC.md ] || echo "problem	SPEC.md is still there"
[ -z "$(git log main --format=%H "$(git rev-list --max-parents=0 main | tail -n1)..main" 2>/dev/null)" ] || [ "$case_name" = github ] || echo "problem	main has moved"
