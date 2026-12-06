#!/bin/bash
# The swap candidates for the stale lines (#692, point 13, phase B): writes their briefs with the tools at d0c40f8, their
# notes up to the start 2026-12-06T00:30:00Z, checks them byte for byte against swaps.sha256, and makes a copy of each
# in each setup named. Run in the trial's session, with the recorded host first on PATH and no cutoff set.
# Usage: bash swaps.sh <tools worktree> <briefs folder> <copies folder> <setups, e.g. "A" or "A A2 B C D"> <issue>...
set -u
T=$1 B=$2 D=$3 SETUPS=$4
shift 4
S=a2aa49d371b29bd1b3fb4e6cfff9040bffbf29d6
AT=2026-12-06T00:30:00Z
SUMS=$(cd "$(dirname "$0")" && pwd)/swaps.sha256
cd "$T" || exit 1
[ "$(git rev-parse HEAD)" = d0c40f827a49f8787faeb3777da5f25305689956 ] || { echo "the tools are not at d0c40f8"; exit 1; }
mkdir -p "$B"
for n in "$@"; do
  node scripts/replay.mjs --line "$n" --notes-before "$AT" --write-brief "$B/line-$n.md" 2>&1 | tail -1 | cut -c1-60
  grep -q " line-$n.md\$" "$SUMS" || { echo "no sum for line-$n.md"; exit 1; }
  grep " line-$n.md\$" "$SUMS" | (cd "$B" && sha256sum -c --quiet) || { echo "line-$n.md differs from its sum"; exit 1; }
done
echo "briefs: $# match their sums"
for s in $SETUPS; do for n in "$@"; do
  node scripts/replay.mjs --line "$n" --at "$S" --notes-before "$AT" --name "$s" --tool claude --model opus --effort high --dir "$D" --brief "$B/line-$n.md" 2>&1 | head -1 | cut -c1-60
done; done
