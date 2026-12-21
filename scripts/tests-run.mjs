// The core's tests of one job of its tests workflow, each file a run of its own (#1133): each file tests/*-test.mjs
// runs here in the part tests/parts.json gives it under "parts", and each it names not there runs in the part it gives
// under "default", except for the writes files listed under "windowsStarter" (in starter on Windows)
// and those a line of .github/workflows/tests.yml runs itself, so that a test added or renamed changes
// no file under .github/. A file it lists under "linux" runs on Linux alone. The workflow keeps the steps that are no
// plain test (an install, the network part, a platform's own set-up) and the runs of a test that take more than its
// path (an argument, a part of their own), each a line of its own; a file the map names runs in its part beside such a
// line (stryker-test.mjs, without Stryker and with it). tests-named.mjs fails a map that names a file not there or a
// part no job of a pull request's run carries (a part of the hourly run alone, faults or places, would take a test off
// every pull request), and the part network, whose tests reach the network and are named in the workflow alone; this
// refuses that part itself too, and runs nothing where the map gives it.
//
// Of those, it runs the files whose part is one of the words it is given (the job's "parts"), and of them those RUN
// names, as select.mjs writes it (" <test> <test> ", "all" or "none"; unset, all), in the map's order, then the files
// it does not name, in order of their names. Each runs with Node, from the repository's root, with the environment
// this was given but the printer's mark (a test's output is text, as a step's was), though another failed; each is
// said before it runs, with its seconds after; one that exits 0 having printed a line that opens "not run:" is said and
// counted not run whole, never passed (#457, point 3). It fails where one failed, naming each and its mend, and where
// the map cannot be read or gives the part network. This repository only; no project runs it. Node's own modules.
//
// Last line: yes
// Done: fail on an unreadable or malformed map, a network assignment or a selected test that cannot start or fails.
//
//   node scripts/tests-run.mjs "<parts>" [--list]
//       --list prints the files it would run, one a line, and runs none.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { asText, opener, parseBounded, withoutMark } from "./guards.mjs";
import { guard } from "./mend.mjs";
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
const RUN = /(?:^|[\s;&|(])node\s+(?:-[^\s;&|(]+\s+)*["']?(tests\/[\w.-]+-test\.mjs)(?=$|["'\s;&|)])/gu;

// The tests the workflow's text runs itself, by a line that is no comment, as `node [<option> …] tests/<file>`,
// wherever on the line (a run line, a loop, a command another script starts after `--`): the set of their paths.
export function runIn(text) {
  const run = new Set();
  for (const line of String(text).split(/\r?\n/u)) {
    if (/^\s*#/u.test(line)) continue;
    for (const m of line.matchAll(RUN)) run.add(m[1]);
  }
  return run;
}

// The parts the suites' jobs of a pull request's run carry, from the workflow's text (tests-parts.mjs);
// null where unread.
export function partsCarried(text) {
  const lists = pullLists(text);
  return lists ? new Set(lists.suites.flatMap(x => String(x.parts ?? "").split(" ").filter(Boolean))) : null;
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
  return { tests: plan({ map, files, own: runIn(text), parts, run: env.RUN }) };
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
