#!/bin/bash
# One stream: wave-1 build reports, judge verdicts decoded, review events.
tail -n 0 -F /tmp/trial/logs/wave1/runner.log /tmp/trial/logs/judge/runner.log /tmp/trial/logs/review/runner.log 2>/dev/null |
grep --line-buffered -E ' END |SKIPPED|wave1 done|no change|unread' | while read -r l; do
  case "$l" in
    *" END rc="*cutoff*|*" END rc="*) n=$(awk '{print $2}' <<<"$l")
      if [ -d /tmp/trial/copies/$n ] && grep -q " $n END" /tmp/trial/logs/wave1/runner.log; then /tmp/trial/run/line.sh /tmp/trial/copies/$n /tmp/trial/logs/wave1 | tee -a /tmp/trial/logs/wave1/report.txt | sed 's/^/wave1 /'
      elif [ -d /tmp/trial/judges/$n ]; then echo "judge $l"; /tmp/trial/run/verdict.sh $n; else echo "$l"; fi ;;
    *) echo "review $l" ;;
  esac
done
