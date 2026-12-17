// #2541. The same fresh child must see the intended checkout and exact brief and exit cleanly.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MIB } from "../scripts/own-read.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate } from "./worker-batch.mjs";
import { hash, projectState, receipt } from "./worker-receipt.mjs";
import { transport } from "./worker-transport.mjs";

const attempt = randomUUID(), project = hash("intended project");
const hello = { version: 1, pid: 1234, worker: randomUUID(), project };
const text = "private test data\r\n<path>/ç";
const delivered = hash(text), response = { delivered, turn: receipt(hello, attempt, delivered) };
const line = data => JSON.stringify(data) + "\n";

// Hold the pipes open or split them anywhere without measuring wall time.
function streams() {
  const controller = new AbortController(), timers = [], sent = [];
  const stdin = Object.assign(new EventEmitter(), {
    writable: true,
    end(data) { sent.push(data); this.writableFinished = true; },
    destroy() {},
  });
  const stdout = new EventEmitter(), stderr = new EventEmitter();
  const child = Object.assign(new EventEmitter(), {
    pid: hello.pid, exitCode: null, signalCode: null, stdin, stdout, stderr, kill(reason) { assert.equal(reason, "SIGKILL"); child.killed = true; },
  });
  function push(data) { stdout.emit("data", Buffer.from(data)); }
  function close(code = 0, signal = null) {
    stdout.emit("end");
    stderr.readableEnded = true;
    child.emit("close", code, signal);
  }
  return { push, sent, close, child, timers, controller };
}

function pipes() {
  const p = streams();
  const { child, timers, controller } = p;
  function launch(file, args, options) {
    assert.equal(file, process.execPath);
    assert.equal(args.length, 1);
    assert.ok(path.isAbsolute(args[0]) && path.basename(args[0]) === "worker-receipt.mjs");
    assert.equal(options.cwd, "intended");
    assert.deepEqual(options.env, { SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined });
    assert.ok(!options.shell);
    return child;
  }
  const worker = transport({ project: "intended", attempt }, project, controller.signal, launch,
    callback => { timers.push(callback); });
  return { ...p, worker };
}

for (const data of ["", "{}", "null\n", "42\n", line("<tag>"), line("../private"), "x".repeat(MIB + 1),
  line(hello).trim(), line({ ...hello, version: 2 }), line({ ...hello, worker: [] }), line({ ...hello, pid: 9999 }),
  line({ ...hello, project: hash("wrong") }), line({ ...hello, tool: "request" }),
  `{"pid":${hello.pid},` + line(hello).slice(1), line(hello) + line(hello), line(hello) + line(response)]) {
  const { worker, push, sent, close, child } = pipes();
  push(data);
  if (data.endsWith("\n")) assert.ok(child.killed);
  close();
  await assert.rejects(worker.inspect);
  assert.deepEqual(sent, []);
  assert.ok(await worker.dispose());
}

async function ready() {
  const p = pipes();
  p.push(line(hello).slice(0, 7));
  p.push(line(hello).slice(7));
  assert.equal(await p.worker.inspect(), hello.worker);
  return p;
}
for (const when of ["closed", "exited", "unwritable", "ended"]) {
  const { worker, child, close, sent } = await ready();
  if (when === "closed") close();
  if (when === "exited") child.exitCode = 1;
  if (when === "unwritable") child.stdin.writable = false;
  if (when === "ended") child.stdout.emit("end");
  const result = worker.run(text);
  if (when !== "closed") close();
  await assert.rejects(result);
  assert.deepEqual(sent, []);
  assert.equal(worker.submitted, false);
  assert.ok(await worker.dispose());
}
for (const [data, code = 0, signal = null] of [
  [""], [line(response).trim()], [line(response) + "x"], [line(response) + line(response)],
  [line({ ...response, delivered: hash("another") })], [line({ ...response, intervention: true })],
  [line({ ...response, turn: receipt(hello, randomUUID(), delivered) })],
  [line({ ...response, turn: receipt({ ...hello, worker: randomUUID() }, attempt, delivered) })],
  [line(response), 1], [line(response), null, "SIGTERM"],
]) {
  const { worker, sent, push, close } = await ready();
  const result = worker.run(text);
  assert.deepEqual(sent, [attempt + text]);
  push(data);
  close(code, signal);
  await assert.rejects(result);
  assert.equal(worker.submitted, null);
  assert.ok(await worker.dispose());
}
{
  const { worker, push, close, sent } = await ready();
  await assert.rejects(worker.run("x".repeat(MIB - 35)));
  assert.deepEqual(sent, []);
  const result = worker.run(text);
  push(line(response));
  close();
  assert.deepEqual(await result, response);
  assert.equal(worker.submitted, true);
  await assert.rejects(worker.run(text));
  assert.ok(await worker.dispose());
}
for (const why of ["abort", "timeout", "stderr", "error", "no close"]) {
  const { worker, child, timers, controller, close, push } = await ready();
  const result = worker.run(text);
  push(line(response));
  if (why === "abort") controller.abort();
  else if (why === "stderr") child.stderr.emit("data", text);
  else if (why === "error") child.stdin.emit("error", new Error(text));
  else timers[0]();
  assert.ok(child.killed);
  if (why === "no close") timers[1]();
  else close();
  await assert.rejects(result);
  assert.equal(worker.submitted, null);
  assert.equal(await worker.dispose(), why !== "no close");
}
console.log("ok   worker identity, receipt, byte limits, interruptions, exits and cleanup");

// The child can close while the controller yields after its prebrief seal check.
for (const why of ["early close", "write failed", "wrong receipt"]) {
  const { child, sent, controller, push, close } = streams();
  const dir = path.join(fs.realpathSync(os.tmpdir()), randomUUID()), revision = "a".repeat(40);
  const write = child.stdin.end;
  child.stdin.end = function(data) {
    write.call(this, data);
    if (why === "write failed") throw new Error(text);
    push(line(response));
  };
  child.kill = () => queueMicrotask(close);
  const report = await simulate({
    signal: controller.signal, revision: () => revision,
    launch() { queueMicrotask(() => push(line(hello))); return child; },
    open(name) {
      return {
        name, revision, dir, project: path.join(dir, "project"), projectProof: project,
        origin: path.join(dir, "origin.git"), brief: brief(caseOf(name), dir),
        commit: "b".repeat(40), base: "c".repeat(40), corePackages: true,
        verify() { if (why === "early close") setImmediate(close); },
        cleanup() { controller.abort(); return true; },
      };
    },
  });
  const [row] = report.rows;
  const attempted = why === "early close" ? 0 : 1;
  assert.equal(row.projectVerified, true);
  assert.equal(row.stage, "delivery");
  assert.equal(sent.length, attempted);
  assert.equal(row.submitted, attempted ? null : false);
  assert.equal(row.receiptSha256, undefined);
  assert.equal(row.intervention, null);
  assert.ok(row.cleaned && !row.reader);
  assert.equal(report.counts.submitted, 0);
  assert.equal(report.counts.withheld, 19 - attempted);
  assert.equal(report.counts.unconfirmed, attempted);
}
console.log("ok   withheld before write and unconfirmed after failed exchange");

// Use only small local fixtures. Stop the controller after the first observation or refusal.
async function native(change, packages) {
  const signal = new AbortController(), revision = "a".repeat(40);
  let verified = false, observed = false;
  const dir = fs.realpathSync(scratchDir("receipt-", { cleanup: "supervisor" }));
  const cwd = path.join(dir, "project");
  fs.mkdirSync(path.join(cwd, ".git"), { recursive: true });
  for (const file of ["AGENTS.md", ".git/config", ".git/HEAD"]) fs.writeFileSync(path.join(cwd, file), text);
  const report = await simulate({
    revision: () => revision, signal: signal.signal,
    open(name) {
      const projectProof = projectState(cwd);
      if (change === "head") fs.writeFileSync(path.join(cwd, ".git/HEAD"), "different");
      return {
        name, revision, dir, project: cwd, projectProof, origin: path.join(dir, "origin.git"),
        brief: brief(caseOf(name), dir), commit: "b".repeat(40), base: "c".repeat(40), corePackages: packages,
        verify() { verified = true; if (change === "seal") throw new Error(text); },
        observe() { observed = true; return { matched: false }; },
        cleanup() { signal.abort(); fs.rmSync(dir, { recursive: true }); return true; },
      };
    },
  });
  const [row] = report.rows;
  assert.equal(row.submitted, !change);
  assert.equal(row.corePackages, packages);
  assert.equal(row.projectVerified, change ? undefined : true);
  assert.equal(row.stage, change ? "qualification" : "observed");
  assert.equal(verified, change !== "head");
  assert.equal(observed, !change);
  assert.ok(row.cleaned && !fs.existsSync(dir));
  assert.doesNotMatch(JSON.stringify(report), /private test data|receipt-|Your task|[0-9a-f]{8}-[0-9a-f]{4}-/u);
  return row.receiptSha256;
}
const first = await native(false, false), second = await native(false, true);
for (const digest of [first, second]) assert.match(digest, /^[0-9a-f]{64}$/u);
assert.notEqual(first, second);
for (const change of ["head", "seal"]) assert.equal(await native(change, true), undefined);
console.log("ok   independent Node child deliveries and prebrief checkout refusal");
