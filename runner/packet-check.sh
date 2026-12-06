#!/bin/bash
# Per judged line: packet time vs each build's END, and packet diff vs the build's diff now.
endof() { local n=$1 d=$2; case $d in /tmp/trial/rerun/*) grep -h " $n END" /tmp/trial/logs/rerun/runner.log;; *) grep -h " $n END" /tmp/trial/logs/wave1/runner.log /tmp/trial/logs/runner.log /tmp/trial/logs/noise2/runner.log 2>/dev/null;; esac | tail -1 | awk '{print $1}'; }
for K in 308 685 1970 1758 812 593 r2123 r2139 636 1391; do
  J=/tmp/trial/jread/$K; id=$(ls $J/blind); key=$J/blind-key/$id.json; pt=$(date -u -r $key +%FT%TZ); out="$K packet $pt:"
  for l in $(jq -r 'keys[]' $key); do s=$(jq -r ".$l" $key); [ "$s" = merged ] && continue
    jd=$(ls -d $J/$s-* | head -1); n=$(basename $jd); case "$K/$s" in 593/A|812/A) o=/tmp/trial/rerun/$n;; *) o=/tmp/trial/copies/$n;; esac
    e=$(endof $n $o); st=$(jq -r .start $o/replay.json); br=$(git -C $o branch --show-current); tip=$(git -C $o rev-parse refs/heads/$br)
    now=$(git -C $o diff --no-color --no-renames $st $tip -- . ':(exclude,top)brief.md' ':(exclude,top)replay.json' ':(exclude,top)reviews' | sha256sum | cut -c1-10)
    pk=$(sha256sum $J/blind/$id/$l.diff | cut -c1-10); ok=$([ "$now" = "$pk" ] && echo same || echo MOVED)
    before=$([ -n "$e" ] && [[ "$e" < "$pt" ]] && echo yes || echo NO)
    out="$out $s:end=${e:-none},before=$before,tip=$ok"; done; echo "$out"; done
