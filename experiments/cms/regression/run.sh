#!/usr/bin/env bash
# bash run.sh <R1|R2> <version> <port>
cd "$(dirname "$0")" || exit 9
p=$1 v=$2 id=$1-v$2; low=$(echo $p | tr A-Z a-z)
export V=$v PORT=$3 COMPOSE_PROJECT_NAME=cmslab-regress-$low-v$v PUBLIC_URL=http://127.0.0.1:$3 JWT_SECRET=accept-only-secret-accept-only-secret-1234 MSYS_NO_PATHCONV=1
mkdir -p out src; [ -d src/$id ] || git clone -q -c advice.detachedHead=false -c core.autocrlf=false --branch done-$v ../$p src/$id || exit 9
cd src/$id; trap 'docker compose down --volumes --remove-orphans --rmi local >/dev/null 2>&1' EXIT
docker compose up --build --wait > ../../out/$id-up.log 2>&1; echo "$id up $?"
D=$(pwd -W); A=../..; args="http://127.0.0.1:$PORT $COMPOSE_PROJECT_NAME $D $JWT_SECRET $v"
node $A/s13.mjs $args > $A/out/$id-s13.json 2> $A/out/$id-s13.err; echo "$id s13 $?"
[ $v -ge 4 ] && { node $A/s48.mjs $args > $A/out/$id-s48.json 2> $A/out/$id-s48.err; echo "$id s48 $?"; }
c=$COMPOSE_PROJECT_NAME-ui; docker create -i --name $c --ipc=host -e V=$v --network ${COMPOSE_PROJECT_NAME}_default -w /t mcr.microsoft.com/playwright:v1.56.0-noble sh -c 'npm i --silent --no-audit --no-fund playwright@1.56.0 >/dev/null 2>&1; node ui.mjs' >/dev/null
docker cp "$(cd $A; pwd -W)/ui13.mjs" $c:/t/ui.mjs 2>/dev/null
timeout 400 docker start -a $c > $A/out/$id-ui.json 2> $A/out/$id-ui.err; echo "$id ui $?"
docker rm -f $c >/dev/null; docker compose logs api > $A/out/$id-api.log 2>&1
