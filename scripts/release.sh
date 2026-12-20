#!/usr/bin/env bash
# Publishes the version in .claude-plugin/plugin.json as tag vX.Y.Z and a
# GitHub Release, with the matching CHANGELOG.md section as its notes.
# Does nothing when the tag already exists. CI runs it after main passes.
set -eu
cd "$(dirname "$0")/.." || exit 1
version="$(sed -n 's/^  "version": "\([^"]*\)",*$/\1/p' .claude-plugin/plugin.json)"
[ -n "$version" ] || { echo "no version in .claude-plugin/plugin.json"; exit 1; }
tag="v$version"
if gh api "repos/{owner}/{repo}/git/ref/tags/$tag" >/dev/null 2>&1; then
    echo "release	exists	$tag"
    exit 0
fi
# The section's lines, without the link definitions at the end of the file.
notes="$(awk -v v="$version" '
    index($0, "## [" v "]") == 1 { on = 1; next }
    on && /^## \[/ { exit }
    on && /^\[[^]]*\]: / { next }
    on { print }
' CHANGELOG.md)"
[ -n "$(printf '%s' "$notes" | tr -d '[:space:]')" ] || { echo "CHANGELOG.md has no section for $version"; exit 1; }
printf '%s\n' "$notes" | gh release create "$tag" --target "${GITHUB_SHA:-$(git rev-parse HEAD)}" --title "$tag" --notes-file -
echo "release	published	$tag"
