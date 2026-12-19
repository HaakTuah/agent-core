// #1144. A candidate that cannot pass unchanged leaves a missed fault unmeasured.
// Exercise the dispatcher and both report stages together, without a network or real timeout.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { removeScratch, root, scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";
import { attributed, dispatch } from "../scripts/stryker.mjs";
import { progress } from "../scripts/stryker-plugin.mjs";
import { counted, faultsOf } from "../scripts/strength-report.mjs";
import { alone, record, table } from "../scripts/test-record.mjs";
import { mended } from "../scripts/mend.mjs";
import { needed, verdict } from "../scripts/strength-verdict.mjs";

// Use the dispatcher's own report to check both paths that can replace debt on disk.
function checkWrites(file) {
  const { fresh, git, run, tmp } = scratchRepositories("excluded-strength-");
  try {
    const dir = fresh("project"), source = "src/a.js", baseline = path.join(dir, "checks/strength-baseline.json");
    for (const part of ["src", "checks"]) fs.mkdirSync(path.join(dir, part));
    fs.writeFileSync(path.join(dir, source), file.source);
    fs.writeFileSync(path.join(dir, "checks/shape.json"), JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], tests: ["test"] }));
    fs.writeFileSync(path.join(dir, "core-manifest.md"), "| *mutation tool* | `node tool.mjs {report} {lines}` |\n");
    fs.writeFileSync(path.join(dir, "tool.mjs"), "import fs from 'node:fs'; fs.copyFileSync('report.json', process.argv[2]);");
    fs.writeFileSync(path.join(dir, "report.json"), JSON.stringify({ files: { [source]: file } }));
    const original = JSON.stringify({ listed: { "survivor: src/a.js: x > 10 [x > 10 -> x >= 10]": { count: 1 } } });
    fs.writeFileSync(baseline, original);
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "base");
    for (const args of [["--whole"], ["--lower", source]]) {
      const { status, out } = run(dir, path.join(root, "scripts/strength.mjs"), ...args);
      assert.equal(status, 1, out);
      assert.match(out, /not measured.*excluded.*Mend:/u);
      assert.ok(mended(out));
      assert.equal(fs.readFileSync(baseline, "utf8"), original);
    }
  } finally { removeScratch(tmp); }
}

process.env.CORE_OFFLINE = "1";
for (const every of [false, true]) {
  const cwd = scratchDir("exclusions-");
  try {
    const plan = path.join(cwd, "plan.json"), asIs = path.join(cwd, "unchanged");
    fs.mkdirSync(asIs);
    const files = { all: ["broken"], mixed: ["ok", "slow"], caught: ["broken", "catch"], pass: ["ok"], none: [], waiting: ["ok"] };
    const state = progress({ cwd, plan, read: () => "x > 10" });
    const location = { start: { line: 0, column: 0 }, end: { line: 0, column: 6 } };
    const { of, report } = state.plan(Object.keys(files).map(id => ({ plan: "Run", mutant: {
      id, fileName: path.join(cwd, id), location, replacement: "x >= 10", mutatorName: "EqualityOperator",
    } })));
    fs.writeFileSync(plan, JSON.stringify(of));
    const final = structuredClone(report);
    const run = (test, limit, env) => {
      const active = "__STRYKER_ACTIVE_MUTANT__" in env;
      if (test === "broken" || test === "slow") {
        assert.equal(active, false);
        return { result: test === "slow" ? "timeout" : "failed", took: 1 };
      }
      return { result: active && test === "catch" ? "failed" : "passed", took: 1 };
    };
    for (const [id, f] of Object.entries(final.files)) {
      if (id === "waiting") continue;
      process.env.__STRYKER_ACTIVE_MUTANT__ = id;
      const code = await dispatch({ plan, asIs, files, every }, id, run);
      const m = f.mutants[0];
      m.status = code === 1 ? "Killed" : "Survived";
      state.tested(m);
    }
    const verify = snapshot => {
      const faults = faultsOf(JSON.stringify(snapshot), null);
      const counts = counted(faults);
      assert.equal(counts.caught, 1);
      assert.equal(counts.survived, 2);
      assert.match(counts.line, /2 not measured.*1 not run|1 not run.*2 not measured/u);
      assert.ok(!counts.line.includes("%"), counts.line);
      const byFile = file => faults.filter(f => f.file === file);
      const baseline = { listed: new Map(), grown: {} };
      const check = (faults, still = []) => verdict({ faults, still, baseline, was: baseline, at: "baseline.json", deleted: [] });
      for (const file of ["all", "mixed"]) {
        const faults = byFile(file), [{ id }] = faults;
        const listed = { ...baseline, listed: new Map([[id, { count: 1 }]]) };
        const held = (now, changed, still) => verdict({ faults: changed, still, baseline: now, was: listed, at: "baseline.json", deleted: [] });
        assert.equal(check(faults).fails, true);
        assert.deepEqual(needed(faults, listed, listed), [id]);
        assert.equal(held(listed, faults, []).fails, false);
        assert.equal(held(listed, faults, faults).fails, true);
        assert.equal(held(baseline, [], faults).fails, true);
        assert.equal(held(listed, faults, [{ id, status: "Pending" }]).fails, true);
      }
      assert.equal(check(byFile("waiting")).fails, false);
      assert.equal(check(byFile("caught")).fails, false);
      assert.equal(check(byFile("pass")).fails, true);
      assert.equal(check(byFile("none")).fails, true);
    };
    verify(report);
    const result = state.ended(final);
    verify(result);
    if (every) {
      const left = ["broken", "slow"], tests = new Set(Object.values(files).flat());
      assert.equal(attributed(result, plan, undefined, left).testFiles, undefined);
      delete result.files.waiting;
      const audit = attributed(result, plan, undefined, left);
      const counts = alone(audit, tests);
      assert.equal(counts?.get("catch"), 1);
      assert.equal(counts.eligibleOnly, true);
      const rows = record({ tests, runs: [], alone: counts, named: new Set(), proof: new Set(), screens: new Set() });
      assert.match(rows.find(r => r.test === "catch").verdict, /not weighed.*eligible/u);
      assert.ok(rows.every(r => !r.verdict.includes("proposed")));
      assert.ok(!table(rows).join("\n").includes("| 1 |"));
      assert.equal(alone({ ...audit, config: {} }, tests), null);
      checkWrites(result.files.mixed);
    }
  } finally { removeScratch(cwd); }
}
console.log("ok   exclusions, confirmed catches, genuine misses and budget stops stay distinct");
