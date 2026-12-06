#!/bin/bash
# Usage: review-build.sh <build dir> <key> <build log> : measure 3 for one build (reviewer, fix round where blocking, second reviewer).
set -u
D=$1 K=$2 BLOG=$3
S=$(jq -r .setup $D/replay.json); N=$(basename $D); B=/tmp/trial/reviews/$K/$S; mkdir -p $B
SUM=/tmp/trial/reviews/summary.jsonl RL=/tmp/trial/logs/review/runner.log SPEND=/tmp/trial/logs/spend.txt; mkdir -p /tmp/trial/logs/review
FLAGS=(--model opus --effort high --strict-mcp-config --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" --permission-mode bypassPermissions --max-budget-usd 40 --output-format stream-json --verbose)
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl
case "$K" in r2123) export GH_REPLAY_CUTOFF=2026-12-05T09:24:14Z;; r2139) export GH_REPLAY_CUTOFF=2026-12-05T12:06:34Z;; *) export GH_REPLAY_CUTOFF=2026-12-06T00:30:00Z;; esac
log() { echo "$(date -u +%FT%TZ) $K $S $*" >> $RL; }
guard() { [ -n "$(git ls-remote https://github.com/HaakTuah/agent-core refs/heads/agents-stop 2>/dev/null)" ] && { log "SKIPPED stop-switch"; exit 0; }
  ALL=$(awk '{a+=$NF} END{printf "%.2f",a}' $SPEND); awk -v t="$ALL" 'BEGIN{exit !(t+320>1700)}' && { log "SKIPPED total $ALL near 1700"; exit 0; }; true; }
slot() { while :; do
  run=$(pgrep -fc 'claude -p --model'); jw=$(( $(pgrep -fc 'judge-run.sh') - $(for p in $(pgrep -f 'claude -p --model'); do readlink /proc/$p/cwd; done | grep -c '^/tmp/trial/judges/') ))
  [ "$run" -lt 8 ] && [ "$jw" -le 0 ] && break; sleep 20; done; }
cost() { grep '"type":"result"' $1 | tail -1 | jq -r '.total_cost_usd // 0'; }
counts() { local t; t=$(grep '"type":"result"' $1 | tail -1 | jq -r '.result // ""' | tr -d '*'); for L in Code Security Design; do grep -oE "^[[:space:]]*$L blocking: [0-9]+" <<<"$t" | tail -1 | grep -oE '[0-9]+$'; done | tr '\n' ' '; }
PROMPT="Review this change to the repository, the answer to the issue below, by the review guidelines and floor given. Give three reviews together: a code review (stance adversarial), a security review, and a design check against the issue. List each finding as blocking or not, under its review. End with three lines: 'Code blocking: N', 'Security blocking: N', 'Design blocking: N'."
reviewer() { local RD=$1 O=$B/$1; guard; slot; log "$RD START"
  ( cd $O && { echo "$PROMPT"; echo; echo "The files here: change.diff (the change), tree/ (the repository as the change leaves it, read-only, to look things up in), review-guidelines.md and security.md (the guidelines and floor to review by)."; echo; cat issue.md; } | claude -p "${FLAGS[@]}" > $B/$RD.jsonl 2> $B/$RD.err )
  local c=$(cost $B/$RD.jsonl); ( flock 9; echo "review $N-$RD $c" >> $SPEND ) 9>/tmp/trial/logs/spend.lock
  grep '"type":"result"' $B/$RD.jsonl | tail -1 | jq -r '.result // ""' > $B/$RD-review.md
  log "$RD END cost=$c counts=$(counts $B/$RD.jsonl)"; }
START=$(jq -r .start $D/replay.json); BR=$(git -C $D branch --show-current); TIP0=$(git -C $D rev-parse refs/heads/$BR)
if [ -z "$(git -C $D diff --name-only $START $TIP0 -- . ':(exclude,top)brief.md' ':(exclude,top)replay.json' ':(exclude,top)reviews')" ]; then
  echo "{\"key\":\"$K\",\"setup\":\"$S\",\"build\":\"$N\",\"changed\":false,\"r1\":[0,0,0],\"fix\":false}" >> $SUM; log "no change: 0, no reviewer"; exit 0; fi
if [ -e $B/r1.jsonl ]; then
  while for p in $(pgrep -f 'claude -p --model'); do readlink /proc/$p/cwd; done | grep -qx "$B/r1"; do sleep 30; done
  if ! grep -q '"type":"result"' $B/r1.jsonl; then mv $B/r1.jsonl $B/r1-cut-$(date +%H%M%S).jsonl; log "r1 cut without a result, run again"; reviewer r1; fi
  grep -q " $N-r1 " $SPEND || { ( flock 9; echo "review $N-r1 $(cost $B/r1.jsonl)" >> $SPEND ) 9>/tmp/trial/logs/spend.lock; grep '"type":"result"' $B/r1.jsonl | tail -1 | jq -r '.result // ""' > $B/r1-review.md; log "r1 END cost=$(cost $B/r1.jsonl) counts=$(counts $B/r1.jsonl) (picked up)"; }
else [ -e $B/r1 ] || /tmp/trial/run/review-prep.sh $D $K r1 >/dev/null || exit 1; reviewer r1; fi
 C1=($(counts $B/r1.jsonl)); R1C=$(cost $B/r1.jsonl)
if [ ${#C1[@]} -ne 3 ]; then echo "{\"key\":\"$K\",\"setup\":\"$S\",\"build\":\"$N\",\"changed\":true,\"r1\":null,\"r1cost\":$R1C,\"note\":\"counts unread\"}" >> $SUM; log "r1 counts unread"; exit 0; fi
TOT=$(( C1[0]+C1[1]+C1[2] ))
if [ $TOT -eq 0 ]; then echo "{\"key\":\"$K\",\"setup\":\"$S\",\"build\":\"$N\",\"changed\":true,\"r1\":[${C1[0]},${C1[1]},${C1[2]}],\"r1cost\":$R1C,\"fix\":false}" >> $SUM; exit 0; fi
# fix round: only once the line's blind packet is written (the judge reads the build as its session left it)
while ! ls /tmp/trial/jread/$K/blind/*/ >/dev/null 2>&1; do sleep 60; done
git -C $D update-ref refs/judged/$K-$S $TIP0
SID=$(grep -o '"session_id":"[^"]*"' $BLOG | tail -1 | cut -d'"' -f4)
guard; slot; log "fix START session=$SID"
( cd $D && { echo "The review of your change found these blocking findings (the review is below; fix every finding it marks blocking, all in one round, committing on this branch; push nowhere; post nothing). Add new commits on the branch; do not rewrite, reset or squash the commits already on it."; echo; cat $B/r1-review.md; } | claude -p --resume "$SID" "${FLAGS[@]}" > $B/fix.jsonl 2> $B/fix.err )
FC=$(cost $B/fix.jsonl); ( flock 9; echo "fix $N $FC" >> $SPEND ) 9>/tmp/trial/logs/spend.lock
TIP1=$(git -C $D rev-parse refs/heads/$BR); log "fix END cost=$FC commits=$(git -C $D log --oneline $TIP0..$TIP1 | wc -l)"
if [ "$TIP1" = "$TIP0" ]; then echo "{\"key\":\"$K\",\"setup\":\"$S\",\"build\":\"$N\",\"changed\":true,\"r1\":[${C1[0]},${C1[1]},${C1[2]}],\"r1cost\":$R1C,\"fix\":true,\"fixcost\":$FC,\"fixcommits\":0,\"r2\":null}" >> $SUM; exit 0; fi
/tmp/trial/run/review-prep.sh $D $K r2 $TIP0 $TIP1 >/dev/null || exit 1
reviewer r2; C2=($(counts $B/r2.jsonl)); R2C=$(cost $B/r2.jsonl)
R2=$([ ${#C2[@]} -eq 3 ] && echo "[${C2[0]},${C2[1]},${C2[2]}]" || echo null)
echo "{\"key\":\"$K\",\"setup\":\"$S\",\"build\":\"$N\",\"changed\":true,\"r1\":[${C1[0]},${C1[1]},${C1[2]}],\"r1cost\":$R1C,\"fix\":true,\"fixcost\":$FC,\"fixcommits\":$(git -C $D log --oneline $TIP0..$TIP1 | wc -l),\"r2\":$R2,\"r2cost\":$R2C}" >> $SUM
