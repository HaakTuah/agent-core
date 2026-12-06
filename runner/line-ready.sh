#!/bin/bash
# Usage: line-ready.sh <key> : once a line's four builds have ended, copy them into /tmp/trial/jread/<key>, write its blind
# packet with a fresh seed, prepare its judge, start the judge and the four measure-3 pipelines.
set -u
K=$1; J=/tmp/trial/jread/$K
[ -e $J ] && { echo "$K: read folder stands already"; exit 0; }
dirof() { local base=$1 s=$2 n=$3; if [ "${n#r}" != "$n" ]; then echo "$base/$s-${n#r}"; else ls -d $base/$s-line-$n $base/$s-line-$n-* 2>/dev/null | head -1; fi; }
srcA() { case $1 in 593|812) echo /tmp/trial/rerun;; *) echo /tmp/trial/copies;; esac; }
mkdir -p $J; Q=""
for s in A B C D; do b=/tmp/trial/copies; [ $s = A ] && b=$(srcA $K); d=$(dirof $b $s $K)
  [ -d "$d" ] || { echo "$K: missing $s"; rm -rf $J; exit 1; }
  tar -C "$(dirname $d)" --exclude=node_modules --exclude=.packages -cf - "$(basename $d)" | tar -C $J -xf -; Q="$Q$d $K $(/tmp/trial/run/buildlog.sh $d)\n"; done
seed=$(openssl rand -hex 16); echo "$K $seed" >> /tmp/trial/judge-keys/seeds.txt
( cd /tmp/trial/tools && PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl node scripts/replay.mjs --read $J --blind --seed $seed 2>&1 | grep -m1 -E 'Blind packets|FAIL' )
/tmp/trial/run/judge-prep.sh $K
nohup /tmp/trial/run/judge-run.sh $K > /dev/null 2>&1 &
printf "$Q" | while read d k l; do s=$(jq -r .setup $d/replay.json); { [ -e /tmp/trial/reviews/$k/$s ] || pgrep -f "review-build.sh $d " >/dev/null; } && continue; nohup /tmp/trial/run/review-build2.sh $d $k $l > /dev/null 2>>/tmp/trial/logs/review/errors.txt & sleep 1; done
echo "$K: judge and reviews queued"
