#!/bin/bash
# Usage: buildlog.sh <build dir> : that build's log
D=$1 N=$(basename $1)
case "$D" in /tmp/trial/rerun/*) echo /tmp/trial/logs/rerun/$N.jsonl; exit;; esac
for f in /tmp/trial/logs/wave1/$N.jsonl /tmp/trial/logs/noise2/$N.jsonl /tmp/trial/logs/$N.jsonl; do [ -f $f ] && { echo $f; exit; }; done
