#!/usr/bin/env bash
# Runs the behaviour tests against a running site: behaviour/run.sh <base url>
# The url has to be the PUBLIC_URL of the site. Prints TAP; fails when a test fails.
set -uo pipefail
export BASE="${1:?usage: behaviour/run.sh <base url>}"
BASE="${BASE%/}"
cd "$(dirname "$0")"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
failed=0

node --test --test-reporter=tap api/*.test.mjs >"$out/api" 2>&1 &
api=$!
docker run --rm --init --ipc=host --network host -v "$PWD:/t:ro" \
    -e BASE -e ADMIN_EMAIL -e ADMIN_PASSWORD \
    cms-accept-ui node --test --test-reporter=tap /t/pages.test.mjs >"$out/pages" 2>&1 &
pages=$!
wait "$api" || failed=1
cat "$out/api"
wait "$pages" || failed=1
cat "$out/pages"
# By itself, because for a moment the first admin is not an admin.
node --test --test-reporter=tap last-admin.test.mjs || failed=1
exit "$failed"
