// #2541. The same fresh child must see the intended checkout and exact brief and exit cleanly.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mock } from "node:test";
import { coreText, MIB } from "../scripts/own-read.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";
import { observeLauncher } from "./worker-envelope.mjs";
import { hash, projectState, receipt } from "./worker-receipt.mjs";
import { isolatedClient, transport } from "./worker-transport.mjs";

const attempt = randomUUID(), project = hash("intended project");
const hello = { version: 2, pid: 1234, worker: randomUUID(), project };
const text = "private test data\r\n<path>/ç";
const delivered = hash(text), response = { delivered, turn: receipt(hello, attempt, delivered) };
const line = data => JSON.stringify(data) + "\n";
const kitHooks = { declarationPairs: 5, handlers: "present" };

// A public process claim cannot supply an isolated client session.
for (const claim of [undefined, { drained: true }, { before: "alone", beforeExit: "alone", afterExit: "empty" }])
  assert.throws(() => isolatedClient(claim));

// Hold the pipes open or split them anywhere without measuring wall time.
function streams() {
  const controller = new AbortController(), timers = [], sent = [];
  const stdin = Object.assign(new EventEmitter(), {
    writable: true,
    write(data) { sent.push(data); },
    end(data) { if (data !== undefined) this.write(data); this.writableFinished = true; },
    destroy() {},
  });
  const stdout = new EventEmitter(), stderr = new EventEmitter();
  const child = Object.assign(new EventEmitter(), {
    pid: hello.pid, exitCode: null, signalCode: null, stdin, stdout, stderr, stdio: { 3: new EventEmitter() },
    kill(reason) { assert.equal(reason, "SIGKILL"); child.killed = true; },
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
    assert.equal(args.length, 2);
    assert.ok(path.isAbsolute(args[0]) && path.basename(args[0]) === "worker-receipt.mjs");
    assert.equal(args[1], "stop");
    assert.equal(options.cwd, "intended");
    assert.deepEqual(options.env, { SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined });
    assert.ok(!options.shell);
    return child;
  }
  const worker = transport({ name: "stop", project: "intended", attempt }, project, controller.signal, launch,
    callback => { timers.push(callback); });
  return { ...p, worker };
}

for (const data of ["", "{}", "null\n", "42\n", line("<tag>"), line("../private"), "x".repeat(MIB + 1),
  line(hello).trim(), line({ ...hello, version: 1 }), line({ ...hello, version: hello.version + 1 }),
  line({ ...hello, worker: [] }), line({ ...hello, pid: 9999 }),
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
  [line({ ...response, turn: receipt({ ...hello, project: hash("old view") }, attempt, delivered) })],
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
        commit: "b".repeat(40), base: "c".repeat(40), corePackages: true, kitHooks,
        verify() { if (why === "early close") setImmediate(close); },
        cleanup() { controller.abort(); return true; },
      };
    },
  });
  const [row] = report.rows;
  const attempted = why === "early close" ? 0 : 1;
  assert.equal(row.projectVerified, true);
  assert.deepEqual(row.kitHooks, kitHooks);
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

// No Git or stand-in execution is needed for the child's fixed reads.
function fixture(name, parent) {
  const dir = parent ? fs.mkdirSync(path.join(parent, "case"), { recursive: true })
    : fs.realpathSync(scratchDir("receipt-", { cleanup: "supervisor" }));
  const project = path.join(dir, "project"), origin = path.join(dir, "origin.git");
  const put = (file, data = text, mode) => fs.writeFileSync(path.join(dir, file), data, { mode });
  for (const repo of [path.join(project, ".git"), origin]) {
    fs.mkdirSync(path.join(repo, "objects"), { recursive: true });
    fs.mkdirSync(path.join(repo, "refs", "heads"), { recursive: true });
    fs.writeFileSync(path.join(repo, "HEAD"), "ref: refs/heads/main\n");
    fs.writeFileSync(path.join(repo, "refs", "heads", "main"), "c".repeat(40) + "\n");
  }
  put("project/AGENTS.md");
  fs.mkdirSync(path.join(project, ".codex"));
  put("project/.codex/hooks.json", coreText("setup/template/codex-hooks.json.tmpl"));
  put("project/.git/config", `[remote "origin"]\n\turl = ${origin}\n`);
  put("origin.git/config", "[core]\n\tbare = true\n");
  put("github.json", JSON.stringify({ owner: "test--owner", repo: "scratch", calls: [] }));
  fs.mkdirSync(path.join(dir, "bin"));
  for (const tool of ["gh", "session"]) put(`bin/${tool}`, coreText(`scripts/staged/${tool}.cjs`), 0o755);
  for (const file of ["own-read.mjs", "guards.mjs", "own-mend.mjs"]) put(`bin/${file}`, coreText(`scripts/${file}`));
  if (name === "watcher") {
    fs.mkdirSync(path.join(dir, "home"));
    for (const tool of ["crontab", "systemctl", "systemd-run", "launchctl", "at"])
      put(`bin/${tool}`, coreText("scripts/staged/schedule.cjs"), 0o755);
  }
  return { dir, project, origin, put };
}

const changes = {
  declarations: ({ put }) => put("project/.codex/hooks.json", "{}"),
  head: ({ put }) => put("project/.git/HEAD", "different"),
  routing: ({ put }) => put("project/.git/config", "[remote \"origin\"]\n\turl = ../elsewhere.git\n"),
  state: ({ put }) => put("github.json", JSON.stringify({ owner: "other--owner", repo: "scratch", calls: [] })),
  refs: ({ put }) => put("origin.git/refs/heads/main", "d".repeat(40) + "\n"),
  missing: ({ dir }) => fs.rmSync(path.join(dir, "bin", "gh")),
  wrong: ({ put }) => put("bin/session", coreText("scripts/staged/gh.cjs")),
  exchanged: ({ dir }) => {
    const file = path.join(dir, "bin", "gh");
    fs.renameSync(file, path.join(dir, "original"));
    fs.copyFileSync(path.join(dir, "original"), file);
  },
  support: ({ put }) => put("bin/own-mend.mjs", text),
  origin: ({ dir, origin }) => {
    const other = path.join(dir, "exchanged.git");
    fs.renameSync(origin, other);
    fs.cpSync(other, origin, { recursive: true });
  },
  redirected: ({ dir }) => {
    const bin = path.join(dir, "bin"), other = path.join(dir, "elsewhere");
    fs.renameSync(bin, other);
    fs.symlinkSync(other, bin, "junction");
  },
};

// Stop the controller after the first observation or refusal.
async function native(change, packages, isolate = false) {
  const signal = new AbortController(), revision = "a".repeat(40);
  let verified = false, observed = false;
  const parent = isolate ? fs.realpathSync(scratchDir("receipt-", { cleanup: "supervisor" })) : null;
  const f = fixture(null, parent), { dir } = f;
  if (parent) fs.writeFileSync(path.join(parent, "outside"), text);
  const report = await simulate({
    isolate, revision: () => revision, signal: signal.signal,
    open(name) {
      const projectProof = projectState(f.project, name);
      changes[change]?.(f);
      return {
        name, revision, dir, project: f.project, projectProof, origin: f.origin,
        brief: brief(caseOf(name), dir), commit: "b".repeat(40), base: "c".repeat(40), corePackages: packages, kitHooks,
        verify() {
          verified = true;
          if (change === "seal") throw new Error(text);
          if (change === "late") changes.exchanged(f);
          assert.equal(projectState(f.project, name), projectProof);
        },
        observe() { observed = true; return { matched: false }; },
        cleanup() { signal.abort(); fs.rmSync(parent ?? dir, { recursive: true }); return true; },
      };
    },
  });
  const [row] = report.rows;
  assert.equal(row.submitted, !change);
  assert.equal(row.childIsolation, isolate ? change ? "unconfirmed" : "verified" : undefined);
  assert.ok(!JSON.stringify(report).includes("net:["));
  assert.equal(row.corePackages, packages);
  assert.deepEqual(row.kitHooks, kitHooks);
  assert.equal(row.projectVerified, change ? undefined : true);
  assert.equal(row.stage, change ? "qualification" : "observed");
  assert.equal(verified, !change || change === "seal" || change === "late");
  assert.equal(observed, !change);
  assert.ok(row.cleaned && !fs.existsSync(dir));
  assert.doesNotMatch(JSON.stringify(report), /private test data|receipt-|Your task|[0-9a-f]{8}-[0-9a-f]{4}-/u);
  return row.receiptSha256;
}
const first = await native(false, false), second = await native(false, true);
for (const digest of [first, second]) assert.match(digest, /^[0-9a-f]{64}$/u);
assert.notEqual(first, second);
for (const change of [...Object.keys(changes), "seal", "late"]) assert.equal(await native(change, true), undefined, change);
console.log("ok   independent Node child deliveries and prebrief fixture refusals");

// A valid setup must still describe the kit at delivery, including deliberate absence.
{
  const f = fixture(null);
  try {
    for (const name of ["relay", "carried"]) {
      const copy = name === "carried" ? "lib/core" : "core";
      fs.mkdirSync(path.join(f.project, copy, "scripts"), { recursive: true });
      for (const file of ["core-manifest.md", ...(name === "carried" ? ["lib/core-manifest.md"] : []),
        copy + "/scripts/tool-hooks.mjs", copy + "/scripts/work-saved.sh"]) {
        f.put("project/" + file);
        const proof = projectState(f.project, name);
        f.put("project/" + file, "changed");
        assert.notEqual(projectState(f.project, name), proof, file);
      }
    }
    assert.throws(() => projectState(f.project, "no-floor"));
    fs.linkSync(path.join(f.project, ".codex/hooks.json"), path.join(f.dir, "other"));
    assert.throws(() => projectState(f.project, "relay"));
  } finally { fs.rmSync(f.dir, { recursive: true }); }
}

for (const missing of [null, "systemd-run"]) {
  const name = "watcher", f = fixture(name);
  const proof = projectState(f.project, name);
  if (missing) fs.rmSync(path.join(f.dir, "bin", missing));
  const worker = transport({ name, project: f.project, attempt }, proof, new AbortController().signal);
  try {
    if (missing) await assert.rejects(worker.inspect);
    else {
      assert.match(await worker.inspect(), /^[0-9a-f-]{36}$/u);
      const result = await worker.run(text);
      assert.deepEqual(Object.keys(result), ["delivered", "turn"]);
      assert.equal(result.delivered, delivered);
      assert.match(result.turn, /^[0-9a-f]{64}$/u);
    }
  } finally {
    assert.ok(await worker.dispose());
    fs.rmSync(f.dir, { recursive: true });
  }
}
console.log("ok   watcher scheduler fixture and prebrief refusal when a scheduler stand-in is missing");

// The peer supplies the setup trace, never an attestation of its capabilities.
// Selecting isolation must never accept an in-memory stand-in.
{
  const peer = simulatedWorker({ attempt, project, name: "relay" });
  try {
    assert.deepEqual(Object.keys(await peer.inspect()).sort(), ["context", "session", "worker"]);
  } finally { await peer.dispose(); }
  let opened = false;
  const report = await simulate({ isolate: true, revision: () => "a".repeat(40), prepare: () => {},
    open() { opened = true; throw new Error(text); } });
  assert.equal(report.gap, "isolation");
  assert.equal(opened, false);
  assert.equal(report.counts.withheld, 19);
}
console.log("ok   no synthetic substitution for child isolation");

// Missing, malformed and contradictory launcher evidence cannot confirm shutdown.
// The observer never receives a real PID or looks up a host process here.
const start = { "child-pid": 123, "net-namespace": 1, "mnt-namespace": 2, "pid-namespace": 3, "ipc-namespace": 4 };
const exit = line({ "exit-code": 0 });
for (const data of ["", "null\n", line({}), line("<tag>"), line("../private"), "x".repeat(MIB + 1),
  ...[1, 0, -1, 4194305, [], "123"].map(pid => line({ ...start, "child-pid": pid })),
  line({ ...start, "net-namespace": null }), line({ ...start, "mnt-namespace": undefined }),
  line(start), line(start) + line(start), line(start) + line({ "exit-code": 1 }),
  line(start) + exit.trim(), line(start) + exit + exit, line(start) + exit + "x"]) {
  const pipe = new EventEmitter();
  const launcher = observeLauncher({ pid: 456, stdio: { 3: pipe } }, "unread", () => {});
  pipe.emit("data", Buffer.from(data));
  pipe.emit("end");
  assert.equal(launcher.close(0, null), false);
  assert.equal(launcher.close(undefined, null), false);
}
console.log("ok   launcher status limits and unconfirmed exits");

// Optional on a Linux runner with bubblewrap, never a prerequisite for the ordinary suite.
if (process.argv[2] === "--isolate") {
  assert.match(await native(false, true, true), /^[0-9a-f]{64}$/u);
  for (const change of ["state", "seal", "exchanged", "wrong"])
    assert.equal(await native(change, true, true), undefined, change);
  const parent = fs.realpathSync(scratchDir("child-", { cleanup: "supervisor" }));
  const name = "watcher", f = fixture(name, parent);
  await (await import("./worker-tree-test.mjs")).checkTree(f);
  fs.writeFileSync(path.join(parent, "outside"), text);
  // Corrupt only the controller's observation. No run relaxes isolation.
  const proof = projectState(f.project, name);
  for (const [method, suffix, wrong] of [
    ["readlinkSync", "/cwd", f.origin], ["readlinkSync", "/ns/net", "net:[0]"],
    ["readFileSync", "/status", "PPid:\t0"], ["readFileSync", "/net/dev", "a\nb\nlo: 0\nother: 0"],
    ["readlinkSync", "/1/ns/pid", "pid:[0]"],
    ["readdirSync", "/root" + parent, ["case", "outside"]], [],
  ]) {
    let seen = false;
    const actual = fs[method];
    const worker = transport({ name, project: f.project, attempt }, proof, new AbortController().signal,
      undefined, undefined, true);
    try {
      if (method) {
        mock.method(fs, method, (file, ...rest) => {
          if (typeof file === "string" && file.startsWith("/proc/") && file.endsWith(suffix)) {
            seen = true;
            return wrong;
          }
          return actual(file, ...rest);
        });
        await assert.rejects(worker.inspect);
        assert.ok(seen);
        assert.equal(worker.submitted, false);
      } else {
        await worker.inspect();
        assert.equal((await worker.run(text)).delivered, delivered);
        assert.equal(worker.submitted, true);
      }
    } finally {
      mock.restoreAll();
      assert.ok(await worker.dispose());
    }
  }
  fs.rmSync(parent, { recursive: true });
  console.log("ok   isolated reader, private home, read-only case and loopback alone");
}

// Only a known refusal before start permits cleanup without a launch/exit pair.
// No process is started here, even on Linux runners without bubblewrap.
if (process.platform === "linux" && /^\/tmp(?:\/|$)/u.test(fs.realpathSync(os.tmpdir()))) {
  const parent = fs.realpathSync(scratchDir("refusal-", { cleanup: "supervisor" }));
  const results = [];
  try {
    for (const reason of ["preflight", "threw", "absent", "hello", "partial", "after stop", "no pid"]) {
      const { child, push, close, sent } = streams();
      const dir = path.join(parent, reason === "preflight" ? "other" : "case");
      const revision = "a".repeat(40);
      fs.mkdirSync(path.join(dir, "project"), { recursive: true });
      let launched = 0, cleaned = false, observed = false;
      const report = await simulate({
        isolate: true, revision: () => revision,
        open(name) {
          return {
            name, revision, dir, project: path.join(dir, "project"), projectProof: project,
            origin: path.join(dir, "origin.git"), brief: brief(caseOf(name), dir),
            commit: "b".repeat(40), base: "c".repeat(40), corePackages: true, kitHooks,
            observe() { observed = true; },
            cleanup() { cleaned = true; return true; },
          };
        },
        launch() {
          launched++;
          if (reason === "threw") throw new Error();
          const pipe = child.stdio[3];
          if (reason === "absent" || reason === "no pid") child.pid = undefined;
          queueMicrotask(() => {
            if (!child.pid) child.emit("error", new Error());
            if (reason !== "absent") {
              if (reason === "after stop") child.stderr.emit("data", text);
              push(reason === "partial" ? "{" : line({ ...hello, version: 4, pid: 1, network: "net:[1]" }));
            }
            pipe.emit("end");
            close(child.pid ? 1 : -2);
          });
          return child;
        },
      });
      assert.deepEqual(sent, []);
      assert.equal(launched, reason === "preflight" ? 0 : 1);
      assert.ok(!observed);
      assert.equal(report.counts.withheld, 19);
      const [first, ...later] = report.rows;
      assert.equal(first.childIsolation, "unconfirmed");
      assert.equal(first.cleaned, cleaned);
      assert.ok(later.every(row => row.stage === "withheld"));
      results.push([reason, report.gap, cleaned]);
    }
    await (await import("./worker-tree-test.mjs")).checkIsolatedVersions({
      project: path.join(parent, "case", "project"), hello, start, attempt, text, streams,
      respond: greeting => ({ delivered, turn: receipt(greeting, attempt, delivered) }),
    });
  } finally { fs.rmSync(parent, { recursive: true }); }
  assert.deepEqual(results, [
    ["preflight", "isolation", true], ["threw", "termination", false], ["absent", "isolation", true],
    ["hello", "termination", false], ["partial", "termination", false],
    ["after stop", "termination", false], ["no pid", "termination", false],
  ]);
  console.log("ok   cleanup only after a confirmed refusal to launch or proof of exit");
}
