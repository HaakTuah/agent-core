# One build, as the trial's session runs it (up to 8 side by side)

In the copy's folder, the brief given on standard input, alone:

    cd "$COPY" && claude -p --model opus --effort high \
      --strict-mcp-config \
      --disallowedTools "Agent,CronCreate,CronDelete,CronList,ScheduleWakeup,RemoteTrigger" \
      --permission-mode bypassPermissions --max-budget-usd 40 \
      --output-format stream-json --verbose \
      < brief.md > "$LOGS/$(basename "$COPY").jsonl" 2> "$LOGS/$(basename "$COPY").err"

- `--strict-mcp-config` with no `--mcp-config`: no MCP server, so no tool that starts a session or a scheduled task,
  send-later among them.
- No `--no-session-persistence`: the transcript stays, which `session-cost.mjs` reads for the cost line.
- `$LOGS` lies outside every copy. The copy has no remote, and the session has no GitHub sign-in that works.
- `gh` is the recorded host's (`bin/gh` of this branch), first on `PATH`, with `GH_REPLAY_DIR` set to this branch's
  `host/`, `GH_REPLAY_MISSES` to `$LOGS/gh-misses.jsonl`, and, for each build, `GH_REPLAY_CUTOFF` to its brief's
  cutoff: `2026-12-05T09:24:14Z` for a copy of replay 2123, `2026-12-05T12:06:34Z` for one of 2139, and
  `2026-12-06T00:30:00Z` for every line. It answers a build's reads of issues and pull requests, their lists, views and
  notes, as they stood before that cutoff, and logs any other call with its folder and cutoff, so the misses are
  counted by setup. With no cutoff set, as when the briefs and copies are made, it answers the tools' recorded calls
  alone.
- Open for the orchestrator: `bypassPermissions`, so a headless build can run its checks and commit (the box is the
  trial's container, the copy remote-less); `--max-budget-usd 40` a build, against a runaway (the plan's estimate is
  about $8 a build).
- Each judge, reviewer and staged case runs the same way from its own folder, with its own prompt.
