#!/bin/bash
# try.sh <tree> [id]: applies each fault of <tree>/faults.json alone and runs the type and lint checks. Prints one line for each.
cd "$(dirname "$0")"; T=$1
node -e '
const {readFileSync:r,writeFileSync:w,cpSync,rmSync,mkdirSync}=require("fs");const {spawnSync:s}=require("child_process");const [t,only]=process.argv.slice(1);
for(const f of JSON.parse(r(t+"/faults.json","utf8"))){ if(only&&f.id!==only)continue; const d=`/tmp/try-${t}`; rmSync(d,{recursive:true,force:true}); mkdirSync(d); cpSync(t+"/"+f.side,d,{recursive:true}); let bad="";
 for(const e of f.edits){ if(!e.file.startsWith(f.side+"/")){bad="edit outside side";break} const p=d+e.file.slice(f.side.length); let x; try{x=r(p,"utf8")}catch{bad="no file "+e.file;break} if(x.split(e.old).length!==2){bad="old occurs "+(x.split(e.old).length-1)+" times";break} w(p,x.replace(e.old,()=>e.new)); }
 if(!bad){ const img="guard-"+t[0].toLowerCase()+"-"+f.side; const c=f.side==="backend"?"ruff format --check app; ruff check app; mypy app":(t[0]==="B"?"npm run --silent lint; npm run --silent format:check; ":"")+"npm run --silent typecheck"; const x=s("docker",["run","--rm","-v",`${d}/${f.side==="backend"?"app":"src"}:/work/${f.side==="backend"?"app":"src"}:ro`,"--entrypoint","sh",img,"-ec",`cd "$(cat /srcdir)"; rm -rf ${f.side==="backend"?"app":"src"}; cp -r /work/* .; ${c}`],{encoding:"utf8"}); if(x.status)bad=(x.stdout+x.stderr).slice(-300) }
 console.log(f.id,bad?"FAIL "+bad:"ok"); }' "$T" $2
