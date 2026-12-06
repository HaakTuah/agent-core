#!/bin/bash
# Makes phase B's copies, the noise (A2) and wave 1 (A to D), from a worktree of the core at the tools' commit d0c40f8,
# on a full clone (git fetch --unshallow; the replays' merges must be in it). Run in the trial's session, never here.
# Usage: make-copies.sh <tools worktree> <briefs folder> <copies folder, under the system's temporary folder>
set -u
T=$1
B=$2
D=$3
S=a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6
AT=2026-12-06T00:30:00Z
cd "$T" || exit 1
[ "$(git rev-parse HEAD)" = d0c40f827a49f8787faeb3777da5f25305689956 ] || { echo "the tools' worktree is not at d0c40f8"; exit 1; }
(cd "$B" && sha256sum -c --quiet briefs.sha256) || { echo "a brief differs from the one written once"; exit 1; }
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
copy() {
  local n=$1 setup=$2 p
  p=$(part "$n")
  if [ "${n#r}" != "$n" ]; then
    node scripts/replay.mjs --setup "${n#r}" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/replay-${n#r}.md"
  elif [ -n "$p" ]; then
    node scripts/replay.mjs --line "$n" --part "$p" --at "$S" --notes-before "$AT" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  else
    node scripts/replay.mjs --line "$n" --at "$S" --notes-before "$AT" --name "$setup" --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md"
  fi 2>&1 | head -1
}
# Line 18, #1161 with #1176 and #1178 (one pull request), is briefed from #1161 with a part naming the other two.
NOISE="2043 1758 812 593 r2123 r2139 636 484"
WAVE1="2043 1758 812 593 308 457 884 685 1970 522 r2123 r2139 636 484 485 650 1391 1326 1283 1161 1064 1625"
for n in $NOISE; do copy "$n" A2; done
for s in A B C D; do for n in $WAVE1; do copy "$n" "$s"; done; done
