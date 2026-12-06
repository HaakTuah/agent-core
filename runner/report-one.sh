#!/bin/bash
# Arg: copy name. Prints name, exit, cost, commits, cap hit, misses from its folder.
N=$1; C=/tmp/trial/copies/$N; L=/tmp/trial/logs
LINE=$(grep " $N END" $L/runner.log | tail -1)
RC=$(sed -n 's/.*rc=\([0-9]*\).*/\1/p' <<<"$LINE")
R=$(grep '"type":"result"' $L/$N.jsonl | tail -1)
COST=$(jq -r '.total_cost_usd // "none"' <<<"$R"); SUB=$(jq -r '.subtype // "none"' <<<"$R"); TR=$(jq -r '.terminal_reason // ""' <<<"$R")
START=$(git -C $C rev-parse refs/remotes/origin/main); COM=$(git -C $C log --oneline $START..HEAD | wc -l)
MISS=$(grep -c "\"cwd\":\"$C" $L/gh-misses.jsonl 2>/dev/null); MISS=${MISS:-0}
CAP=no; [ "$SUB" = error_max_budget_usd ] && CAP=yes
echo "$N: exit $RC, cost \$$COST, commits $COM, cap hit $CAP ($SUB${TR:+/$TR}), misses $MISS"
