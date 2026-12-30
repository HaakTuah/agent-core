// runFrom keeps the child's exit, error, signal and separate streams. The holder and manifest tests
// use the same check on their own child results (#3443, #3459).
//
//   node tests/scratch-core-test.mjs
import assert from "node:assert/strict";
import { constants } from "node:os";
import path from "node:path";
import { started } from "../scripts/started.mjs";

// A collection error or signal invalidates even a matching exit and output.
export function processFailure(result, expected, formatOutput, validOutput = () => true) {
  if (result.error) {
    const { code } = result.error;
    return `process error ${typeof code === "string" && Object.hasOwn(constants.errno, code) ? code : "unknown"}`;
  }
  if (result.signal) return "terminated by signal";
  if (result.status === expected && validOutput(result)) return "";
  return `exit ${result.status}\n${formatOutput(result)}`;
}

if (started(import.meta.url)) {
  const { scratchRepositories } = await import("../scripts/scratch-core.mjs");
  const { tmp, runFrom } = scratchRepositories("scratch-core-test-");
  const unexpected = () => assert.fail("unexpected output check or diagnostic");
  const show = r => `${r.stdout}/${r.stderr}`;
  for (const status of [0, 1]) {
    const result = runFrom(tmp, undefined, ["-e", `process.stdout.write("out"); process.stderr.write("err"); process.exitCode = ${status}`]);
    assert.deepEqual([result.status, result.signal, result.error, result.stdout, result.stderr], [status, null, undefined, "out", "err"]);
    assert.equal(processFailure(result, status, unexpected, r => r === result), "");
    assert.equal(processFailure(result, status, show, () => false), `exit ${status}\nout/err`);
    assert.equal(processFailure(result, 1 - status, show, unexpected), `exit ${status}\nout/err`);
    const stopped = { ...result, signal: "SIGTERM" };
    assert.equal(processFailure(stopped, status, unexpected, unexpected), "terminated by signal");
    const denied = { ...stopped, error: { code: "EPERM" } };
    assert.equal(processFailure(denied, status, unexpected, unexpected), "process error EPERM");
  }
  const missing = runFrom(path.join(tmp, "absent"), undefined, ["-e", ""]);
  assert.equal(missing.status, null);
  assert.equal(missing.error?.code, "ENOENT");
  assert.equal(processFailure(missing, 0, unexpected, unexpected), "process error ENOENT");
  for (const code of [undefined, "toString", ["EPERM"], "bad\ncode"]) {
    const result = { error: { code, message: "private" }, stdout: null, stderr: null };
    assert.equal(processFailure(result, 0, unexpected, unexpected), "process error unknown");
  }
  console.log("ok   runFrom preserves process errors, exit status and separate streams");
}
