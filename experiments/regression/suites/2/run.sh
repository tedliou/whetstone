#!/usr/bin/env bash
# run.sh <base url>: every behaviour test against a running site. Prints TAP, and fails when a test fails.
# A site with other settings than the defaults needs JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD in the environment.
export BASE=${1:?usage: run.sh <base url>}
export BASE=${BASE%/}
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
browser=$(mktemp)
trap 'rm -f "$browser"' EXIT
failed=0

docker run --rm --init --ipc=host --network host -v "$PWD:/t:ro" -e BASE -e JWT_SECRET -e ADMIN_EMAIL -e ADMIN_PASSWORD \
    cms-accept-ui node --test --test-reporter=tap /t/browser.test.mjs >"$browser" 2>&1 &
node --test --test-reporter=tap api/*.test.mjs || failed=1
wait $! || failed=1
cat "$browser"
# Alone, because for a moment it takes the rights of the first admin away.
node --test --test-reporter=tap alone.test.mjs || failed=1
exit $failed
