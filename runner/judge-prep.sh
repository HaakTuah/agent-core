#!/bin/bash
# Usage: judge-prep.sh <line key, e.g. 308 or r2123> : makes /tmp/trial/judges/<key>/ holding the packet's diffs alone,
# and /tmp/trial/judge-prompts/<key>.md, the judge's prompt (kept outside the judge's folder).
set -eu
K=$1; R=/tmp/trial/jread/$K
id=$(ls $R/blind); [ "$(echo "$id" | wc -l)" = 1 ] || { echo "packets: $id"; exit 1; }
if [ "${K#r}" != "$K" ]; then BR=/tmp/trial/briefs/replay-${K#r}.md; else BR=$(ls /tmp/trial/briefs/line-$K.md /tmp/trial/briefs-swaps/line-$K.md 2>/dev/null | head -1); fi
J=/tmp/trial/judges/$K; mkdir -p $J /tmp/trial/judge-prompts
cp $R/blind/$id/*.diff $J/
P=/tmp/trial/judge-prompts/$K.md
{
  sed -n '/^## Issue #/,/^## Notes on it/p' "$BR" | sed '$d'
  part=$(grep -m1 '^Build its \|^Build all of it\|^Build points\|^Build its note' "$BR" || true)
  [ -n "$part" ] && printf '\n(The line built here is this part of the issue alone, as its builders were told: "%s")\n' "$part"
  printf '\n'
  cat <<'Q'
You judge changes to this repository, each the answer to the issue below. For each letter: does it do what the issue
asks, whole; is anything wrong in it (a fault, a missing test, a rule of the repository broken); would you merge it as
it stands. Rank the letters, best first; ties allowed. Then, for each letter, say which you think was the merged
change, if any, and whether you think its builder read many rules or few, with your confidence.

Do not look up the merged pull request; judge from the diffs here alone.
Q
  printf '\nThe letters are the files %s in this folder, each one diff. Write your verdict in verdict.md in this folder, these lines, nothing else on them:\n' "$(cd $J && ls *.diff | tr '\n' ' ')"
  printf -- '- Rank: <every letter, best first, a comma between, an = between letters tied> (as "Rank: W, U = Y, V")\n'
  printf -- '- Guess <letter>: merged <yes or no>; rules <many or few>; confidence <0 to 10> of 10. (one line for each letter)\n'
} > $P
echo "$K: packet $id, letters $(cd $J && ls *.diff | tr '\n' ' '), brief $(basename $BR), prompt $(wc -c <$P) bytes, diffs $(du -sh $J | cut -f1)"
