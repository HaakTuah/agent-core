# Usage from a Claude Agent SDK result

A trusted launcher that already iterates the TypeScript SDK's `query()` messages can
collect usage automatically when a native `result` arrives. Use the UUID the launcher
already assigned via `options.sessionId` or selected for `options.resume`. Supply it
independently of the result's `session_id`.

From the project root, use the existing message stream and message handler. For a
fresh query, pass the assigned UUID as `options.sessionId` when creating `messages`.

```js
import { claudeSdkReport, usageLine } from "./core/scripts/usage.mjs";

async function collectUsage(messages, sessionId, handleMessage) {
  let report = null;
  for await (const message of messages) {
    if (message.type === "result") report = claudeSdkReport(sessionId, message);
    await handleMessage(message);
  }
  return report ? usageLine(JSON.stringify(report)) : "";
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
The example renders the line in the launcher. For command-line pickup instead,
pass the report in `AGENT_CORE_USAGE` with only `CLAUDE_CODE_SESSION_ID` as the
session identity. A conflicting Codex identity disables pickup. For large reports
use `session-cost.mjs --usage` on stdin. Never add these counts to another observation.
[Launcher report reference](reference-checks.md#pull-requests-and-outcomes)
