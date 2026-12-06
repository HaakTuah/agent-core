#!/bin/bash
# Writes the trial's 22 briefs (#692, point 13, phase B) with the tools at d0c40f8, their notes up to the start
# 2026-12-06T00:30:00Z, then checks them byte for byte against the sums written at the start.
# Usage: bash write-briefs.sh <tools worktree> <briefs folder> <the sums file>
set -u
T=$1 B=$2 SUMS=$3
AT=2026-12-06T00:30:00Z
[ "$(git -C "$T" rev-parse HEAD)" = d0c40f827a49f8787faeb3777da5f25305689956 ] || { echo "the tools are not at d0c40f8"; exit 1; }
mkdir -p "$B"
cd "$T" || exit 1
line() { local n=$1; shift; node scripts/replay.mjs --line "$n" "$@" --notes-before "$AT" --write-brief "$B/line-$n.md" 2>&1 | tail -1 | cut -c1-60; }
line 2043 --part "its note's row \"Stop paying for finished reviews\""
line 1758 --part "its first step: oxfmt's changes alone"
for n in 812 308 457 884 685 1970 522 636; do line $n; done
line 593 --part "points 6, 7 widened, 10 and 11"
line 484 --part "points 8 to 10"
for n in 485 650 1391 1326 1283; do line $n; done
line 1161 --part "all of it, with #1176 and #1178 in the same pull request"
for n in 1064 1625; do line $n; done
for pr in 2123 2139; do node scripts/replay.mjs --setup "$pr" --write-brief "$B/replay-$pr.md" 2>&1 | tail -1 | cut -c1-60; done
cp "$SUMS" "$B/briefs.sha256" && (cd "$B" && sha256sum -c --quiet briefs.sha256 && echo "briefs: all 22 match the sums")
