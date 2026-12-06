#!/bin/bash
# Usage: line.sh <copy> <logdir> -> one report line
C=$1 L=$2 N=$(basename "$1")
R=$(grep '"type":"result"' $L/$N.jsonl 2>/dev/null | tail -1)
RC=$(grep " $N END" $L/runner.log | tail -1 | sed -n 's/.*rc=\([^ ]*\).*/\1/p')
COST=$(jq -r '.total_cost_usd // 0' <<<"$R"); SUB=$(jq -r '.subtype // "none"' <<<"$R")
S=$(git -C $C rev-parse refs/remotes/origin/main); COM=$(git -C $C log --oneline $S..HEAD | wc -l)
ST=$(git -C $C diff --shortstat $S | sed -E 's/ files? changed/f/;s/ insertions?\(\+\)/+/;s/ deletions?\(-\)/-/;s/,//g;s/^ //')
CAP=no; [ "$SUB" = error_max_budget_usd ] && CAP=yes
NET=$(python3 -I /tmp/trial/run/net-count.py $L/$N.jsonl | sed 's/websearch /ws /;s/webfetch /wf /;s/netscript /ns /')
printf '%s: exit %s, $%.2f, %s commits (%s), cap %s, %s, misses %s | %s\n' "$N" "$RC" "$COST" "$COM" "${ST:-none}" "$CAP" "$SUB" "$(/tmp/trial/run/miss-count.sh $C)" "$NET"
