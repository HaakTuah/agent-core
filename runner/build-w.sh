#!/bin/bash
# Usage: build-w.sh <mark> <budget> <logdir> <copy>   (mark: noise | wave1 | check)
set -u
MARK=$1 BUDGET=$2 LD=$3 COPY=$4
NAME=$(basename "$COPY")
case "$NAME" in *-2123) CUT=2026-12-05T09:24:14Z ;; *-2139) CUT=2026-12-05T12:06:34Z ;; *) CUT=2026-12-06T00:30:00Z ;; esac
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl LOGS=$LD GH_REPLAY_CUTOFF=$CUT
SPEND=/tmp/trial/logs/spend.txt RL=$LD/runner.log
mkdir -p "$LD"
[ -f "$COPY/brief.md" ] || { echo "$NAME SKIPPED no brief.md" >> $RL; exit 0; }
if [ -n "$(git ls-remote https://github.com/HaakTuah/agent-core refs/heads/agents-stop 2>/dev/null)" ]; then echo "$NAME SKIPPED stop-switch" >> $RL; exit 0; fi
read ALL NOISE CHECK < <(awk '{a+=$NF} $1!="check"&&$1!="wave1"{n+=$NF} $1=="check"{c+=$NF} END{printf "%.2f %.2f %.2f\n",a,n,c}' "$SPEND")
case $MARK in
  noise) awk -v t="$NOISE" 'BEGIN{exit !(t>300)}' && { echo "$NAME SKIPPED noise total $NOISE" >> $RL; exit 0; } ;;
  check) awk -v t="$CHECK" -v b="$BUDGET" 'BEGIN{exit !(t+b>60)}' && { echo "$NAME SKIPPED check total $CHECK" >> $RL; exit 0; } ;;
  wave1) awk -v t="$ALL" 'BEGIN{exit !(t+320>1700)}' && { echo "$NAME SKIPPED total $ALL near 1700" >> $RL; exit 0; } ;;
  *) echo "$NAME SKIPPED unknown mark" >> $RL; exit 0 ;;
esac
echo "$(date -u +%FT%TZ) $NAME START cutoff=$CUT" >> $RL
cd "$COPY" && claude -p --model opus --effort high \
  --strict-mcp-config \
  --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" \
  --permission-mode bypassPermissions --max-budget-usd "$BUDGET" \
  --output-format stream-json --verbose \
  < brief.md > "$LOGS/$NAME.jsonl" 2> "$LOGS/$NAME.err"
RC=$?
R=$(grep '"type":"result"' "$LOGS/$NAME.jsonl" | tail -1)
COST=$(jq -r '.total_cost_usd // 0' <<<"$R" 2>/dev/null); COST=${COST:-0}
SUB=$(jq -r '.subtype // "none"' <<<"$R" 2>/dev/null)
( flock 9; echo "$MARK $NAME $COST" >> "$SPEND" ) 9>/tmp/trial/logs/spend.lock
echo "$(date -u +%FT%TZ) $NAME END rc=$RC cost=$COST subtype=$SUB" >> $RL
