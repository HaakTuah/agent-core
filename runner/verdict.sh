#!/bin/bash
# Usage: verdict.sh <key> : strips "- " from the judge's verdict into the packet folder, prints the ranking decoded by the key.
K=$1; id=$(ls /tmp/trial/jread/$K/blind); V=/tmp/trial/judges/$K/verdict.md
[ -f $V ] || { echo "$K: no verdict"; exit 0; }
sed 's/^[-*] //' $V > /tmp/trial/jread/$K/blind/$id/verdict.md
cd /tmp/trial/tools && node -e '
const fs=require("fs"); const [k,id]=process.argv.slice(1);
import("./scripts/replay-judge.mjs").then(m=>{
 const key=JSON.parse(fs.readFileSync(`/tmp/trial/jread/${k}/blind-key/${id}.json`,"utf8"));
 const j=m.judgedOf(fs.readFileSync(`/tmp/trial/jread/${k}/blind/${id}/verdict.md`,"utf8"),Object.keys(key));
 if(!j){console.log(`${k}: verdict unparsed`);return;}
 const order=Object.entries(j.rank).sort((a,b)=>a[1]-b[1]).map(([l,r])=>`${l}=${key[l]}(${r})`).join(" ");
 const top=Object.entries(j.rank).filter(([l,r])=>r===1).map(([l])=>key[l]);
 const g=Object.entries(j.guesses).map(([l,x])=>`${key[l]}:${x.merged?"merged":"-"}/${x.rules}/${x.confidence}`).join(" ");
 console.log(`${k}: rank ${order} | top ${top.join("=")} | guesses ${g}`);});' $K $id
