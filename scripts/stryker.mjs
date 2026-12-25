// Stryker run as a *mutation tool* (tasks/test-strength.md, "How strong the tests are"; #581): the core's own, as its
// AGENTS.md names it, and one any project whose code is JavaScript or TypeScript, and whose tests are files run by
// `node <file>`, or by its own vitest (via vitest/node, with --runner vitest; #1274, #2480), may name too, with Stryker
// installed where it says. Stryker puts faults into the lines named. This script supplies:
// - the tests: Stryker's command runner runs, for each fault, this script again (with --tests), which runs the tests
//   that name the fault's file one after the other until one fails (for --every see below):
//   each is run once as it stands before a fault first reaches it (with no fault switched on), one that fails there
//   or takes longer than LONGEST left out, and the run says so, and with a fault in it is held to the time limit from limitOf,
//   past which it is stopped (a catch for Node, an unconfirmed run for Vitest); Stryker's own first run, which only times the tests, runs
//   none; a test node runs is given a preload (stryker-vm.mjs, beside this file) that hands the fault to the code it
//   runs in a `vm` context, which holds no `process` to read it from (#1361, point 26);
// - a working copy of the project's own (a git worktree of HEAD with the files that differ from
//   it), in which Stryker changes the files in place, so the project's own files are never changed and its tests find
//   git as they do in the project;
// - the budget: past it Stryker is stopped, with every test it was running, and the faults it had not run stand in
//   the report as not run ("Pending"), since its reporter (stryker-plugin.mjs, beside this file) writes the report as
//   the run goes. Before that first snapshot there is no evidence and the command fails;
// - the report, in the open form strength.mjs reads, at the path given;
// - what is measured, as stryker-choice.mjs, beside this file, says: Stryker is told each file in a plain alphabet and
//   no lines, the plug-in picks the files and lines named, each compared as written, and a run is refused, leaving
//   no report, where Stryker read no file of a name told or the lines told are not counted as it counts (#2425).
// Stryker itself is a tool that only runs, installed at one exact version from a lock file of the project's (the
// core's: tests/mutation/), never with its install scripts (floor rules 7 and 15); --tool names that folder.
//
//   node core/scripts/stryker.mjs --tool <folder> [--runner vitest] --report <file> [--budget <seconds>] [--every] [<file>[:<first>-<last>],...]
//       the faults on those lines, or with no file named every file of the config's "code" that is no test; the
//       config is the one the shape check reads (shape.mjs, where()). A file of a language the core's list does not
//       give Stryker (mutation-tools.json, beside this file) is left out, and the run says so, since a project in
//       more than one is measured in its main language alone (#1247, point 5). A file Stryker never reads (in
//       node_modules, say) is refused, with its mend, as are lines of a file one of whose lines ends by a lone CR,
//       U+2028 or U+2029. The budget, where none is given, is MUTATE_BUDGET's, else none.
//       For the audit's test record, --every runs all the tests that name or reach the file (including indirect
//       imports), with node, and names every eligible test that caught each fault once the run finishes.
//       Under the network cut, exclusions leave uncaught faults of that file unmeasured.
// Reads the project; writes the report, and its working copy, which it takes away. git, Node's own modules and
// Stryker.
// Last line: yes
// Done: Keep unconfirmed catches out of both reports and the audit record. Never publish a partial list of catchers.
// Stop before running the tool on a failed working tree listing or one with a diagnostic.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LONGEST, copyOf, fileWord, limitOf, projectOf, run, stopAll, takeAway, testsAgainst } from "./mutation-run.mjs";
import { recordScratch } from "./remove-worktree.mjs";
import { started } from "./started.mjs";
import { loggedAlone, loggedCause, parseBounded } from "./guards.mjs";
import { Refused as ShapeRefused } from "./shape-config.mjs";
import { own } from "./own-mend.mjs";
import { MIB, coreText, readOwn } from "./own-read.mjs";
import { catchers, catchesAt, whole } from "./stryker-plugin.mjs";
import { ACTIVE } from "./stryker-vm.mjs";
import { VITEST_FAILED } from "./stryker-vitest.mjs";
import { linesOf, miscounted, partsOf, told, untaken } from "./stryker-choice.mjs";
import { CAUGHT, LOST, Refused, SURVIVED, refuse, statusOf } from "./strength-report.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const HERE = path.dirname(fileURLToPath(import.meta.url));
// A path as one word of the shell the command runner starts, read as it is written: in single quotes off Windows, each
// of its own written as '\'', so no $, ` or \ is expanded; in double quotes on Windows, where a path that holds one, or
// a %, is refused, as is one that holds a line break anywhere.
export const word = (p, windows = process.platform === "win32") => {
  if (/[\r\n\0]/u.test(p) || (windows && /["%]/u.test(p))) refuse(`the path ${JSON.stringify(p)} holds a character the shell's word cannot hold as it is`, `run from a folder whose path holds no line break${windows ? ", double quote or %" : ""}`);
  return windows ? `"${p}"` : `'${p.replaceAll("'", "'\\''")}'`;
};

// The tests to run for one fault, those of the file the plan names for it; none in the run before any fault
// (Stryker's dry run): from `map`, { files: { file: [tests] }, plan: <its path>, asIs: <a folder> }. The plan, which
// names a file for each fault of a whole run, and the run's report and map are read up to 64 mebibytes.
export function testsFor(map, active, readPlan = p => parseBounded(readOwn(p, { root: path.dirname(p), bound: 64 * MIB }))) {
  if (active === undefined || active === "") return [];
  return map.files[readPlan(map.plan)[active]] ?? [];
}

// The folder the tests now running are named in by their process ids, each a group of its own off Windows, so that
// the run that stops Stryker stops them too (stopTests), and the words node is given before a test's file (none, or
// the Vitest adapter and the project's vitest); both set from the map by dispatch.
let groups = null, runner = [];

// The words node is given to run one test: its file, after the preload that hands the fault switched on to the code
// the test runs in a `vm` context (stryker-vm.mjs, beside this file; #1361, point 26), or after the runner's
// (`prefix`), as vitest is given it, which runs its tests in processes of its own.
const VM = ["--import", pathToFileURL(path.join(HERE, "stryker-vm.mjs")).href];
export const argsOf = (prefix, test) => [...(prefix.length ? prefix : VM), fileWord(test)];

// The program of the vitest installed at the project's root (`root`), as its package.json names it: its real path, its
// links followed as the system follows them, from the root (or whole, where it lies outside it), so node runs the file
// judged here and never reads the links again; or null where none is installed, it names none, or the one it names
// is no file inside the folder, its links followed too (a folder would have node run its own package's main, wherever
// that stands).
export function vitestAt(root) {
  const folder = "node_modules/vitest";
  let bin;
  try { bin = JSON.parse(readOwn(path.join(root, folder, "package.json"), { root })).bin; } catch { return null; }
  const named = typeof bin === "string" ? bin : bin?.vitest;
  if (typeof named !== "string") return null;
  const at = path.posix.join(folder, named.replaceAll("\\", "/"));
  try {
    const real = fs.realpathSync.native(path.join(root, at)), inside = path.relative(fs.realpathSync.native(path.join(root, folder)), real);
    if (!at.startsWith(`${folder}/`) || !inside || inside.split(path.sep)[0] === ".." || path.isAbsolute(inside) || !fs.statSync(real).isFile()) return null;
    const fromRoot = path.relative(fs.realpathSync.native(root), real);
    return fromRoot.split(path.sep)[0] === ".." || path.isAbsolute(fromRoot) ? real : fromRoot.split(path.sep).join("/");
  } catch { return null; }
}

// One run of a test with `node`, its fault switched on or not: run stops a test past its time
// and all it started, named in `groups` while it runs.
async function once(test, seconds, env) {
  let at = null;
  const started = pid => { if (groups) fs.writeFileSync(at = path.join(groups, String(pid)), ""); };
  const receipt = (code, byte) => byte === code && (code === 0 || code === VITEST_FAILED) ? "" :
    "check vitest/node support, remove ? or # from paths, check aliases for redirected test files and confirm tests ran in every selected project";
  const r = await run(argsOf(runner, test), process.cwd(), seconds, env, started, 0, runner.length ? receipt : undefined);
  if (at) fs.rmSync(at, { force: true });
  return r;
}

// Each test named in `dir` stopped with all it started: a test Stryker's stop left running, the budget past or a
// signal come.
export function stopTests(dir) {
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const pid = Number(name);
    if (Number.isInteger(pid) && pid > 0) try { if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(pid), "/t", "/f"]); else process.kill(-pid, "SIGKILL"); } catch { /* (it ended) */ }
    fs.rmSync(path.join(dir, name), { force: true });
  }
}

// Each dispatcher is a separate process. Only the first to claim the test runs it as it stands. Its claim stays
// in the scratch folder for the run. Others wait for the whole result, at most the test's limit and a second to
// write it, in case the dispatcher itself stopped.
export async function asItStands(test, asIs, run1 = once) {
  const at = path.join(asIs, `${Buffer.from(test).toString("hex")}.json`);
  const read = () => parseBounded(readOwn(at, { root: asIs }));
  if (fs.existsSync(at)) return read();
  try { fs.mkdirSync(`${at}.run`); } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const until = Date.now() + (LONGEST + 1) * 1000;
    while (!fs.existsSync(at) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 50));
    return read();
  }
  const env = { ...process.env };
  delete env[ACTIVE];
  const r = await run1(test, LONGEST, env);
  whole(at, r);
  return r;
}

// Record the first catch (all with --every) before returning 1. A launch failure returns 2 with its reason
// and any catches already proved on this attempt. A retry starts without the previous attempt's evidence.
// The reporter checks that record since Stryker itself treats both exits alike.
export async function dispatch(map, active, run1 = once) {
  groups = map.groups ?? null;
  runner = map.runner?.length ? [path.join(HERE, "stryker-vitest.mjs"), ...map.runner] : [];
  if (active === undefined || active === "") return 0;
  const caught = [], at = catchesAt(map.plan, active);
  let excluded = false;
  fs.rmSync(at, { force: true });
  for (const test of testsFor(map, active)) {
    const was = await asItStands(test, map.asIs, run1);
    const now = was.result === "passed" ? await run1(test, limitOf(was.took), process.env) : null;
    const launchError = was.launchError || now?.launchError;
    if (launchError) {
      whole(at, { test, launchError, caught });
      return 2;
    }
    if (!now) { excluded = true; continue; }
    if (now.result === "passed") continue;
    caught.push(test);
    if (!map.every) break;
  }
  whole(at, caught.length ? caught : { excluded });
  return caught.length ? 1 : 0;
}

// The tests left out, failing or past LONGEST as they stood, from the folder the faults kept them in.
const leftOut = asIs => fs.readdirSync(asIs).filter(f => f.endsWith(".json")).map(f => [Buffer.from(f.slice(0, -5), "hex").toString(), parseBounded(readOwn(path.join(asIs, f), { root: asIs }))]).filter(([, r]) => !r.launchError && r.result !== "passed").map(([t]) => t).sort();

// The run's options for Stryker: its command runner starting this script with --tests, in place in the working copy,
// with the core's reporter and ignorer and nothing else; `mutate` the names as Stryker is told them (told).
export function optionsOf({ mutate, mapAt, scratch, report, plan, sources, lines, took, concurrency = Math.max(1, os.cpus().length) }) {
  return {
    mutate, testRunner: "command", commandRunner: { command: `${word(process.execPath)} ${word(path.join(HERE, "stryker.mjs"))} --tests ${word(mapAt)}` },
    coverageAnalysis: "off", inPlace: true, timeoutMS: 24 * 3600 * 1000, timeoutFactor: 1, tempDirName: path.join(scratch, "stryker-tmp"), cleanTempDir: "always", concurrency,
    plugins: [path.join(HERE, "stryker-plugin.mjs")], reporters: ["core-report"], ignorers: ["core-lines"], coreRun: { report, plan, sources, lines, took },
    logLevel: "warn", fileLogLevel: "off", warnings: { unknownOptions: false }, allowConsoleColors: false,
  };
}

// Stryker, while it runs: the way to stop it with all it started, for a signal that stops this run.
let stopStryker = () => {};

// Stryker run in the working copy, stopped past `seconds`: { ended, out }, `ended` false where the budget stopped it.
function stryker(bin, configAt, cwd, seconds) {
  return new Promise(done => {
    const group = process.platform !== "win32", child = spawn(process.execPath, [bin, "run", configAt], { cwd, detached: group, stdio: ["ignore", "pipe", "pipe"] });
    let out = "", stopped = false;
    const keep = d => { out = (out + d).slice(-4000); };
    child.stdout.on("data", keep); child.stderr.on("data", keep);
    const stop = () => { try { if (group) process.kill(-child.pid, "SIGKILL"); else spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]); } catch { /* (it ended) */ } };
    stopStryker = stop;
    const timer = Number.isFinite(seconds) ? setTimeout(() => { stopped = true; stop(); }, Math.max(1, seconds) * 1000) : null;
    child.on("close", code => { if (timer) clearTimeout(timer); stopStryker = () => {}; done({ ended: !stopped, code, out }); });
  });
}

// The counts of a report's faults by their status.
export function counted(report) {
  const out = {};
  for (const f of Object.values(report.files ?? {})) for (const m of f.mutants) {
    const status = statusOf(m);
    out[status] = (out[status] ?? 0) + 1;
  }
  return out;
}

// The install of Stryker in the folder `folder` from its lock file, with no install scripts and nothing from outside the
// registry, as a job runs it before the strength check.
export const installIn = folder => `npm ci --ignore-scripts --allow-git=none --allow-remote=none --allow-file=none --allow-directory=none --workspaces=false --prefix ${folder}`;

// What the command line asks: { out, tool, bin, budget, vitest, every, named }, or a refusal.
function askedOf(argv) {
  const value = flag => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : null; };
  const out = value("--report"), tool = value("--tool"), budget = Number(value("--budget") ?? (process.env.MUTATE_BUDGET || Infinity));
  if (!out || !tool || !(budget > 0)) refuse("Stryker's run was not told where Stryker is installed, where to write its report, or its budget in seconds", "run node scripts/stryker.mjs --tool <the folder Stryker is installed in> --report <file> [--budget <seconds>] [--every] [<file>[:<first>-<last>],...]");
  const by = value("--runner"), every = argv.includes("--every");
  if (every && by === "vitest") refuse("--every supports only Node tests and cannot audit Vitest project filters and pools", "omit --every for vitest, or use a runner that reports each test separately for the audit");
  if (by !== null && by !== "vitest") refuse(`Stryker's run was told to run its tests with ${by}`, "give --runner vitest, for tests vitest runs, or no --runner, for tests run by node <file>");
  const bin = path.resolve(tool, "node_modules", "@stryker-mutator", "core", "bin", "stryker.js");
  if (!fs.existsSync(bin)) refuse(`Stryker is not installed in ${tool}`, `install it there from its lock file, with no install scripts: ${installIn(tool)} (in the core: node scripts/install.mjs mutation)`);
  const flags = new Set(["--report", "--tool", "--budget", "--runner"]);
  return { out: path.resolve(out), bin, budget, every, vitest: by === "vitest", named: argv.filter((a, i) => a !== "--every" && !flags.has(a) && !flags.has(argv[i - 1])) };
}

// The run's files in `scratch`: the tests of each file wanted, the folder the tests' runs as they stand are kept in,
// the folder the tests running are named in, and Stryker's options. Gives the options' path and the first folder.
function setUp(scratch, { wanted, parts, project, every, report, prefix }) {
  const mapAt = path.join(scratch, "tests.json"), plan = path.join(scratch, "plan.json"), configAt = path.join(scratch, "stryker.json"), asIs = path.join(scratch, "as-is");
  const { texts } = project, testsFor = testsAgainst(project, every);
  fs.mkdirSync(asIs);
  fs.mkdirSync(path.join(scratch, "groups"));
  const files = Object.fromEntries(wanted.map(f => [f, testsFor(f)]));
  const empty = wanted.filter(f => !files[f].length);
  if (empty.length) {
    // Only show short names that need no log escapes and cannot contain a list separator.
    const shown = empty.filter(f => /^[\w./-]{1,200}$/u.test(f)).slice(0, 5).map(loggedCause);
    if (shown.length < empty.length) shown.push(`[${empty.length - shown.length} not shown]`);
    console.log(`stryker: no tests selected for ${shown.join(", ")}. Check which files the tests name or import indirectly.`);
  }
  fs.writeFileSync(mapAt, JSON.stringify({ files, every, plan, asIs, groups: path.join(scratch, "groups"), runner: prefix }));
  // (each file's text as it stands, for the report: Stryker writes its own into the files in place)
  const sources = path.join(scratch, "sources.json"), lines = path.join(scratch, "lines.json"), took = path.join(scratch, "took");
  fs.writeFileSync(sources, JSON.stringify(Object.fromEntries(wanted.map(f => [f, texts[f]]))));
  fs.writeFileSync(lines, JSON.stringify(linesOf(parts, wanted)));
  fs.writeFileSync(configAt, JSON.stringify(optionsOf({ mutate: [...new Set(wanted.map(told))], mapAt, scratch, report, plan, sources, lines, took })));
  return { configAt, asIs, took, plan };
}

// The report of a run that measured nothing, in the open form strength.mjs reads.
const EMPTY = `${JSON.stringify({ schemaVersion: "1", thresholds: { high: 80, low: 60 }, files: {} })}\n`;
const rerun = every => `check the working folder and process limits for the dispatcher and its tests, then rerun${every ? " --every before using the test record" : " the mutation command"}`;

// The audit needs all catchers of each fault. Publish the names together,
// only on completion. Use short ids since the same test may catch thousands of faults.
export function attributed(result, plan, c = counted(result), left = []) {
  if (Object.keys(c).some(status => !["Killed", "Unmeasured", ...SURVIVED].includes(status))) return result;
  const ids = new Map(), catches = new Map();
  for (const file of Object.values(result.files)) for (const m of file.mutants) {
    if (m.status !== "Killed") continue;
    const { names, problem } = catchers(plan, m.id);
    if (problem) refuse(problem, rerun(true));
    catches.set(m, names.map(name => {
      if (!ids.has(name)) ids.set(name, String(ids.size));
      return ids.get(name);
    }));
  }
  for (const [m, by] of catches) m.killedBy = by;
  const tested = [...ids].map(([name, id]) => [name, { tests: [{ id, name }] }]);
  return { ...result, ...(left.length || c.Unmeasured ? { config: { eligibleOnly: true } } : {}), testFiles: Object.fromEntries([...tested, ...left.map(name => [name, { tests: [] }])]) };
}

// The reporter distinguishes a completed dispatch with exclusions from a launch problem.
export function checkDispatch(result, ended, every, warn = console.warn) {
  if (!ended && (!result || !Object.keys(result.files).length)) refuse("the budget ran out before a complete fault plan was recorded", "rerun with enough time for Stryker to plan the faults, or unset MUTATE_BUDGET");
  if (!result) refuse("Stryker wrote no report", rerun(every));
  let problem;
  for (const file of Object.values(result.files)) for (const m of file.mutants) {
    // A later unreadable miss must not be hidden by an earlier command timeout.
    if (m.statusReason === LOST) refuse(LOST, rerun(every));
    if (m.statusReason && statusOf(m) !== "Unmeasured") problem ??= m.statusReason;
  }
  if (!problem) return;
  if (ended) refuse(problem, rerun(every));
  warn(own`warning: ${problem}. Mend: ${rerun(every)}`);
}

// What the run says once it ends: the tests left out, and the counts, of every status the report holds, each as the
// strength check counts it (strength-report.mjs): a fault Stryker passed over among those that survived.
function said(report, { asIs, ended, files, every, plan }) {
  const result = fs.existsSync(report) ? parseBounded(readOwn(report, { root: path.dirname(report), bound: 64 * MIB })) : null;
  checkDispatch(result, ended, every);
  const c = counted(result), all = Object.values(c).reduce((a, b) => a + b, 0), left = leftOut(asIs);
  if (every && ended) {
    const final = attributed(result, plan, c, left);
    if (final.testFiles) {
      whole(report, final);
      if (left.length) console.log("Catches attributed among eligible tests only. No complete audit.");
    } else console.log("no tests named for the record because a fault did not finish");
  }
  if (left.length) console.log(`left out, failing or past ${LONGEST} s as they stand: ${left.join(", ")}${process.env.CORE_OFFLINE ? " (the network is cut off here, so a test that reaches it may be among them)" : ""}`);
  const n = statuses => statuses.reduce((a, s) => a + (c[s] ?? 0), 0), others = Object.keys(c).filter(s => ![...CAUGHT, ...SURVIVED, "Pending", "Unmeasured"].includes(s));
  console.log(`stryker: ${all} faults in ${files} files: ${n(CAUGHT)} caught, ${n(SURVIVED)} survived${c.Ignored ? ` (${c.Ignored} passed over by Stryker, so run against no test)` : ""}${c.Unmeasured ? `, ${c.Unmeasured} not measured (excluded tests)` : ""}, ${c.Pending ?? 0} not run${ended ? "" : " (the budget)"}${others.length ? `, ${n(others)} counted as neither (${others.join(", ")})` : ""}; the report is written`);
}

// Of the files named (`named`, as the command line gives them) and of the code (`code`), those Stryker measures, of the
// endings the core's list gives it, and `left` the others: { named, code, left }. Where files were named and none is
// Stryker's, `named` is null: there is nothing to measure.
const ENDINGS = parseBounded(coreText("scripts/mutation-tools.json")).languages.filter(l => l.tool === "Stryker").flatMap(l => l.endings);
export function strykers(named, code, endings = ENDINGS) {
  const ours = f => endings.includes(path.posix.extname(f));
  const parts = partsOf(named), mine = parts.filter(p => ours(p.file)).map(p => p.part);
  const left = [...new Set((parts.length ? parts.map(p => p.file) : code).filter(f => !ours(f)))];
  return { named: parts.length && !mine.length ? null : mine, code: code.filter(ours), left };
}

// Select each source once even if several line ranges were requested.
function wantedOf(parts, code) {
  if (!parts) return code;
  const wanted = [...new Set(parts.map(p => p.file))];
  for (const file of wanted) {
    if (!code.includes(file)) refuse(`${file} is no file of the code the shape check's config reads`, 'name a file of its "code" that is no test, with its lines as <file>:<first>-<last>');
  }
  return wanted;
}

// Refuses the run with what the choice gives ({ what, mend }), where it gives one.
const unless = no => { if (no) refuse(no.what, no.mend); };

async function main(argv) {
  const t = argv.indexOf("--tests");
  if (t >= 0) return dispatch(parseBounded(readOwn(argv[t + 1], { root: path.dirname(argv[t + 1]), bound: 64 * MIB })), process.env[ACTIVE]);
  const { out, bin, budget, vitest, every, named: asked } = askedOf(argv), until = Date.now() + budget * 1000;
  const program = vitest ? vitestAt(".") : null;
  if (vitest && !program) refuse("the tests are to be run by vitest, and node_modules/vitest at the project's root names no program", "install the project's packages first (npm ci --ignore-scripts), as its job does before its tests, then run this again");
  const project = projectOf(), { named, code, left } = strykers(asked, project.code), { texts } = project;
  if (left.length) console.log(`left out, of languages the core's list does not give Stryker: ${left.join(", ")}`);
  if (named === null || !code.length) {
    fs.writeFileSync(out, EMPTY);
    console.log("stryker: no file of a language Stryker measures, so nothing was measured; the report is written");
    return 0;
  }
  const parts = named.length ? partsOf(named) : null;
  const wanted = wantedOf(parts, code);
  unless(miscounted(parts, texts));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "stryker-")), copies = [], scratch = path.join(tmp, "run");
  const made = new Map(), cleanup = () => takeAway(copies, tmp, undefined, { made });
  const stop = () => { stopStryker(); stopTests(path.join(scratch, "groups")); stopAll(); cleanup(); process.exit(130); };
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
  let cleanupStatus;
  try {
    fs.mkdirSync(scratch);
    recordScratch(made, scratch);
    const dir = copyOf(path.join(tmp, "copy"), copies);
    const { configAt, asIs, took, plan } = setUp(scratch, { wanted, parts, project, every, report: out, prefix: program ? [program] : [] });
    fs.rmSync(out, { force: true });
    const ran = await stryker(bin, configAt, dir, (until - Date.now()) / 1000);
    stopTests(path.join(scratch, "groups"));
    if (ran.ended && ran.code !== 0) refuse(`Stryker ended with ${ran.code}: ${ran.out.trim().split("\n").slice(-12).join("\n")}`, "run the tests that name the files as they stand, and Stryker by hand with the options above, and mend what it says");
    // (asked once Stryker has planned its faults, ended or stopped: by then it has read every file it reads)
    const missed = ran.ended || fs.existsSync(plan) ? untaken(wanted, took) : null;
    if (missed) fs.rmSync(out, { force: true });
    unless(missed);
    said(out, { asIs, every, plan, ended: ran.ended, files: wanted.length });
  } finally { cleanupStatus = cleanup(); }
  return cleanupStatus;
}

if (started(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, e => {
    if (!(e instanceof Refused || e instanceof ShapeRefused)) throw e;
    console.error(`FAIL: ${loggedAlone(e.message)}`);
    process.exitCode = 1;
  });
}
