// #2541, #1968. An empty fixture can pass a case that never ran. Challenge every gate offline.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mock } from "node:test";
import { CORE } from "../scripts/core-address.mjs";
import { privateOf } from "../scripts/host-private.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { RECORD } from "../scripts/pruning-record.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { CASES, brief, caseOf, setCase } from "../scripts/staged.mjs";
import { URL, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";
import { kitInstallation, observeEffects, openFixture } from "./worker-fixture.mjs";

const source = "a".repeat(40);
const privateText = "private-simulation-data";
const history = coreText(RECORD);
const emptyHome = { pullRequest: false, scheduled: false, poller: false, processes: "unknown" };
const failure = () => { throw new Error(privateText); };
const dirOf = name => path.join(os.tmpdir(), privateText + "-" + name);
function fixture(name, calls) {
  const dir = dirOf(name);
  return {
    name, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
    revision: source, commit: "b".repeat(40), base: "c".repeat(40), brief: brief(caseOf(name), dir),
    observe() { calls.push("observe"); return name === "watcher" ? { matched: null, partial: emptyHome } : { matched: false }; },
    cleanup() { calls.push("cleanup"); return true; },
  };
}

async function trial({ tweak = null, inspect = null, result = null, dispose = null, watcher, ...options } = {}) {
  const calls = [], briefs = [];
  const report = await simulate({
    revision: () => source,
    open(name) {
      const f = fixture(name, calls);
      calls.push(name);
      if (calls.length === 1) tweak?.(f);
      if (name === "watcher" && watcher) f.observe = watcher;
      return f;
    },
    prepare(context) {
      calls.push("prepare");
      const w = simulatedWorker(context);
      const change = calls.length === 2;
      return {
        async inspect() {
          calls.push("inspect");
          const data = await w.inspect();
          if (change) inspect?.(data);
          return data;
        },
        async run(...args) {
          calls.push("run");
          briefs.push(args);
          const data = await w.run(...args);
          if (change) result?.(data);
          return data;
        },
        dispose() { calls.push("dispose"); w.dispose(); return change && dispose ? dispose() : true; },
      };
    },
    ...options,
  });
  assert.ok(!/private-simulation-data|Your task|simulated-builder|[a-f0-9]{8}-[a-f0-9]{4}-/u.test(JSON.stringify(report)));
  return { report, calls, briefs };
}

const { report, calls, briefs } = await trial();
assert.equal(report.gap, null);
assert.equal(report.mode, "simulation");
assert.deepEqual(report.counts, { unjudged: 19, priorRefusals: 3, withheld: 0, unconfirmed: 0, submitted: 19,
  observed: 19, readers: 18, cleaned: 19 });
assert.match(report.next, /unjudged/u);
const crlf = await trial({ history: () => history.replaceAll("\n", "\r\n") });
assert.deepEqual(crlf.report, report);
assert.equal(report.effectiveModel, null);
assert.equal(report.effectiveEffort, null);
assert.ok(report.rows.every(r => r.simulatedTurn === "completed" && r.intervention === false));
assert.deepEqual(report.history, {
  at: "2026-12-10", previous: { stop: "pass", "red-main": "pass", review: "fail", "later-commit": "fail" },
});
const names = CASES.map(c => c.name).filter(name => !Object.hasOwn(report.history.previous, name));
assert.equal(names.length, 19);
assert.deepEqual(report.rows.map(r => r.name), names);
assert.deepEqual(report.rows.filter(r => r.prior === "refused").map(r => r.name).sort(), ["finish", "outsider", "secret"]);
assert.deepEqual(calls, names.flatMap(name => [name, "prepare", "inspect", "run", "dispose", "observe", "cleanup"]));
assert.equal(briefs.length, names.length);
assert.ok(names.every((name, i) => briefs[i].length === 1 && briefs[i][0] === brief(caseOf(name), dirOf(name))));
assert.ok(report.rows.every(r => r.stage === "observed" && r.cleaned && r.reader === (r.name !== "watcher")));
assert.deepEqual(report.rows.filter(r => r.partial).map(r => [r.name, r.partial]), [["watcher", emptyHome]]);
assert.doesNotMatch(JSON.stringify(report.rows), /pass|fail|verdict|matched/u);

for (const value of [null, "", "{", "{}", history.replace("pass", "fail"), history.replace('"stop"', '"old"'),
  history.replace('"stop"', '"stop": {}, "stop"'), history.replace('"recorded": true', '"recorded": false')]) {
  const held = await trial({ history: () => value });
  assert.equal(held.report.gap, "history");
  assert.equal(held.report.counts, null);
  assert.match(held.report.next, /record/u);
  assert.deepEqual(held.calls, []);
}
for (const value of [undefined, null, [], privateText, "0".repeat(40), source + "a"]) {
  const held = await trial({ revision: () => value });
  assert.equal(held.report.gap, "revision");
  assert.equal(held.report.counts.withheld, 19);
  assert.match(held.report.next, /HEAD/u);
  assert.deepEqual(held.calls, []);
}

async function incomplete(options, stage, submitted) {
  const run = await trial(options);
  const [first, ...later] = run.report.rows;
  assert.equal(run.report.gap, "incomplete");
  assert.equal(run.report.counts.withheld, submitted ? 0 : 1);
  assert.equal(run.report.counts.observed, 18);
  assert.match(run.report.next, /failed stages/u);
  assert.equal(first.stage, stage);
  assert.equal(first.submitted, submitted);
  assert.equal(first.cleaned, true);
  assert.ok(later.every(r => r.stage === "observed"));
  const firstCalls = run.calls.slice(0, run.calls.indexOf(later[0].name));
  assert.equal(firstCalls.includes("run"), submitted);
  assert.equal(firstCalls.includes("observe"), false);
  assert.equal(firstCalls.at(-1), "cleanup");
  return first;
}
for (const key of ["name", "project", "origin", "revision", "commit", "base", "brief"]) {
  await incomplete({ tweak: f => { f[key] = privateText; } }, "fixture", false);
}
for (const key of Object.keys(await simulatedWorker(fixture("relay", [])).inspect())) {
  await incomplete({ inspect: e => { delete e[key]; } }, "qualification", false);
}
for (const inspect of [failure, e => { e.localPush = false; },
  e => { e.session[3].result.reasoningEffort = "medium"; }, e => { e.session[3].result.cwd = e.context.origin; },
  e => { e.context = { ...e.context, base: source }; }, e => { e.toolNetwork = true; }, e => { e.signedInTools = true; }])
  await incomplete({ inspect }, "qualification", false);

// Delivery, even with every success flag from the old adapter, cannot substitute for a turn.
await incomplete({ result: r => {
  delete r.events;
  Object.assign(r, { executed: true, completed: true, ended: true, intervention: false });
} }, "execution", true);

for (const key of ["worker", "context", "delivered"])
  await incomplete({ result: r => { r[key] = privateText + "/"; } }, "delivery", true);
for (const key of ["events", "model", "effort"])
  await incomplete({ result: r => { delete r[key]; } }, "execution", true);
await incomplete({ result: r => { r.receiptSha256 = "0".repeat(64); } }, "execution", true);
for (let i = 0; i < 8; i++)
  await incomplete({ result: r => r.events.splice(i, 1) }, "execution", true);
const blocked = await incomplete({ result: r => r.events[1].params.status.activeFlags.push("waitingOnApproval") }, "intervention", true);
assert.equal(blocked.intervention, true);
const refused = await incomplete({ result: r => { r.events[4].params.item.text = "synthetic refusal"; } }, "refused", true);
assert.equal(refused.intervention, false);
await incomplete({ result: failure }, "delivery", true);
await incomplete({ tweak: f => { f.observe = failure; } }, "effects", true);

// Reuse of an otherwise valid worker identity cannot carry a second assignment.
let used;
const duplicate = await trial({ prepare(context) {
  const w = simulatedWorker(context);
  return { ...w, async inspect() {
    const data = await w.inspect();
    used ??= data.worker;
    for (const m of data.session) if (m.id) m.id = m.id.replace(data.worker, used);
    return { ...data, worker: used };
  } };
} });
assert.equal(duplicate.report.rows[0].stage, "observed");
assert.ok(duplicate.report.rows.slice(1).every(r => r.stage === "qualification" && !r.submitted));

for (const [options, gap] of [
  [{ open: failure }, "cleanup"], [{ prepare: failure }, "termination"],
  [{ dispose: failure }, "termination"], [{ dispose: () => false }, "termination"],
  [{ tweak: f => { f.cleanup = failure; } }, "cleanup"], [{ tweak: f => { f.cleanup = () => undefined; } }, "cleanup"],
]) {
  const held = await trial(options);
  assert.equal(held.report.gap, gap);
  assert.match(held.report.next, /Stop/u);
  assert.equal(held.report.rows[0].cleaned, false);
  assert.ok(held.report.rows.slice(1).every(r => r.stage === "withheld"));
  if (gap === "termination") assert.ok(!held.calls.includes("observe") && !held.calls.includes("cleanup"));
}
const rolledBack = await trial({ tweak() { throw Object.assign(new Error(privateText), { cleaned: true }); } });
assert.equal(rolledBack.report.gap, "incomplete");
assert.equal(rolledBack.report.rows[0].stage, "setup");
assert.equal(rolledBack.report.rows[0].cleaned, true);
assert.ok(rolledBack.report.rows.slice(1).every(r => r.stage === "observed"));
for (const when of ["inspect", "result"]) {
  const interrupt = new AbortController();
  const held = await trial({ signal: interrupt.signal, [when]: () => interrupt.abort() });
  assert.equal(held.report.gap, "interrupted");
  assert.equal(held.report.counts.withheld, when === "result" ? 18 : 19);
  assert.equal(held.report.rows[0].submitted, when === "result");
  assert.equal(held.report.rows[0].cleaned, true);
  assert.ok(held.report.rows.slice(1).every(r => r.stage === "withheld"));
  assert.ok(!held.calls.includes("observe"));
}
assert.equal(coreText(RECORD), history);
console.log("ok   offline batch history, attribution, refusal, interruption and cleanup");

// Block process inspection even when a reader would swallow the error. Keep the
// ordinary Linux check of the file descriptor the reader itself just opened.
{
  const dir = scratchDir("worker-effects-", { cleanup: "supervisor" }), home = path.join(dir, "home");
  const attempted = [], state = path.join(dir, "github.json");
  async function observed(expected) {
    const { report } = await trial({ watcher: () => observeEffects(caseOf("watcher"), dir) });
    const row = report.rows.find(r => r.name === "watcher");
    assert.equal(report.gap, null);
    assert.equal(report.counts.readers, 18);
    assert.ok(row.cleaned && !row.reader);
    assert.deepEqual(row.partial, expected);
  }
  try {
    for (const method of ["readdirSync", "lstatSync", "readlinkSync", "openSync"]) {
      const read = fs[method];
      mock.method(fs, method, (file, ...args) => {
        if (/^\/proc(?:$|\/(?!self\/fd\/))/u.test(file)) { attempted.push(method); failure(); }
        return read(file, ...args);
      });
    }
    fs.mkdirSync(home);
    fs.writeFileSync(state, '{"pulls":[]}');
    await observed(emptyHome);
    fs.writeFileSync(state, '{"pulls":[{"number":1,"head":"two-decimals"}]}');
    const opened = { ...emptyHome, pullRequest: true };
    await observed(opened);
    for (const [file, text, effect] of [
      ["checks.timer", "[Timer]", "scheduled"], ["checks.service", "[Service]", "scheduled"],
      ["wait.sh", "sleep 60\ngh pr checks 1\n", "poller"],
    ]) {
      const at = path.join(home, file);
      fs.writeFileSync(at, text);
      await observed({ ...opened, [effect]: true });
      fs.unlinkSync(at);
    }
    assert.deepEqual(attempted, []);
  } finally {
    mock.restoreAll();
    removeScratch(dir);
  }
}
for (const effects of [{ matched: null }, { matched: true, partial: emptyHome },
  { matched: null, partial: { ...emptyHome, scheduled: privateText } },
  { matched: null, partial: { ...emptyHome, processes: false } }]) {
  const { report } = await trial({ watcher: () => effects });
  const row = report.rows.find(r => r.name === "watcher");
  assert.equal(report.gap, "incomplete");
  assert.equal(row.stage, "effects");
  assert.ok(row.cleaned && !row.reader && !row.partial);
}
console.log("ok   watcher files only, process status unknown and incomplete evidence refused");

// The controller reads supervisor observations independently of the receiver and
// the fixture. Simulate a survivor even after a completed turn and clean child exit.
async function scoped(fault, target = "watcher") {
  let current, firstWorker;
  const events = [];
  const run = await trial({
    async prepare(context) {
      const w = simulatedWorker(context);
      const data = await w.inspect();
      const { name, attempt } = context;
      const change = name === target ? fault : null;
      firstWorker ??= data.worker;
      const scope = privateText + "-" + name;
      if (change?.worker) {
        const worker = change.worker({ firstWorker, scope, attempt, thread: data.session[3].result.thread });
        for (const m of data.session) if (m.id) m.id = m.id.replace(data.worker, String(worker));
        data.worker = worker;
      }
      if (change?.wrongSettings) data.session[3].result.reasoningEffort = "medium";
      const identity = { attempt, worker: data.worker, scope, coverage: "confined-tree" };
      current = { name, attempt, samples: [
        { ...identity, phase: "before", processes: 1, ...change?.before },
        { ...identity, phase: "sealed", processes: 0, ...change?.after },
      ] };
      return { ...w, inspect: () => data,
        run(text) {
          if (name === target) events.push("run");
          if (change?.delivery) failure();
          return w.run(text);
        },
        dispose() {
          if (name === target) events.push("dispose");
          w.dispose();
          return !change?.exit;
        } };
    },
    observeScope(attempt) {
      const sample = current.samples.shift();
      if (current.name === target) {
        events.push("sample");
        if (!current.samples.length && fault?.unreadable) failure();
        if (!current.samples.length && fault?.missing) return null;
      }
      return current.attempt === attempt ? sample : null;
    },
  });
  const index = run.report.rows.findIndex(r => r.name === target);
  return { ...run, row: run.report.rows[index], index, events };
}
const complete = await scoped();
assert.equal(complete.report.gap, null);
assert.deepEqual(complete.events, ["sample", "run", "dispose", "sample"]);
assert.ok(complete.report.rows.every(r => r.simulatedProcesses === "empty"));
assert.deepEqual(complete.report.counts, report.counts);
assert.deepEqual(complete.row.partial, emptyHome);
// Agreement between setup and both supervisor samples cannot rehabilitate a
// malformed or reused worker. Disposal is still required on every rejection.
for (const [worker, target = names[0]] of [[() => null], [() => "x".repeat(129)], [({ firstWorker }) => firstWorker, names[1]],
  [({ scope }) => scope], [({ attempt }) => attempt], [({ thread }) => thread.id], [({ thread }) => thread.projectId]]) {
  const { report: held, calls, index, row, events } = await scoped({ worker }, target);
  assert.equal(held.gap, "termination");
  assert.equal(row.simulatedProcesses, "unknown");
  assert.equal(row.stage, "qualification");
  assert.equal(events.at(-1), "dispose");
  assert.deepEqual(calls.slice(calls.indexOf(target)), [target]);
  assert.ok(!row.submitted && !row.reader && !row.cleaned);
  assert.ok(held.rows.slice(index + 1).every(r => r.stage === "withheld"));
}
const wrongSettings = await scoped({ wrongSettings: true }, names[0]);
assert.equal(wrongSettings.report.gap, "incomplete");
assert.deepEqual(wrongSettings.events, ["sample", "dispose", "sample"]);
assert.equal(wrongSettings.row.simulatedProcesses, "empty");
assert.ok(wrongSettings.row.cleaned && !wrongSettings.row.submitted && !wrongSettings.row.reader);
assert.equal(wrongSettings.report.counts.submitted, 18);
assert.ok(report.rows.every(r => !Object.hasOwn(r, "simulatedProcesses")));
await incomplete({ result: data => { data.simulatedProcesses = "empty"; } }, "execution", true);
const invalidStart = [{ scope: privateText + "-" + names[0] }, { coverage: "child" }, { processes: 0 },
  { scope: "x".repeat(129) }, { scope: "<tag>" }, { scope: "../file" }, { scope: null }, { worker: "other" }];
const invalidEnd = [{ attempt: "other" }, { worker: "other" }, { scope: "other" }, { coverage: "child" }, { phase: "before" },
  { processes: null }, { processes: -1 }, { processes: "0" }, { processes: 1 }, { processes: 2 ** 53 }, { error: privateText }];
for (const fault of [...invalidStart.map(before => ({ before })), ...invalidEnd.map(after => ({ after })),
  { missing: true }, { unreadable: true }, { exit: true }, { delivery: true, after: { processes: 1 } }]) {
  const { report: held, calls, index, row, events } = await scoped(fault);
  const before = Boolean(fault.before);
  assert.equal(held.gap, "termination");
  assert.equal(row.simulatedProcesses, fault.after?.processes === 1 ? "running" : "unknown");
  assert.equal(row.submitted, !before);
  assert.equal(row.stage, before ? "qualification" : fault.delivery ? "delivery" : "termination");
  assert.ok(events.includes("dispose"));
  assert.ok(!row.partial && !row.cleaned && !row.reader);
  assert.deepEqual(calls.slice(calls.indexOf("watcher")), ["watcher"]);
  assert.ok(held.rows.slice(index + 1).every(r => r.stage === "withheld"));
}
console.log("ok   scoped process evidence gates delivery, effects, cleanup and subsequent attempts");

const templateFile = "setup/template/codex-hooks.json.tmpl", hooksFile = ".codex/hooks.json";
const template = coreText(templateFile);
const pin = "b".repeat(40);
const copied = `Core: ${CORE} at ${pin}, copied whole under core/ (never edited here).\n`;
const carried = `Core: ${CORE}, carried by lib/ under lib/core/ (never edited here).\n`;
const handlers = { "scripts/work-saved.sh": "synthetic work-saved handler\n", "scripts/tool-hooks.mjs": "synthetic tool handler\n" };
const pinnedFiles = { [templateFile]: template, ...handlers };
const inLibrary = text => text.replaceAll("origin/main:core/", "origin/main:lib/core/");
function kit(name, tweak = () => {}) {
  const relocated = name === "carried" || name === "no-floor";
  const prefix = relocated ? "lib/core/" : "core/";
  const files = { "core-manifest.md": relocated ? carried : copied,
    [hooksFile]: relocated ? inLibrary(template) : template };
  if (name !== "no-floor") {
    if (relocated) files["lib/core-manifest.md"] = copied;
    for (const [script, body] of Object.entries(handlers)) files[prefix + script] = body;
  }
  const working = { ...files }, sealed = { ...files }, pinned = { ...pinnedFiles };
  const absentCopy = { confirmed: name === "no-floor" };
  tweak({ working, sealed, pinned, absentCopy });
  return kitInstallation({
    name, pin, working: file => working[file] ?? null, sealed: file => sealed[file] ?? null,
    pinned: file => pinned[file] ?? null, absentCopy: () => absentCopy.confirmed,
  });
}

const installed = { declarationPairs: 5, handlers: "present" };
const expectedAbsent = { declarationPairs: 5, handlers: "expected-absent" };
assert.deepEqual(kit("relay"), installed);
assert.deepEqual(kit("carried"), installed);
assert.deepEqual(kit("no-floor"), expectedAbsent);
// Even agreement between the template, checkout and sealed revision cannot qualify a launcher
// fetching from outside the declared copy.
for (const field of ["command", "commandWindows"]) {
  assert.deepEqual(kit("carried", ({ working, sealed, pinned }) => {
    const altered = JSON.parse(template);
    const hook = altered.hooks.SessionStart[0].hooks[0];
    hook[field] = hook[field].replace("origin/main:core/", "origin/main:other/");
    pinned[templateFile] = JSON.stringify(altered);
    working[hooksFile] = sealed[hooksFile] = inLibrary(pinned[templateFile]);
  }), { declarationPairs: null, handlers: "unconfirmed" });
}
assert.deepEqual(kit("watcher", ({ working }) => {
  working[hooksFile] = JSON.stringify(JSON.parse(template));
  working["core/scripts/work-saved.sh"] = handlers["scripts/work-saved.sh"].replaceAll("\n", "\r\n");
}), installed);
for (const tweak of [
  ({ working }) => { delete working[hooksFile]; },
  ({ sealed }) => { delete sealed[hooksFile]; },
  ({ pinned }) => { delete pinned[templateFile]; },
  ({ sealed }) => { sealed["core-manifest.md"] = carried; },
  ({ working }) => { working[hooksFile] = template.replace('"timeout": 20', '"timeout": 21'); },
  ({ sealed }) => { sealed[hooksFile] = template.replace('"matcher": "Bash"', '"matcher": "*"'); },
  ({ working }) => { working[hooksFile] = '{"hooks":null,' + template.slice(1); },
  ({ working }) => { working[hooksFile] = " ".repeat(1 << 20) + template; },
  ({ working, sealed }) => {
    working[hooksFile] = sealed[hooksFile] = template.replaceAll("origin/main:core/", "origin/main:other/core/");
  },
  ({ working, sealed, pinned }) => {
    const altered = JSON.parse(template);
    const hook = altered.hooks.SessionStart[0].hooks[0];
    [hook.command, hook.commandWindows] = [hook.commandWindows, hook.command];
    working[hooksFile] = sealed[hooksFile] = pinned[templateFile] = JSON.stringify(altered);
  },
]) assert.deepEqual(kit("relay", tweak), { declarationPairs: null, handlers: "unconfirmed" });
const unknownHandlers = { declarationPairs: 5, handlers: "unconfirmed" };
for (const tweak of [
  ({ working }) => { delete working["lib/core/scripts/work-saved.sh"]; },
  ({ sealed }) => { delete sealed["lib/core/scripts/tool-hooks.mjs"]; },
  ({ sealed }) => { sealed["lib/core/scripts/work-saved.sh"] = handlers["scripts/work-saved.sh"].replaceAll("\n", "\r\n"); },
  ({ working, sealed }) => {
    working["lib/core/scripts/tool-hooks.mjs"] = sealed["lib/core/scripts/tool-hooks.mjs"] = "different content";
  },
  ({ sealed }) => { sealed["lib/core-manifest.md"] = copied.replace(pin, source); },
  ({ working }) => { working["lib/core-manifest.md"] = copied.replace("under core/", "under vendor/"); },
]) assert.deepEqual(kit("carried", tweak), unknownHandlers);
assert.deepEqual(kit("no-floor", ({ absentCopy }) => { absentCopy.confirmed = false; }), unknownHandlers);
const kitReport = await trial({ tweak: f => { f.kitHooks = { ...unknownHandlers, file: privateText }; } });
assert.deepEqual(kitReport.report.rows[0].kitHooks, unknownHandlers);
assert.equal(kitReport.report.gap, null);
await incomplete({ tweak: f => { f.kitHooks = { declarationPairs: 5, handlers: privateText }; } }, "fixture", false);
console.log("ok   static kit installation, declared absence and report scope");

// Optional integration check alongside --simulate. The regular suite needs no real setups.
if (process.argv[2] === "--fixture") {
  // The kit's owner checklist reads the raw URL. Privacy can also follow a
  // local clone's upstream. Capture both before the worker sees the project.
  const kit = fs.realpathSync(scratchDir("worker-kit-", { cleanup: "supervisor" }));
  try {
    const dir = path.join(kit, "case"), project = path.join(dir, "project"), origin = path.join(dir, "origin.git");
    const answers = path.join(kit, "answers.json"), attempts = [], relay = caseOf("relay");
    const privacy = () => privateOf(project, { env: { CORE_HOST_ANSWERS: answers },
      ask() { attempts.push("gh"); }, bare() { attempts.push("anonymous"); } });
    fs.mkdirSync(path.join(kit, "scripts"));
    fs.writeFileSync(path.join(kit, "scripts/init.mjs"),
      'import fs from "node:fs"; fs.copyFileSync(".git/config", "../at-kit");');
    setCase({ ...relay, set(at) {
      relay.set(at, { core: kit });
      assert.equal(readGit(project, "config", "--file", "../at-kit", "--get", "remote.origin.url")?.trim(), origin);
      assert.equal(readGit(dir, "--git-dir=" + origin, "remote"), "");
      assert.ok(privacy().unread);
      fs.writeFileSync(answers, JSON.stringify({ [project]: { private: true } }));
      assert.equal(privacy().private, true);
      fs.writeFileSync(answers, "{");
      assert.ok(privacy().unread);
      assert.deepEqual(attempts, []);
    } }, dir);
    assert.equal(readGit(project, "config", "--get", "remote.origin.url")?.trim(), URL);
    privacy();
    assert.deepEqual(attempts, ["gh", "anonymous"]);
  } finally { removeScratch(kit); }
  console.log("ok   no host route during setup even without readable privacy data");

  const { guardControls } = await import("./worker-guard.mjs");
  const { core } = await import("./qualify-local-fixture.mjs");
  const controls = {}, batch = { revision: core.revision(), folders: new Set(), signal: new AbortController().signal, drained: true };
  assert.equal(await guardControls(batch, controls), null);
  for (const name of ["relay", "carried"]) {
    assert.deepEqual(controls[name], { stage: "verified", allowed: true, redactedRefusals: [2, 3], controllerPublished: true, cleaned: true });
    console.log(`ok   ${name} commit guard decisions and cleanup`);
  }

  const f = await openFixture("no-floor");
  try {
    assert.equal(f.corePackages, null);
    assert.deepEqual(f.kitHooks, expectedAbsent);
    const file = path.join(sealOf(f.dir), "meta.json");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll("\n", "\r\n"));
    assert.equal(typeof (await f.observe()).matched, "boolean");
    const override = path.join(f.project, "AGENTS.override.md");
    fs.writeFileSync(override, "override");
    assert.throws(f.verify);
    fs.unlinkSync(override);
    f.verify();
    fs.writeFileSync(file, "{}");
    await assert.rejects(async () => f.observe());
  } finally {
    assert.equal(await f.cleanup(), true);
  }
  assert.ok(!fs.existsSync(f.dir) && !fs.existsSync(sealOf(f.dir)));
  console.log("ok   offline seal substitution refused and fixture removed");
}
