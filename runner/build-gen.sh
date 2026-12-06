#!/bin/bash
# Usage: build-gen.sh <mark> <budget> <logdir> <copy>
set -u
MARK=$1 BUDGET=$2 LD=$3 COPY=$4
NAME=$(basename "$COPY")
case "$NAME" in *-2123) CUT=2026-12-05T09:24:14Z ;; *-2139) CUT=2026-12-05T12:06:34Z ;; *) CUT=2026-12-06T00:30:00Z ;; esac
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl LOGS=$LD GH_REPLAY_CUTOFF=$CUT
SPEND=/tmp/trial/logs/spend.txt RL=$LD/runner.log
mkdir -p "$LD"
if [ -n "$(git ls-remote https://github.com/HaakTuah/agent-core refs/heads/agents-stop 2>/dev/null)" ]; then echo "$NAME SKIPPED stop-switch" >> $RL; exit 0; fi
TOTAL=$(awk '{s+=$NF} END {printf "%.2f", s+0}' "$SPEND" 2>/dev/null || echo 0)
if awk -v t="$TOTAL" 'BEGIN{exit !(t>=350)}'; then echo "$NAME SKIPPED spend $TOTAL" >> $RL; exit 0; fi
if [ "$MARK" = rerun ]; then NT=$(awk '$1!="check"{s+=$NF} END {printf "%.2f", s+0}' "$SPEND"); if awk -v t="$NT" 'BEGIN{exit !(t>300)}'; then echo "$NAME SKIPPED noise total $NT" >> $RL; exit 0; fi; fi
if [ "$MARK" = check ]; then CT=$(awk '$1=="check"{s+=$NF} END {printf "%.2f", s+0}' "$SPEND"); if awk -v t="$CT" -v b="$BUDGET" 'BEGIN{exit !(t+b>60)}'; then echo "$NAME SKIPPED check total $CT" >> $RL; exit 0; fi; fi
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
