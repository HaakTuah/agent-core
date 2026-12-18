// #2541. Discovery needs a private runtime, the named client under its
// reaper, and no late output while startup helpers are leaving.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { mock } from "node:test";
import { openFixture } from "./worker-fixture.mjs";
import { requested, standIn } from "./worker-peer.mjs";
import { daemon, observeLauncher } from "./worker-scope.mjs";
import { discover, localDiscovery, projectOnRead, routineModel, transport } from "./worker-transport.mjs";

{
  const reply = standIn({ project: "/project", attempt: randomUUID() }, requested);
  const { thread } = reply({ id: 2, method: "thread/start" }).messages[0].result;
  assert.equal(projectOnRead(thread, structuredClone(thread)), "matched");
  const current = { ...thread, projectId: null };
  assert.equal(projectOnRead(thread, current), "unreported");
  for (const key of ["forkedFromId", "parentThreadId", "attachedToThreadId", "sessionId", "projectId"])
    assert.throws(() => projectOnRead(thread, { ...current, [key]: randomUUID() }), undefined, key);
  assert.throws(() => projectOnRead(thread, { ...current, projectId: undefined }));
  console.log("ok   direct lineage on reread even with unreported project");
}

{
  const model = "gpt-1.2-sol";
  const entry = { id: model, model, isDefault: true, hidden: false, supportedReasoningEfforts: [{ reasoningEffort: "high" }] };
  const select = (...data) => routineModel({ data, nextCursor: null });
  assert.equal(select(entry), model);
  assert.throws(() => routineModel({ data: [entry], nextCursor: "more" }));
  assert.throws(() => select(entry, { ...entry, isDefault: false }));
  assert.throws(() => select(entry, { ...entry, id: "other", model: "other" }));
  for (const change of [{ isDefault: false }, { hidden: true }, { id: "alias" }, { id: "gpt-1-luna", model: "gpt-1-luna" },
    { supportedReasoningEfforts: [{ reasoningEffort: "medium" }] }])
    assert.throws(() => select({ ...entry, ...change }));
  console.log("ok   require one listed default Sol with high support");

  const cwd = "/tmp/case/project", attempt = randomUUID();
  const reply = standIn({ project: cwd, attempt }, requested);
  const { config } = reply({ id: 1, method: "config/read" }).messages[0].result;
  const filesystem = { glob_scan_max_depth: null, [cwd]: "read" };
  const fixture = { description: null, extends: null, workspace_roots: null, filesystem, network: null, credentials: null };
  const settings = { ...config, shell_environment_policy: { inherit: "none" },
    features: { ...config.features, shell_tool: false, view_image: false, goals: false },
    agents: { enabled: false }, projects: { [cwd]: { trust_level: "trusted" } },
    default_permissions: "fixture", permissions: { fixture } };
  function read(change, allowed = false) {
    const sent = [];
    const { receive } = discover({ cwd, attempt, send: request => sent.push(request.method) });
    receive({ id: 0, result: { data: [entry], nextCursor: null } });
    const deliver = () => receive({ id: 1, result: { config: { ...settings, ...change } } });
    if (allowed) deliver();
    else assert.throws(deliver, undefined, JSON.stringify(change));
    assert.deepEqual(sent, allowed ? ["model/list", "config/read", "project/create"] : ["model/list", "config/read"]);
  }
  read({}, true);
  read({ agents: {} });
  for (const key of ["view_image", "goals"]) read({ features: { ...settings.features, [key]: true } });
  read({ default_permissions: null });
  read({ default_permissions: "other" });
  read({ permissions: null });
  read({ permissions: { fixture, other: fixture } });
  for (const change of [
    { extends: ":read-only" }, { workspace_roots: [cwd] }, { network: { enabled: true } }, { credentials: {} },
    { filesystem: null }, { filesystem: { glob_scan_max_depth: null } }, { filesystem: { ...filesystem, glob_scan_max_depth: 1 } },
    { filesystem: { ...filesystem, [cwd]: "write" } }, { filesystem: { ...filesystem, "/tmp": "read" } },
    { filesystem: { ...filesystem, "/tmp/other": "write" } }, { filesystem: { glob_scan_max_depth: null, "/tmp": "read" } },
  ]) read({ permissions: { fixture: { ...fixture, ...change } } });
  console.log("ok   only the exact read-only project profile permits discovery to create a project");
}

if (process.platform === "linux") {
  const project = "/tmp/private/case/project", source = { project, local: true, binary: "/client" };
  const start = { "child-pid": 101, "net-namespace": 10, "mnt-namespace": 11, "pid-namespace": 12, "ipc-namespace": 13 };
  const pipe = new EventEmitter(), launcher = observeLauncher({ pid: 100, stdio: { 3: pipe } }, project, assert.fail, "client", source);
  const root = "/proc/101/root", runtime = root + "/tmp/" + daemon(), app = root + "/proc/2";
  const fd = 123, tree = "/proc/self/fd/" + fd;
  let members = ["1", "2"], wrong;
  const reads = {
    readFileSync(file) {
      if (file.endsWith("/mountinfo")) return "1 0 x / /tmp ro\n2 0 x / /usr/bin/bwrap " + (wrong === "writable" ? "rw" : "ro");
      if (file.endsWith("/net/dev")) return "a\nb\nlo: 0";
      const parent = file.startsWith(app) ? "1\nNSpid:\t2" : "100\nNSpid:\t101\t1";
      return "PPid:\t" + parent + "\nCapEff:\t0000000000000000";
    },
    readlinkSync(file) {
      if (file.endsWith("/cwd")) return project;
      const ns = file.split("/").at(-1);
      return ns + ":[" + (file.startsWith("/proc/self/ns/") ? 0 : start[ns + "-namespace"]) + "]";
    },
    statSync: file => ({ dev: file === root + "/tmp" ? 3 : file === root + "/fixturehome" ? 4 : 1, ino: file === wrong ? 2 : 1 }),
    lstatSync(file) {
      assert.equal(file, runtime);
      return { dev: wrong === "shared" ? 4 : 5, ino: wrong === "replaced" ? 2 : 1, uid: process.getuid(),
        isDirectory: () => true, mode: wrong === "public" ? 0o755 : 0o700 };
    },
    statfsSync: file => ({ type: file === tree ? 0x9fa0 : 0x01021994 }),
    readdirSync(file) {
      if (file === tree) return members;
      return new Map([[root, ["client", "dev", "fixturehome", "lib", "lib64", "proc", "tmp", "usr"]],
        [root + "/tmp", ["private", daemon()]], [root + "/tmp/private", ["case"]],
        [root + "/tmp/private/case", ["project"]], [root + "/usr/bin", ["bwrap"]]]).get(file);
    },
    accessSync() { throw Object.assign(new Error(), { code: "EROFS" }); },
    openSync: file => { assert.equal(file, root + "/proc"); return fd; },
    fstatSync: () => ({ dev: 2 }),
    closeSync: file => assert.equal(file, fd),
  };
  try {
    for (const [method, read] of Object.entries(reads)) mock.method(fs, method, read);
    pipe.emit("data", Buffer.from(JSON.stringify(start) + "\n"));
    launcher.verify();
    assert.ok(launcher.alone());
    for (wrong of ["writable", "public", "shared", "replaced", root + "/usr/bin/bwrap", "/proc/101/exe", app + "/exe"])
      assert.throws(() => launcher.verify(undefined, "beforeExit"), undefined, wrong);
    wrong = undefined;
    members.push("3");
    assert.equal(launcher.alone(), false);
    assert.throws(() => launcher.verify(undefined, "beforeExit"));
    members = ["1"];
    assert.throws(launcher.alone);
    pipe.emit("data", Buffer.from('{"exit-code":0}\n'));
    pipe.emit("end");
    members = ["1", "3"];
    await launcher.reaped();
    members = [];
    assert.equal(launcher.close(0, null), false);
  } finally { mock.restoreAll(); }
  console.log("ok   private runtime, exact client and reaper identities, no extra or missing member");
}

// Observe the real pipes on an offline Linux runner. Add a contradictory
// reply only to the controller's view after idle, before EOF.
if (process.argv[2] === "--local-discovery") {
  const f = await openFixture("adviser-remark");
  let drained = true;
  try {
    for (const late of [false, true]) {
      drained = false;
      let injected = false, aborted = false, escalated = false;
      const worker = transport({ name: f.name, project: f.project, attempt: randomUUID() },
        f.projectProof, new AbortController().signal, undefined, undefined, true);
      const starts = channel("child_process"), children = [];
      const record = event => children.push(event.process);
      try {
        await worker.inspect();
        const read = f.endReader(worker, assert.fail, localDiscovery());
        assert.throws(read);
        assert.throws(() => read.issue("early"));
        if (late) {
          starts.subscribe(record);
          const entries = fs.readdirSync;
          let samples = 0;
          mock.method(fs, "readdirSync", (file, ...args) => {
            const names = entries(file, ...args);
            const app = children.find(child => child.spawnargs?.includes("/client"));
            // Inject a busy sample only after real startup helpers have gone.
            // A forced shutdown with another process present cannot prove drain.
            if (app && /^\/proc\/self\/fd\/\d+$/u.test(file) && ++samples >= 2 && !injected
              && names.filter(name => /^\d+$/u.test(name)).sort().join() === "1,2") {
              injected = true;
              queueMicrotask(() => {
                const open = app.stdin.writable;
                app.stdout.emit("data", Buffer.from("{}\n"));
                aborted = open && app.stdin.destroyed;
              });
              return [...names, "999999"];
            }
            return names;
          });
          await assert.rejects(worker.run(f.base));
          assert.ok(samples >= 2 && injected && aborted);
          escalated = children.find(child => child.spawnargs?.includes("/client")).killed;
        } else {
          await worker.run(f.base);
          const report = read();
          assert.deepEqual(Object.keys(report), ["discovery"]);
          const d = report.discovery;
          assert.ok(d.clientVersion && d.profile === "fixture" && d.hooks === "five enabled untrusted");
          assert.equal(d.projectAtStart, "matched");
          assert.ok(d.instructionSource === "matched" && d.mcp === "empty");
          assert.ok(["unreported", "matched"].includes(d.projectOnRead) && d.git === "unreported");
          assert.match(d.requestedModel, /-sol$/u);
          assert.equal(d.configuredModel, d.requestedModel);
          assert.equal(d.requestedEffort, "high");
          assert.equal(d.configuredEffort, d.requestedEffort);
          assert.equal(d.effectiveModel, null);
          assert.equal(d.effectiveEffort, null);
        }
        assert.throws(read);
        f.verifyCheckout();
      } finally {
        if (late) starts.unsubscribe(record);
        mock.restoreAll();
        drained = await worker.dispose();
      }
      // The production abort deadline can expire before real exit evidence.
      // Require proof of escalation and refusal to remove the sealed fixture.
      if (late && !drained) {
        assert.ok(escalated);
        assert.equal(await f.cleanup(), false);
        f.verifyCheckout();
        console.warn("Late output rejected. Client drain unconfirmed after escalation, scratch retained.");
      } else assert.ok(drained);
    }
  } finally { if (drained) assert.ok(await f.cleanup()); }
  console.log("ok   native local project discovery and rejection of late data before release");
}
