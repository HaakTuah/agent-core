# Usage from a Claude Agent SDK result

A trusted launcher that already iterates the TypeScript SDK's `query()` messages can
collect usage automatically when a native `result` arrives. Use the UUID the launcher
already assigned via `options.sessionId` or selected for `options.resume`. Supply it
independently of the result's `session_id`.

From the project root, use the existing message stream and message handler. For a
fresh query, pass the assigned UUID as `options.sessionId` when creating `messages`.

```js
import { execFileSync } from "node:child_process";
import { claudeSdkReport } from "./core/scripts/usage.mjs";

async function collectUsage(messages, sessionId, handleMessage) {
  let report = null;
  for await (const message of messages) {
    if (message.type === "result") report = claudeSdkReport(sessionId, message);
    await handleMessage(message);
  }
  if (!report) return "";
  return execFileSync(process.execPath, ["core/scripts/session-cost.mjs"], {
    env: { CLAUDE_CODE_SESSION_ID: sessionId, AGENT_CORE_USAGE: JSON.stringify(report) },
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}
```

The adapter projects the result identity and `modelUsage` counters into a private
report. `modelUsage` includes the main loop, subagents and internal calls the SDK
reports. Keep model names and any reported thinking counters local. The public line
includes only the source, scope and normalized token counts. Input adds uncached
input, cache reads and cache creation. Output already includes thinking. Aggregate
reasoning stays unknown because the SDK can report only a partial thinking count
after resuming a session. Effort stays unknown.

Consume all results the launcher ordinarily receives. Replace the previous snapshot
on each result, including clearing it if the latest result lacks usable counts.
Totals can include earlier turns and, depending on the Claude Code version, earlier
queries in a resumed or forked session. A reset changes the session ID. To report
after one, bind a fresh observation to the new intended identity. Background work can
produce a later result and some calls are outside the reported pipeline. A failed
result can contain valid usage or missing or zeroed counters. A snapshot gives
neither completion evidence nor a total for the worker, a bill or a PR share.
[Track cost and usage](https://code.claude.com/docs/en/agent-sdk/cost-tracking) ·
[TypeScript SDK reference](https://code.claude.com/docs/en/agent-sdk/typescript#sdkresultmessage)

The adapter uses the delivered fields independently of plan and backend. If the
launcher has no matching result, leave the observation absent.
Ordinary pickup needs `CLAUDE_CODE_SESSION_ID` alone. A conflicting Codex identity
disables pickup. Where the projected report exceeds the platform's environment
limit, pass the same report to `session-cost.mjs --usage` on stdin. Never add it
to Codex, ccusage or another result's counts.
[Launcher report reference](reference-checks.md#pull-requests-and-outcomes)
