// #2541. An empty namespace after exit cannot rule out forced termination.
import assert from "node:assert/strict";
import fs from "node:fs";
import { mock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate } from "./worker-batch.mjs";
import { frame, projectState } from "./worker-receipt.mjs";

// Simulate short reads on either side of the byte count. The final byte
// after the frame belongs to the EOF check, never to the challenge.
function parse(size, text) {
  const data = Buffer.alloc(4 + Buffer.byteLength(text));
  data.writeUInt32BE(size);
  data.write(text, 4);
  let offset = 0;
  mock.method(fs, "readSync", (fd, buffer, at) => {
    assert.equal(fd, 0);
    if (offset === data.length) return 0;
    buffer[at] = data[offset++];
    return 1;
  });
  try { return frame(MIB); }
  finally { mock.restoreAll(); }
}
assert.equal(parse(2, "çx"), "ç");
assert.throws(() => parse(3, "ç"));
assert.throws(() => parse(MIB + 1, ""));
console.log("ok   isolated frame byte boundary, truncation and oversized length");

// Invoked with the same tiny disposable project as the transport contract
// on Linux. The child remains unmodified. Change only the controller's view.
export async function checkTree(f) {
  const revision = "a".repeat(40);
  const alone = { before: "alone", beforeExit: "alone", afterExit: "empty" };
  for (const [sample, extra, expected] of [
    [0, null, alone],
    [1, "2", { ...alone, before: "others", beforeExit: "unknown" }],
    [2, null, { ...alone, before: "unknown", beforeExit: "unknown" }],
    [3, "2", { ...alone, beforeExit: "others" }],
    [3, null, { ...alone, beforeExit: "unknown" }],
    [4, "2", { ...alone, afterExit: "remaining" }],
    [4, null, { ...alone, afterExit: "unknown" }],
  ]) {
    const control = new AbortController();
    let reads = 0, observed = false, cleaned = false;
    const read = fs.readdirSync;
    mock.method(fs, "readdirSync", (file, ...args) => {
      assert.notEqual(file, "/proc");
      const entries = read(file, ...args);
      if (/^\/proc\/self\/fd\/\d+$/u.test(file) && ++reads === sample) {
        if (!extra) throw new Error("private failure");
        return [...entries, extra];
      }
      return entries;
    });
    try {
      const report = await simulate({
        isolate: true, revision: () => revision, signal: control.signal,
        open(name) {
          return {
            ...f, name, revision, projectProof: projectState(f.project, name),
            brief: brief(caseOf(name), f.dir), commit: "b".repeat(40), base: "c".repeat(40), corePackages: true,
            kitHooks: { declarationPairs: 5, handlers: "present" }, verify() {},
            observe() { observed = true; return { matched: false }; },
            cleanup() { cleaned = true; control.abort(); return true; },
          };
        },
      });
      const [row, ...later] = report.rows;
      assert.deepEqual(row.childProcesses, expected);
      assert.equal(row.simulatedProcesses, undefined);
      assert.equal(row.submitted, !sample ? true : sample < 3 ? false : null);
      assert.equal(row.childIsolation, sample ? "unconfirmed" : "verified");
      assert.equal(observed, !sample);
      assert.equal(cleaned, sample !== 4);
      if (sample === 4) assert.equal(report.gap, "termination");
      assert.ok(later.every(r => r.stage === "withheld"));
      assert.doesNotMatch(JSON.stringify(report), /private failure|\/proc|pid:\[|net:\[/u);
    } finally { mock.restoreAll(); }
  }
  console.log("ok   private process observations gate delivery, effects and cleanup across PID 1 exit");
}
