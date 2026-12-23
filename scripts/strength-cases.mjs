// Extra trials in the core's strength check (#1968), reported apart from the project's mutation tool and its
// baseline. The inputs are the added lines of git's diff in the core's workflows and the shape config's JavaScript
// code and tests. Remove a workflow line only for the tests below that read workflows as data.
// strength-branches.mjs finds the other faults on the parser. Run the tests as they stand first, in one
// temporary worktree. The trials share 15 seconds, leaving Stryker its own budget.
// Node's own modules, the core's scripts and the parser they install.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { logged, withoutMark } from "./guards.mjs";
import { LONGEST, copyOf, limitOf, run, stopAll, takeAway, testsOf } from "./mutation-run.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { WORKFLOW } from "./power.mjs";
import { LARGE_LIST, notLinked, testsListed } from "./shape-files.mjs";
import { Refused as ShapeRefused } from "./shape-config.mjs";
import { branches } from "./strength-branches.mjs";
import { CAUGHT, SURVIVED, counted } from "./strength-report.mjs";
import { WORKFLOW as MATRIX } from "./tests-parts.mjs";
import { TEST, TESTS } from "./tests-run.mjs";
import { LONGEST as YAML_LIMIT } from "./yaml-keys.mjs";

const WORKFLOWS = [".github/workflows/*.yaml", ".github/workflows/*.yml"];
const JS = /\.[cm]?js$/u;

// A name in the text is not enough: some tests actually run the workflow's shell. Only these reviewed readers,
// and only while unchanged: tests-parts reads the tests matrix directly and job-holds reads every workflow as YAML.
export function workflowReaders(file, tests, unchanged) {
  const allowed = file === MATRIX ? ["tests-parts", "job-holds"] : ["job-holds"];
  const readers = new Map();
  for (const name of Object.keys(tests)) {
    if (!name.startsWith(`${TESTS}/`)) continue;
    const id = TEST.exec(name.slice(TESTS.length + 1))?.[1];
    if (allowed.includes(id) && tests[name] && unchanged(name, tests[name])) readers.set(id, name);
  }
  return allowed.filter(id => readers.has(id)).map(id => readers.get(id));
}

export function trialText(file, root = ".") {
  try { return ownText(notLinked(file, root), { root, linked: false, bound: MIB }); }
  catch { return null; }
}

// A nonblank line other than a comment, including the last one with no line end.
export function workflow(text, changed) {
  if (typeof text !== "string" || text.length > YAML_LIMIT) return null;
  const out = [];
  let line = 1, at = 0;
  for (const part of text.split("\n")) {
    if (changed.has(line) && part.trim() && !part.trimStart().startsWith("#")) {
      out.push({ at, line, length: Math.min(text.length - at, part.length + 1), kind: "workflow line", replacement: "" });
    }
    at += part.length + 1;
    line++;
  }
  return out;
}

// Try files with fewer tests first within each kind, cycling through the kinds. A file named by a dozen suites
// may otherwise use the whole budget before the first fault on a file with just its own test.
export function spread(jobs) {
  const counts = new Map();
  const ranked = jobs.slice().sort((a, b) => a.tests.length - b.tests.length).map(job => {
    const rank = counts.get(job.kind) ?? 0;
    counts.set(job.kind, rank + 1);
    return { job, rank };
  });
  return ranked.sort((a, b) => a.rank - b.rank).map(r => r.job);
}

function plan(config, code, changed, { listed, unchanged }, until) {
  const files = testsListed(config, ".", LARGE_LIST).filter(f => JS.test(f));
  const tests = Object.fromEntries(files.map(f => [f, trialText(f) ?? ""]));
  const extra = changed([...WORKFLOWS, ...files]);
  // Only Git's base tree supplies reader paths. The checkout can disqualify a reader but cannot nominate one.
  const readers = [...extra.keys()].some(f => WORKFLOW.test(f))
    ? Object.fromEntries(listed().filter(f => Object.hasOwn(tests, f)).map(f => [f, tests[f]])) : {};
  const jobs = [], unread = [], empty = [];
  for (const [file, lines] of [...extra, ...code]) {
    const flow = WORKFLOW.test(file);
    if (!flow && !JS.test(file)) continue;
    if (Date.now() >= until) { unread.push(file); continue; }
    const test = Object.hasOwn(tests, file), text = trialText(file);
    const found = text === null ? null : flow ? workflow(text, lines) : branches(text, lines, test);
    if (!found) { unread.push(file); continue; }
    const against = flow ? workflowReaders(file, readers, unchanged) : test ? [file] : testsOf(file, tests);
    for (const fault of found) {
      if (fault.replacement === null) empty.push({ ...fault, file });
      else jobs.push({ ...fault, file, text, tests: against });
    }
  }
  return { jobs: spread(jobs), unread, empty };
}

// A test gets at most a fifth of the extra budget. Running out of either that share or the remaining time
// is not evidence of a test catching a fault. Neither is failure to start the test.
const BUDGET = 15_000;
export function bounded(until, start = run, now = Date.now) {
  return async (test, dir, limit) => {
    const left = Math.min(BUDGET / 5, until - now()) / 1000;
    if (left <= 0) return { result: "pending" };
    const answer = await start(test, dir, Math.min(left, limit), withoutMark());
    return answer.launchError || (left < limit && answer.result === "timeout") ? { result: "pending" } : answer;
  };
}

// Each unchanged test runs at most once. A test left pending does not stop another from catching the fault.
export async function judge(jobs, dir, until, start = run, now = Date.now) {
  const trial = bounded(until, start, now), asIs = new Map(), left = [];
  const checked = async test => {
    if (!asIs.has(test)) {
      const { result, took } = await trial(test, dir, LONGEST);
      if (result === "failed" || result === "timeout") left.push(test);
      asIs.set(test, result === "pending" ? null : result === "passed" ? limitOf(took) : 0);
    }
    return asIs.get(test);
  };
  const one = async job => {
    const target = path.join(dir, job.file);
    const mutated = job.text.slice(0, job.at) + job.replacement + job.text.slice(job.at + job.length);
    let status = "NoCoverage";
    for (const test of job.tests) {
      const limit = await checked(test);
      if (limit === null) { status = "Pending"; continue; }
      if (!limit) continue;
      fs.writeFileSync(target, mutated);
      let answer;
      try { answer = await trial(test, dir, limit); }
      finally { fs.writeFileSync(target, job.text); }
      if (answer.result === "pending") status = "Pending";
      else if (answer.result === "failed" || answer.result === "timeout") {
        job.killedBy = [test];
        return answer.result === "failed" ? "Killed" : "Timeout";
      } else if (status !== "Pending") status = "Survived";
    }
    return status;
  };
  for (const job of jobs) job.status = now() >= until ? "Pending" : await one(job);
  return left;
}

async function tryInCopy(jobs, until) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "strength-cases-")), copies = [];
  const stop = () => { stopAll(); takeAway(copies, scratch); process.exit(130); };
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
  let result, cleanupStatus;
  try {
    const dir = copyOf(path.join(scratch, "copy"), copies, LARGE_LIST);
    result = await judge(jobs, dir, until);
  } finally {
    for (const signal of ["SIGINT", "SIGTERM"]) process.off(signal, stop);
    cleanupStatus = takeAway(copies, scratch);
  }
  return cleanupStatus ? null : result;
}

// No source text in the summary. Show each location as plain text even in Markdown. Put survivors first.
const location = j => `${logged(j.file).replace(/[^\w./ -]/gu, "?")}:${j.line} ${j.kind}`;
export function details(jobs, empty) {
  const first = jobs.filter(j => SURVIVED.includes(j.status));
  const last = jobs.filter(j => CAUGHT.includes(j.status));
  const all = [...first, ...empty, ...last], lines = [];
  for (const j of all.slice(0, 100)) lines.push(`${location(j)} ${j.status ?? "has no condition to prove"} (column ${j.column ?? 1})`);
  if (all.length > 100) lines.push(`${all.length - 100} more locations omitted.`);
  return lines;
}

// Pending includes failed launches as well as trials that ran out of time.
export const summary = jobs => `Extra trials in the core, reported only: ${counted(jobs, "pending").line}.`;

export async function examples(config, code, changed, base) {
  try {
    const until = Date.now() + BUDGET;
    const { jobs, unread, empty } = plan(config, code, changed, base, until);
    const left = jobs.length ? await tryInCopy(jobs, until) : [];
    if (left === null) return ["Extra trials in the core could not be measured. Inspect the temporary working copy and resolve the cleanup refusal."];
    const lines = [];
    if (unread.length) lines.push(`Extra trials: ${unread.length} files not read within the limits.`);
    if (left.length) lines.push(`Extra trials: ${left.length} tests left out, failing or past their limit as they stand.`);
    if (jobs.length) lines.push(summary(jobs));
    return [...lines, ...details(jobs, empty)];
  } catch (e) {
    if (e instanceof ShapeRefused) return [`Extra trials in the core could not be measured. ${logged(e.message)}`];
    return ["Extra trials in the core could not be measured. Check the parser install and the temporary working copy."];
  }
}
