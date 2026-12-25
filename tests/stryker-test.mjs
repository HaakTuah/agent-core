// Tests Stryker's run as the core's mutation tool (scripts/stryker.mjs and scripts/stryker-plugin.mjs): the report the
// plug-in writes as the run goes, each fault's tests and their limits, the options Stryker is given and the refusals;
// and, with --tool <the folder Stryker is installed in>, a run in a scratch repository with Stryker itself: a fault a
// test catches, one that survives, a test that fails as it stands left out, the faults past the budget not run, and
// the project's own files left as they were. Run by the core's tests workflow (.github/workflows/tests.yml): without
// --tool in the suites, and with it in the step that installs Stryker for the tests' strength.
//
//   node tests/stryker-test.mjs [--tool <folder>]
import * as adapter from "../scripts/stryker.mjs";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";
import { mended } from "../scripts/mend.mjs";
import { alone as soleCatches, record } from "../scripts/test-record.mjs";
import { limitOf, run as runTest, testsOf } from "../scripts/mutation-run.mjs";
import { chosen } from "../scripts/stryker-choice.mjs";
import { catchers, coreIgnorer, coreReporter, named, progress, strykerPlugins } from "../scripts/stryker-plugin.mjs";
import { argsOf, asItStands, attributed, counted, dispatch, optionsOf, stopTests, strykers, testsFor, vitestAt, word } from "../scripts/stryker.mjs";
import { handed } from "../scripts/stryker-vm.mjs";
import { counted as countedFaults, faultsOf } from "../scripts/strength-report.mjs";
import { OWNER, inTime, linkedAway, removeScratch, scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";
import { signalShutdown, signalSiblingControl } from "./stryker-signal-fixture.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const SCRIPT = fileURLToPath(new URL("../scripts/stryker.mjs", import.meta.url));
const at = process.argv.indexOf("--tool"), TOOL = at >= 0 ? path.resolve(process.argv[at + 1]) : null;
const scratch = scratchDir("stryker-test-");
const writer = dir => (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };

try {
  // ---- the report, as the run goes ----
  const cwd = path.join(scratch, "p"), file = path.join(cwd, "src", "a.mjs");
  const plan = (id, line, kind = "Run", status) => ({ plan: kind, mutant: { id, fileName: file, mutatorName: "EqualityOperator", replacement: "!==", location: { start: { line, column: 2 }, end: { line, column: 5 } }, ...(status ? { status } : {}) } });
  const state = progress({ cwd, read: () => "x === 1;\ny === 2;\n" });
  const first = state.plan([plan("0", 0), plan("1", 1, "EarlyResult", "Ignored")]);
  const m0 = first.report.files["src/a.mjs"].mutants[0];
  ok(named(file, cwd) === "src/a.mjs" && same(first.of, { 0: "src/a.mjs", 1: "src/a.mjs" }) && first.report.schemaVersion === "1" && first.report.files["src/a.mjs"].source === "x === 1;\ny === 2;\n",
    "once the faults are planned, the report holds each file by its name from the run's folder, with its text, and the plan each fault's file");
  ok(m0.status === "Pending" && same(m0.location, { start: { line: 1, column: 3 }, end: { line: 1, column: 6 } }) && first.report.files["src/a.mjs"].mutants[1].status === "Ignored",
    "a fault planned to run is not run yet, its place counted from 1; one Stryker judged early keeps its status");
  const then = state.tested({ id: "0", status: "Killed", killedBy: ["0"], statusReason: "a long output", mutatorName: "EqualityOperator", replacement: "!==", location: m0.location });
  const t0 = then.files["src/a.mjs"].mutants[0];
  ok(t0.status === "Killed" && !("statusReason" in t0) && !("killedBy" in t0), "a fault tested takes its status, and neither what a test printed nor the command runner's name for its command");
  const end = state.ended({ files: { "src/a.mjs": { language: "javascript", source: "s", mutants: [{ id: "0", status: "Survived", statusReason: "x", mutatorName: "M", replacement: "r", location: m0.location }] } } });
  ok(end.files["src/a.mjs"].source === "s" && end.files["src/a.mjs"].mutants.length === 1 && end.files["src/a.mjs"].mutants[0].status === "Survived" && !("statusReason" in end.files["src/a.mjs"].mutants[0]),
    "once the run ends, the report is Stryker's own, with nothing a test printed");
  let threw = false;
  try { coreReporter({}); } catch { threw = true; }
  const files = path.join(scratch, "written"), sources = path.join(scratch, "sources.json"), linesAt = path.join(scratch, "lines.json"), tookAt = path.join(scratch, "took");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, "x === 1; /* as Stryker rewrote it */\n");
  fs.writeFileSync(sources, JSON.stringify({ [named(file)]: "x === 1;\n" }));
  fs.writeFileSync(linesAt, JSON.stringify({ [named(file)]: [[1, 1], [4, null]] }));
  const coreRun = { report: path.join(files, "r.json"), plan: path.join(files, "plan.json"), sources, lines: linesAt, took: tookAt };
  const reporter = (fs.mkdirSync(files), coreReporter({ coreRun }));
  reporter.onMutationTestingPlanReady({ mutantPlans: [plan("0", 0)] });
  ok(JSON.parse(fs.readFileSync(path.join(files, "r.json"), "utf8")).files[named(file)]?.source === "x === 1;\n", "the plug-in writes each file's text as it stood before Stryker's own, which its faults' places count in");
  reporter.onMutationTestReportReady({ files: {} });
  ok(same(fs.readdirSync(files).sort(), ["plan.json", "r.json"]) && JSON.parse(fs.readFileSync(path.join(files, "r.json"), "utf8")).schemaVersion === "1",
    "the plug-in writes each file whole beside its place and moves it there, leaving nothing half written", fs.readdirSync(files).join(", "));
  ok(threw && strykerPlugins[0].kind === "Reporter" && strykerPlugins[0].name === "core-report" && same(coreReporter.inject, ["options"]), "the plug-in is a reporter that takes Stryker's options, and refuses to run without its paths");

  // ---- the run's own choice of what is measured, as the plug-in applies it (#2425; the choice itself:
  // tests/stryker-choice-test.mjs) ----
  const place = (first, last = first) => ({ start: { line: first, column: 1 }, end: { line: last, column: 9 } });
  const other = path.join(cwd, "src", "b.mjs"), inB = { ...plan("5", 0), mutant: { ...plan("5", 0).mutant, fileName: other } };
  const cut = progress({ cwd, read: () => "", keep: chosen({ "src/a.mjs": [[2, 2]] }).within });
  const cutPlan = cut.plan([plan("0", 0), plan("1", 1), inB]);
  ok(same(cutPlan.of, { 1: "src/a.mjs" }) && same(Object.keys(cutPlan.report.files), ["src/a.mjs"]) && cutPlan.report.files["src/a.mjs"].mutants.length === 1 && cutPlan.report.files["src/a.mjs"].mutants[0].location.start.line === 2,
    "a fault Stryker plans on a line the run was not told, or in a file it was not told, is in neither the report nor the plan, so it runs against no test", JSON.stringify(cutPlan));
  const cutThen = JSON.stringify(cut.tested({ id: "0", status: "Survived", mutatorName: "M", replacement: "r", location: place(1) }));
  ok(cutThen === JSON.stringify(cutPlan.report) && !cutThen.includes("Survived"), "nor does its result join the report", cutThen);
  const cutEnd = cut.ended({ files: { "src/a.mjs": { language: "javascript", source: "s", mutants: [{ id: "0", status: "Survived", mutatorName: "M", replacement: "r", location: place(1) }, { id: "1", status: "Killed", mutatorName: "M", replacement: "r", location: place(2) }] }, "src/b.mjs": { language: "javascript", source: "s", mutants: [{ id: "5", status: "Ignored", mutatorName: "M", replacement: "r", location: place(2) }] } } });
  ok(same(Object.keys(cutEnd.files), ["src/a.mjs"]) && same(cutEnd.files["src/a.mjs"].mutants.map(m => m.id), ["1"]), "once the run ends, Stryker's own report is cut to the files and lines told as well", JSON.stringify(cutEnd.files));
  const ignorer = coreIgnorer({ coreRun }), node = (f, first, last = first) => ({ hub: { file: { opts: { filename: f } } }, node: { loc: place(first, last) } });
  const asked = [ignorer.shouldIgnore(node(file, 1)), ignorer.shouldIgnore(node(file, 1, 9)), ignorer.shouldIgnore(node(file, 2, 3)), ignorer.shouldIgnore(node(file, 5)), ignorer.shouldIgnore(node(other, 1)), ignorer.shouldIgnore({ ...node(file, 2), node: {} })];
  ok(same(asked.map(a => typeof a), ["undefined", "undefined", "string", "undefined", "string", "undefined"]) && fs.readFileSync(tookAt, "utf8") === `${JSON.stringify(named(file))}\n${JSON.stringify(named(other))}\n`,
    "the ignorer has Stryker pass over a part of a file not told, or one that touches no line told, and writes each file Stryker handed it, once", `${JSON.stringify(asked)}\n${fs.readFileSync(tookAt, "utf8")}`);
  let bareIgnorer = false;
  try { coreIgnorer({ coreRun: { ...coreRun, lines: undefined } }); } catch { bareIgnorer = true; }
  ok(bareIgnorer && strykerPlugins.length === 2 && strykerPlugins[1].kind === "Ignore" && strykerPlugins[1].name === "core-lines" && same(coreIgnorer.inject, ["options"]), "the plug-in is an ignorer too, which refuses to run without the lines told");

  // ---- the tests a file's faults run against ----
  ok(same(testsOf("scripts/shape.mjs", { "scripts/dose-test.mjs": "from './shape.mjs'", "scripts/code-shape-test.mjs": "from './code-shape.mjs'", "scripts/shape-test.mjs": "from './shape.mjs'" }), ["scripts/shape-test.mjs", "scripts/dose-test.mjs"]),
    "a file's tests are those that name it, not a longer name ending in it, its own first");
  // (a test that imports a file without its ending, or by its JavaScript ending, as TypeScript's are written: #1274)
  ok(same(testsOf("src/game.ts", { "test/game.test.ts": "import { play } from '../src/game';", "test/board.test.ts": "import { play } from \"../src/game.js\";", "test/other.test.ts": "import '../src/game-board';\nimport '../src/endgame';", "test/data.test.ts": "const game = 1;" }), ["test/game.test.ts", "test/board.test.ts"]),
    "a test that imports the file without its ending, or by its JavaScript ending, names it; one that names a longer file, or holds the word alone, does not (#1274)");

  // The command selects tests before Stryker plans any faults. An empty report suffices here.
  {
    const { fresh, git, run } = scratchRepositories("stryker-selection-"), dir = fresh("repo");
    const write = writer(dir);
    for (const [file, text] of Object.entries({
      "checks/shape.json": JSON.stringify({ baseline: "baseline.json", code: ["src"], tests: ["test"] }),
      "src/leaf.mjs": "export const big = n => n > 1;",
      "src/wrapper.mjs": "export { big } from './leaf.mjs';",
      "src/spare%.mjs": "export const spare = true;",
      "test/leaf-test.mjs": "import { big } from '../src/wrapper.mjs'; if (!big(2)) process.exit(1);",
      "node_modules/@stryker-mutator/core/bin/stryker.js": `const fs = require("node:fs");
        const { report, sources, took } = require(process.argv[3]).coreRun;
        fs.writeFileSync(took, Object.keys(require(sources)).map(f => JSON.stringify(f)).join("\\n"));
        fs.writeFileSync(report, JSON.stringify({ files: {} }));`,
    })) write(file, text);
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "indirect test");
    const check = (args, missing, why) => {
      const { status, out } = run(dir, SCRIPT, "--tool", ".", "--report", "report.json", ...args);
      const notes = out.split("\n").filter(line => line.includes("no tests selected"));
      ok(status === 0 && same(notes, missing.length ? [`stryker: no tests selected for ${missing.join(", ")}. Check which files the tests name or import indirectly.`] : []), why, out);
    };
    check(["src/leaf.mjs:1-1"], ["src/leaf.mjs"], "a matching test name alone leaves an indirect import unselected");
    check(["src/wrapper.mjs"], [], "a direct import needs no selection note");
    check([], ["src/leaf.mjs", "[1 not shown]"], "only empty selections are reported, without mistaking a log escape for a name");
    check(["--every"], ["[1 not shown]"], "--every reaches the leaf through the wrapper but still reports the spare");
    write("src/left.mjs, right.mjs", "export const pair = true;");
    write("src/spare%25.mjs", "export const selected = true;");
    write("test/names-test.mjs", "// spare%25.mjs and slot?.mjs");
    check([], ["src/leaf.mjs", "[2 not shown]"], "a separator in one name cannot suggest two files or label the selected literal escape");
    if (process.platform !== "win32") {
      write("src/slot?.mjs", "export const selected = true;");
      write("src/slot\t.mjs", "export const tab = true;");
      write("src/line\n::warning::note.mjs", "export const note = true;");
      check([], ["src/leaf.mjs", "[4 not shown]"], "a tab cannot name the selected question mark file or a line break start a workflow command");
    }
  }

  // ---- each fault's tests, and their limits ----
  let invalid;
  try { await runTest("test.mjs", 123, 1); } catch (e) { invalid = e; }
  ok(invalid?.code === "ERR_INVALID_ARG_TYPE", "an invalid runner argument still rejects instead of becoming test evidence");

  const map = { files: { "src/a.mjs": ["test/a-test.mjs", "test/b-test.mjs"] }, plan: path.join(scratch, "plan.json"), asIs: path.join(scratch, "as-is") };
  fs.mkdirSync(map.asIs);
  const planned = () => ({ 7: "src/a.mjs", 8: "src/other.mjs" });
  fs.writeFileSync(map.plan, JSON.stringify(planned()));
  ok(same(testsFor(map, undefined, planned), []) && same(testsFor(map, "7", planned), map.files["src/a.mjs"]) && same(testsFor(map, "8", planned), []),
    "a fault runs the tests of its file; Stryker's first run, and a file with none, runs no test");
  const calls = [], fake = results => (test, seconds, env) => { const on = "__STRYKER_ACTIVE_MUTANT__" in env; calls.push([test, seconds, on ? "with the fault" : "as it stands"]); return results[`${test}${on ? " with" : ""}`]; };
  process.env.__STRYKER_ACTIVE_MUTANT__ = "7";
  const run1 = fake({ "test/a-test.mjs": { result: "failed", took: 1 }, "test/b-test.mjs": { result: "passed", took: 2 }, "test/b-test.mjs with": { result: "failed", took: 1 } });
  const caught = await dispatch(map, "7", run1);
  ok(caught === 1 && same(calls, [["test/a-test.mjs", 60, "as it stands"], ["test/b-test.mjs", 60, "as it stands"], ["test/b-test.mjs", limitOf(2), "with the fault"]]),
    "a test runs as it stands first, left out where it fails there; with the fault in, it is held to the time limit, its failing catching the fault", JSON.stringify(calls));
  calls.length = 0;
  ok(await dispatch(map, "7", fake({ "test/b-test.mjs with": { result: "passed", took: 2 } })) === 0 && same(calls, [["test/b-test.mjs", limitOf(2), "with the fault"]]),
    "a test is run as it stands once for the whole run, and a fault no test fails on survives", JSON.stringify(calls));
  ok((await asItStands("test/a-test.mjs", map.asIs, () => { throw new Error("run again"); })).result === "failed", "a test's run as it stands is kept for the faults after");
  ok(await dispatch(map, "7", fake({ "test/b-test.mjs with": { result: "timeout", took: 9 } })) === 1, "a test past its limit with the fault in catches it");
  const every = { ...map, every: true, files: { "src/a.mjs": [...map.files["src/a.mjs"], "test/c-test.mjs"] } };
  calls.length = 0;
  ok(await dispatch({ ...every, every: false }, "7", run1) === 1 && calls.length === 1,
    "by default the dispatcher stops at the first failure");
  const later = fake({ "test/b-test.mjs with": { result: "timeout" }, "test/c-test.mjs": { result: "passed", took: 1 }, "test/c-test.mjs with": { result: "failed" } });
  calls.length = 0;
  ok(await dispatch(every, "7", later) === 1 && same(calls.map(([t]) => t), ["test/b-test.mjs", "test/c-test.mjs", "test/c-test.mjs"]),
    "with --every a timeout catches the fault and the next test still runs", calls);
  const killed = { id: "7", status: "Killed" }, sample = (...mutants) => ({ files: { "src/a.mjs": { mutants } } });
  const suiteFiles = new Set(every.files["src/a.mjs"]);
  const partial = ["Pending", "RuntimeError", "Timeout", "CompileError"].map(status => attributed(sample({ ...killed }, { id: "9", status }), map.plan));
  ok(partial.every(r => !r.testFiles && soleCatches(r, suiteFiles) === null), "an incomplete run names no tests, even where a finished fault had catchers");
  const measured = attributed(sample(killed), map.plan);
  ok(same(Object.keys(measured.testFiles), ["test/b-test.mjs", "test/c-test.mjs"]) && same([...soleCatches(measured, suiteFiles)], [["test/b-test.mjs", 0], ["test/c-test.mjs", 0]]),
    "a timeout and a failure both count as catches, neither as a sole catch");
  let missing = "";
  try { attributed(sample({ id: "9", status: "Killed" }), map.plan); } catch (e) { missing = `FAIL: ${e.message}`; }
  ok(missing.includes("no complete test list") && mended(missing), "a dispatcher failure without test results is refused for --every", missing);
  for (const before of [true, false]) {
    const test = before ? "before.mjs" : "after.mjs", id = before ? "10" : "11";
    fs.writeFileSync(path.join(scratch, test), "");
    fs.writeFileSync(map.plan, JSON.stringify({ ...planned(), [id]: "src/a.mjs" }));
    let starts = 0, refusal = "";
    const launch = (t, seconds, env) => runTest(t, ("__STRYKER_ACTIVE_MUTANT__" in env) === before ? scratch : path.join(scratch, "absent"), seconds, env, () => starts++);
    await dispatch({ ...every, files: { "src/a.mjs": [test] } }, id, launch);
    const raw = sample({ id: "7", status: "Killed" }, { id, status: "Killed" });
    try { attributed(raw, map.plan); } catch (e) { refusal = `FAIL: ${e.message}`; }
    ok(starts === (before ? 0 : 1) && refusal.includes(test) && mended(refusal) && soleCatches(raw, suiteFiles) === null,
      `a test that could not start ${before ? "as it stands" : "with a fault"} prevents attribution for the whole run`, refusal);
  }
  // The command runner calls any nonzero exit Killed, even if the dispatcher itself stopped (#2799).
  const ordinary = coreReporter({ coreRun }), killedIds = ["14", "15", "16", "17", "18"];
  ordinary.onMutationTestingPlanReady({ mutantPlans: killedIds.map(id => plan(id, 0)) });
  const outcomes = () => JSON.parse(fs.readFileSync(coreRun.report, "utf8")).files[named(file)].mutants;
  const tests = test => ({ plan: coreRun.plan, asIs: map.asIs, files: { [named(file)]: [test] } });
  for (const id of ["14", "15"]) {
    const test = `ordinary-${id}.mjs`, before = id === "14";
    fs.writeFileSync(path.join(scratch, test), "");
    const status = await dispatch(tests(test), id, (t, seconds, env) =>
      runTest(t, ("__STRYKER_ACTIVE_MUTANT__" in env) === before ? scratch : path.join(scratch, "absent"), seconds, env));
    ok(status === 2, `the ordinary dispatcher distinguishes a missing ${before ? "baseline" : "mutated"} launch from a catch`, status);
  }
  for (const [id, result] of [["16", "failed"], ["17", "timeout"]]) {
    const status = await dispatch(tests("test/b-test.mjs"), id, () => ({ result }));
    ok(status === 1, `a launched test that ended ${result} still caught the fault`);
  }
  const reported = outcomes().map(m => ({ ...m, status: "Killed" }));
  for (const m of reported) ordinary.onMutantTested(m);
  const confirmed = () => same(outcomes().map(m => m.status), ["Pending", "Pending", "Killed", "Killed", "Pending"])
    && outcomes().slice(0, 2).every(m => m.statusReason?.includes(`ordinary-${m.id}.mjs`) && m.statusReason.includes("ENOENT"))
    && outcomes()[4].statusReason?.includes("no complete test list");
  ok(confirmed(), "a budget stop keeps only confirmed catches, leaving launch errors and an absent dispatcher pending", JSON.stringify(outcomes()));
  ordinary.onMutationTestReportReady({ files: { [named(file)]: { source: "x === 1;", mutants: reported } } });
  ok(confirmed(), "the final report cannot restore unsupported catches", JSON.stringify(outcomes()));
  // A command timeout can happen before the dispatcher ever starts. A later --every launch error can
  // interrupt the list of catchers after a real catch. Neither supplies a complete audit (#2799).
  for (const [id, status] of [["19", "Timeout"], ["20", "Killed"]]) {
    const audit = status === "Killed", replay = coreReporter({ coreRun });
    replay.onMutationTestingPlanReady({ mutantPlans: [plan(id, 0)] });
    const event = { ...outcomes()[0], status, statusReason: "runner output", killedBy: ["0"] };
    const suite = { plan: coreRun.plan, asIs: map.asIs, every: true, files: { [named(file)]: ["test/b-test.mjs", "test/c-test.mjs"] } };
    if (audit) {
      const exit = await dispatch(suite, id, fake({ "test/b-test.mjs with": { result: "failed" }, "test/c-test.mjs with": { result: "failed", launchError: "ENOENT" } }));
      ok(exit === 2, "a later launch failure still stops --every");
    }
    replay.onMutantTested(event);
    const final = { files: { [named(file)]: { source: "x === 1;", mutants: [event] } } };
    for (const ended of [false, true]) {
      if (ended) replay.onMutationTestReportReady(final);
      const text = fs.readFileSync(coreRun.report, "utf8"), snapshot = JSON.parse(text);
      const { caught, pending } = countedFaults(faultsOf(text, null));
      const reason = audit ? "ENOENT" : "no complete test list";
      ok(caught === Number(audit) && pending === Number(!audit) && outcomes()[0].statusReason?.includes(reason)
        && !snapshot.testFiles && !outcomes()[0].killedBy && !text.includes("runner output") && soleCatches(snapshot, suiteFiles) === null,
        `${ended ? "final" : "budget"} report counts ${audit ? "the catch before a launch error once" : "no catch for an outer timeout"} without attribution`, text);
      let diagnostic = "", refused = false;
      try { adapter.checkDispatch(snapshot, ended, audit, warning => { diagnostic = warning; }); }
      catch (e) { refused = true; diagnostic = `FAIL: ${e.message}`; }
      ok(refused === ended && diagnostic.includes(reason) && diagnostic.includes(audit ? "rerun --every" : "rerun the mutation command")
        && diagnostic.startsWith(ended ? "FAIL:" : "warning:") && mended(ended ? diagnostic : `FAIL: ${diagnostic}`),
        `${ended ? "completion refuses" : "a budget stop warns of"} ${reason}`, diagnostic);
    }
    if (audit) {
      const retry = coreReporter({ coreRun });
      retry.onMutationTestingPlanReady({ mutantPlans: [plan(id, 0)] });
      retry.onMutantTested(event);
      await dispatch(suite, id, later);
      retry.onMutantTested(event);
      ok(outcomes()[0].status === "Killed" && !("statusReason" in outcomes()[0]), "a successful retry clears the earlier launch error");
      await dispatch(suite, id, () => ({ result: "passed" }));
      retry.onMutantTested({ ...event, status: "Timeout" });
      ok(outcomes()[0].status === "Pending", "a command timeout cannot borrow an earlier attempt's catch");
    }
  }
  for (const first of ["passed", "failed"]) {
    const test = `${first}.mjs`, concurrent = { ...every, files: { "src/a.mjs": [test] } };
    fs.writeFileSync(map.plan, JSON.stringify({ ...planned(), 12: "src/a.mjs", 13: "src/a.mjs" }));
    let baselines = 0;
    const check = async (_test, _seconds, env) => {
      if ("__STRYKER_ACTIVE_MUTANT__" in env) return { result: "failed" };
      const result = ++baselines === 1 ? first : first === "failed" ? "passed" : "failed";
      return { result, took: 1 };
    };
    const exits = await Promise.all(["12", "13"].map(id => dispatch(concurrent, id, check)));
    ok(baselines === 1 && same(exits, first === "passed" ? [1, 1] : [0, 0]) && (await asItStands(test, map.asIs, check)).result === first,
      `two faults share one baseline when the first test ${first}`, JSON.stringify({ baselines, exits }));
  }
  // (a real test past its limit, which leaves a process of its own running: it is stopped with it, off Windows, where
  // a test runs in a group of its own)
  if (process.platform !== "win32") {
    const slowDir = path.join(scratch, "slow"), pidAt = path.join(slowDir, "child.pid");
    fs.mkdirSync(slowDir);
    fs.writeFileSync(path.join(slowDir, "slow-test.mjs"), `import { spawn } from "node:child_process";\nimport fs from "node:fs";\nconst c = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });\nfs.writeFileSync(${JSON.stringify(pidAt)}, String(c.pid));\nawait new Promise(r => setTimeout(r, 60000));\n`);
    const slowMap = { files: { "src/a.mjs": [path.join(slowDir, "slow-test.mjs")] }, plan: map.plan, asIs: path.join(slowDir, "as-is") };
    fs.mkdirSync(slowMap.asIs);
    fs.writeFileSync(path.join(slowMap.asIs, `${Buffer.from(slowMap.files["src/a.mjs"][0]).toString("hex")}.json`), JSON.stringify({ result: "passed", took: -3 }));
    process.env.__STRYKER_ACTIVE_MUTANT__ = "7";
    const started = Date.now(), slow = await dispatch(slowMap, "7");
    delete process.env.__STRYKER_ACTIVE_MUTANT__;
    const pid = Number(fs.readFileSync(pidAt, "utf8"));
    // (a process killed is gone once it is reaped, a moment after: up to 2 s, read from /proc where it stands)
    const gone = () => { try { return !fs.existsSync(`/proc/${pid}`) || /^\S+ \(.*\) [ZX]/u.test(fs.readFileSync(`/proc/${pid}/stat`, "utf8")); } catch { return true; } };
    for (let i = 0; i < 20 && !gone(); i++) await new Promise(r => setTimeout(r, 100));
    let alive = !gone();
    if (!fs.existsSync("/proc")) { try { process.kill(pid, 0); alive = true; } catch { alive = false; } }
    if (alive) process.kill(pid, "SIGKILL");
    ok(slow === 1 && Date.now() - started < 30000 && !alive, "a test past its limit is stopped with every process it started, and the fault is caught", `alive: ${alive}`);
    // (the dispatcher stopped mid-test, as Stryker's stop stops it: the test it named is stopped by stopTests, with all
    // it started)
    fs.rmSync(pidAt, { force: true });
    const groupsAt = path.join(slowDir, "groups"), mapAt = path.join(slowDir, "tests.json");
    fs.mkdirSync(groupsAt);
    fs.writeFileSync(mapAt, JSON.stringify({ ...slowMap, groups: groupsAt }));
    const d = spawn(process.execPath, [SCRIPT, "--tests", mapAt], { env: { ...process.env, __STRYKER_ACTIVE_MUTANT__: "7" }, stdio: "ignore" });
    for (let i = 0; i < 100 && !(fs.existsSync(pidAt) && fs.readdirSync(groupsAt).length); i++) await new Promise(r => setTimeout(r, 100));
    const test = Number(fs.readdirSync(groupsAt)[0]), grandchild = Number(fs.readFileSync(pidAt, "utf8"));
    d.kill("SIGKILL");
    await new Promise(r => d.on("exit", r));
    stopTests(groupsAt);
    const left = [test, grandchild].filter(p => { for (let i = 0; i < 20; i++) { try { const st = fs.readFileSync(`/proc/${p}/stat`, "utf8"); if (/^\S+ \(.*\) [ZX]/u.test(st)) return false; } catch { return false; } spawnSync("sleep", ["0.1"]); } return true; });
    for (const p of left) try { process.kill(p, "SIGKILL"); } catch { /* (gone) */ }
    ok(test > 0 && grandchild > 0 && !left.length && !fs.readdirSync(groupsAt).length, "a test its dispatcher was stopped in the middle of is stopped, with all it started, once Stryker is", `left: ${left.join(", ") || "none"}`);
  }
  delete process.env.__STRYKER_ACTIVE_MUTANT__;
  ok(same(counted({ files: { a: { mutants: [{ status: "Killed" }, { status: "Pending" }, { status: "Killed" }] } } }), { Killed: 2, Pending: 1 }), "a report's faults are counted by their status");

  // ---- the options Stryker is given ----
  const o = optionsOf({ mutate: ["src/a.mjs"], mapAt: "/x/tests.json", scratch: "/x", report: "/x/r.json", plan: "/x/plan.json", sources: "/x/s.json", lines: "/x/l.json", took: "/x/took", concurrency: 2 });
  ok(o.testRunner === "command" && o.inPlace && o.coverageAnalysis === "off" && o.commandRunner.command.endsWith(`--tests ${word("/x/tests.json")}`) && same(o.reporters, ["core-report"]) && same(o.ignorers, ["core-lines"]) && o.plugins[0].endsWith("stryker-plugin.mjs") && same(o.coreRun, { report: "/x/r.json", plan: "/x/plan.json", sources: "/x/s.json", lines: "/x/l.json", took: "/x/took" }) && same(o.mutate, ["src/a.mjs"]),
    "Stryker runs this script's tests for each fault by its command runner, in place, with the core's reporter and ignorer alone");
  ok(same(strykers(["a.py:1-3,b.ts:2-4"], ["a.py", "b.ts", "c.mjs"]), { named: ["b.ts:2-4"], code: ["b.ts", "c.mjs"], left: ["a.py"] })
    && same(strykers(["./a.py:1-3,./b.ts:2-4,", "c./d.ts:1-1"], ["a.py", "b.ts", "c.mjs"]), { named: ["b.ts:2-4", "c./d.ts:1-1"], code: ["b.ts", "c.mjs"], left: ["a.py"] })
    && same(strykers(["./a\nb.ts:2-4"], ["a\nb.ts"]), { named: ["a\nb.ts:2-4"], code: ["a\nb.ts"], left: [] })
    && same(strykers([], ["a.py", "b.ts"]), { named: [], code: ["b.ts"], left: ["a.py"] }) && strykers(["a.py:1-3"], ["a.py", "b.ts"]).named === null,
    "a file of a language the list does not give Stryker is left out and named, one told from ./ read as its own name, a line break in it too; where only such are named, nothing is measured");
  const refused = (p, windows) => { try { word(p, windows); return false; } catch (e) { return mended(`FAIL: ${e.message}`); } };
  ok(refused("/x/a\nb", false) && refused("/x/a%PATH%b", true) && refused('/x/"a"', true) && !refused('/x/"a"', false), "a path no shell's word holds as written (a line break; on Windows, a % or double quote) is refused, saying the mend");
  if (process.platform !== "win32") {
    const odd = "/tmp/a $HOME `id` 'q' \\ \"d\"";
    ok(spawnSync("sh", ["-c", `printf %s ${word(odd)}`], { encoding: "utf8" }).stdout === odd, "a path is one word of the shell, read as it is written: nothing in it is expanded");
  }
  const usage = "Mend: run node scripts/stryker.mjs --tool <the folder Stryker is installed in> --report <file> [--budget <seconds>] [--every] [<file>[:<first>-<last>],...]";
  const noReport = spawnSync(process.execPath, [SCRIPT, "--tool", "."], { encoding: "utf8" });
  ok(noReport.status === 1 && noReport.stderr.includes("where to write its report") && noReport.stderr.includes(usage) && mended(noReport.stderr),
    "omitting --report gives the command usage before Stryker's installation is checked", noReport.stderr);
  const noTool = spawnSync(process.execPath, [SCRIPT, "--report", path.join(scratch, "r.json")], { encoding: "utf8" });
  ok(noTool.status === 1 && noTool.stderr.includes(usage) && mended(noTool.stderr),
    "omitting --tool gives the command usage", noTool.stderr);
  const none = spawnSync(process.execPath, [SCRIPT, "--tool", path.join(scratch, "none"), "--report", path.join(scratch, "r.json")], { encoding: "utf8" });
  ok(none.status === 1 && /Stryker is not installed in/.test(none.stderr) && mended(none.stderr) && /npm ci --ignore-scripts/.test(none.stderr),
    "a folder without Stryker fails with the install command", none.stderr);

  // ---- tests vitest runs (#1274) ----
  const vt = path.join(scratch, "vt"), pkg = path.join(vt, "node_modules/vitest"), V = "node_modules/vitest/v.mjs";
  const vitestIs = bin => { fs.mkdirSync(`${pkg}/sub`, { recursive: true }); fs.writeFileSync(`${pkg}/package.json`, JSON.stringify({ bin })); fs.writeFileSync(`${pkg}/v.mjs`, ""); return vitestAt(vt); };
  ok(vitestIs({ vitest: "./v.mjs" }) === V && vitestIs("v.mjs") === V && vitestIs({ vitest: "../../outside.mjs" }) === null && vitestIs({ vitest: "missing.mjs" }) === null && vitestIs("sub") === null && vitestAt(path.join(scratch, "none")) === null,
    "the project's vitest is the file its package.json names in its folder, or none");
  if (process.platform !== "win32") { fs.symlinkSync(SCRIPT, `${pkg}/l.mjs`); ok(vitestIs("l.mjs") === null, "nor one a link leads out of it"); }
  // (a program its links take inside the folder, where node's own reading of the same links would take it out: the
  // path given is the file judged, which node's reading leaves where it is)
  if (process.platform !== "win32") {
    fs.mkdirSync(`${pkg}/a/b/c`, { recursive: true }); fs.writeFileSync(`${pkg}/a/v.mjs`, ""); fs.writeFileSync(path.join(vt, "node_modules/v.mjs"), "");
    fs.symlinkSync("a/b/c", `${pkg}/far`); fs.symlinkSync("far/../../v.mjs", `${pkg}/x.mjs`);
    const given = vitestIs("x.mjs");
    ok(given === "node_modules/vitest/a/v.mjs" && fs.realpathSync(path.join(vt, given)) === path.join(fs.realpathSync.native(vt), given),
      "the program is given by the real place judged, so node runs that file and no other its own reading of the links would reach", String(given));
    for (const f of ["far", "x.mjs"]) fs.rmSync(`${pkg}/${f}`);
  }
  if (linkedAway(pkg, "loop.mjs")) {
    fs.writeFileSync(`${pkg}/package.json`, JSON.stringify({ bin: "loop.mjs" }));
    const said = inTime(`import { vitestAt } from ${JSON.stringify(new URL("../scripts/stryker.mjs", import.meta.url).href)};\nconsole.log(JSON.stringify(vitestAt(${JSON.stringify(vt)})));`);
    ok(said?.trim() === "null", "nor one a link leads to that the system reads out of it, though its spelling stays inside", said ?? "stopped past its time");
  }
  const filtered = spawnSync(process.execPath, [SCRIPT, "--tool", ".", "--runner", "vitest", "--every", "--report", "r.json"], { encoding: "utf8" }).stderr;
  ok(filtered.includes("filter") && filtered.includes("--every supports only Node") && mended(filtered), "Vitest project filters and pools remain outside the Node-only audit", filtered);
  // #2480. The CLI matches substrings, even for absolute paths. Only the exact module should run, both times.
  const viPackage = { name: "vitest", bin: "./v.mjs", exports: { "./node": "./api.mjs" } };
  const viFiles = ["a.test.mjs", "ba.test.mjs", "-a.test.mjs", "sub/a.test.mjs", "A.test.mjs", "[a] x.test.mjs", "a.test.mjs.more.test.mjs", "a%23b%3F.test.mjs"];
  const ambiguous = ["a.test.mjs#b.test.mjs", "a.test.mjs?b.test.mjs", "a.test.mjs#dir/b.test.mjs", "a.test.mjs?dir/b.test.mjs"];
  const moduleResult = `
    function project(moduleId, redirect = "@item") {
      const root = path.resolve(".").split(path.sep).join("/");
      const alias = { [redirect]: root + "/mock/a.test.mjs" };
      const pluginContainer = { async resolveId(id) { return { id: alias[id] ?? moduleId }; } };
      return { vite: { config: { root, resolve: { alias } }, environments: { ssr: { pluginContainer } } } };
    }
    function result({moduleId, taskId}, state, kind) {
      const cases = kind === "empty" ? [] : kind === "skipped" ? ["skipped"] : ["skipped", state];
      const children = { *allTests() { for (const state of cases) yield { result: () => ({ state }) }; } };
      return { moduleId, id: taskId, state: () => state, children };
    }
  `;
  const viApi = String.raw`
    import fs from "node:fs";
    import path from "node:path";
    ${moduleResult}
    const specs = ${JSON.stringify([...viFiles, ...ambiguous])}.map(f => ({ moduleId: path.resolve(f).split(path.sep).join("/"), taskId: f }));
    const fault = process.env.__STRYKER_ACTIVE_MUTANT__ ? process.env.FAULT : process.env.BEFORE;
    if (fault?.startsWith("exit")) process.exit(Number(fault.slice(4)));
    function runTestSpecifications(selected) {
      // Vite can load another file and still report the requested module ID.
      const testModules = selected.map(s => {
        const body = s.redirected ? "mock/a.test.mjs" : path.relative(".", s.moduleId.split(/[?#]/)[0]).split(path.sep).join("/");
        fs.appendFileSync(process.env.ASKED, "run ./" + body + "\n");
        return result(s, s.redirected || fault === "failed" ? "failed" : "passed", fault);
      });
      if (fault === "duplicate") testModules[1] = testModules[0];
      return { testModules, unhandledErrors: fault === "errors" ? [new Error()] : [] };
    }
    function close() {
      if (fault === "close") process.exit(0);
      if (fault === "extra") fs.writeSync(3, Buffer.from([0]));
      if (fault === "mismatch") { fs.writeSync(3, Buffer.from([42])); process.exit(0); }
    }
    function getModuleSpecifications(id) {
      const matches = specs.filter(s => s.moduleId === id).map(s => ({ ...s, project: project(id) }));
      if (fault === "duplicate") matches.push({ moduleId: id, taskId: "second project", project: project(id) });
      if (fault === "alias" || fault === "urlAlias") matches.push({ moduleId: id, taskId: "mock", redirected: true,
        project: project(id, fault === "alias" ? id : "/a.test.mjs") });
      return matches;
    }
    export const createVitest = () => ({ standalone() {}, getModuleSpecifications, runTestSpecifications, close });
    export const cli = file => runTestSpecifications(specs.filter(s => s.moduleId.toLowerCase().includes(path.relative(".", file).toLowerCase())));
  `;
  fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify(viPackage));
  fs.writeFileSync(path.join(pkg, "api.mjs"), viApi);
  fs.writeFileSync(path.join(pkg, "v.mjs"), 'import { cli } from "./api.mjs"; cli(process.argv.at(-1));');
  const request = path.join(vt, "tests.json"), askedAt = path.join(vt, "asked");
  const ask = (test, fault = "", before = "") => {
    const asIs = before ? fs.mkdtempSync(path.join(vt, "baseline-")) : map.asIs;
    fs.writeFileSync(request, JSON.stringify({ ...map, asIs, runner: [V], files: { "src/a.mjs": [test] } }));
    fs.writeFileSync(askedAt, "");
    const env = { ...process.env, ASKED: askedAt, FAULT: fault, BEFORE: before, __STRYKER_ACTIVE_MUTANT__: "7" };
    return spawnSync(process.execPath, [SCRIPT, "--tests", request], { cwd: vt, env }).status;
  };
  for (const test of viFiles) {
    const status = ask(test), asked = fs.readFileSync(askedAt, "utf8");
    ok(status === 0 && asked === `run ./${test}\nrun ./${test}\n`, "vitest runs only " + test + " before and with the fault", asked);
  }
  ok(ask("missing.test.mjs") === 2 && !fs.readFileSync(askedAt, "utf8"), "a file absent from Vitest's discovery is no test evidence");
  for (const test of ambiguous) ok(ask(test) === 2 && !fs.readFileSync(askedAt, "utf8"), "Vitest never runs an ambiguous module path " + test);
  for (const [fault, before] of [["", "alias"], ["alias", "pass"], ["urlAlias", "pass"]]) {
    const status = ask(viFiles[0], fault, before), asked = fs.readFileSync(askedAt, "utf8");
    const { names, problem } = catchers(map.plan, "7");
    ok(status === 2 && !names && problem?.includes("alias") && asked === (fault ? "run ./a.test.mjs\n" : ""),
      "a redirected entry in one project stops all before any body runs: " + (fault || "baseline alias"), asked);
  }
  for (const fault of ["exit42", "exit0", "exit1", "close", "extra", "mismatch", "empty", "skipped", "duplicate", "errors"]) {
    const status = ask(viFiles[0], fault), { names, problem } = catchers(map.plan, "7");
    ok(status === 2 && !names && problem?.includes("vitest/node"), "a passing baseline cannot supply a missing or invalid Vitest result: " + fault);
  }
  for (const before of ["exit0", "empty", "skipped"]) {
    const status = ask(viFiles[0], "failed", before), asked = fs.readFileSync(askedAt, "utf8");
    ok(status === 2 && asked === (before === "exit0" ? "" : "run ./a.test.mjs\n"), "an unconfirmed Vitest baseline stops before the fault: " + before);
  }
  ok(ask(viFiles[0], "failed") === 1 && same(catchers(map.plan, "7").names, [viFiles[0]]), "a completed failed module still catches the fault");
  fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ bin: viPackage.bin }));
  ok(ask(viFiles[0]) === 2 && !fs.readFileSync(askedAt, "utf8"), "loss of vitest/node after a passing baseline never falls back to a filter or counts as a catch");
  const jest = spawnSync(process.execPath, [SCRIPT, "--tool", ".", "--runner", "jest", "--report", "r.json"], { encoding: "utf8" }).stderr;
  ok(/told to run its tests with jest.*--runner vitest/.test(jest) && mended(jest), "another runner is refused, saying the mend", jest);

  // ---- the fault handed to a test's vm contexts (#1361, point 26) ----
  const made = handed({ a: 1 }, "4"), kept = { __stryker__: { activeMutant: "9" } };
  ok(made.__stryker__.activeMutant === "4" && same(Object.keys(made), ["a"]) && handed(undefined, "4").__stryker__.activeMutant === "4" && handed({}, undefined).__stryker__ === undefined
    && handed(kept, "4").__stryker__.activeMutant === "9" && handed(vm.createContext({}), "4").__stryker__ === undefined && argsOf([], "t.mjs")[0] === "--import" && same(argsOf(["v.mjs", "run"], "t.mjs"), ["v.mjs", "run", "./t.mjs"]),
  "a new context's object is given the fault switched on, unseen by its keys; none where none is on, nor one that is a context or holds its own; a test node runs is given the preload, one vitest runs is not");
  const refusing = new Proxy({}, { defineProperty: () => false }), frozen = Object.freeze({ a: 1 }), sealed = Object.seal({ a: 1 });
  ok([frozen, sealed, Object.preventExtensions({}), refusing].every(o => handed(o, "4") === o && !Object.hasOwn(o, "__stryker__")),
    "an object that takes no new property, frozen, sealed, not extensible or a Proxy that refuses it, is left as it was given, and nothing throws");
  const imported = spawnSync(process.execPath, ["--input-type=module", "-e", `import ${JSON.stringify(new URL("../scripts/stryker-vm.mjs", import.meta.url).href)}; import vm from "node:vm"; console.log(typeof vm.createContext({}).__stryker__);`],
    { encoding: "utf8", env: { ...process.env, __STRYKER_ACTIVE_MUTANT__: "4" } }).stdout.trim();
  ok(imported === "undefined", "a script that imports the preload for its name, a fault switched on, finds node:vm as it was", imported);
  const inVm = "import vm from 'node:vm';\nconst read = 'typeof __stryker__ === \"object\" ? __stryker__.activeMutant : \"none\"';\nconsole.log([vm.runInContext(read, vm.createContext({})), vm.runInNewContext(read), new vm.Script(read).runInNewContext({})].join());\n";
  fs.writeFileSync(path.join(scratch, "in-vm.mjs"), inVm);
  const vmRun = active => spawnSync(process.execPath, argsOf([], path.join(scratch, "in-vm.mjs")), { encoding: "utf8", env: { ...process.env, __STRYKER_ACTIVE_MUTANT__: active } }).stdout.trim();
  // (a test named as an option is told to node as a file, so that node, and vitest after it, read it as one: #2440)
  fs.writeFileSync(path.join(scratch, "-dashed.mjs"), "console.log('ran');\n");
  const dashedRun = spawnSync(process.execPath, argsOf([], "-dashed.mjs"), { cwd: scratch, encoding: "utf8" });
  ok(dashedRun.status === 0 && dashedRun.stdout.trim() === "ran" && argsOf(["v.mjs", "run"], "--x.mjs").at(-1) === "./--x.mjs" && argsOf([], "/abs/t.mjs").at(-1) === "/abs/t.mjs", "a test whose name opens with the mark of an option is run by node as that file, an absolute path as it stands", dashedRun.stderr);
  ok(vmRun("12") === "12,12,12" && vmRun("") === "none,none,none", "with the preload, code a test runs in a vm context reads the fault switched on, by each way a context is made, and none where none is", `${vmRun("12")} / ${vmRun("")}`);

  // ---- a test is run as the file it is named, whatever its name (#2440) ----
  {
    const named = scratchDir("stryker-named-test-");
    // (names node, or the runner after it, would read as one of its own words if told as they stand)
    const names = ["plain-test.mjs", "-dash-test.mjs", "--check-test.mjs", "--import-test.mjs"];
    for (const n of names) fs.writeFileSync(path.join(named, n), "process.exit(0);\n");
    const results = await Promise.all(names.map(n => runTest(n, named, 20)));
    ok(results.every(r => r.result === "passed"), "a test is run as the file it is named, with a plain name and with a name that opens with the mark of an option", results.map((r, i) => `${names[i]}: ${r.result}`).join("\n"));
  }

  // ---- a run with Stryker itself, in a scratch repository ----
  if (TOOL) {
    // (a scratch repository: its code, and a test of it at `test`)
    const SOURCE = "export const big = x => x > 10;\nexport const same = (a, b) => a === b;\n";
    const repoOf = (name, test) => {
      const dir = path.join(scratch, name), write = writer(dir);
      const git = (...args) => execFileSync("git", ["-c", "core.fsmonitor=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      fs.mkdirSync(dir); git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.invalid"); git("config", "user.name", "Test");
      write("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"], tests: ["test"] }));
      write("src/a.mjs", SOURCE);
      write(test, "import { big, same } from '../src/a.mjs';\nif (big(5) || !big(20) || !same(1, 1) || same(1, 2)) process.exit(1);\n");
      return { dir, git, write };
    };
    const { dir, git, write } = repoOf("repo", "test/a-test.mjs");
    write("test/broken-test.mjs", "import '../src/a.mjs';\nprocess.exit(1);\n");
    git("add", "-A"); git("commit", "-q", "-m", "base");
    const out = path.join(dir, "report.json");
    const run = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--report", out], { cwd: dir, encoding: "utf8", env: { ...process.env, CORE_OFFLINE: "" } });
    const faults = () => fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).files["src/a.mjs"]?.mutants ?? [] : [];
    let got = faults();
    const on = (line, status) => got.some(m => m.location.start.line === line && m.status === status);
    ok(run.status === 0 && on(1, "Survived") && on(2, "Killed") && !got.some(m => m.status === "Pending"), "with Stryker: a fault a test catches is Killed, one it does not Survived, every fault run", `${run.stdout}${run.stderr}`);
    ok(run.stdout.includes("left out, failing or past 60 s as they stand: test/broken-test.mjs"), "a test that fails as it stands is left out, and the run says so", run.stdout);
    ok(fs.readFileSync(path.join(dir, "src/a.mjs"), "utf8") === SOURCE && git("worktree", "list").trim().split("\n").length === 1 && git("status", "--porcelain").trim() === "?? report.json",
      "the project's own files are left as they were, and the working copy taken away", git("status", "--porcelain"));
    ok(!got.some(m => m.killedBy) && soleCatches(JSON.parse(fs.readFileSync(out, "utf8")), new Set(["test/a-test.mjs", "test/broken-test.mjs"])) === null,
      "an ordinary run provides no names to the test record");
    ok(!run.stdout.includes("the network is cut off here"), "no offline warning on an ordinary run with a failing test", run.stdout);
    const audit = repoOf("audit", "test/a-test.mjs");
    audit.write("src/barrel.mjs", "export { same } from './a.mjs';\n");
    audit.write("test/b-test.mjs", "import { same } from '../src/barrel.mjs';\nif (!same(1, 1) || same(1, 2)) process.exit(1);\n");
    audit.write("test/broken-test.mjs", "import '../src/a.mjs';\nprocess.exit(1);\n");
    audit.git("add", "-A"); audit.git("commit", "-q", "-m", "base");
    const report = path.join(audit.dir, "audit.json");
    const checked = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--every", "--report", report], { cwd: audit.dir, encoding: "utf8", env: { ...process.env, CORE_OFFLINE: "1" } });
    ok(checked.stdout.includes("the network is cut off here, so a test that reaches it may be among them"), "offline, a test failing as it stands may have needed the network", checked.stdout + checked.stderr);
    const result = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, "utf8")) : {};
    const caught = result.files?.["src/a.mjs"]?.mutants.filter(m => m.status === "Killed") ?? [];
    const direct = caught.filter(m => m.location.start.line === 1), shared = caught.filter(m => m.location.start.line === 2);
    const names = new Map(Object.entries(result.testFiles ?? {}).flatMap(([f, t]) => t.tests.map(test => [test.id, f])));
    const killers = m => m.killedBy?.map(id => names.get(id)).sort();
    const counts = soleCatches(result, new Set(["test/a-test.mjs", "test/b-test.mjs", "test/broken-test.mjs"]));
    ok(checked.status === 0 && direct.length && shared.length && direct.every(m => same(killers(m), ["test/a-test.mjs"]))
      && shared.every(m => same(killers(m), ["test/a-test.mjs", "test/b-test.mjs"]))
      && counts?.size === 2 && counts.get("test/a-test.mjs") === direct.length && counts.get("test/b-test.mjs") === 0
      && same(result.testFiles?.["test/broken-test.mjs"]?.tests, []),
      "with Stryker --every the test record counts only sole catches, including a second test through a barrel in shared catches and leaving out a broken test",
      checked.stdout + checked.stderr + JSON.stringify(result));
    const rows = record({ tests: ["test/b-test.mjs", "test/broken-test.mjs"], runs: [], alone: counts, named: new Set(), proof: new Set(), screens: new Set() });
    ok(rows[0].alone === 0 && rows[1].alone === null && rows[1].verdict.startsWith("not weighed"),
      "the audit weighs a shared catcher but never proposes the test that failed as it stood for removal", JSON.stringify(rows));
    write("test/a-test.mjs", `${fs.readFileSync(path.join(dir, "test/a-test.mjs"), "utf8")}await new Promise(r => setTimeout(r, 4000));\n`);
    const slow = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--report", out, "--budget", "6", "src/a.mjs:1-2"], { cwd: dir, encoding: "utf8" });
    const late = faults();
    ok(slow.status === 0 && late.some(m => m.status === "Pending") && JSON.parse(fs.readFileSync(out, "utf8")).files["src/a.mjs"].source === SOURCE && /not run \(the budget\)/.test(slow.stdout), "past its budget, Stryker is stopped and the faults not run are written so", `${slow.stdout}${slow.stderr}`);
    // (a run stopped by a signal stops Stryker and all it started before it takes its working copy away, off Windows)
    if (process.platform !== "win32") {
      const signal = await signalShutdown(repoOf("signal-repo", "test/a-test.mjs"), { scratch, script: SCRIPT, tool: TOOL });
      ok(signal === "", "a run stopped by a signal stops Stryker with it, and takes its working copy away", signal);
      const controls = name => fs.mkdtempSync(path.join(scratch, name));
      const missing = await signalShutdown(repoOf("signal-missing-repo", "test/a-test.mjs"), { scratch: controls("no-start-"), script: SCRIPT, tool: path.join(scratch, "missing-tool") });
      ok(missing === "the fixture launcher failed before recording both a mutation plan and a test start", "the signal fixture identifies a failed tool launch", missing);
      let missed = 0;
      const unseen = await signalShutdown(repoOf("signal-unseen-repo", "test/a-test.mjs"), {
        scratch: controls("no-observation-"), script: SCRIPT, tool: TOOL,
        acceptObservation: () => { missed++; return false; },
      });
      ok(missed > 0 && unseen === "the fixture started work but its live owned groups could not be verified before SIGTERM", "the signal fixture fails when a real live observation is unavailable", unseen);
      const sibling = await signalSiblingControl(repoOf("signal-sibling-repo", "test/a-test.mjs"), controls("survivor-"));
      ok(sibling === "an owned fixture process group still has running members", "the signal fixture rejects a surviving detached sibling of the marked test", sibling);
    }
    // (a test that runs the code in a vm context with no process in it: the fault reaches it, #1361, point 26)
    const w = repoOf("vm-repo", "test/a-test.mjs");
    w.write("src/v.js", "function big(x) { return x > 10; }\n");
    w.write("test/v-test.mjs", "import fs from 'node:fs';\nimport vm from 'node:vm';\nconst context = vm.createContext({});\nvm.runInContext(fs.readFileSync('src/v.js', 'utf8'), context);\nif (context.big(5) || !context.big(20)) process.exit(1);\n");
    w.git("add", "-A"); w.git("commit", "-q", "-m", "base");
    fs.rmSync(out, { force: true });
    const wrun = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--report", out, "src/v.js"], { cwd: w.dir, encoding: "utf8" });
    const inContext = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).files["src/v.js"]?.mutants ?? [] : [];
    ok(wrun.status === 0 && inContext.some(m => m.status === "Killed"), "with Stryker: a fault in code a test runs in a vm context is caught by that test", `${wrun.stdout}${wrun.stderr}\n${inContext.map(m => m.status).join(", ")}`);
    // (faults Stryker passes over on the lines told, whole file and next line: counted as surviving, by the run and the check)
    const o = repoOf("over-repo", "test/a-test.mjs");
    o.write("src/a.mjs", `// Stryker disable all\n${SOURCE}`);
    o.write("src/b.mjs", `// Stryker disable next-line all\n${SOURCE}`);
    o.git("add", "-A"); o.git("commit", "-q", "-m", "base");
    fs.rmSync(out, { force: true });
    const orun = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--report", out, "src/a.mjs,src/b.mjs:2-2"], { cwd: o.dir, encoding: "utf8" });
    const overFaults = fs.existsSync(out) ? faultsOf(fs.readFileSync(out, "utf8"), null) : [], overCount = countedFaults(overFaults);
    ok(orun.status === 0 && overFaults.length > 0 && overFaults.every(g => g.status === "Ignored") && overCount.survived === overFaults.length && overCount.caught === 0
      && orun.stdout.includes(`0 caught, ${overFaults.length} survived (${overFaults.length} passed over by Stryker`),
    "with Stryker: a fault it passes over on a line told is counted as surviving, by the run's own line and by the strength check, never as nothing", `${orun.stdout}${orun.stderr}\n${overFaults.map(g => `${g.file}:${g.line} ${g.status}`).join(", ")}`);
    // (files whose names hold a mark Stryker's own reader of what to fault takes as more than a letter, a line break,
    // or letters outside the alphabet Stryker is told, beside files such a name would lead that reader to, src/a.mjs and src/_a_.mjs: each is measured as
    // itself, on the lines told)
    const n = repoOf("names-repo", "test/a-test.mjs");
    const marked = ["src/[a].mjs", "src/_a_.mjs", "src/(a)+@b!{1..2}.mjs", "src/a ø😀.mjs", ...(process.platform === "win32" ? [] : ["src/a*.mjs", "src/a?.mjs", "src/x\nsrc/a.mjs"])];
    for (const f of marked) n.write(f, SOURCE);
    // (its test names each by its path from the root, where a test runs, since an import's own address drops a line break)
    n.write("test/marked-test.mjs", `import { pathToFileURL } from 'node:url';\nfor (const f of [${marked.map(f => `\`${f}\``).join(", ")}]) {\n  const m = await import(pathToFileURL(f).href);\n  if (m.big(5) || !m.big(20) || !m.same(1, 1) || m.same(1, 2)) process.exit(1);\n}\n`);
    n.git("add", "-A"); n.git("commit", "-q", "-m", "base");
    const measuredIn = (repo, ...args) => {
      fs.rmSync(out, { force: true });
      const r = spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--report", out, ...args], { cwd: repo.dir, encoding: "utf8" });
      const files = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).files : {};
      return { r, files, lines: f => [...new Set((files[f]?.mutants ?? []).map(m => m.location.start.line))].sort(), said: `${r.stdout}${r.stderr}\nmeasured: ${JSON.stringify(Object.keys(files))}` };
    };
    // #2280. Exercise strength's manifest command on mixed code and on a change outside Stryker's languages.
    const mixed = repoOf("mixed", "test/a-test.mjs");
    const local = p => path.relative(mixed.dir, p).split(path.sep).join("/");
    mixed.write("core-manifest.md", `| *mutation tool* | \`node ${local(SCRIPT)} --tool ${local(TOOL)} --report {report} {lines}\` |\n`);
    mixed.write("src/c.go", "package c\n\nfunc Big(x int) bool { return x > 10 }\n");
    mixed.git("add", "-A"); mixed.git("commit", "-qm", "mixed");
    const strength = (...args) => spawnSync(process.execPath, [path.join(path.dirname(SCRIPT), "strength.mjs"), ...args],
      { cwd: mixed.dir, encoding: "utf8", env: { ...process.env, STRENGTH_BASE: "HEAD^" } });
    const baseline = strength("--whole");
    const saved = path.join(mixed.dir, "checks/strength-baseline.json");
    ok(baseline.status === 0 && fs.existsSync(saved) && fs.readFileSync(saved, "utf8").includes("src/a.mjs") && baseline.stdout.includes("src/c.go"),
      "Stryker measures JavaScript beside Go, names the file it left out and supplies the strength baseline", baseline.stdout + baseline.stderr);
    mixed.git("add", "-A"); mixed.git("commit", "-qm", "baseline");
    mixed.write("src/c.go", "package c\n\nfunc Big(x int) bool { return x >= 10 }\n");
    mixed.git("commit", "-qam", "go changed");
    const changed = strength();
    ok(changed.status === 0 && changed.stdout.includes("left out, of languages the core's list does not give Stryker: src/c.go"),
      "the strength check passes a change to Go alone with the file named as left out", changed.stdout + changed.stderr);
    const goOnly = measuredIn(mixed, "src/c.go:3-3");
    ok(goOnly.r.status === 0 && goOnly.r.stdout.includes("src/c.go") && fs.existsSync(out) && same(goOnly.files, {}),
      "naming only Go writes an empty report", goOnly.said);
    for (const file of ["src/missing.mjs", "test/a-test.mjs"]) {
      const outside = measuredIn(mixed, file);
      ok(outside.r.status === 1 && outside.r.stderr.includes(`${file} is no file of the code`) && mended(outside.r.stderr),
        "an absent file or a test is refused with its mend", outside.said);
    }

    // The copy takes local changes and a workspace's own packages without writing through a link in HEAD.
    const project = repoOf("copy", "test/a-test.mjs");
    const here = f => path.join(project.dir, f);
    project.write("gone.json", "{}\n");
    project.write("kept.txt", "original\n");
    if (process.platform !== "win32") fs.symlinkSync(here("kept.txt"), here("linked.txt"));
    project.git("add", "-A"); project.git("commit", "-qm", "base");
    fs.unlinkSync(here("gone.json"));
    if (process.platform !== "win32") {
      fs.unlinkSync(here("linked.txt"));
      project.write("linked.txt", "a file now\n");
    }
    project.write("package.json", "{}\n");
    project.write(".gitignore", "node_modules/\n");
    project.write("node_modules/limit/index.js", "module.exports = 10;\n");
    project.write("node_modules/.package-lock.json", "{}\n");
    if (process.platform !== "win32") fs.symlinkSync(here("missing"), here("node_modules/dangling"));
    project.write("test/edge-test.mjs", `import fs from "node:fs";
import path from "node:path";
import limit from "limit";
import { big } from "../src/a.mjs";
if (fs.existsSync("gone.json") || big(limit) ||
    !fs.realpathSync("node_modules/limit/index.js").startsWith(fs.realpathSync("node_modules") + path.sep)) process.exit(1);
`);
    project.git("add", "-A");
    const installed = measuredIn(project, "src/a.mjs:1-1");
    ok(installed.r.status === 0 && !installed.r.stdout.includes("test/edge-test.mjs") &&
      installed.files["src/a.mjs"]?.mutants.some(m => m.replacement === "x >= 10" && m.status === "Killed") &&
      fs.existsSync(here("node_modules/limit/index.js")) && fs.readFileSync(here("kept.txt"), "utf8") === "original\n",
      "a staged test catches the boundary fault with the installed package and deleted config, leaving the original link target and install intact", installed.said + JSON.stringify(installed.files));
    project.write("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src", "..dot"], tests: ["test"] }));
    const workspaces = { ws: "src/ws", dot: "..dot" };
    for (const [name, folder] of Object.entries(workspaces)) {
      project.write(`${folder}/index.mjs`, "export const flag = () => true;\n");
      fs.symlinkSync(here(folder), here(`node_modules/${name}`), "junction");
      project.write(`test/${name}-test.mjs`, `import { flag } from "${name}/index.mjs";\nif (!flag()) process.exit(1);\n`);
    }
    linkedAway(project.dir, "node_modules/loop");
    project.git("add", "-A");
    const paths = Object.values(workspaces).map(folder => `${folder}/index.mjs`);
    const linked = measuredIn(project, paths.join(","));
    ok(linked.r.status === 0 && paths.every(file => linked.files[file]?.mutants.some(m => m.replacement === "false" && m.status === "Killed")
      && fs.readFileSync(here(file), "utf8").includes("true")),
      "workspace links reach the copy's faults, including a root folder starting with two dots, leaving project files unchanged", linked.said + JSON.stringify(linked.files));

    const some = measuredIn(n, marked.map(f => `./${f}:2-2`).join(","));
    ok(some.r.status === 0 && same(Object.keys(some.files).sort(), [...marked].sort()) && marked.every(f => same(some.lines(f), [2]) && some.files[f].mutants.some(m => m.status === "Killed")),
      "with Stryker: a file whose name holds a mark of a pattern, or a line break, is measured as itself on the lines told, and no file its name would match as a pattern is", some.said);
    const alone = marked.filter(f => f !== "src/_a_.mjs"), one = alone.map(f => measuredIn(n, `./${f}:1-1`));
    ok(one.every((m, i) => m.r.status === 0 && same(Object.keys(m.files), [alone[i]]) && same(m.lines(alone[i]), [1])),
      "with Stryker: such a file told alone is the one file measured, no file beside it whose name differs only at a mark", one.map(m => m.said).join("\n"));
    const every = measuredIn(n);
    ok(every.r.status === 0 && same(Object.keys(every.files).sort(), ["src/a.mjs", ...marked].sort()) && marked.every(f => same(every.lines(f), [1, 2])),
      "with Stryker: a whole run measures each such file too", every.said);
    // (lines told inside a part of the code that reaches past them: the faults within the lines are measured, and
    // none of the part around them is, in the report or in the run's count)
    n.write("src/deep.mjs", "export function big(x) {\n  if (x > 10) {\n    return true;\n  }\n  return false;\n}\n");
    n.write("test/deep-test.mjs", "import { big } from '../src/deep.mjs';\nif (big(5) || !big(20)) process.exit(1);\n");
    n.git("add", "-A"); n.git("commit", "-q", "-m", "deep");
    const inner = measuredIn(n, "src/deep.mjs:3-3"), innerFaults = inner.files["src/deep.mjs"]?.mutants ?? [];
    ok(inner.r.status === 0 && same(Object.keys(inner.files), ["src/deep.mjs"]) && innerFaults.length === 1 && innerFaults[0].mutatorName === "BooleanLiteral" && innerFaults[0].status === "Killed" && /stryker: 1 faults in 1 files: 1 caught, 0 survived/.test(inner.r.stdout),
      "with Stryker: lines told inside a part of the code that reaches past them give the faults within them alone", `${inner.said}\n${JSON.stringify(innerFaults)}`);
    // (lines told of a file in which a line is ended as git counts no line's end: refused before Stryker starts,
    // naming the file, the line and the mend; the same file told whole is measured)
    n.write("src/ends.mjs", "/* a\u2028b */\nexport function big(x) { return x > 10; }\n");
    n.git("add", "-A"); n.git("commit", "-q", "-m", "ends");
    const byLines = measuredIn(n, "src/deep.mjs:3-3,src/ends.mjs:2-2"), wholeFile = measuredIn(n, "src/ends.mjs");
    ok(byLines.r.status === 1 && byLines.r.stderr.includes(`the lines told of ${JSON.stringify("src/ends.mjs")} (its line 1) cannot be measured as told`) && !byLines.r.stderr.includes("deep.mjs") && mended(byLines.r.stderr) && !Object.keys(byLines.files).length
      && wholeFile.r.status === 0 && same(Object.keys(wholeFile.files), ["src/ends.mjs"]) && wholeFile.files["src/ends.mjs"].mutants.length > 0,
      "with Stryker: lines told of a file holding a line end git does not count are refused with the mend, no report left, and the file told whole is measured", `${byLines.said}\n${wholeFile.said}`);
    // (a file Stryker never reads, here for a \ in its name, which Stryker takes as between two folders: the run is
    // refused, saying the mend, and leaves no report that would read as measured)
    if (process.platform !== "win32") {
      const lost = repoOf("lost-repo", "test/a-test.mjs");
      lost.write("src/b\\c.mjs", SOURCE);
      lost.git("add", "-A"); lost.git("commit", "-q", "-m", "base");
      const refusedRun = measuredIn(lost, "src/a.mjs:1-1,src/b\\c.mjs:1-1");
      ok(refusedRun.r.status === 1 && refusedRun.r.stderr.includes(`Stryker read no file named ${JSON.stringify("src/b\\c.mjs")}, so nothing in it was measured`) && !refusedRun.r.stderr.includes("\"src/a.mjs\"") && mended(refusedRun.r.stderr) && !fs.existsSync(out),
        "with Stryker: a run told a file Stryker never reads is refused, naming the file and saying the mend, and leaves no report", refusedRun.said);
      // (the same where the budget stops the run after Stryker planned its faults: the test ends at once as the code
      // stands and never under a fault, so the run is stopped, which the time it took shows)
      lost.write("test/a-test.mjs", `${fs.readFileSync(path.join(lost.dir, "test/a-test.mjs"), "utf8")}if (process.env.__STRYKER_ACTIVE_MUTANT__) await new Promise(r => setTimeout(r, 600000));\n`);
      lost.git("add", "-A"); lost.git("commit", "-q", "-m", "slow under a fault");
      const from = Date.now(), stoppedRun = measuredIn(lost, "--budget", "6", "src/a.mjs:1-2,src/b\\c.mjs:1-1"), took = Date.now() - from;
      ok(took >= 6000 && stoppedRun.r.status === 1 && stoppedRun.r.stderr.includes(`Stryker read no file named ${JSON.stringify("src/b\\c.mjs")}, so nothing in it was measured`) && mended(stoppedRun.r.stderr) && !fs.existsSync(out),
        "with Stryker: a run the budget stops after its faults were planned is refused the same, and leaves no report", `${stoppedRun.said}\nafter ${took} ms`);
    }
    // (tests vitest runs: a stand-in for its vitest runs the file and logs what it was asked)
    const v = repoOf("vitest-repo", "test/a.test.mjs");
    v.write(".gitignore", "node_modules/\n"); v.write("package.json", JSON.stringify({ scripts: { test: "vitest run" } }));
    v.git("add", "-A"); v.git("commit", "-q", "-m", "base");
    const log = path.join(scratch, "asked.log"), vrun = () => spawnSync(process.execPath, [SCRIPT, "--tool", TOOL, "--runner", "vitest", "--report", out], { cwd: v.dir, encoding: "utf8", env: { ...process.env, ASKED: log } });
    const missing = vrun().stderr;
    ok(/node_modules\/vitest at the project's root names no program/.test(missing) && mended(missing), "tests vitest runs fail with no vitest installed, saying the mend", missing);
    v.write("node_modules/vitest/package.json", JSON.stringify({ ...viPackage, type: "module", bin: { vitest: "./vitest.mjs" } }));
    v.write("node_modules/vitest/api.mjs", `
      import { spawnSync } from "node:child_process";
      import path from "node:path";
      ${moduleResult}
      export const createVitest = () => ({
        init() {}, close() {},
        getModuleSpecifications: moduleId => [{ moduleId, taskId: "first", project: project(moduleId) }],
        runTestSpecifications: ([spec]) => {
          const file = "./" + path.relative(".", spec.moduleId).split(path.sep).join("/");
          const { status } = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", file]);
          return { testModules: [result(spec, status ? "failed" : "passed")] };
        },
      });
    `);
    v.write("node_modules/vitest/vitest.mjs", "import fs from 'node:fs';\nimport cp from 'node:child_process';\nconst [, , how, file] = process.argv;\nfs.appendFileSync(process.env.ASKED, `${how} ${file}\\n`);\nprocess.exit(cp.spawnSync(process.execPath, [file]).status);\n");
    fs.rmSync(out, { force: true });
    const vran = vrun(), asked = fs.existsSync(log) ? [...new Set(fs.readFileSync(log, "utf8").trim().split("\n"))] : [];
    got = faults();
    ok(vran.status === 0 && on(1, "Survived") && on(2, "Killed") && same(asked, ["run ./test/a.test.mjs"]),
      "tests vitest runs are each run through the project's vitest and measured", `${vran.stdout}${vran.stderr}\nasked: ${asked}`);
  } else console.log("note the run with Stryker itself needs --tool <its folder>, which the tests workflow gives where it installs Stryker");
} finally { removeScratch(scratch); }

// ---- a test the run stops leaves no scratch folder behind (#934) ----
// A test stopped with SIGKILL runs no handler, so its scratch folder stays until the next test starts and takes away
// those whose process is gone; one whose process still runs is never taken.
{
  const scratchCore = path.join(path.dirname(SCRIPT), "scratch-core.mjs");
  const code = `import { scratchDir } from ${JSON.stringify(pathToFileURL(scratchCore).href)}; console.log(scratchDir("stopped-test-")); if (process.argv[1] === "wait") setInterval(() => {}, 1000);`;
  // (each child's own runner, never this run's: a GitHub-hosted runner's would keep the folder of one that ends)
  const start = (mode, runner = "") => new Promise((resolve, reject) => {
    const env = { ...process.env, RUNNER_ENVIRONMENT: runner };
    const child = spawn(process.execPath, ["--input-type=module", "-e", code, mode], { stdio: ["ignore", "pipe", "inherit"], env });
    let out = "";
    child.stdout.on("data", d => { out += d; if (out.includes("\n")) resolve({ child, dir: out.trim() }); });
    child.on("error", reject);
    child.on("close", () => resolve({ child, dir: out.trim() }));
  });
  const ended = child => new Promise(r => child.exitCode !== null || child.signalCode ? r() : child.on("close", r));
  const stopped = await start("wait"), running = await start("wait");
  stopped.child.kill("SIGKILL");
  await ended(stopped.child);
  const next = await start("end");
  await ended(next.child);
  ok(!fs.existsSync(stopped.dir), "the next test to start takes away the scratch folder of a test that was stopped", stopped.dir);
  ok(fs.existsSync(running.dir), "the scratch folder of a test still running is left where it is", running.dir);
  ok(!fs.existsSync(next.dir), "a test that ends takes away its own scratch folder as before");
  // (a folder another machine's process made, over a temporary folder shared between machines, is no business of this one's)
  const foreign = scratchDir("stopped-test-");
  fs.writeFileSync(path.join(foreign, OWNER), `${os.hostname()}-elsewhere:999999999`);
  await ended((await start("end")).child);
  ok(fs.existsSync(foreign), "the scratch folder of a process on another machine is left where it is", foreign);
  // (a machine GitHub hosts is thrown away at its job's end: removing the folder there only spent the job's time, over
  // two minutes of a Windows job of the staged cases, #2392; one left there is taken away by the next test that starts)
  const hosted = await start("end", "github-hosted");
  await ended(hosted.child);
  ok(fs.existsSync(hosted.dir), "a test that ends on a runner GitHub hosts leaves its scratch folder, which the machine takes with it", hosted.dir);
  await ended((await start("end", "self-hosted")).child);
  ok(!fs.existsSync(hosted.dir), "the next test to start takes it away, on a runner of one's own too", hosted.dir);
  running.child.kill("SIGKILL");
  await ended(running.child);
  for (const dir of [running.dir, stopped.dir, foreign, hosted.dir]) removeScratch(dir);
}

// ---- no test makes its own folder under the temporary one (#965) ----
// A folder a test makes with mkdtemp there, removed only by its process's exit event, stays where the run was stopped;
// scratchDir (scripts/scratch-core.mjs) records its owner, so the next test takes it away. A folder made inside one
// scratchDir makes goes with it, and is no leak. Read from the text of each test and of the two scripts the tests share that make folders (scripts/hostile.mjs, scripts/licence-scan-stage.mjs), a line at a time.
{
  const leaks = text => text.split("\n").filter(line => !/^\s*\/\//.test(line) && /\bmkdtemp(?:Sync)?\(.*(?:tmpdir\(|TMPDIR|RUNNER_TEMP)/.test(line));
  const made = ["fs.mkdtemp", "Sync(path.join(os.tmp", "dir(), 'x-'))"].join(""), bare = ["mkdtemp", "Sync(join(tmp", "dir(), 'x-'))"].join(""), inside = ["fs.mkdtemp", "Sync(path.join(tmp, 'x-'))"].join("");
  ok(leaks(`const a = ${made};`).length === 1 && leaks(`  const b = ${bare};`).length === 1 && leaks(`const c = ${inside};\n// ${made}\nconst d = scratchDir("x-");`).length === 0, "a line that makes a folder under the temporary one with mkdtemp is a leak, one inside a scratch folder, a comment and scratchDir are not");
  const root = path.join(path.dirname(SCRIPT), "..");
  const files = [...fs.readdirSync(path.join(root, "tests")).filter(f => f.endsWith(".mjs")).map(f => `tests/${f}`), "scripts/hostile.mjs", "scripts/licence-scan-stage.mjs"];
  const found = files.flatMap(f => leaks(fs.readFileSync(path.join(root, f), "utf8")).map(line => `${f}: ${line.trim().slice(0, 100)}`));
  // (one exit listener serves all of a process's scratch folders: a test that makes one for each of its cases would pass Node's limit of ten)
  const listeners = process.listenerCount("exit");
  for (let i = 0; i < 12; i++) scratchDir("listeners-test-");
  ok(process.listenerCount("exit") === listeners, "scratchDir adds no exit listener of its own for each folder");
  ok(found.length === 0, "no test, and not scripts/hostile.mjs nor the staged project of the licence tests, makes a folder under the temporary one with mkdtemp: they use scratchDir", `${found.slice(0, 5).join("\n")}\nMend: replace the call with scratchDir(prefix) from scripts/scratch-core.mjs, which removes the folder at the process's exit or, if the run was stopped, at the next test's start, and delete the exit handler that removed it.`);
}

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
