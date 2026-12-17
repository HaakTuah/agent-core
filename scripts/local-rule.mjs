// Print the local check's rules before its exit handler returns (#1911). A worker's streams
// depend on the main loop, so write directly to the same error descriptor.
import fs from "node:fs";
import { workerData } from "node:worker_threads";

// Give a slow pipe time to drain within the caller's deadline. A project can supply large
// slot values. Even the broadest current lookup in the core takes less than 100 KiB.
function write(text, signal) {
  const bytes = Buffer.from(Buffer.byteLength(text) > 256 * 1024
    ? "The rules exceed 256 KiB. Read them with rule.mjs --check and the check's path.\n" : text + "\n");
  for (let at = 0; at < bytes.length;) {
    try { at += fs.writeSync(2, bytes, at); }
    catch (error) {
      if (error.code !== "EAGAIN") throw error;
      Atomics.wait(signal, 0, 0, 10);
    }
  }
}

if (workerData?.script && workerData.signal) {
  const { signal, script, report } = workerData;
  try {
    const { ruleOf } = await import("./printer.mjs");
    const text = await ruleOf(script, [], process.cwd(), report);
    if (text) write(text, signal);
  } catch { /* An incomplete copy or a closed stream cannot change the check's result. */ }
  finally {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  }
}
