// Run the requested parts of the core's tests (#1133). tests/parts.json assigns each tests/*-test.mjs
// a part, or its default unless the workflow runs it directly. A mapped test keeps both runs.
// "linux" files run on Linux alone, "windowsStarter" moves writes files to starter on Windows.
// Network tests need separate steps. tests-named.mjs also checks the map against the pull request jobs.
// Count literal parts or the suites job's "$PARTS" passed to the step's first command.
//
// Run selected files (RUN from select.mjs) in map order then name order. Each gets Node at the
// repository root without the printer's mark. Continue after failures, report times and mends,
// and count a successful test printing "not run:" separately (#457). This repository only.
// Uses the core's YAML and bash readers (node scripts/install.mjs all).
//
// Last line: yes
// Done: refuse unreadable routing and network assignments, fail a selected test that cannot start or fails.
//
//   node scripts/tests-run.mjs "<parts>" [--list]
//       --list prints the files it would run, one a line, and runs none.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { asText, opener, parseBounded, withoutMark } from "./guards.mjs";
import { guard, unreadWhy } from "./mend.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { locatedCommands } from "./bash-commands.mjs";
import { nodeEntry, uncommented } from "./step-commands.mjs";
import { holds } from "./workflow-expressions.mjs";
import { readOwn } from "./own-read.mjs";
import { WINDOWS_SPLIT, WORKFLOW, pullLists } from "./tests-parts.mjs";
import { NOT_RUN } from "./not-run.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const MAP = "tests/parts.json";
export const TESTS = "tests";
// (the name of a test file the runner runs; tests-named.mjs fails one of another name ending -test.mjs)
export const TEST = /^([\w.-]+)-test\.mjs$/u;
// (the part whose tests reach the network: the workflow names each of its steps, never the map)
export const NETWORK = "network";

// Keep these out of every batch even if an entire step disappears. tests/workflows-test.mjs
// independently holds the workflow to the same network suite. A new network test needs both.
const ONLINE = new Set(["nuget-fetch", "nuget-gate-network", "npm-mend", "init-dotnet"]);
const online = name => ONLINE.has(TEST.exec(name)?.[1]);
const testPath = file => file?.startsWith(`${TESTS}/`) && TEST.test(file.slice(TESTS.length + 1));
const relative = file => file?.replace(/^\.\//u, "");

// Only the printer and the suite timer forward a program. A '--' in other data starts nothing.
function forwarded(file, args, i) {
  if (file === "scripts/printer.mjs") {
    while (["--outside", "--read-status", "--report"].includes(args[i])) i++;
    return i;
  }
  if (file !== "scripts/shape.mjs") return null;
  if (args[i] && !args[i].startsWith("--")) i++;
  return args[i] === "--suite" && args[i + 2] === "--" ? i + 3 : null;
}

function entries({ words, prefix = 0 }) {
  const args = words.map(w => w.text);
  let i = prefix;
  while (args[i] === "node") {
    const at = nodeEntry(args, i + 1);
    if (at === undefined) return testEntries(args.slice(i + 1));
    if (at === null || words.slice(i, at + 1).some(w => w.dynamic)) break;
    const file = relative(args[at]);
    if (file === "scripts/tests-run.mjs") {
      if (args.includes("--list", at + 1)) break;
      if (args.length !== at + 2) throw new Error("expected a single list of parts");
      return { batch: words[at + 1], tests: [] };
    }
    i = forwarded(file, args, at + 1);
    if (i === null) return { tests: testPath(file) ? [file] : [] };
  }
  return { tests: [] };
}

// nodeEntry stops at unknown flags. Remove only a --test reached as an option:
// never mistake a script argument, an option value or a name after -- for one.
function testEntries(args) {
  const flag = args.indexOf("--test");
  if (flag >= 0 && nodeEntry([...args.slice(0, flag), "entry"]) === flag) {
    const at = nodeEntry(args, flag + 1);
    if (typeof at === "number") return { tests: args.slice(at).map(relative).filter(testPath) };
  }
  if (args.some(a => testPath(relative(a)))) throw new Error("unrecognised Node test options");
  return { tests: [] };
}

// This is static coverage, including loop and case bodies. It cannot prove an arbitrary
// expression true, a loop nonempty or a command reached. Refuse explicitly disabled tests.
function off(value) {
  if (value === undefined) return false;
  if (typeof value === "number") return !Number.isFinite(value) || value === 0;
  if (typeof value !== "string") return value !== true;
  let expr = value.trim().replace(/^\$\{\{([\s\S]*)\}\}$/u, "$1").trim().toLowerCase();
  // Only one literal. Reduce numbers first since holds doesn't read exponents.
  const atom = /^[!(\s]*('(?:[^']|'')*'|[\w.+-]+)[)\s]*$/u.exec(expr)?.[1];
  if (!atom) return !expr;
  if (Number.isFinite(Number(atom))) expr = expr.replace(atom, String(Number(atom) !== 0));
  else if (!atom.startsWith("'") && !["null", "true", "false"].includes(atom)) return false;
  return !holds(`\${{ ${expr} }}`, {}, { failed: false });
}

// Earlier shell code could reassign PARTS. Require the first command, alone on its line.
// The parser strips quotes, so check the argument on that line too.
function quotedParts(lines, commands, index) {
  const { row } = commands[index];
  if (index || commands[1]?.row === row || lines.slice(0, row).some(line => uncommented(line).trim())) return false;
  const line = uncommented(lines[row] ?? "").trimEnd();
  return /\s["']?(?:\.\/)?scripts\/tests-run\.mjs["']?\s+"\$(?:PARTS|\{PARTS\})"$/u.test(line);
}

function batchParts(word, source, suites, runs, quoted) {
  if (word.dynamic && ["$PARTS", "${PARTS}"].includes(word.text)) {
    if (suites !== undefined && (!suites || typeof source !== "string" || !/^\$\{\{\s*matrix\.parts\s*\}\}$/u.test(source)
      || !quoted)) throw new Error("expected the job's matrix parts");
    runs.matrix = true;
  } else {
    for (const part of word.text.trim().split(/\s+/u)) {
      if (!/^[a-z]+$/u.test(part)) throw new Error("expected literal part names");
      runs.parts.add(part);
    }
  }
  runs.runner = true;
}

function scanStep(disabled, step, runs, suites) {
  if (step?.run === undefined) return;
  if (typeof step.run !== "string") throw new Error("expected a step's run to be text");
  if (!step.run.includes(".mjs")) return;
  const inactive = disabled || off(step.if);
  const network = typeof step.if === "string" && /contains\(\s*matrix\.parts\s*,\s*'network'\s*\)/iu.test(step.if);
  const commands = locatedCommands(step.run), lines = step.run.split("\n");
  for (const [index, command] of commands.entries()) {
    const found = entries(command);
    if (!found.batch && !found.tests.length) continue;
    if (inactive) throw new Error("disabled test step");
    if (found.batch) batchParts(found.batch, step.env?.PARTS, suites, runs, quotedParts(lines, commands, index));
    for (const file of found.tests) {
      if (online(file.slice(TESTS.length + 1)) && !network) throw new Error(`${file} needs its network condition`);
      runs.tests.add(file);
    }
  }
}

const mapping = value => value && typeof value === "object" && !Array.isArray(value);
function scan(text) {
  const yaml = parseYaml(text, { strict: true }), runs = { tests: new Set(), runner: false, matrix: false, parts: new Set() };
  if (!mapping(yaml) || ("jobs" in yaml && !mapping(yaml.jobs))) throw new Error("expected a workflow with named jobs");
  // Unit callers also pass one step or the steps of one job.
  const jobs = yaml.jobs ? Object.values(yaml.jobs) : [yaml.steps ? yaml : { steps: [yaml] }];
  for (const job of jobs) {
    if (!Array.isArray(job?.steps)) throw new Error("expected a list of job steps");
    const disabled = off(job.if);
    for (const step of job.steps) scanStep(disabled, step, runs, yaml.jobs && job === yaml.jobs.suites);
  }
  return runs;
}

// own-inputs asks about each file in turn. Cache just the last successful workflow.
let previous;
export function workflowRuns(text) {
  try {
    if (previous?.text !== text) previous = { text, runs: scan(text) };
    return structuredClone(previous.runs);
  } catch (e) {
    return { refused: ownMend`${WORKFLOW}: test commands could not be read (${unreadWhy(e)}). Mend: keep enabled test commands in plain bash run steps, with valid YAML and the core's packages installed` };
  }
}

export const runIn = text => workflowRuns(text).tests ?? new Set();

export function routingError(runs, files, map) {
  if (runs.refused) return runs.refused;
  if (runs.runner && !runs.matrix && map?.parts) {
    const missing = [map.default, ...Object.values(map.parts)].find(part => !runs.parts.has(part));
    if (missing) return ownMend`${WORKFLOW}: no batch requests the part ${missing} of ${MAP}. Mend: pass the job's matrix parts to scripts/tests-run.mjs as on main`;
  }
  for (const name of files) {
    if (!online(name)) continue;
    const file = `${TESTS}/${name}`;
    if (!runs.tests.has(file) || file in (map?.parts ?? {}))
      return ownMend`${WORKFLOW}: ${file} needs its own network step. Mend: keep it out of ${MAP} and run it in a step guarded by contains(matrix.parts, 'network')`;
  }
}

// Only parts both carried on a pull request and requested by a batch count for own-inputs.
export function partsCarried(text) {
  const lists = pullLists(text);
  if (!lists || !lists.suites.every(x => typeof x?.parts === "string")) return null;
  const runs = workflowRuns(text);
  const carried = lists.suites.flatMap(x => x.parts.split(" ").filter(Boolean));
  return new Set(carried.filter(part => runs.matrix || runs.parts?.has(part)));
}

// The map's text read: { default, linux, parts, windowsStarter }, or { refused } with what is wrong and its mend.
export function readMap(text) {
  let map;
  try { map = parseBounded(text); } catch (e) { return { refused: ownMend`${MAP} is no JSON (${e.message}). Mend: write it as an object of "default", "linux" and "parts", as it stands on main` }; }
  const word = /^[a-z]+$/u;
  if (!map || typeof map !== "object" || Array.isArray(map) || Object.keys(map).filter(k => k !== "windowsStarter").sort().join() !== "default,linux,parts"
    || typeof map.default !== "string" || !word.test(map.default) || !Array.isArray(map.linux) || !map.linux.every(f => typeof f === "string")
    || !map.parts || typeof map.parts !== "object" || Array.isArray(map.parts) || !Object.values(map.parts).every(p => typeof p === "string" && word.test(p)))
    return { refused: ownMend`${MAP} is not an object of "default", a part's name, "linux", a list of files, and "parts", each file to a part's name. Mend: write it so, as it stands on main` };
  return withWindowsStarter(map);
}

// Only an existing writes assignment can move. Its Linux part stays the map's own.
function withWindowsStarter(map) {
  const { windowsStarter = [] } = map, linux = new Set(map.linux);
  if (!Array.isArray(windowsStarter) || !windowsStarter.every(f => typeof f === "string" && map.parts[f] === WINDOWS_SPLIT.from && !linux.has(f)))
    return { refused: ownMend`${MAP}: "windowsStarter" must list writes files that run on Windows. Mend: keep only files assigned to writes under "parts" and absent from "linux"` };
  return { default: map.default, linux, parts: map.parts, windowsStarter: new Set(windowsStarter) };
}

// What is wrong with the map against the files of tests/ (`files`, their names) and the parts a pull request's jobs
// carry (`carried`): each a line that says its mend.
export function problems(map, files, carried) {
  const there = new Set(files.filter(f => TEST.test(f)).map(f => `${TESTS}/${f}`)), out = [];
  const known = p => carried.has(p) && p !== NETWORK;
  if (!known(map.default)) out.push(ownMend`${MAP}: its "default", ${map.default}, is ${map.default === NETWORK ? "the part whose tests reach the network, which the workflow names one by one" : "no part a job of a pull request's run carries"}. Mend: name a part a job of ${WORKFLOW}'s suites carries on a pull request, but network`);
  for (const [f, p] of Object.entries(map.parts)) {
    if (!there.has(f)) out.push(ownMend`${MAP}: ${f} is no test of ${TESTS}/. Mend: take its line out, or name the file as it stands now`);
    if (!known(p)) out.push(ownMend`${MAP}: ${f} is given the part ${p}, ${p === NETWORK ? "whose tests reach the network and are each named in the workflow" : "which no job of a pull request's run carries"}. Mend: give it a part a job of ${WORKFLOW}'s suites carries on a pull request, but network${p === NETWORK ? ", or give it a step of its own in that part" : ""}`);
  }
  for (const f of map.linux) if (!(f in map.parts)) out.push(ownMend`${MAP}: ${f}, under "linux", has no part under "parts". Mend: give it its part there, or take it out of "linux"`);
  return out;
}

// The tests a job runs, in order: of the files of tests/ (`files`), those the map names and those it does not that the
// workflow does not run itself (`own`), whose part, the map's or its default, is one of `parts`, on Linux alone those of
// "linux", and those `run` (RUN) names.
export function plan({ map, files, own, parts, platform = process.platform, run }) {
  const there = files.filter(f => TEST.test(f)).map(f => `${TESTS}/${f}`);
  const order = [...Object.keys(map.parts).filter(f => there.includes(f)), ...there.filter(f => !(f in map.parts) && !own.has(f)).sort()];
  const words = new Set(String(parts).split(/\s+/u).filter(Boolean));
  const chosen = f => run === undefined || run === "" || run === "all" || (run !== "none" && run.includes(` ${f} `));
  return order.map(file => {
    const part = map.parts[file] ?? map.default;
    const move = platform === "win32" && map.windowsStarter?.has(file);
    return { file, part: move ? WINDOWS_SPLIT.to : part };
  })
    .filter(t => words.has(t.part) && (platform === "linux" || !map.linux.has(t.file)) && chosen(t.file));
}

// The whole of it, read where `root` stands: { tests } or { refused }, refused too where the map gives the part network,
// so that a map past its check runs no test of its in the network's job, which has the network up.
export function read(root, parts, env = process.env) {
  let text, files, mapText;
  try {
    text = readOwn(path.join(root, WORKFLOW), { root });
    files = fs.readdirSync(path.join(root, TESTS));
    mapText = readOwn(path.join(root, MAP), { root });
  } catch (e) {
    return { refused: ownMend`${WORKFLOW}, the folder ${TESTS}/ or ${MAP} could not be read (${e.message}). Mend: run it from a clone of the core, where all three stand` };
  }
  const map = readMap(mapText);
  if (map.refused) return map;
  const given = [...(map.default === NETWORK ? ['its "default"'] : []), ...Object.keys(map.parts).filter(f => map.parts[f] === NETWORK)];
  if (given.length) return { refused: ownMend`${MAP} gives the part ${NETWORK} to ${given.join(", ")}, whose tests reach the network and are each named in ${WORKFLOW}, so it runs none. Mend: give each a part a job of ${WORKFLOW}'s suites carries on a pull request, or a step of its own in the part ${NETWORK}` };
  const runs = workflowRuns(text), refused = routingError(runs, files, map);
  return refused ? { refused } : { tests: plan({ map, files, own: runs.tests, parts, run: env.RUN }) };
}

const say = line => console.log(asText(line));

// One test file run with Node, from the repository's root: its output passed on as it comes, each line read for one that
// opens "not run:", the line a test prints where it cannot find what it needs (tasks/test-writing.md, "A test that did not run
// is counted as not run"; #457, point 3). Gives { status, signal, error, notRun }, notRun the count of such lines. The
// shape check lists each test that holds a string opening so (shape-survey.mjs).
// (how long a finished test's streams are given to end, in milliseconds)
const DRAIN = 300;
function runOne(file, root) {
  return new Promise(done => {
    let notRun = 0, error = null;
    const child = spawn(process.execPath, [file], { cwd: root, stdio: ["inherit", "pipe", "pipe"], env: withoutMark() });
    const lines = [child.stdout, child.stderr].map((from, k) => {
      const to = k ? process.stderr : process.stdout, at = { head: "" };
      from.setEncoding("utf8");
      from.on("data", text => {
        to.write(text);
        const parts = (at.head + text).split("\n");
        at.head = parts.pop().slice(0, NOT_RUN.length); // (only a line's opening is read, so no long line is kept)
        notRun += parts.filter(l => l.startsWith(NOT_RUN)).length;
      });
      return at;
    });
    let timer, ended = false;
    const finish = (status, signal) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      // Keep the runner's own result on a line of its own even after unterminated output (#1615).
      if (lines[0].head) process.stdout.write("\n");
      if (lines[1].head) process.stderr.write("\n");
      done({ status: error ? null : status, signal, error, notRun: notRun + lines.filter(l => l.head.startsWith(NOT_RUN)).length });
    };
    // (counted on the test's exit, its streams given DRAIN ms to end: a child it left holding them does not hold the
    // runner, and the lines it wrote last are read where they come in that time; a spawn that fails emits "error" and
    // "close" but never "exit", so it settles there too; #2019, point 2)
    child.on("error", e => { error = e; if (!child.pid) finish(null, null); });
    child.on("exit", (status, signal) => { timer = setTimeout(() => { child.stdout.destroy(); child.stderr.destroy(); finish(status, signal); }, DRAIN); });
    child.on("close", finish);
  });
}

// The terms part can report several failed assertions at exit (#3028). Only these fixed
// labels reach the annotation. Child output stays unmarked text and the report proves no cause.
export const TERMS_EXIT = 64;
export const TERMS_CHECKS = { "5 s limit": 1, "malformed answer refusal": 2, "malformed answer redaction": 4, "fresh-store fetch and path": 8, "other assertions": 16 };
function termsReport(part, status) {
  if (part !== "terms" || !(status > TERMS_EXIT && status < TERMS_EXIT + 32)) return "";
  const failed = Object.keys(TERMS_CHECKS).filter(name => status & TERMS_CHECKS[name]);
  return ` Fixture reports failed checks for ${failed.join(", ")}.`;
}

async function main(argv) {
  const list = argv.includes("--list"), rest = argv.filter(a => a !== "--list");
  if (rest.length !== 1 || !rest[0].trim()) { console.error(ownMend`FAIL: give the job's parts as one argument. Mend: run node scripts/tests-run.mjs "<parts>" [--list], as ${WORKFLOW} does with the job's parts`); return 1; }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const got = read(root, rest[0]);
  if (got.refused) { console.error(`FAIL: ${got.refused}`); return 1; }
  if (list) { for (const t of got.tests) say(t.file); return 0; }
  const failed = [];
  let notWhole = 0;
  for (const { file, part } of got.tests) {
    say(`---- ${file} (the part ${part})`);
    const start = Date.now();
    const r = await runOne(file, root);
    const seconds = ((Date.now() - start) / 1000).toFixed(1);
    if (r.status !== 0) { failed.push({ file, report: termsReport(part, r.status) }); say(`---- ${file} failed in ${seconds} s (${r.error ? r.error.message : r.signal ? `ended by ${r.signal}` : `exit ${r.status}`})`); }
    else if (r.notRun) { notWhole++; say(`---- ${file} ran in ${seconds} s, but not whole: ${r.notRun} line${r.notRun === 1 ? "" : "s"} "${NOT_RUN}"`); }
    else say(`---- ${file} passed in ${seconds} s`);
  }
  say(`ran ${got.tests.length} test${got.tests.length === 1 ? "" : "s"} of the parts ${rest[0].trim()}: ${got.tests.length - failed.length - notWhole} passed, ${failed.length} failed, ${notWhole} not run whole`);
  for (const { file: f, report } of failed) console.error(`${opener("error")}${asText(ownMend`FAIL: ${f} failed, its own lines above.${report} Mend: read its FAIL lines under "---- ${f}", each with its mend, fix that, and run it alone with node ${f}`)}`);
  return failed.length ? 1 : 0;
}

if (guard(import.meta.url)) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
