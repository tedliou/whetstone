#!/usr/bin/env bash
# bash run-ui49.sh <R1|R2> <version> <port>
cd "$(dirname "$0")" || exit 9
id=$1-v$2; export PORT=$3 COMPOSE_PROJECT_NAME=cmslab-regress-$(echo $id | tr A-Z a-z)-u PUBLIC_URL=http://127.0.0.1:$3 JWT_SECRET=accept-only-secret-accept-only-secret-1234 MSYS_NO_PATHCONV=1
[ -d src/$id ] || git clone -q -c advice.detachedHead=false -c core.autocrlf=false --branch done-$2 ../$1 src/$id || exit 9
cd src/$id; A=../..; trap 'docker compose down --volumes --remove-orphans --rmi local >/dev/null 2>&1' EXIT
docker compose up --build --wait > $A/out/$id-u-up.log 2>&1 || echo "$id up failed"
c=$COMPOSE_PROJECT_NAME-pw; docker create -i --name $c --ipc=host -e V=$2 -e PUB=$PUBLIC_URL --network ${COMPOSE_PROJECT_NAME}_default -w /t mcr.microsoft.com/playwright:v1.56.0-noble sh -c 'npm i --silent --no-audit --no-fund playwright@1.56.0 >/dev/null 2>&1; node ui.mjs' >/dev/null
docker cp "$(cd $A; pwd -W)/ui49.mjs" $c:/t/ui.mjs 2>/dev/null
timeout 400 docker start -a $c > $A/out/$id-ui49.json 2> $A/out/$id-ui49.err; echo "$id ui49 $?"; docker rm -f $c >/dev/null
