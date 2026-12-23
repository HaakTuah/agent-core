// How strong the tests are (tasks/test-strength.md, "How strong the tests are"; #253), for every project that takes the
// core: whether the tests would fail if a fault were put into the code on purpose, measured on the lines a pull request
// changes. The project's *mutation tool* (its manifest's row: a tool of the project's own or of the core's list; the
// core's AGENTS.md names its own, Stryker run by stryker.mjs beside this file) puts the faults in and writes what it
// found in the report strength-report.mjs sets out for any tool; this script runs it, with no shell, as the row says,
// `{lines}` given the lines to fault (./<file>:<first>-<last>, joined by commas) and `{report}` the file to write, and
// reads the report: a fault a test failed on (Killed, Timeout) was caught, one none did (Survived, NoCoverage), or the
// tool passed over (Ignored), survived, and one the tool did not run (Pending) is counted as not run. Where the row
// names no tool, or `none`, it says that it reads no report and measures nothing (#2265, point 6).
// Last line: yes; the code review reads the tests too, but no check behind this one counts what they catch.
// Done: each fault the report holds on the lines measured, of a status the open schema names, is counted as caught,
// surviving, not run or, where it left the code unable to compile or start, neither, as strength-report.mjs sets out;
// once a baseline stands, a survivor on a changed line it does not list fails. A status outside that schema, which no
// tool that writes it gives, is not its to stop. Pending due to an exclusion cannot justify a
// baseline write. On a pull request the upper bound must fit the listed debt. Before starting a measure, stop on
// a failed working tree listing or one with a diagnostic.
//
// Reported first: the number is printed, and in the job's summary, and fails nothing while the project has no
// baseline. Its baseline stands beside the shape check's (strength-baseline.json in the same folder), in its form:
// "listed", each fault that survives (by its file, its line's text and what it became) to how many times; "grown",
// the reason of each that had to join; "whole", the day and commit of the whole run it was written from. Once it
// stands, a fault that survives on a changed line and the baseline does not list fails, with its mend: a test that
// catches it, or, where it changes nothing the program does, the entry listed with that reason under "grown". An entry
// may join the baseline only with that reason, or in the pull request that records a new whole run. The baseline is
// read by kind, a file and what became what, whatever line a fault stands on: of each kind, the survivors on the
// changed lines and what the lines left alone still hold may not pass what it lists, so debt that only moved stays
// listed; and a pull request may not list fewer of a kind than still survive. Where the tool's budget leaves faults on
// the lines left alone unrun, it is run once more on those lines alone, with a budget of its own (#408). The whole run is
// the audit's, outside the suite (tasks/cleaning.md): --whole runs the tool on every file of the code and writes the
// baseline from it. A test file the pull request deletes is named, for its description to say why (the review reads
// it, roles/shared/review-guidelines.md). Where the row says `none`, or there is no row, the check says plainly that it reads no
// mutation tool's report and measures nothing, and why (no row: the step, setup/sync-notes.md). The code and the tests are the shape check's config's.
//
//   node core/scripts/strength.mjs           on a pull request, STRENGTH_BASE set to the branch it merges into
//                                            (origin/main): the lines it changes; with no base, nothing to measure
//   node core/scripts/strength.mjs --whole   the whole run, which writes the baseline: the first, or the new one
//   node core/scripts/strength.mjs --lower <file>[,<file>...]   a cleaning task's run: the tool on those files whole,
//                                            and their entries lowered to what still survives; nothing joins
// Run from the project's root, as a step of the job that runs its tests. git and Node's own modules.
// This file is where the check runs on a project: its rows, config and code, the tool, the command line. What a
// report holds is strength-report.mjs, and the verdict on a run, with the baseline's kinds, strength-verdict.mjs.
// In the core alone, the change is tried also by strength-cases.mjs (#1968), reported apart from that verdict.
import { baselineOf, toolOf, ROW } from "./audit-record.mjs";
export { baselineOf, toolOf };
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { CODE, OTHER } from "./code-shape.mjs";
import { asText, logged, loggedAlone, parseBounded, withoutMark } from "./guards.mjs";
import { ownParts } from "./own-mend.mjs";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { pathIn } from "./reading.mjs";
import { notLinked, outsideCopy, parseBaseline, parseConfig, where } from "./shape.mjs";
import { Refused as ShapeRefused } from "./shape-config.mjs";
import { listArgs, lsFiles } from "./shape-files.mjs";
import { guard } from "./mend.mjs";
import { guardProcess, REVISION, SAFE as GIT_SAFE } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { RESTORE, Refused, SURVIVED, counted, faultsOf, refuse } from "./strength-report.mjs";
import { again, kindOf, lowered, needed, recordsWhole, verdict, watched } from "./strength-verdict.mjs";
import { andHidden } from "./hidden.mjs";
import { gitPath } from "./git-path.mjs";
import { coreItself } from "./core-path.mjs";
import { examples } from "./strength-cases.mjs";
guardProcess();
// (the baseline, read whole, as the copies check reads its own: a project's list of survivors can pass a mebibyte)
const BASELINE = 64 * MIB;

const SAFE = [...GIT_SAFE, "-c", "core.quotePath=false"];
const git = (args, cwd) => gitExec([...SAFE, ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const tolerant = read => { try { return read(); } catch { return null; } };

// A file of the project's, read and written through no link (shape.mjs, notLinked): its path, or a refusal.
export const unlinked = file => { try { return notLinked(file); } catch (e) { const { what, mend } = ownParts(e.message); return refuse(what, mend ?? "make it a plain file of the project's own"); } };

// The project's rules: its manifest, else (the core) its AGENTS.md; and where the core's scripts lie from its root.
export function rulesHere(root = ".") {
  for (const [file, home] of [["core-manifest.md", null], ["AGENTS.md", ""]]) {
    // (the core's AGENTS.md with its part in the hidden place, hidden.mjs)
    const own = ownText(path.join(root, file), { root }), text = file === "AGENTS.md" ? andHidden(root, file, own) : own;
    if (text !== null) return { text, home: home ?? pathIn(text) };
  }
  return { text: "", home: "core/" };
}

// A file's name from the diff's "+++ " header (the text after it): its quotes and escapes undone (git-path.mjs), the
// "b/" before the name gone.
export const headerName = text => gitPath(text).slice(2);

// The lines a pull request changes, of the files of code: a Map of file to a Set of line numbers, read from git's diff
// of the base (where they part, if git can tell; else the base itself) against the working folder.
export function changedLines(base, code) {
  const from = tolerant(() => git(["merge-base", base, "HEAD"]).trim()) || base;
  const out = new Map();
  if (!code.length) return out;
  let file = null, head = false;
  for (const line of git(["diff", "-U0", "--no-color", "--no-renames", "--no-ext-diff", from, "--", ...code]).split("\n")) {
    // (a header is read only between a file's "diff" line and its first hunk: a line added that starts with "++ " shows
    // as "+++ ", and is a line of text; #2305)
    if (line.startsWith("diff --git ")) { head = true; file = null; }
    else if (head && line.startsWith("+++ ")) file = line === "+++ /dev/null" ? null : headerName(line.slice(4));
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/u.exec(line);
    if (hunk) head = false;
    if (!file || !hunk) continue;
    const first = Number(hunk[1]), count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    if (!out.has(file)) out.set(file, new Set());
    for (let n = first; n < first + count; n++) out.get(file).add(n);
  }
  return new Map([...out].filter(([, lines]) => lines.size));
}

// A file as the tool is told it: from "./", so that no name a project holds reads as one of the tool's options. A name
// that holds a comma is refused, since the files are joined by commas and the tool would read it as more than one.
export const toTool = file => (file.includes(",") ? refuse(`${file}, a file of the code, holds a comma, which the mutation tool would read as between two files`, "rename it without a comma") : `./${file}`);
// Whole files as the tool is told them: each from "./", joined by commas.
export const filesArg = files => files.map(toTool).join(",");

// The lines as the tool is told them: ./<file>:<first>-<last> for each run of lines, joined by commas.
export function linesArg(changed) {
  const runs = [];
  for (const [file, lines] of changed) {
    const sorted = [...lines].sort((a, b) => a - b);
    let start = sorted[0];
    for (let i = 1; i <= sorted.length; i++) {
      if (sorted[i] === sorted[i - 1] + 1) continue;
      runs.push(`${toTool(file)}:${start}-${sorted[i - 1]}`);
      start = sorted[i];
    }
  }
  return runs.join(",");
}


// The baseline at `at` as the check reads it ({ listed, grown, whole }), from its text; null where there is none.
function baselineFrom(text, at) {
  if (text === null || text === undefined) return null;
  const b = parseBaseline(text, at, `write it again from the audit's whole run (node core/scripts/strength.mjs --whole), or take it back as the base holds it`);
  return { ...b, whole: tolerant(() => parseBounded(text).whole) ?? null };
}

// The tool run, as the row says, on the lines given: the report's text. It throws a Refused where the tool fails or
// writes none.
export function runTool(command, lines, cwd = ".") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "strength-")), report = path.join(dir, "report.json");
  try {
    // (each placeholder's value is put in as text alone, both in one pass over the word, so a name is told as it is,
    // whatever marks it holds)
    const given = { "{lines}": lines, "{report}": report }, args = command.map(w => w.replace(/\{lines\}|\{report\}/gu, m => given[m]));
    // (the tool runs the project's tests, code the core did not write, so it is given no mark: own-mend.mjs)
    const r = spawnSync(args[0], args.slice(1), { cwd, encoding: "utf8", env: withoutMark(), stdio: ["ignore", "inherit", "inherit"], shell: false });
    if (r.error || r.status !== 0) refuse(`the mutation tool (${command.join(" ")}) ${r.error ? `could not start (${r.error.code ?? "no code given"})` : `ended with ${r.status ?? r.signal}`}`, `run the row's command by hand, mend what it says, and see that it writes its report to {report}`);
    if (!fs.existsSync(report)) refuse(`the mutation tool (${command.join(" ")}) wrote no report`, "put {report} in the row's command where the tool takes the path of its report, in the form the core's scripts/strength-report.mjs sets out at its top");
    return readOwn(report, { root: dir, bound: 64 * MIB }); // (a whole run's report of every fault can pass a mebibyte)
  } finally { fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
}


// The test files the pull request deletes, none of the copy's (outsideCopy).
const deletedTests = (base, tests) => (tests.length ? outsideCopy(git(["diff", "--name-only", "--diff-filter=D", "--no-renames", tolerant(() => git(["merge-base", base, "HEAD"]).trim()) || base, "--", ...tests]).split("\n").filter(Boolean)) : []);

const summary = lines => { if (process.env.GITHUB_STEP_SUMMARY) tolerant(() => fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.map(l => `- ${l}`).join("\n")}\n`)); };

// Setup still uses its own listing. A measure requires the shape check's refusal on any diagnostic.
const forSetup = (specs, root) => specs.length ? git(listArgs(specs), root).split("\0").filter(Boolean) : [];
// The code the measure reads under a config: each file of its "code" in a language the core knows by its ending,
// JavaScript's, TypeScript's or another's, that is no test (read-nothing.mjs names the check where it is none; #459).
export function measuredCode(config, root = ".", list = forSetup) {
  const listed = specs => outsideCopy(list(specs, root).filter(f => !tolerant(() => fs.lstatSync(path.join(root, f)).isSymbolicLink())), root);
  const tests = new Set(listed(config.tests));
  return listed(config.code).filter(f => !tests.has(f) && [...CODE, ...OTHER].includes(path.posix.extname(f)));
}

// The project as the check reads it: its tool, its config, its code (measuredCode) and the baseline's path. A
// change "touches" the code or the tests where it changes any file their pathspecs read (data the code reads too),
// but the two baselines and a text in Markdown, such as an audit's report.
function project(measuring) {
  const { text, home } = rulesHere(), tool = toolOf(text);
  const configAt = where(text);
  if (!fs.existsSync(unlinked(configAt))) return { tool, home, config: null };
  const config = parseConfig(readOwn(configAt), configAt);
  const code = measuring && tool?.command ? measuredCode(config, ".", lsFiles) : [];
  return { tool, home, config, code, at: baselineOf(config) };
}

// The text of a measured source file, up to `bound` bytes (64 MiB): null where it is not there; one that stands and is not read (past
// that, or no plain file of the project's own) refuses the run, since a source read as empty would hide the faults that
// stand on its lines the change left alone.
export function source(file, bound = 64 * MIB) {
  try { return readOwn(unlinked(file), { bound }); } catch (e) {
    if (e instanceof Refused) throw e;
    if (e.code !== "ENOENT") refuse(`${file}, a source the tool measures, could not be read (${e.code})`, "keep it a plain file of the project's own of at most 64 MiB, or leave it out of what the tool measures");
    return null;
  }
}

// A pull request's run: the tool on the changed lines; then, where a kind's survivors there or its entries lowered
// call for it (needed()), on the lines the change left alone that could hold that kind (watched()), and once more on
// those of them whose faults it left unrun (again()).
async function onPullRequest(p, base) {
  const changed = changedLines(base, p.code), deleted = deletedTests(base, p.config.tests), touched = touches(p, base);
  const baseline = baselineFrom(tolerant(() => ownText(unlinked(p.at), { bound: BASELINE })), p.at);
  const was = baselineFrom(tolerant(() => git(["show", `${base}:${p.at}`])), `${base}:${p.at}`);
  const read = f => (p.code.includes(f) ? source(f) : null);
  const faults = measured(p, changed, baseline);
  const ids = baseline ? needed(faults, baseline, was, recordsWhole(baseline, was, touched)) : [];
  const kinds = new Set(ids.map(kindOf)), ofKinds = all => all.filter(f => kinds.has(kindOf(f.id)));
  // (the lines on which the first run found any fault, of any kind: those a second run would face again)
  const around = ids.length ? measured(p, watched(ids, read, changed), baseline) : [], found = new Map();
  for (const f of around) found.set(f.file, (found.get(f.file) ?? new Set()).add(f.line));
  const still = ids.length ? again(ofKinds(around), lines => ofKinds(measured(p, lines, baseline)), found) : [];
  const { lines, fails } = verdict({ faults, still, baseline, was, at: p.at, deleted, touched, texts: read });
  // Only in the core. These extra trials report separately, with no say in the verdict or the baseline.
  if (p.home === "" && coreItself()) {
    // Read both nominated workflow readers as the base holds them. Git's changed lines alone miss a deletion.
    const listed = () => git(["ls-tree", "-z", "--name-only", base, "--", "tests/"]).split("\0");
    const unchanged = (file, text) => tolerant(() => git(["show", `${base}:${file}`]).replaceAll("\r\n", "\n")) === text.replaceAll("\r\n", "\n");
    lines.push(...await examples(p.config, changed, files => changedLines(base, files), { listed, unchanged }));
  }
  for (const l of lines) (l.startsWith("FAIL") ? console.error : console.log)(logged(l));
  summary(lines);
  return fails ? 1 : 0;
}

// The faults the tool finds on the lines given (a Map of file to a Set). Before the baseline stands, a tool that cannot
// run, and a name it cannot be told, are said and fail nothing.
function measured(p, lines, baseline) {
  try { return lines.size ? faultsOf(runTool(p.tool.command, linesArg(lines)), lines) : []; } catch (e) {
    if (baseline || !(e instanceof Refused)) throw e;
    console.log(`Reported only, and not measured: ${asText(e.message)}`); // (the manifest's command, as text alone; #1348)
    return [];
  }
}

// Whether the pull request changes a file the code's or the tests' pathspecs read, but the baselines, Markdown and the
// copy's files (outsideCopy).
function touches(p, base) {
  const from = tolerant(() => git(["merge-base", base, "HEAD"]).trim()) || base, record = new Set([p.at, p.config.baseline]);
  return outsideCopy(git(["diff", "--name-only", "--no-renames", from, "--", ...p.config.code, ...p.config.tests]).split("\n")).some(f => f && !record.has(f) && path.posix.extname(f) !== ".md");
}

function requireMeasured(faults) {
  const missing = counted(faults).unmeasured;
  if (missing) refuse(`${missing} faults not measured because tests were excluded, so no baseline was written`, RESTORE);
}

// The whole run: the tool on every file of the code, and the baseline written from it, keeping the reasons of the
// entries that still stand.
function whole(p) {
  const faults = faultsOf(runTool(p.tool.command, filesArg(p.code)), null), unrun = faults.filter(f => f.status === "Pending").length;
  requireMeasured(faults);
  if (unrun) refuse(`the mutation tool left ${unrun} faults not run, so the whole run is not whole`, "run it again with no budget (MUTATE_BUDGET unset for the core's tool)");
  const old = baselineFrom(tolerant(() => ownText(unlinked(p.at), { bound: BASELINE })), p.at);
  const listed = {};
  for (const f of faults.filter(f => SURVIVED.includes(f.status))) listed[f.id] = { count: (listed[f.id]?.count ?? 0) + 1 };
  const grown = Object.fromEntries(Object.entries(old?.grown ?? {}).filter(([id]) => id in listed));
  const head = tolerant(() => git(["rev-parse", "HEAD"]).trim()) ?? "unknown";
  const sorted = Object.fromEntries(Object.entries(listed).sort(([a], [b]) => a.localeCompare(b)));
  fs.mkdirSync(path.dirname(unlinked(p.at)), { recursive: true });
  fs.writeFileSync(unlinked(p.at), `${JSON.stringify({ whole: { day: new Date().toISOString().slice(0, 10), commit: head }, ...(Object.keys(grown).length ? { grown } : {}), listed: sorted }, null, 2)}\n`);
  console.log(`The whole run: ${counted(faults).line}. ${p.at} lists ${Object.keys(listed).length} faults that survive${old ? `, against ${old.listed.size} before` : ""}.`);
  return 0;
}

// A cleaning task's run: the tool on the files named, and the baseline's entries of those files lowered to what
// survives now. Nothing joins, and an entry of another file stays as it was.
function lower(p, named) {
  const files = named.split(",").filter(Boolean);
  const outside = files.find(f => !p.code.includes(f));
  if (outside !== undefined) refuse(`${outside} is no file of the code the shape check's config reads`, "name files of its \"code\" that are no tests, joined by commas");
  const old = baselineFrom(tolerant(() => ownText(unlinked(p.at), { bound: BASELINE })), p.at);
  if (!old) refuse(`there is no baseline at ${p.at} to lower`, "write it first with the audit's whole run (--whole)");
  const now = new Map(), found = faultsOf(runTool(p.tool.command, filesArg(files)), null);
  requireMeasured(found);
  const unrun = found.filter(f => f.status === "Pending").length;
  if (unrun) refuse(`the mutation tool left ${unrun} faults of ${files.join(", ")} not run, so what they would show is not known`, "run it again with no budget (MUTATE_BUDGET unset for the core's tool), or on fewer files at a time");
  for (const f of found.filter(f => SURVIVED.includes(f.status))) now.set(f.id, (now.get(f.id) ?? 0) + 1);
  const listed = Object.fromEntries([...lowered(old.listed, now, files)].map(([id, c]) => [id, { count: c }]));
  // (a reason given for an entry that left follows its kind's debt to the ids it is now listed under)
  const left = Object.keys(old.grown).filter(id => !(id in listed)), why = id => old.grown[id] ?? (old.listed.has(id) ? undefined : old.grown[left.find(g => kindOf(g) === kindOf(id))]);
  const grown = Object.fromEntries(Object.keys(listed).map(id => [id, why(id)]).filter(([, w]) => (w ?? "").trim()));
  fs.writeFileSync(unlinked(p.at), `${JSON.stringify({ ...(old.whole ? { whole: old.whole } : {}), ...(Object.keys(grown).length ? { grown } : {}), listed }, null, 2)}\n`);
  console.log(`${p.at} lists ${Object.keys(listed).length} faults that survive, against ${old.listed.size} before.`);
  return 0;
}

function askedOf(argv) {
  const [option, files] = argv;
  const known = (option === "--whole" && argv.length === 1) || (option === "--lower" && argv.length === 2) || !argv.length;
  if (!known) refuse(`the check does not know ${argv.join(" ")}`, "run it with no option on a pull request, with --whole for the audit's whole run, or with --lower <file>[,<file>...] in a cleaning task");
  return { option, files };
}

function main(argv) {
  const { option, files } = askedOf(argv);
  const base = process.env.STRENGTH_BASE || "";
  const p = project(option || base);
  const none = `The strength check reads no mutation tool's report and measures nothing, and fails nothing for it: the manifest`;
  if (!p.tool) { console.log(`${none} has no row ${ROW}, which names the project's own tool or one of the core's list (${p.home}setup/sync-notes/, "how strong the tests are").`); return 0; }
  if (p.tool.none !== undefined) { console.log(`${none}'s row ${ROW} says \`none\`${p.tool.none ? ` (${asText(p.tool.none)})` : ""}.`); return 0; }
  if (!p.config) { console.log("The measure waits for the shape check's config, whose \"code\" and \"tests\" it reads."); return 0; }
  if (option === "--whole") return whole(p);
  if (option === "--lower") return lower(p, files);
  if (!base) { console.log("No base (STRENGTH_BASE): no pull request's lines to measure."); return 0; }
  if (!REVISION.test(base) || tolerant(() => git(["rev-parse", "--verify", "--quiet", `${base}^{commit}`])) === null) refuse(`STRENGTH_BASE (${JSON.stringify(base).slice(0, 80)}) is no commit here`, "set it to the pull request's base, such as origin/main, and fetch it first");
  return onPullRequest(p, base);
}

if (guard(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (e) { if (!(e instanceof Refused || e instanceof ShapeRefused)) throw e; console.error(`FAIL: ${loggedAlone(e.message)}`); process.exitCode = 1; }
}
