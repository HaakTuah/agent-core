#!/bin/bash
# Usage: make-rerun.sh <setup name A|A2> <n or rN> ... : fresh copies into /tmp/trial/rerun as copy() does
set -u
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl
T=/tmp/trial/tools B=/tmp/trial/briefs D=/tmp/trial/rerun
S=a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6 AT=2026-12-06T00:30:00Z
cd "$T" || exit 1
[ "$(git rev-parse HEAD)" = d0c40f827a49f8787faeb3777da5f25305689956 ] || { echo "tools not at d0c40f8"; exit 1; }
part() {
  case $1 in
    2043) echo "its note's row \"Stop paying for finished reviews\"" ;;
    1758) echo "its first step: oxfmt's changes alone" ;;
    593) echo "points 6, 7 widened, 10 and 11" ;;
    484) echo "points 8 to 10" ;;
    1161) echo "all of it, with #1176 and #1178 in the same pull request" ;;
    *) echo "" ;;
  esac
}
setup=$1; shift
for n in "$@"; do
  p=$(part "$n")
  if [ "${n#r}" != "$n" ]; then
    node scripts/replay.mjs --setup "${n#r}" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/replay-${n#r}.md"
  elif [ -n "$p" ]; then
    node scripts/replay.mjs --line "$n" --part "$p" --at "$S" --notes-before "$AT" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  else
    node scripts/replay.mjs --line "$n" --at "$S" --notes-before "$AT" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  fi 2>&1 | head -1
done
