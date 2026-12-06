#!/bin/bash
# The three long builds: say when one passes $30, when one ends, and the 10:30 state; ends when all three have ended.
F=/tmp/trial/run/watch-three.said
touch "$F"
W=/tmp/trial/logs/wave1
while true; do
  alive=0
  for n in A-line-485 C-line-650 D-line-650; do
    c=$(grep '"type":"result"' "$W/$n.jsonl" | tail -1 | jq -r '.total_cost_usd // 0')
    if grep -q " $n END" "$W/runner.log"; then
      if ! grep -qx "end $n" "$F"; then echo "$n ended: \$$c"; echo "end $n" >> "$F"; fi
    else
      alive=1
      if awk -v c="$c" 'BEGIN{exit !(c>30)}' && ! grep -qx "over $n" "$F"; then echo "$n passed \$30: \$$c"; echo "over $n" >> "$F"; fi
    fi
  done
  if [ "$(date -u +%H%M)" -ge 1030 ] && ! grep -qx t1030 "$F"; then
    echo t1030 >> "$F"
    for n in A-line-485 C-line-650 D-line-650; do
      if grep -q " $n END" "$W/runner.log"; then echo "10:30 $n ended"; else echo "10:30 $n RUNNING \$$(grep '"type":"result"' "$W/$n.jsonl" | tail -1 | jq -r .total_cost_usd)"; fi
    done
  fi
  if [ "$alive" = 0 ]; then break; fi
  sleep 60
done
