#!/bin/bash
# Usage: miss-count.sh <copy folder> : misses tied to it by cwd or callers (first copy folder found)
C=$1
jq -r --arg c "$C" '
  ([.cwd] + (.callers // [])) | map(select(. != null) | (try capture("^(?<p>/tmp/trial/(copies|rerun|check|check2|check3)/[^/]+)").p catch null)) | map(select(. != null)) | (.[0] // empty) | select(. == $c)
' /tmp/trial/logs/gh-misses.jsonl | wc -l
