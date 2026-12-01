#!/usr/bin/env bash
# Usage: tests/e2e/run.sh <scenario> [sandbox-repo]
# Runs one scenario end to end with headless Claude Code against a fresh
# clone of a sandbox GitHub repo (default tedliou/whetstone-sandbox), with
# this repo loaded as a plugin. It pushes branches and opens real PRs there.
# Writes the transcript to tests/e2e/out/<scenario>/log.jsonl (git-ignored)
# and prints a summary. Needs claude, gh (logged in), git, and jq.
set -eu
scenario="${1:?usage: run.sh <scenario> [owner/repo]}"
repo="${2:-tedliou/whetstone-sandbox}"
here="$(cd "$(dirname "$0")" && pwd -P)"
root="$(cd "$here/../.." && pwd -P)"
prompt_file="$here/scenarios/$scenario.md"
[ -f "$prompt_file" ] || { echo "error	no scenario at $prompt_file"; exit 1; }
out="$here/out/$scenario"
work="${TMPDIR:-/tmp}/whetstone-e2e-$scenario"
rm -rf "$out" "$work"
mkdir -p "$out"
git clone -q --depth 50 --no-single-branch "https://github.com/$repo" "$work"
cd "$work"

# A per-run suffix keeps branches and PRs from earlier runs out of the way.
run_id="e2e$(date +%m%d%H%M)"
prompt="$(cat "$prompt_file")

Test run $run_id: end every spec slug with -$run_id."
start=$(date +%s)
claude -p "$prompt" \
    --plugin-dir "$root" \
    --permission-mode acceptEdits \
    --allowedTools "Bash Read Edit Write Glob Grep Skill Agent TodoWrite SendMessage Monitor" \
    --output-format stream-json --verbose > "$out/log.jsonl" 2> "$out/stderr.txt" || true
secs=$(( $(date +%s) - start ))

{
    echo "scenario	$scenario"
    echo "seconds	$secs"
    jq -r 'select(.type=="result") | "cost_usd\t\(.total_cost_usd)\nturns\t\(.num_turns)\nresult\t\(.subtype)"' "$out/log.jsonl"
    jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="tool_use" and .name=="Skill") | "skill\t\(.input.skill) \(.input.args // "")"' "$out/log.jsonl"
    jq -r 'select(.type=="user") | .message.content[]? | select(.type=="tool_result" and .is_error==true) | "tool_error\t\(.content | tostring | .[0:160] | gsub("\n";" "))"' "$out/log.jsonl"
    for d in "$work"/.local/specs/*/; do [ -d "$d" ] && echo "spec	$(basename "$d")	$(cd "$d" && echo *)"; done
    git -C "$work" log --format='commit	%h %s | %(trailers:key=Refs,valueonly,separator=%x2C)' origin/HEAD..HEAD 2>/dev/null || true
    gh pr list -R "$repo" --state open --author @me --json number,title,isDraft,headRefName,url \
        --jq '.[] | "pr\t#\(.number) draft=\(.isDraft) \(.headRefName) \(.title)"'
} | tee "$out/summary.txt"
