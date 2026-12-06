#!/bin/bash
# Wave-1 launcher, second form: skips copies already started, keeps at most 8 claude -p running, and yields while any queued judge waits.
LD=/tmp/trial/logs/wave1
jwait() { echo $(( $(pgrep -fc 'judge-run.sh') - $(for p in $(pgrep -f 'claude -p --model'); do readlink /proc/$p/cwd; done | grep -c '^/tmp/trial/judges/') )); }
while read p; do
  grep -q " $(basename $p) START" $LD/runner.log && continue
  while [ "$(pgrep -fc 'claude -p --model')" -ge 8 ] || [ "$(jwait)" -gt 0 ]; do sleep 15; done
  /tmp/trial/run/build-w.sh wave1 40 $LD "$p" &
  sleep 5
done < /tmp/trial/run/wave1.txt
while pgrep -f "build-w.sh wave1" >/dev/null; do sleep 30; done
echo "$(date -u +%FT%TZ) wave1 done" >> $LD/runner.log
