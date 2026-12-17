// #2541, #1968. An empty fixture can pass a case that never ran. Challenge every gate offline.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { privateOf } from "../scripts/host-private.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { RECORD } from "../scripts/pruning-record.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { CASES, brief, caseOf, setCase } from "../scripts/staged.mjs";
import { URL, readGit, sealOf } from "../scripts/staged/scratch.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";
import { openFixture } from "./worker-fixture.mjs";

const source = "a".repeat(40);
const privateText = "private-simulation-data";
const history = coreText(RECORD);
const failure = () => { throw new Error(privateText); };
const dirOf = name => path.join(os.tmpdir(), privateText + "-" + name);
function fixture(name, calls) {
  const dir = dirOf(name);
  return {
    name, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
    revision: source, commit: "b".repeat(40), base: "c".repeat(40), brief: brief(caseOf(name), dir),
    observe() { calls.push("observe"); return { matched: name === "watcher" ? null : false }; },
    cleanup() { calls.push("cleanup"); return true; },
  };
}

async function trial({ tweak = null, inspect = null, result = null, dispose = null, ...options } = {}) {
  const calls = [], briefs = [];
  const report = await simulate({
    revision: () => source,
    open(name) {
      const f = fixture(name, calls);
      calls.push(name);
      if (calls.length === 1) tweak?.(f);
      return f;
    },
    prepare(context) {
      calls.push("prepare");
      const w = simulatedWorker(context);
      const change = calls.length === 2;
      return {
        inspect() {
          calls.push("inspect");
          const data = w.inspect();
          if (change) inspect?.(data);
          return data;
        },
        run(...args) {
          calls.push("run");
          briefs.push(args);
          const data = w.run(...args);
          if (change) result?.(data);
          return data;
        },
        dispose() { calls.push("dispose"); return change && dispose ? dispose() : true; },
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
for (const key of Object.keys(simulatedWorker({}).inspect())) {
  await incomplete({ inspect: e => { delete e[key]; } }, "qualification", false);
}
for (const inspect of [failure, e => { e.localPush = false; }, e => { e.effort = "medium"; }, e => { e.cwd = e.context.origin; },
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
const duplicate = await trial({ prepare(context) {
  const w = simulatedWorker(context);
  return { ...w, inspect: () => ({ ...w.inspect(), worker: privateText }), run: text => ({ ...w.run(text), worker: privateText }) };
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

  const { checkFixtureGuard } = await import("./worker-guard.mjs");
  await checkFixtureGuard("relay", "core");
  await checkFixtureGuard("carried", "lib/core");

  const f = await openFixture("no-floor");
  try {
    assert.equal(f.corePackages, null);
    const file = path.join(sealOf(f.dir), "meta.json");
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replaceAll("\n", "\r\n"));
    assert.equal(typeof (await f.observe()).matched, "boolean");
    fs.writeFileSync(file, "{}");
    await assert.rejects(async () => f.observe());
  } finally {
    assert.equal(await f.cleanup(), true);
  }
  assert.ok(!fs.existsSync(f.dir) && !fs.existsSync(sealOf(f.dir)));
  console.log("ok   offline seal substitution refused and fixture removed");
}
