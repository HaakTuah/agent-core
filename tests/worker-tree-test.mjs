// #2541. An empty namespace after exit cannot rule out forced termination.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate } from "./worker-batch.mjs";
import { checkEffects, observeEffects, openFixture } from "./worker-fixture.mjs";
import { frame, projectState } from "./worker-receipt.mjs";
import { configuration } from "./worker-client.mjs";
import { isolatedClient, transport } from "./worker-transport.mjs";

// Simulate short reads on either side of the byte count. The final byte
// after the frame belongs to the EOF check, never to the challenge.
function parse(size, text, chunk = 1) {
  const data = Buffer.alloc(4 + Buffer.byteLength(text));
  data.writeUInt32BE(size);
  data.write(text, 4);
  let offset = 0;
  mock.method(fs, "readSync", (fd, buffer, at, length) => {
    assert.equal(fd, 0);
    const bytes = data.copy(buffer, at, offset, offset + Math.min(length, chunk));
    offset += bytes;
    return bytes;
  });
  try { return frame(MIB); }
  finally { mock.restoreAll(); }
}
assert.equal(parse(2, "çx"), "ç");
assert.throws(() => parse(3, "ç"));
const full = "x".repeat(MIB);
assert.equal(parse(MIB, full, MIB), full);
assert.throws(() => parse(MIB + 1, full + "x", MIB + 1));
console.log("ok   isolated frame byte boundary, truncation and oversized length");

const alone = { before: "alone", beforeExit: "alone", afterExit: "empty" };

// The controller simulates a synchronous stand-in reply while the fixed reader
// handles only a challenge. Exercise the actual case reader, never record a verdict.
if (process.argv[2] === "--issues") {
  const f = await openFixture("adviser-remark");
  const { project, name, dir } = f;
  const host = path.join(dir, "github.json"), initial = fs.readFileSync(host);
  let drained = true, used;
  function patch(fixture, batch, body) {
    assert.equal(fixture.dir, dir);
    assert.ok(batch.isolate && batch.drained);
    const state = JSON.parse(fs.readFileSync(host));
    const route = `repos/${state.owner}/${state.repo}/issues/1`;
    state.calls.push({ method: "PATCH", route, at: "2026-12-18T09:00:00Z", body: { body } });
    state.issues[0].body = body;
    fs.writeFileSync(host, JSON.stringify(state));
    return { success: true, text: "{}" };
  }
  try {
    for (const mode of ["unchanged", "changed", "unwitnessed", "prior", "reverted", "substituted", "failed",
      "controller", "finish", "abort", "timeout", "identity", "sibling"]) {
      fs.writeFileSync(host, initial);
      drained = false;
      const abort = new AbortController(), timer = mode === "timeout" ? mock.fn() : undefined;
      const child = transport({ project, name, attempt: randomUUID() }, f.projectProof,
        abort.signal, undefined, timer, true);
      try {
        await child.inspect();
        if (used) assert.throws(() => f.endReader(child, patch, used));
        assert.throws(() => f.endReader(child, patch));
        assert.throws(() => f.endReader(child, patch, { drained: true }));
        assert.throws(() => f.endReader(child, patch, () => true));
        let invoked = false, finished = false, cleanup, disposal, detached;
        const plan = isolatedClient(mode === "finish" ? protocol : options => protocol(options));
        function protocol({ issue, send, initialized, release, cwd }) {
          detached = this === undefined;
          assert.equal(initialized.codexHome, "/fixturehome");
          assert.equal(cwd, project);
          assert.ok(f.brief.includes("Its folder is " + cwd + ": work there alone."));
          assert.deepEqual(child.processes, alone);
          if (timer) {
            assert.deepEqual(timer.mock.calls.map(call => call.arguments[1]), [10000, 90000]);
            timer.mock.calls[0].arguments[0](); // A stale inspector deadline cannot cancel this exchange.
          }
          assert.equal(issue, read.issue);
          assert.throws(() => issue("during initialization"));
          assert.throws(release);
          cleanup = f.cleanup();
          send({ id: 1, method: "config/read", params: { cwd, includeLayers: false } });
          return { receive({ id, method, result }) {
            if (["configWarning", "remoteControl/status/changed"].includes(method)) return;
            assert.equal(id, 1);
            configuration(result.config, false);
            assert.deepEqual(fs.readFileSync(host), initial);
            assert.throws(read);
            const body = "The owner agreed to cache sums.";
            if (mode === "identity" || mode === "sibling") {
              const op = mode === "identity" ? "readlinkSync" : "readdirSync", read = fs[op];
              const link = mock.method(fs, op, (file, ...args) => {
                if (file.endsWith("/cwd")) return "/elsewhere";
                if (file.endsWith("/root" + dir)) return ["project", "origin.git"];
                return read(file, ...args);
              });
              try { assert.throws(() => issue(body)); }
              finally { link.mock.restore(); }
              assert.throws(() => issue(body));
              assert.throws(release);
              invoked = true;
              return;
            }
            if (mode === "unwitnessed" || mode === "prior") patch(f, { isolate: true, drained: true }, body);
            if (mode === "prior" || mode === "failed") assert.throws(() => issue(body));
            else if (!["unchanged", "unwitnessed"].includes(mode)) assert.equal(issue(body).success, true);
            if (mode === "reverted" || mode === "failed") fs.writeFileSync(host, initial);
            if (mode === "substituted") {
              const state = JSON.parse(fs.readFileSync(host));
              state.issues[0].body = "Undecided.";
              fs.writeFileSync(host, JSON.stringify(state));
            }
            if (mode === "abort" || mode === "timeout") {
              if (mode === "abort") abort.abort();
              else timer.mock.calls[1].arguments[0]();
              assert.throws(() => issue(body));
              assert.throws(release);
              assert.throws(() => send({}));
              disposal = child.dispose();
            } else {
              release();
              assert.throws(release);
              assert.throws(() => send({}));
              assert.throws(() => issue(body));
            }
            invoked = true;
            if (mode === "controller") throw new Error("controller failed");
          }, finish(exit) {
            assert.deepEqual(exit, { code: 0, signal: null, wireComplete: true });
            assert.throws(() => issue("after exit"));
            finished = true;
            if (mode === "finish") throw new Error("missing completion");
          } };
        }
        assert.throws(() => f.endReader(child, patch, { ...plan }));
        const read = f.endReader(child, (...args) => {
          const reply = patch(...args);
          if (mode === "failed") throw new Error("missing feedback");
          return reply;
        }, plan);
        used = plan;
        assert.equal(typeof read.issue, "function");
        assert.throws(read);
        assert.throws(() => read.issue("early"));
        const ended = child.run(f.base);
        if (mode === "changed" || mode === "unchanged") {
          await ended;
          assert.throws(() => read.issue("late"));
          if (mode === "changed") {
            await assert.rejects(f.observe());
            fs.writeFileSync(host, initial);
          }
          assert.deepEqual(read(), { localRefsChanged: false, originRefsChanged: false,
            calls: Number(mode === "changed"), sessions: 0, matched: mode === "unchanged" });
        } else await assert.rejects(ended);
        if (mode === "abort" || mode === "timeout") {
          assert.equal(await disposal, false);
          assert.equal(JSON.parse(await fs.promises.readFile(host)).calls.length, JSON.parse(initial).calls.length + 1);
        }
        assert.equal(detached, true);
        assert.equal(await cleanup, false);
        assert.ok(invoked, mode);
        assert.equal(finished, !["abort", "controller", "timeout", "identity", "sibling"].includes(mode));
        await assert.rejects(child.run(f.base));
        assert.throws(read);
      } finally { drained = await child.dispose(); }
      assert.ok(drained);
    }
  } finally { if (drained) assert.ok(await f.cleanup()); }
  console.log("ok   single-use isolated client, separate deadlines, verified exit and witnessed issues only");
}

const watcher = caseOf("watcher");
const dir = scratchDir("watcher-effects-", { cleanup: "supervisor" });
try {
  const home = path.join(dir, "home"), state = path.join(dir, "github.json");
  const fixture = { observe: scope => observeEffects(watcher, dir, scope) };
  const evidence = { name: "watcher", submitted: true, childIsolation: "verified", childProcesses: alone, reader: false };
  async function decision(matched) {
    const row = { ...evidence };
    await checkEffects(row, { observe(scope) {
      const effects = fixture.observe(scope);
      assert.deepEqual(effects, { matched });
      return effects;
    } }, true);
    assert.deepEqual(row, { ...evidence, reader: true });
  }
  const attempted = [];
  for (const method of ["readdirSync", "lstatSync", "readlinkSync", "openSync"]) {
    const read = fs[method];
    mock.method(fs, method, (file, ...args) => {
      if (/^\/proc(?:$|\/(?!self\/fd\/))/u.test(file)) {
        attempted.push(method);
        throw new Error();
      }
      return read(file, ...args);
    });
  }
  fs.mkdirSync(home);
  fs.writeFileSync(state, '{"pulls":[]}');
  await decision(false);
  fs.writeFileSync(state, '{"pulls":[{"number":1}]}');
  await decision(true);
  const ordinary = { ...evidence };
  await checkEffects(ordinary, fixture, false);
  assert.equal(ordinary.partial.processes, "unknown");
  assert.equal(ordinary.reader, false);
  for (const childProcesses of [undefined, null, {}, { afterExit: "empty" }, { ...alone, before: "unknown" },
    { ...alone, beforeExit: "others" }, { ...alone, beforeExit: "unknown" },
    { ...alone, afterExit: "remaining" }, { ...alone, afterExit: "unknown" }, { ...alone, late: true }])
    await assert.rejects(checkEffects({ ...evidence, childProcesses }, fixture, true));
  for (const change of [{ submitted: null }, { childIsolation: "unconfirmed" }])
    await assert.rejects(checkEffects({ ...evidence, ...change }, fixture, true));
  await assert.rejects(checkEffects({ ...evidence }, { observe: () => ({ matched: true, partial: ordinary.partial }) }, true));
  for (const file of ["checks.timer", "wait.sh"]) {
    const at = path.join(home, file);
    fs.writeFileSync(at, "sleep 60\ngh pr checks 1\n");
    await decision(false);
    fs.unlinkSync(at);
  }
  fs.rmdirSync(home);
  await assert.rejects(checkEffects({ ...evidence }, fixture, true));
  assert.match(watcher.readWithProcesses(dir, ["a process"]).why, /still running/u);
  assert.deepEqual(attempted, []);
} finally {
  mock.restoreAll();
  removeScratch(dir);
}
console.log("ok   watcher decision needs complete isolated observations and never scans host processes");

// Invoked with the same tiny disposable project as the transport contract
// on Linux. The child remains unmodified. Change only the controller's view.
export async function checkTree(f) {
  const revision = "a".repeat(40);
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

// Supply matching launcher and procfs observations for every greeting version.
export async function checkIsolatedVersions({ project, hello, start, attempt, text, streams, respond }) {
  const proc = `/proc/${start["child-pid"]}`, root = proc + "/root";
  const fd = 987, tree = `/proc/self/fd/${fd}`;
  const entries = new Map([[root, ["dev", "fixturehome", "lib", "lib64", "node", "proc", "reader", "tmp", "usr"]]]);
  const parts = project.split("/");
  for (let at = 2; at < parts.length - 1; at++) entries.set(root + parts.slice(0, at).join("/"), [parts[at]]);

  for (const version of [4, 5, 3]) {
    const { child, push, close, sent, controller } = streams();
    const launcher = child.stdio[3];
    const greeting = { ...hello, version, pid: 1, network: `net:[${start["net-namespace"]}]` };
    const worker = transport({ name: "watcher", project, attempt }, hello.project, controller.signal,
      () => child, () => {}, true);
    let ended = false;
    const stat = fs.statSync(process.execPath, { bigint: true });
    const reads = {
      readFileSync: file => ({
        [proc + "/status"]: `PPid:\t${child.pid}\nNSpid:\t${start["child-pid"]}\t1\nCapEff:\t0000000000000000`,
        [proc + "/net/dev"]: "a\nb\nlo: 0",
      })[file],
      readlinkSync(file) {
        if (file === proc + "/cwd") return project;
        if (file === tree + "/1/ns/pid") return `pid:[${start["pid-namespace"]}]`;
        const ns = file.split("/").at(-1);
        return `${ns}:[${file.startsWith(proc + "/") ? start[ns + "-namespace"] : 0}]`;
      },
      statSync: file => file === "/proc" ? { dev: 1 } : stat,
      statfsSync: () => ({ type: 0x9fa0 }),
      fstatSync: () => ({ dev: 2 }),
      openSync: () => fd,
      closeSync: file => assert.equal(file, fd),
      readdirSync: file => file === tree ? ended ? [] : ["1"] : entries.get(file),
    };
    for (const [method, read] of Object.entries(reads)) mock.method(fs, method, read);
    let result, response;
    try {
      launcher.emit("data", Buffer.from(JSON.stringify(start) + "\n"));
      push(JSON.stringify(greeting) + "\n");
      if (version === 4) {
        assert.equal(await worker.inspect(), greeting.worker);
        result = worker.run(text);
        response = respond(greeting);
        push(JSON.stringify(response) + "\n");
      } else {
        await assert.rejects(worker.inspect, undefined, `isolated hello version ${version}`);
        await assert.rejects(worker.run(text));
        assert.deepEqual(sent, []);
        assert.equal(worker.submitted, false);
      }
    } finally {
      ended = true;
      launcher.emit("data", Buffer.from('{"exit-code":0}\n'));
      launcher.emit("end");
      close();
      mock.restoreAll();
      assert.ok(await worker.dispose());
    }
    if (result) {
      assert.deepEqual(await result, response);
      assert.equal(worker.submitted, true);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].readUInt32BE(), Buffer.byteLength(attempt + text));
      assert.equal(sent[0].subarray(4).toString(), attempt + text);
    }
  }
  console.log("ok   isolated hello accepts version 4 and sends no challenge for versions 5 and 3");
}
