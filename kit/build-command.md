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
  `host/` and `GH_REPLAY_MISSES` to `$LOGS/gh-misses.jsonl`: it answers the tools' recorded calls and the reads of each
  issue and pull request a brief names (their text and the owner's notes before the brief's cutoff), and logs any other
  call with the folder it came from, so the misses are counted by setup.
- Open for the orchestrator: `bypassPermissions`, so a headless build can run its checks and commit (the box is the
  trial's container, the copy remote-less); `--max-budget-usd 40` a build, against a runaway (the plan's estimate is
  about $8 a build).
- Each judge, reviewer and staged case runs the same way from its own folder, with its own prompt.
