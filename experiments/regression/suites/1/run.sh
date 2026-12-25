#!/usr/bin/env bash
# Runs every test against a site that has just started: behaviour/run.sh <base url>
# The base URL has to be the PUBLIC_URL of the site. JWT_SECRET, ADMIN_EMAIL, and ADMIN_PASSWORD are
# those of the site too, when they are not the defaults.
set -uo pipefail
export BASE=${1:?usage: run.sh <base url>}
cd "$(dirname "${BASH_SOURCE[0]}")" || exit 1
pages=$(mktemp)
trap 'rm -f "$pages"' EXIT

failed=0
node --test --test-reporter=tap first.test.mjs || failed=1

# At the same time, because the tests of one file spend their time waiting.
docker run --rm --init --ipc=host --network host -v "$PWD:/t:ro" \
    -e BASE -e JWT_SECRET -e ADMIN_EMAIL -e ADMIN_PASSWORD \
    cms-accept-ui node --test --test-reporter=tap /t/pages.test.mjs >"$pages" 2>&1 &
# All files at once, whatever the number of cores.
node --test --test-concurrency=8 --test-reporter=tap {accounts,posts,finding,comments,media,applications,slow}.test.mjs || failed=1
wait $! || failed=1
cat "$pages"
exit "$failed"
