#!/bin/bash
# Usage: judge-run.sh <key> : one fresh judge in /tmp/trial/judges/<key>, as a build runs, $40 cap, spend "judge".
set -u
K=$1 J=/tmp/trial/judges/$1 P=/tmp/trial/judge-prompts/$1.md LD=/tmp/trial/logs/judge RL=/tmp/trial/logs/judge/runner.log SPEND=/tmp/trial/logs/spend.txt
mkdir -p $LD
if [ -n "$(git ls-remote https://github.com/HaakTuah/agent-core refs/heads/agents-stop 2>/dev/null)" ]; then echo "$K SKIPPED stop-switch" >> $RL; exit 0; fi
ALL=$(awk '{a+=$NF} END{printf "%.2f",a}' $SPEND)
awk -v t="$ALL" 'BEGIN{exit !(t+320>1700)}' && { echo "$K SKIPPED total $ALL near 1700" >> $RL; exit 0; }
while [ "$(pgrep -fc 'claude -p --model')" -ge 8 ]; do sleep 20; done
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl GH_REPLAY_CUTOFF=2026-12-06T00:30:00Z
echo "$(date -u +%FT%TZ) $K START" >> $RL
cd $J && claude -p --model opus --effort high \
  --strict-mcp-config \
  --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" \
  --permission-mode bypassPermissions --max-budget-usd 40 \
  --output-format stream-json --verbose \
  < $P > $LD/$K.jsonl 2> $LD/$K.err
RC=$?
R=$(grep '"type":"result"' $LD/$K.jsonl | tail -1); COST=$(jq -r '.total_cost_usd // 0' <<<"$R"); SUB=$(jq -r '.subtype // "none"' <<<"$R")
( flock 9; echo "judge $K $COST" >> $SPEND ) 9>/tmp/trial/logs/spend.lock
id=$(ls /tmp/trial/jread/$K/blind); [ -f $J/verdict.md ] && cp $J/verdict.md /tmp/trial/jread/$K/blind/$id/verdict.md
echo "$(date -u +%FT%TZ) $K END rc=$RC cost=$COST subtype=$SUB verdict=$([ -f $J/verdict.md ] && echo yes || echo no)" >> $RL
