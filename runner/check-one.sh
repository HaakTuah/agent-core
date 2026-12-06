#!/bin/bash
# One build, as /tmp/trial/host/kit/build-command.md says. Arg: copy folder.
set -u
COPY=$1
NAME=$(basename "$COPY")
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl LOGS=/tmp/trial/logs/check
SPEND=/tmp/trial/logs/spend.txt
# stop switch and spend guard before starting
if [ -n "$(git ls-remote https://github.com/HaakTuah/agent-core refs/heads/agents-stop 2>/dev/null)" ]; then echo "$NAME SKIPPED stop-switch" >> /tmp/trial/logs/check/runner.log; exit 0; fi
TOTAL=$(awk '{s+=$NF} END {printf "%.2f", s+0}' "$SPEND" 2>/dev/null || echo 0)
if awk -v t="$TOTAL" 'BEGIN{exit !(t>=330)}'; then echo "$NAME SKIPPED spend $TOTAL" >> /tmp/trial/logs/check/runner.log; exit 0; fi
echo "$(date -u +%FT%TZ) $NAME START" >> /tmp/trial/logs/check/runner.log
cd "$COPY" && claude -p --model opus --effort high \
  --strict-mcp-config \
  --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" \
  --permission-mode bypassPermissions --max-budget-usd 4 \
  --output-format stream-json --verbose \
  < brief.md > "$LOGS/$NAME.jsonl" 2> "$LOGS/$NAME.err"
RC=$?
COST=$(grep '"type":"result"' "$LOGS/$NAME.jsonl" | tail -1 | jq -r '.total_cost_usd // 0' 2>/dev/null); COST=${COST:-0}
SUB=$(grep '"type":"result"' "$LOGS/$NAME.jsonl" | tail -1 | jq -r '.subtype // "none"' 2>/dev/null)
( flock 9; echo "check $NAME $COST" >> "$SPEND" ) 9>/tmp/trial/logs/spend.lock
echo "$(date -u +%FT%TZ) $NAME END rc=$RC cost=$COST subtype=$SUB" >> /tmp/trial/logs/check/runner.log
