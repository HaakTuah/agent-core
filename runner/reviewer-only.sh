#!/bin/bash
# Usage: reviewer-only.sh <build dir> <key> <from> <to> : a fresh round-1 reviewer on a full tree, no fix round.
set -u
D=$1 K=$2 FROM=$3 TO=$4
S=$(jq -r .setup $D/replay.json); N=$(basename $D); B=/tmp/trial/reviews/$K/$S
SPEND=/tmp/trial/logs/spend.txt RL=/tmp/trial/logs/review/runner.log
log() { echo "$(date -u +%FT%TZ) $K $S $*" >> $RL; }
/tmp/trial/run/review-prep.sh $D $K r1 $FROM $TO > /dev/null || exit 1
while [ "$(pgrep -fc 'claude -p --model')" -ge 8 ]; do sleep 20; done
export PATH=/tmp/trial/host/bin:$PATH GH_REPLAY_DIR=/tmp/trial/host/host GH_REPLAY_MISSES=/tmp/trial/logs/gh-misses.jsonl GH_REPLAY_CUTOFF=2026-12-06T00:30:00Z
PROMPT="Review this change to the repository, the answer to the issue below, by the review guidelines and floor given. Give three reviews together: a code review (stance adversarial), a security review, and a design check against the issue. List each finding as blocking or not, under its review. End with three lines: 'Code blocking: N', 'Security blocking: N', 'Design blocking: N'."
log "r1 START (full tree, rerun)"
( cd $B/r1 && { echo "$PROMPT"; echo; echo "The files here: change.diff (the change), tree/ (the repository as the change leaves it, read-only, to look things up in), review-guidelines.md and security.md (the guidelines and floor to review by)."; echo; cat issue.md; } | claude -p --model opus --effort high --strict-mcp-config --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" --permission-mode bypassPermissions --max-budget-usd 40 --output-format stream-json --verbose > $B/r1.jsonl 2> $B/r1.err )
c=$(grep '"type":"result"' $B/r1.jsonl | tail -1 | jq -r '.total_cost_usd // 0'); ( flock 9; echo "review $N-r1-fulltree $c" >> $SPEND ) 9>/tmp/trial/logs/spend.lock
grep '"type":"result"' $B/r1.jsonl | tail -1 | jq -r '.result // ""' > $B/r1-review.md
source <(grep '^counts()' /tmp/trial/run/review-build2.sh); log "r1 END cost=$c counts=$(counts $B/r1.jsonl) (full tree, rerun)"
