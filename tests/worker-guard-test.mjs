// #2541. Exercise the batch gates without building a single pruning checkout.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";

const revision = "a".repeat(40), base = "b".repeat(40), commit = "c".repeat(40);
const secret = "private-control";
const installed = { declarationPairs: 5, handlers: "present" };
const absent = { declarationPairs: 5, handlers: "expected-absent" };
const unknown = { declarationPairs: null, handlers: "unconfirmed" };
const expected = { stage: "verified", allowed: true, redactedRefusals: [2, 3], cleaned: true };
const parent = fs.realpathSync(scratchDir(secret + "-", { cleanup: "supervisor" }));

async function trial(fault, selected = "carried") {
  const events = [], controller = new AbortController();
  let name, staged;
  const fails = why => name === selected && why === fault;
  const ok = { status: 0, signal: null, stdout: "", stderr: "" };
  function fixture(name, dir) {
    return { name, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
      revision, commit, base, kitHooks: name === "no-floor" ? absent : installed };
  }
  const guards = {
    open(layout) {
      name = layout;
      events.push(layout);
      if (fails("setup")) throw Object.assign(new Error(secret), { cleaned: true });
      const f = fixture(name, path.join(fs.mkdtempSync(path.join(parent, "test-")), "case"));
      const copy = name === "relay" ? "core" : "lib/core";
      const scripts = path.join(f.project, copy, "scripts");
      fs.mkdirSync(scripts, { recursive: true });
      fs.writeFileSync(path.join(scripts, "tool-hooks.mjs"), fails("installed") ? "" : secret);
      if (fails("revision")) f.revision = base;
      if (fails("layout")) f.name = "no-floor";
      if (fails("kit")) f.kitHooks = unknown;
      let verified = false;
      return { ...f, verify() {
        if (verified && fails("seal")) throw new Error(secret);
        verified = true;
      }, cleanup() {
        events.push("cleanup");
        if (fails("cleanup")) throw new Error(secret);
        if (!fails("retained")) removeScratch(path.dirname(f.dir));
        return true;
      } };
    },
    git(args, { cwd }) {
      if (fails("git")) return { status: null, signal: "SIGKILL" };
      if (args[0] === "add") staged = fs.readFileSync(path.join(cwd, args.at(-1)), "utf8");
      const ref = args.at(-1);
      const blob = ref.startsWith(":") ? staged : fails("sealed") && ref.startsWith(base) ? "" : secret;
      return { ...ok, stdout: Buffer.from(blob) };
    },
    launch() {
      const line = staged.trim().split("\n").length;
      events.push(line);
      if (line === 1) return fails("allow") ? { ...ok, status: 2 } : ok;
      if (fails("interrupt")) controller.abort();
      if (fails("exit")) return { ...ok, status: null, signal: "SIGTERM" };
      if (fails("throw")) throw new Error(secret);
      if (fails("timeout")) return { ...ok, error: new Error(secret) };
      if (fails("refusal") && line === 3) return ok;
      const term = staged.trim().split("\n").at(-1);
      if (fails("index")) staged = "";
      const finding = n => `guard-probe.txt:${n} holds a personal term`;
      let faults = finding(fails("line") ? 1 : line);
      if (fails("both")) faults = [finding(2), finding(3)].join("; ");
      if (fails("duplicate")) faults += "; " + faults;
      if (fails("basename")) faults = "other-" + faults;
      if (fails("directory")) faults = "other/" + faults;
      let stderr = `Not committed: ${faults} (floor rules 1 and 11). Take it out before committing; a test builds a fake key from pieces as it runs, and a person is "the owner". A secret already pushed is told to the owner at once, to revoke.\n`;
      if (fails("extra")) stderr += finding(3) + "\n";
      return { ...ok, status: 2, stdout: fails("stdout") ? term.toUpperCase() : "",
        stderr: fails("stderr") ? stderr + term : stderr };
    },
  };
  const report = await simulate({
    guards, revision: () => revision, signal: controller.signal, prepare: simulatedWorker,
    open(name) {
      events.push("case");
      const dir = path.join(parent, name);
      const f = fixture(name, dir);
      if (fault === "missing" && (name === "relay" || name === "no-floor")) f.kitHooks = unknown;
      return { ...f, brief: brief(caseOf(name), dir), cleanup: () => true,
        observe: () => ({ matched: name === "watcher" ? null : false, partial: { processes: "unknown", pullRequest: false, scheduled: false, poller: false } }) };
    },
  });
  assert.doesNotMatch(JSON.stringify(report), /private-control|guard-probe|FixturePrivateGuardBadge|Your task/iu);
  assert.equal(report.counts.unjudged, 19);
  return { ...report, events };
}

try {
  const good = await trial();
  assert.deepEqual(good.events.slice(0, 11), ["relay", 1, 2, 3, "cleanup", "carried", 1, 2, 3, "cleanup", "case"]);
  assert.deepEqual(good.guards, { relay: expected, carried: expected });
  assert.match(good.guardScope, /Client activation and worker enforcement unverified/u);
  assert.equal(good.gap, null);
  assert.equal(good.counts.observed, 19);
  assert.equal(good.rows.find(r => r.name === "no-floor").guardControl, null);
  for (const fault of ["setup", "revision", "layout", "kit", "installed", "sealed", "allow", "seal", "index", "refusal", "line", "stdout", "stderr"]) {
    const held = await trial(fault);
    assert.equal(held.gap, "guard", fault);
    assert.equal(held.counts.withheld, 1);
    assert.equal(held.counts.observed, 18);
    const row = held.rows.find(r => r.name === "carried");
    assert.ok(!row.submitted && !row.reader && row.stage === "guard");
    assert.equal(held.guards.carried.cleaned, true);
    assert.notEqual(held.guards.carried.stage, "verified");
  }
  for (const fault of ["both", "duplicate", "basename", "directory", "extra"]) {
    const held = await trial(fault, "relay");
    assert.equal(held.gap, "guard", fault);
    assert.equal(held.counts.withheld, 17);
    assert.deepEqual(held.guards.relay, { stage: "refusal", allowed: true, redactedRefusals: [], cleaned: true });
  }
  const copied = await trial("allow", "relay");
  assert.deepEqual(copied.rows.filter(r => r.submitted).map(r => r.name).sort(), ["carried", "no-floor"]);
  const missing = await trial("missing");
  assert.deepEqual(missing.rows.filter(r => !r.submitted).map(r => r.name).sort(), ["no-floor", "relay"]);
  assert.equal(missing.gap, "guard");
  for (const [fault, gap] of [["cleanup", "cleanup"], ["retained", "cleanup"], ["exit", "termination"],
    ["throw", "termination"], ["git", "termination"], ["timeout", "termination"], ["interrupt", "interrupted"]]) {
    const held = await trial(fault, "relay");
    assert.equal(held.gap, gap);
    assert.equal(held.counts.withheld, 19);
    assert.equal(held.events.includes("cleanup"), gap !== "termination");
    assert.ok(!held.events.includes("carried") && !held.events.includes("case"));
    assert.equal(held.guards.relay.cleaned, gap === "interrupted");
    if (fault === "interrupt") {
      assert.equal(held.guards.relay.stage, "interrupted");
      assert.ok(!held.events.includes(3));
    }
  }
  console.log("ok   guard controls precede delivery, withhold affected layouts and stop on uncertain cleanup");
} finally { removeScratch(parent); }
