#!/bin/bash
# Usage: review-prep.sh <build dir> <key> <round: r1|r2> [<from> <to>]
# Makes /tmp/trial/reviews/<key>/<setup>/<round>/: change.diff (r1: start..tip, the judge's range; r2: from..to, the fix
# round's lines), tree/ (read-only, the tree at the diff's end), issue.md, review-guidelines.md and security.md (setup A's).
set -eu
D=$1 K=$2 RD=$3
S=$(jq -r .setup $D/replay.json); START=$(jq -r .start $D/replay.json); BR=$(git -C $D branch --show-current)
TIP=$(git -C $D rev-parse refs/heads/$BR)
if [ "$RD" = r1 ] && [ -z "${5:-}" ]; then FROM=$START TO=$TIP; else FROM=$4 TO=$5; fi
O=/tmp/trial/reviews/$K/$S/$RD; [ -e $O ] && { echo "exists: $O"; exit 1; }; mkdir -p $O/tree
git -C $D diff --no-color --no-renames $FROM $TO -- . ':(exclude,top)brief.md' ':(exclude,top)replay.json' ':(exclude,top)reviews' > $O/change.diff
IDX=$(mktemp); GIT_INDEX_FILE=$IDX git -C $D read-tree $TO && GIT_INDEX_FILE=$IDX git -C $D checkout-index -a --prefix=$O/tree/; rm -f $IDX $O/tree/brief.md $O/tree/replay.json; chmod -R a-w $O/tree
if [ "${K#r}" != "$K" ]; then BRF=/tmp/trial/briefs/replay-${K#r}.md; else BRF=$(ls /tmp/trial/briefs/line-$K.md /tmp/trial/briefs-swaps/line-$K.md 2>/dev/null | head -1); fi
{ sed -n '/^## Issue #/,/^## Notes on it/p' "$BRF" | sed '$d'
  part=$(grep -m1 '^Build its \|^Build all of it\|^Build points\|^Build its note' "$BRF" || true)
  [ -n "$part" ] && printf '\n(The change answers this part of the issue alone, as its builder was told: "%s")\n' "$part"; true; } > $O/issue.md
A0=/tmp/trial/copies/A-line-308
git -C $A0 show refs/remotes/origin/main:roles/shared/review-guidelines.md > $O/review-guidelines.md
git -C $A0 show refs/remotes/origin/main:floor/security.md > $O/security.md
echo "$FROM $TO" > /tmp/trial/reviews/$K/$S/$RD.range
echo "$K $S $RD: $(wc -l < $O/change.diff) diff lines, range ${FROM:0:8}..${TO:0:8}"
