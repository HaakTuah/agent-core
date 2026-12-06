#!/bin/bash
# Usage: report-gen.sh <copy folder> <log dir>
C=$1 L=$2 N=$(basename "$1")
LINE=$(grep " $N END" $L/runner.log | tail -1); RC=$(sed -n 's/.*rc=\([0-9]*\).*/\1/p' <<<"$LINE")
R=$(grep '"type":"result"' $L/$N.jsonl | tail -1)
COST=$(jq -r '.total_cost_usd // "none"' <<<"$R"); SUB=$(jq -r '.subtype // "none"' <<<"$R")
START=$(git -C $C rev-parse refs/remotes/origin/main); COM=$(git -C $C log --oneline $START..HEAD | wc -l)
STAT=$(git -C $C diff --stat $START | tail -1)
CAP=no; [ "$SUB" = error_max_budget_usd ] && CAP=yes
GH=$(python3 -I /tmp/trial/run/gh-count.py $L/$N.jsonl)
printf '%s: exit %s, cost $%.2f, commits %s (%s), cap hit %s (%s), misses %s, bash-gh cmds/answered/missed %s\n' "$N" "$RC" "$COST" "$COM" "${STAT# }" "$CAP" "$SUB" "$(/tmp/trial/run/miss-count.sh $C)" "$GH"
echo "LAST: $(jq -r '.result // ""' <<<"$R" | tail -c 900)"
