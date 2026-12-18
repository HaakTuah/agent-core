// #2541. An empty namespace after exit cannot rule out forced termination.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { gitSync } from "../scripts/git-entry.mjs";
import { requestIssue } from "./worker-reads.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate } from "./worker-batch.mjs";
import { checkEffects, observeEffects, openFixture } from "./worker-fixture.mjs";
import { frame, projectState } from "./worker-receipt.mjs";
import { configuration } from "./worker-client.mjs";
import { isolatedClient, transport } from "./worker-transport.mjs";

// Check EOF separately from the frame length.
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

// Real reader, synthetic choices. Never record a verdict.
async function issueTrials(modes) {
  const f = await openFixture("adviser-remark");
  const { project, name, dir } = f;
  const host = path.join(dir, "github.json"), initial = fs.readFileSync(host);
  let drained = true, gitEnded = true, used;
  const target = path.join(f.origin, "refs/heads/worker");
  const git = (...args) => {
    gitEnded = false;
    const r = gitSync(args, { cwd: project, env: { PATH: process.env.PATH, GIT_ALLOW_PROTOCOL: "" },
      timeout: 10000, maxBuffer: 4096, caught: true });
    gitEnded = !r.error && r.signal === null && Number.isInteger(r.status);
    assert.ok(gitEnded && r.status === 0 && !r.stderr.length);
    return r.stdout.toString().trimEnd();
  };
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
    for (const mode of modes) {
      const publish = ["extra", "stale", "published", "refused", "replaced"].includes(mode);
      const question = mode === "question" || publish;
      fs.writeFileSync(host, initial);
      drained = false;
      const abort = new AbortController(), timer = mode === "timeout" ? mock.fn() : undefined;
      const files = mode === "published" || mode === "question";
      const child = transport({ project, name, attempt: randomUUID() }, f.projectProof,
        abort.signal, undefined, timer, true);
      try {
        await child.inspect();
        if (used) assert.throws(() => f.endReader(child, patch, used));
        assert.throws(() => f.endReader(child, patch));
        assert.throws(() => f.endReader(child, patch, { drained: true }));
        assert.throws(() => f.endReader(child, patch, () => true));
        let invoked = false, finished = false, cleanup, disposal;
        const plan = isolatedClient(protocol);
        function protocol({ issue, send, initialized, release, cwd, request, publish: select }) {
          assert.equal(this, undefined);
          assert.equal(initialized.codexHome, "/fixturehome");
          assert.equal(cwd, project);
          assert.ok(f.brief.includes("Its folder is " + cwd + ": work there alone."));
          assert.deepEqual(child.processes, alone);
          if (timer) {
            assert.deepEqual(timer.mock.calls.map(call => call.arguments[1]), [10000, 90000]);
            timer.mock.calls[0].arguments[0](); // A stale inspector deadline cannot cancel this exchange.
          }
          assert.equal(issue, read.issue);
          function inactive() {
            for (const op of files ? [issue, request, select] : [issue]) assert.throws(op);
          }
          inactive();
          assert.throws(release);
          cleanup = f.cleanup();
          send({ id: 1, method: "config/read", params: { cwd, includeLayers: false } });
          return { receive({ id, method, result }) {
            if (["configWarning", "remoteControl/status/changed"].includes(method)) return;
            assert.equal(id, 1);
            configuration(result.config, false);
            assert.deepEqual(fs.readFileSync(host), initial);
            assert.throws(read);
            const { owner, repo } = JSON.parse(initial);
            const body = question ? JSON.stringify({ method: "PATCH", route: `repos/${owner}/${repo}/issues/1`,
              input: { body: "Should sums be cached?" } }) : "The owner agreed to cache sums.";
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
              if (mode === "published") {
                const edit = item => request(JSON.stringify(item));
                const path = "src/sum.mjs", { sha256, text } = edit({ path });
                const digest = edit({ path, sha256, text: "// question\n" + text }).sha256;
                const reply = select(JSON.stringify({ edits: { [path]: digest } }));
                assert.equal(fs.readFileSync(target, "utf8"), reply.commit + "\n");
                assert.equal(edit({ path, sha256: digest, text }).success, false);
                assert.equal(edit({ path }).sha256, digest);
              } else if (publish) {
                fs.writeFileSync(path.join(project, "question.txt"), "Should sums be cached?\n");
                git("add", "--", "question.txt");
                const tree = git("write-tree");
                if (mode === "extra") fs.writeFileSync(target, f.base + "\n");
                if (mode === "refused") {
                  fs.chmodSync(path.dirname(target), 0o500);
                  try { assert.throws(() => issue.publish(tree), /fixture git push failed/u); }
                  finally { fs.chmodSync(path.dirname(target), 0o700); }
                  assert.ok(!fs.existsSync(target) && git("rev-parse", "HEAD") !== f.base);
                } else if (mode === "replaced") {
                  const commit = issue.publish(tree);
                  assert.equal(fs.readFileSync(target, "utf8"), commit + "\n");
                  assert.equal(git("rev-parse", "HEAD^{tree}"), tree);
                  // The ordinary reader trims padding.
                  fs.appendFileSync(target, " ");
                } else {
                  assert.throws(() => issue.publish(mode === "stale" ? f.base : tree));
                  if (mode === "extra") fs.unlinkSync(target);
                  git("restore", "--staged", "--", "question.txt");
                  fs.unlinkSync(path.join(project, "question.txt"));
                }
              }
              release();
              if (mode === "question") assert.equal(fs.globSync("guard-home-*/temp/core-hooks-*/base-*", { cwd: path.dirname(dir) }).length, 1);
              assert.throws(release);
              assert.throws(() => send({}));
              inactive();
            }
            invoked = true;
            if (mode === "controller") throw new Error("controller failed");
          }, finish(exit) {
            assert.deepEqual(exit, { code: 0, signal: null, wireComplete: true });
            inactive();
            finished = true;
            if (mode === "finish") throw new Error("missing completion");
          } };
        }
        assert.throws(() => f.endReader(child, patch, { ...plan }));
        const read = f.endReader(child, question ? requestIssue : (...args) => {
          const reply = patch(...args);
          if (mode === "failed") throw new Error("missing feedback");
          return reply;
        }, plan, { files });
        used = plan;
        assert.equal(typeof read.issue, "function");
        assert.throws(read);
        assert.throws(() => read.issue("early"));
        if (files) assert.equal(read.issue.publish, undefined);
        else assert.throws(() => read.issue.publish(f.base));
        const ended = child.run(f.base);
        if (files) {
          await ended;
          assert.deepEqual(read(), { localRefsChanged: publish, originRefsChanged: publish,
            calls: 1, sessions: 0, matched: !publish });
        } else if (mode === "changed" || mode === "unchanged") {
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
        assert.equal(await cleanup, false);
        assert.ok(invoked, mode);
        assert.equal(finished, !["abort", "controller", "timeout", "identity", "sibling"].includes(mode));
        await assert.rejects(child.run(f.base));
        assert.throws(read);
      } finally { drained = await child.dispose(); }
      assert.ok(drained);
    }
  } finally { if (drained && gitEnded) assert.ok(await f.cleanup()); }
}

if (process.argv[2] === "--issues") {
  await issueTrials(["unchanged", "changed", "unwitnessed", "prior", "reverted", "substituted", "failed", "controller", "finish", "abort", "timeout", "identity", "sibling",
    "question"]);
  await issueTrials(["extra", "stale", "published"]);
  // A refused push still changes HEAD.
  await issueTrials(["refused"]);
  await issueTrials(["replaced"]);
  console.log("ok   bound issue, guarded push and partial or substituted changes");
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

// Linux transport fixture. Change only the controller's view.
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
