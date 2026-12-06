#!/bin/bash
# Fresh A copies of the 14 other wave-1 lines into /tmp/trial/check, as make-copies.sh's copy() does.
set -u
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl LOGS=/tmp/trial/logs
T=/tmp/trial/tools B=/tmp/trial/briefs D=/tmp/trial/check
S=a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 AT=2026-12-06T00:30:00Z
cd "$T" || exit 1
[ "$(git rev-parse HEAD)" = d0c40f827a49f8787faeb3777da5f25305689956 ] || { echo "tools not at d0c40f8"; exit 1; }
for n in 308 457 884 685 1970 522 485 650 1391 1326 1283 1161 1064 1625; do
  if [ "$n" = 1161 ]; then
    node scripts/replay.mjs --line "$n" --part "all of it, with #1176 and #1178 in the same pull request" --at "$S" --notes-before "$AT" --name A --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  else
    node scripts/replay.mjs --line "$n" --at "$S" --notes-before "$AT" --name A --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  fi 2>&1 | head -1
done
