#!/bin/bash
# Every 2 minutes: any wave-1 line whose four builds each have a result line, and no read folder yet, goes to line-ready.sh.
dirof() { local base=$1 s=$2 n=$3; if [ "${n#r}" != "$n" ]; then echo "$base/$s-${n#r}"; else ls -d $base/$s-line-$n $base/$s-line-$n-* 2>/dev/null | head -1; fi; }
while :; do
  for K in 1758 812 593 308 685 1970 r2123 r2139 636 485 650 1391 1326 1283 1161 1064 1625 679 739 707 1431 663; do
    [ -e /tmp/trial/jread/$K ] && continue; ok=1
    for s in A B C D; do b=/tmp/trial/copies; [ $s = A ] && case $K in 593|812) b=/tmp/trial/rerun;; esac
      d=$(dirof $b $s $K); l=$([ -n "$d" ] && /tmp/trial/run/buildlog.sh $d)
      n=$(basename "$d"); case "$l" in /tmp/trial/logs/wave1/*) grep -q " $n END " /tmp/trial/logs/wave1/runner.log || { ok=0; break; };; *) { [ -n "$l" ] && grep -q '"type":"result"' "$l"; } || { ok=0; break; };; esac
      done
    [ $ok = 1 ] && /tmp/trial/run/line-ready.sh $K >> /tmp/trial/logs/judge/ready.log 2>&1
  done
  sleep 120
done
