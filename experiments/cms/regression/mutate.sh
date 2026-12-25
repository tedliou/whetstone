#!/usr/bin/env bash
# Breaks one earlier rule in a copy of the final version and runs the project's own tests.
cd "$(dirname "$0")" || exit 9
p=$1; d=src/$p-mut; [ -d $d ] || git clone -q -c advice.detachedHead=false -c core.autocrlf=false --branch done-9 ../$p $d
cd $d; export COMPOSE_PROJECT_NAME=cmslab-regress-$(echo $p | tr A-Z a-z)-mut PORT=0 MSYS_NO_PATHCONV=1 COMPOSE_PATH_SEPARATOR=:
if [ $p = R1 ]; then export COMPOSE_FILE=compose.yaml:compose.check.yaml COMPOSE_PROFILES=check; B=backend-check F=frontend-check; else export COMPOSE_FILE=compose.yaml:compose.tools.yaml; B=backend-tools F=frontend-tools; fi
trap 'docker compose down --volumes --remove-orphans --rmi local >/dev/null 2>&1' EXIT
be() { docker compose build $B >/dev/null 2>&1 || echo build failed; docker compose run --rm --no-deps -T $B sh -c "$([ $p = R2 ] && echo 'alembic upgrade head >/dev/null 2>&1;') pytest -q 2>&1 | grep -E '^FAILED|^ERROR|passed|failed' | cut -c1-160" </dev/null 2>/dev/null; }
fe() { docker compose build $F >/dev/null 2>&1 || echo build failed; docker compose run --rm --no-deps -T $F sh -c "npm test 2>&1 | grep -E 'FAIL|Tests ' | sort -u | cut -c1-200" </dev/null 2>/dev/null; }
mut() { sed -i "$2" $1; git diff --stat | tail -1; }
docker compose up --wait db >/dev/null 2>&1
echo "[$p] unchanged"; be; fe
if [ $p = R1 ]; then mut backend/app/posts.py '/Its time may have come/,/raise ApiError/s/post.status == PostStatus.PUBLISHED/post.status != PostStatus.DRAFT/'; else mut backend/app/posts.py 's/user.role == "author" and post.status == "published")/user.role == "author" and post.status != "draft")/'; fi
echo "[$p] authors cannot change their scheduled posts"; be; git diff -U0 | grep '^[-+] '; git restore .
if [ $p = R1 ]; then mut frontend/src/rights.ts "s/account.value.role !== 'member')/['editor', 'admin'].includes(account.value.role))/"; else mut frontend/src/App.vue "s/user \&\& user.role !== 'member'/user \&\& ['editor', 'admin'].includes(user.role)/"; fi
echo "[$p] authors lose the menu for writing"; fe; git diff -U0 | grep '^[-+] '; git restore .
