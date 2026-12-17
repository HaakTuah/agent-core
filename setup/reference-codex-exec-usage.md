# Usage from a Codex CLI turn

Attach the collector at spawn to the same local `codex exec --json` child that does the work. Use it when the
launcher already starts a fresh invocation for one turn. The event stream alone cannot distinguish a fresh run
from a resume or fork. Use your launcher's existing private handlers for result output and diagnostics. Keep
stdout in byte mode and attach the normal output handler to `data` events.

In a Node launcher beside the `core/` copy, `brief` and the handlers below come from the existing launcher.
`handleExit` receives its usual exit code and signal, including on failures. `recordUsage` receives only the
scoped token line for the [pull request description](reference-checks.md#pull-requests-and-outcomes).

```js
import { spawn } from "node:child_process";
import { codexExecUsage } from "./core/scripts/codex-exec-usage.mjs";

const child = spawn("codex", ["exec", "--json", "--", brief], {
  stdio: ["ignore", "pipe", "pipe"]
});
const usage = codexExecUsage(child);
child.stdout.on("data", handlePrivateOutput);
child.stderr.on("data", handlePrivateDiagnostics);
child.once("error", handleLaunchError);
child.once("close", handleExit);

const line = await usage;
if (line) recordUsage(line);
```

One thread start, one turn start, one `turn.completed` with usable counters, complete JSONL and a successful
process exit are required. `turn.failed`, a top-level `error` event, an interrupted process or an ambiguous
stream yields an empty result. A completed item of type `error` with severity `warning` can accompany a
successful turn. The CLI can report all zeros when it has no token update, so a zero aggregate yields an empty
result too.

`read` is cached input. `uncached` is input less cache reads when available and includes reported cache writes.
Output includes reasoning, and total is input plus output. Keep requested settings in the assignment record.
Effective settings, price estimates, actual charges, subscription consumption and pull request allocation
remain unknown from this line. Managed Cloud work needs its own source of evidence.
