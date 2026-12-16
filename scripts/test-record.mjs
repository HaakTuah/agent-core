// What each test is worth (tasks/test-runs.md, "Each test is measured", and tasks/tests.md, "A test keeps its place by
// one of three"; #275), for every project that takes the core, read at its audit (tasks/cleaning.md), whose report shows the table
// this prints. For each test file: how long it takes (the median of its runs), how often it failed for a real reason
// and when last, how often it failed for no reason (it failed, and passed, on the same commit in the same job), what it
// alone catches of the faults put in on purpose (a mutation report whose faults name every test that caught them:
// mutate.mjs --every, beside this file, or Stryker's with its bail turned off), whether it guards a rule the project
// states (a rule file names its path, or its opening line names a rule file or an issue), whether it is the project's proof (the shape check's config, "select.proof") and whether it opens a screen, reaches a real clock or starts
// another process (the shape check's entries of the readers "screens", "clocks" and "processes"), with the share of the
// tests' time each of those three takes (#457), and the cases it passed, failed and did not run, summed over the runs
// read, a case a JUnit report marks <skipped> counted as not run, never as passed, and a run of which no case ran
// counted in no time nor failure (tasks/test-writing.md, "A test that did not run is counted as not run"; #457, point 3).
// A test that none of the three keeps (it alone catches a fault, it
// guards a stated rule, it failed for a real reason) is proposed for removal or for merging with its neighbour; the reader of the
// audit decides, never by coverage alone, and one whose faults are not counted yet is never proposed. A test that
// failed for no reason is named, to be mended or removed. It reports and fails nothing.
//
// The runs are read from the workflow's own jobs through gh (each step that starts a test file the config names, one
// a step and one case, a step skipped one not run, plus each file reported in the core's tests-run job logs,
// one download per completed runner step), or from JUnit reports a project's runner writes (each file one run;
// each <testcase> counted under its "file", else its "classname").
//
//   node core/scripts/test-record.mjs [<config>] [--repo <owner>/<name> --workflow <file> [--count <n>]]
//                                     [--junit <folder>] [--mutation <report>]
//       Reads only; gh, git, Node and the core's installed packages.
import fs from "node:fs";
import path from "node:path";
import { parseYaml } from "./parse-yaml.mjs";
import { RUNNER, runnerResults } from "./test-job-log.mjs";
import { ghApi } from "./labels.mjs";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { coreItself, rulesFile } from "./core-path.mjs";
import { andHidden } from "./hidden.mjs";
import { matcher } from "./select-matcher.mjs";
import { notLinked, parseConfig, standing, survey, where } from "./shape.mjs";
import { started } from "./started.mjs";
import { median } from "./wait.mjs";
import { loggedAlone, parseBounded } from "./guards.mjs";
import { own, ownParts } from "./own-mend.mjs";

class Refused extends Error {}
const refuse = (what, mend) => { throw new Refused(own`${what}. Mend: ${mend}`); };
// What shape.mjs reads for it (the config: held inside the project, through no link, and in its form), its refusal
// taken as this script's own, its mend kept.
const asOwn = read => { try { return read(); } catch (e) { const { what, mend } = ownParts(e?.message); if (mend === null) throw e; return refuse(what, mend); } };
export const COUNT = 30;

// ---- the runs ----

// Only a step naming exactly one test gives that file its time. The core's runner has its own
// results instead. GitHub gives a step's name, so leave out a name that could mean another step.
export function stepsOf(workflowText, tests) {
  const named = new Map();
  const paths = [...tests].map(t => [t, new RegExp(`(^|[\\s/"';&|])${t.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=[\\s"';&|)]|$)`, "gu")]);
  for (const job of Object.values(parseYaml(workflowText).jobs ?? {})) {
    if (!Array.isArray(job?.steps)) continue;
    for (const step of job.steps) {
      if (typeof step?.name !== "string") continue;
      const run = typeof step.run === "string" ? step.run.trim() : "";
      const matches = paths.flatMap(([file, pattern]) => (run.match(pattern) ?? []).map(() => file));
      const test = run === RUNNER ? RUNNER : matches.length === 1 ? matches[0] : null;
      const name = step.name;
      named.set(name, named.has(name) && named.get(name) !== test ? null : test);
    }
  }
  return new Map([...named].filter(([, test]) => test));
}

// A skipped step counts as one non-run, except after a failure stopped the job. A skipped
// runner has no file list. Its completed runs supply their own seconds and conclusions.
const CASES = { success: { passed: 1, failed: 0, notRun: 0 }, failure: { passed: 0, failed: 1, notRun: 0 }, skipped: { passed: 0, failed: 0, notRun: 1 } };
function stepRuns(test, job, step, stopped, read) {
  const { conclusion, started_at, completed_at } = step;
  if (!test) return [];
  if (conclusion === "skipped" && !stopped && test !== RUNNER) return [{ test, conclusion, seconds: 0 }];
  if (!["success", "failure"].includes(conclusion)) return [];
  if (test === RUNNER) return read(job, step);
  const seconds = (Date.parse(completed_at) - Date.parse(started_at)) / 1000;
  return seconds >= 0 ? [{ test, conclusion, seconds }] : [];
}

export function fromJobs(jobs, steps, read = () => []) {
  const out = [];
  for (const job of jobs) {
    const key = `${job.head_sha} ${job.name}`;
    let stopped = false;
    for (const step of job.steps ?? []) {
      const at = job.created_at ?? step.started_at;
      for (const { test, seconds, conclusion } of stepRuns(steps.get(step.name), job, step, stopped, read)) {
        out.push({ test, key, at, seconds, passed: conclusion === "skipped" ? null : conclusion === "success", cases: CASES[conclusion] });
      }
      if (step.conclusion === "failure") stopped = true;
    }
  }
  return out;
}

// A case's body with what it printed taken out (its <system-out> and <system-err>, and any CDATA), so that a case
// whose output holds "<skipped/>" or "<failure>" is read by its own elements alone.
const statusOf = body => withoutOutput(withoutCdata(String(body ?? "")));
// (each <system-out> or <system-err> taken out to its closing tag or its "/>", whichever comes first, in one pass: a
// ending is looked for again only once an opening lies past where it was last found, or never where it is nowhere
// after one, so neither unclosed openings nor far-off endings hold it up; #2019, point 7's sibling)
function withoutOutput(text) {
  let out = "", at = 0;
  const found = {};
  for (const m of text.matchAll(/<(system-out|system-err)\b/gu)) {
    if (m.index < at) continue;
    const from = m.index + m[0].length;
    const ends = [`</${m[1]}>`, "/>"].map(end => {
      if (found[end] === undefined || (found[end] >= 0 && found[end] < from)) found[end] = text.indexOf(end, from);
      return found[end] < 0 ? -1 : found[end] + end.length;
    }).filter(i => i >= 0);
    if (!ends.length) continue;
    out += text.slice(at, m.index);
    at = Math.min(...ends);
  }
  return out + text.slice(at);
}
// (a text with each CDATA section taken out in one pass, each opening looked past to the next "]]>" once, so that none
// unclosed holds it up; one never closed stays as it stands; #2019, point 7)
function withoutCdata(text) {
  let out = "", at = 0;
  for (;;) {
    const open = text.indexOf("<![CDATA[", at), close = open < 0 ? -1 : text.indexOf("]]>", open + 9);
    if (close < 0) return out + text.slice(at);
    out += text.slice(at, open);
    at = close + 3;
  }
}
const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/gu)].map(m => [m[1], m[2]]));

// Search past each tag once. After a missing closing tag only self-closing cases can still count (#2434).
function* junitCases(text) {
  const open = /<testcase\b/gu, closing = "</testcase>";
  let close = 0;
  while (open.test(text)) {
    const from = open.lastIndex, end = text.indexOf(">", from);
    if (end < 0) return;
    open.lastIndex = end + 1;
    if (text[end - 1] === "/") yield [text.slice(from, end - 1), ""];
    else if (close >= 0) {
      close = text.indexOf(closing, end + 1);
      if (close < 0) continue;
      yield [text.slice(from, end), text.slice(end + 1, close)];
      open.lastIndex = close + closing.length;
    }
  }
}

// The runs of each test file from JUnit reports ({ name: text }, each one run, in the order given): one observation for
// each file of tests in each report, its cases' seconds summed and counted passed, failed (a failure or an error) and
// not run (<skipped>); failed where one of them failed or erred, passed null where none of them ran.
export function fromJunit(reports) {
  const out = [];
  for (const [name, text] of Object.entries(reports)) {
    const files = new Map();
    for (const [tag, body] of junitCases(text)) {
      const a = attrs(tag), file = a.file || a.classname || "(unnamed)", f = files.get(file) ?? { seconds: 0, cases: { passed: 0, failed: 0, notRun: 0 } };
      f.seconds += Number(a.time) || 0;
      const status = statusOf(body);
      f.cases[/<(failure|error)\b/u.test(status) ? "failed" : /<skipped\b/u.test(status) ? "notRun" : "passed"]++;
      files.set(file, f);
    }
    for (const [test, f] of files) out.push({ test, key: name, at: name, ...f, passed: f.cases.failed ? false : f.cases.passed ? true : null });
  }
  return out;
}

// What each test alone catches, from a mutation report whose faults name the tests that caught them ("killedBy", by
// the ids "testFiles" gives a name): the test's name to the count; null where no fault names its tests.
export function alone(report) {
  const names = new Map(Object.entries(report?.testFiles ?? {}).flatMap(([file, f]) => (f.tests ?? []).map(t => [t.id, file])));
  const counts = new Map();
  let named = false;
  for (const f of Object.values(report?.files ?? {})) for (const m of f.mutants ?? []) {
    if (!Array.isArray(m.killedBy) || !m.killedBy.length) continue;
    named = true;
    const files = new Set(m.killedBy.map(id => names.get(id) ?? id)); // (two cases of one file are that file alone)
    if (files.size === 1) { const [t] = files; counts.set(t, (counts.get(t) ?? 0) + 1); }
  }
  return named ? counts : null;
}

// ---- the record ----

// Each test's numbers and its verdict. `tests` the project's test files, `runs` the observations, `alone` the faults
// each alone catches (null where not counted), `named` the tests a rule names, `proof`, `screens`, `clocks` and
// `processes` sets of tests (the last two: those that reach a real clock and that start another process; #457).
export function record({ tests, runs, alone: caught, named, proof, screens, clocks = new Set(), processes = new Set() }) {
  const passedOn = new Set(runs.filter(r => r.passed).map(r => `${r.test}\n${r.key}`));
  return [...new Set([...tests, ...runs.map(r => r.test)])].sort().map(test => {
    const all = runs.filter(r => r.test === test), mine = all.filter(r => r.passed !== null), fails = mine.filter(r => !r.passed);
    const cases = Object.fromEntries(["passed", "failed", "notRun"].map(k => [k, all.reduce((n, r) => n + r.cases[k], 0)]));
    const flaky = fails.filter(r => passedOn.has(`${r.test}\n${r.key}`)), real = fails.filter(r => !passedOn.has(`${r.test}\n${r.key}`));
    const only = caught === null ? null : caught.get(test) ?? 0;
    const keeps = [only ? `alone catches ${only}` : "", named.has(test) ? "it guards a stated rule" : "", real.length ? "failed for a real reason" : "", proof.has(test) ? "the project's proof" : ""].filter(Boolean);
    const verdict = keeps.length ? `kept: ${keeps.join(", ")}` : only === null ? "not weighed: no run counted what it alone catches" : "proposed: for removal, or for merging with its neighbour";
    return { test, runs: mine.length, seconds: median(mine.map(r => r.seconds)), real: real.length, last: real.map(r => r.at).sort().at(-1) ?? null, flaky: flaky.length, cases, alone: only, screen: screens.has(test), clock: clocks.has(test), process: processes.has(test), verdict };
  });
}

// The table the audit's report shows, and what it asks.
export function table(rows) {
  const cell = v => (v === null ? "-" : String(v));
  const lines = ["| Test | Runs | Passed | Failed | Not run | Seconds (median) | Real failures (last) | For no reason | Alone catches | Screen | Clock | Process | Verdict |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(r => `| \`${r.test}\` | ${r.runs} | ${r.cases.passed} | ${r.cases.failed} | ${r.cases.notRun} | ${cell(r.seconds === null ? null : Math.round(r.seconds * 10) / 10)} | ${r.real}${r.last ? ` (${String(r.last).slice(0, 10)})` : ""} | ${r.flaky} | ${cell(r.alone)} | ${r.screen ? "yes" : ""} | ${r.clock ? "yes" : ""} | ${r.process ? "yes" : ""} | ${r.verdict} |`)];
  const flaky = rows.filter(r => r.flaky), proposed = rows.filter(r => r.verdict.startsWith("proposed")), screened = rows.filter(r => r.screen);
  const time = rs => Math.round(rs.reduce((s, r) => s + (r.seconds ?? 0), 0));
  // (each share from the summed medians as they stand, rounded only as it is shown)
  const sum = rs => rs.reduce((s, r) => s + (r.seconds ?? 0), 0);
  const share = rs => (sum(rows) ? ` (${Math.round(100 * sum(rs) / sum(rows))}%)` : "");
  const clocked = rows.filter(r => r.clock), spawning = rows.filter(r => r.process);
  const cases = k => rows.reduce((n, r) => n + r.cases[k], 0);
  lines.push("", `${rows.length} tests, ${time(rows)} s in all by their medians; their cases ${cases("passed")} passed, ${cases("failed")} failed, ${cases("notRun")} not run. ${screened.length} open a screen, ${time(screened)} s of it. ${clocked.length} reach a real clock, ${time(clocked)} s of it${share(clocked)}; ${spawning.length} start another process, ${time(spawning)} s of it${share(spawning)}.`);
  if (flaky.length) lines.push(`Failed for no reason, each to be mended or removed, never retried in silence: ${flaky.map(r => `\`${r.test}\` (${r.flaky})`).join(", ")}.`);
  if (proposed.length) lines.push(`Proposed for removal or merging, for the reader to decide, each in a small pull request that leaves the tests' strength no worse: ${proposed.map(r => `\`${r.test}\``).join(", ")}.`);
  return lines;
}

// ---- reading the project ----

// Whether a test's opening line, a comment, names a rule file (a path ending .md) or an issue (#n): what the test
// says it guards (tasks/test-writing.md, "A new test says what it guards").
export const saysWhatItGuards = text => {
  const first = String(text).split(/\r?\n/u).find(l => l.trim()) ?? "";
  return /^\s*(\/\/|#|\/\*|<!--|"{3}|'{3})/u.test(first) && /(#\d+\b|[\w./-]+\.md\b)/u.test(first);
};

// The tests that guard a rule the project states: each test file whose path stands in its rule files or its holders'
// list, or whose opening line names a rule file or an issue.
function guarding(tests, texts) {
  const entries = fs.existsSync("scripts/holders") ? fs.readdirSync("scripts/holders").map(f => `scripts/holders/${f}`) : [];
  const rules = ["AGENTS.md", "SECURITY.md", ...coreItself(".") ? [] : ["core-manifest.md"], ...entries].map(f => andHidden(".", f, ownText(f), ownText)).filter(t => t !== null).join("\n");
  return new Set([...tests].filter(t => rules.includes(t) || saysWhatItGuards(texts[t] ?? "")));
}

// The audit reads each job once, including separate attempts of the same job on one commit.
export function workflowRuns(repo, wf, count, steps, tests, gh = ghApi, warn = console.error) {
  const base = `repos/${repo}/actions`, seen = new Set(), runs = [];
  let missing = 0;
  const read = (job, step) => {
    const results = runnerResults(job, step, steps, tests, gh, repo);
    if (!results) missing++;
    return results ?? [];
  };
  const ids = parseBounded(gh(`${base}/workflows/${wf}/runs?status=completed&per_page=${Math.min(100, count)}`)).workflow_runs.slice(0, Math.min(100, count));
  for (const run of ids) {
    if (!Number.isSafeInteger(run.id) || run.id <= 0) continue;
    const jobs = parseBounded(gh(`${base}/runs/${run.id}/jobs?filter=all&per_page=100`)).jobs;
    for (const job of jobs.slice(0, 100)) {
      if (seen.has(job.id)) continue;
      if (job.id !== undefined) seen.add(job.id);
      for (const result of fromJobs([{ ...job, created_at: run.created_at }], steps, read)) runs.push(result);
    }
  }
  if (missing) warn(`Incomplete test record: ${missing} runner step(s) had no readable, consistent job log. Check Actions log access and retention.`);
  return runs;
}

function runsOf(opts, tests) {
  const runs = [];
  if (opts["--repo"]) {
    const wf = opts["--workflow"];
    if (!/^[\w.-]+\/[\w.-]+$/u.test(opts["--repo"]) || !/^[\w.-]+\.ya?ml$/u.test(wf ?? "")) refuse("--repo needs <owner>/<name> and --workflow the file of the workflow that runs the tests", "run it with --repo <owner>/<name> --workflow <file>.yml");
    const at = `.github/workflows/${wf}`, workflow = fs.existsSync(at) ? readOwn(at) : refuse(`there is no workflow at ${at}`, "name the workflow that runs the tests, as it stands under .github/workflows/");
    let steps;
    try { steps = stepsOf(workflow, tests); }
    catch { console.error("Incomplete test record: cannot read the workflow. Check its YAML and the core's installed packages."); }
    if (steps) for (const r of workflowRuns(opts["--repo"], wf, Number(opts["--count"] ?? COUNT), steps, tests)) runs.push(r);
  }
  if (opts["--junit"]) {
    const dir = opts["--junit"], files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".xml")).sort() : refuse(`there is no folder at ${dir}`, "name the folder that holds the JUnit reports, one a run");
    // (a run's report can pass a mebibyte where it holds many tests)
    runs.push(...fromJunit(Object.fromEntries(files.map(f => [f, readOwn(path.join(dir, f), { root: dir, bound: 64 * MIB })]))));
  }
  return runs;
}

function main(argv) {
  const named = argv[0] && !argv[0].startsWith("--") ? argv[0] : null, rest = named ? argv.slice(1) : argv, opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!["--repo", "--workflow", "--count", "--junit", "--mutation"].includes(rest[i]) || rest[i + 1] === undefined) refuse(`the record does not know ${rest.slice(i).join(" ")}`, "run node core/scripts/test-record.mjs [<config>] [--repo <owner>/<name> --workflow <file>] [--count <n>] [--junit <folder>] [--mutation <report>]");
    opts[rest[i]] = rest[i + 1];
  }
  const rules = rulesFile(), at = named ?? where(rules ? andHidden(".", rules, readOwn(rules)) : "");
  if (!fs.existsSync(asOwn(() => notLinked(at)))) refuse(`there is no shape check's config at ${at}`, "write it as the starter kit does, with the project's test files under \"tests\"");
  const config = asOwn(() => parseConfig(readOwn(at), at)), now = standing(config);
  let mutation = null;
  if (opts["--mutation"]) try { mutation = JSON.parse(readOwn(opts["--mutation"], { root: path.dirname(opts["--mutation"]), bound: 64 * MIB })); } catch { refuse(`the mutation report ${opts["--mutation"]} could not be read as JSON`, "name the report of a whole run, in the mutation-testing-elements schema"); }
  const ids = [...survey(now.texts, config, now.tests).entries.keys()];
  const of = kind => new Set(ids.filter(id => id.startsWith(`${kind}: `)).map(id => id.slice(kind.length + 2, id.indexOf(" -> "))));
  const proof = matcher(config.select.proof);
  const rows = record({ tests: now.tests, runs: runsOf(opts, now.tests), alone: alone(mutation), named: guarding(now.tests, now.texts), proof: new Set([...now.tests].filter(proof)), screens: of("screen"), clocks: of("timed"), processes: of("process") });
  console.log(table(rows).join("\n"));
  return 0;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { if (!(e instanceof Refused)) throw e; console.error(`FAIL: ${loggedAlone(e.message)}`); process.exitCode = 1; }
}
