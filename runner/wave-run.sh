#!/bin/bash
# Launch each copy in wave1.txt with build-w.sh wave1 40, keeping at most 8 claude -p running (noise builds count too).
LD=/tmp/trial/logs/wave1; mkdir -p $LD
while read p; do
  while [ "$(pgrep -fc 'claude -p --model')" -ge 8 ]; do sleep 15; done
  /tmp/trial/run/build-w.sh wave1 40 $LD "$p" &
  sleep 5
done < /tmp/trial/run/wave1.txt
wait
echo "$(date -u +%FT%TZ) wave1 done" >> $LD/runner.log
