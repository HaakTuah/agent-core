// What each test is worth at an audit (tasks/test-runs.md, "Each test is measured", #275).
// Each file gets its median time, case totals and failures. A failure alongside a pass on the
// same commit in the same job is named separately. Non-runs add neither time nor failures
// (tasks/test-writing.md, #457). The shape readers supply screens, clocks and processes for
// their shares of the total time. For faults caught by one file alone use mutate.mjs --every
// or Stryker with bail off, so the mutation report names every test that caught each fault.
// Under tasks/tests.md, "A test keeps its place by one of three", propose removal or merging
// only where those faults were counted. Keep the project's proof. The reader decides.
// This report gates nothing.
//
// Read single-file steps from the workflow's jobs and the core's tests-run results from
// their logs (one download per completed runner step). Each JUnit report gives one run
// per file, counting each <testcase> under its "file", else its "classname".
//
//   node core/scripts/test-record.mjs [<config>] [--repo <owner>/<name> --workflow <file> [--count <n>]]
//                                     [--junit <folder>] [--mutation <report>]
//       Reads only; gh, git, Node and the core's installed packages.
import fs from "node:fs";
import path from "node:path";
import { timeOf } from "./moment.mjs";
import { singleTest } from "./test-step.mjs";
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
  const wf = parseYaml(workflowText);
  for (const job of Object.values(wf.jobs ?? {})) {
    if (!Array.isArray(job?.steps)) continue;
    for (const step of job.steps) {
      if (typeof step?.name !== "string") continue;
      const dir = step["working-directory"] ?? job.defaults?.run?.["working-directory"] ?? wf.defaults?.run?.["working-directory"] ?? ".";
      const run = typeof step.run === "string" && !step.uses && [".", "./"].includes(dir) ? step.run.trim() : "";
      const test = run === RUNNER ? RUNNER : singleTest(run, tests);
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
  const start = timeOf(started_at), end = timeOf(completed_at);
  if (start === null || end === null) return [];
  const seconds = (end - start) / 1000;
  return seconds >= 0 ? [{ test, conclusion, seconds }] : [];
}

export function fromJobs(jobs, steps, read = () => []) {
  const out = [];
  for (const job of jobs) {
    const key = `${job.head_sha} ${job.name}`;
    let stopped = false;
    for (const step of job.steps ?? []) {
      const at = [step.started_at, job.started_at].find(t => timeOf(t) !== null) ?? null;
      for (const { test, seconds, conclusion } of stepRuns(steps.get(step.name), job, step, stopped, read)) {
        out.push({ test, key, at, seconds, passed: conclusion === "skipped" ? null : conclusion === "success", cases: CASES[conclusion] });
      }
      if (step.conclusion === "failure") stopped = true;
    }
  }
  return out;
}

// Scan each quoted tag and text section once. Stop at declarations or unfinished text.
// #2019 also accepts broken CDATA in output up to the end of that output.
function* junitTags(text, stack) {
  const tags = /<(!--|!\[CDATA\[|\?|!ENTITY)|<(\/?)([^\s<>"'\/!?]+)(?=[\s/>])(?:[^<>"']|"[^"<]*"|'[^'<]*')*>/gu;
  const ends = new Map([["!--", "-->"], ["![CDATA[", "]]>"], ["?", "?>"]]);
  let match, broken = false;
  while ((match = tags.exec(text))) {
    const [tag, special, closing, name] = match;
    if (!special) { yield { name, tag, closing, empty: tag.endsWith("/>") }; continue; }
    const end = ends.get(special);
    if (!end) return;
    const at = broken && end === "]]>" ? -1 : text.indexOf(end, tags.lastIndex);
    if (at >= 0) { tags.lastIndex = at + end.length; continue; }
    const parent = stack.at(-1)?.name;
    if (end !== "]]>" || !["system-out", "system-err"].includes(parent)) return;
    broken = true;
    tags.lastIndex = text.indexOf(`</${parent}>`, tags.lastIndex);
    if (tags.lastIndex < 0) return;
  }
}

function outcome(name, status) {
  if (name === "failure" || name === "error") return "failed";
  return name === "skipped" && status === "passed" ? "notRun" : status;
}

// Keep a nested case provisionally. A closed diagnostic or case owns its contents,
// but an unfinished one must not swallow later complete fragments (#2434).
function* junitCases(text) {
  const stack = [], pending = [];
  for (const { name, tag, closing, empty } of junitTags(text, stack)) {
    const suite = name === "testsuite" || name === "testsuites";
    if (suite && !stack.length) continue;
    const parent = stack.at(-1);
    if (closing && parent?.name !== name) { stack.length = 0; continue; }
    if (!closing && parent?.name === "testcase") parent.status = outcome(name, parent.status);
    const entry = closing ? stack.pop() : { name, tag, status: "passed", start: pending.length };
    if (!closing && !empty) { stack.push(entry); continue; }
    if (!suite) pending.length = entry.start;
    if (name === "testcase") pending.push(entry);
    if (!stack.length) { yield* pending; pending.length = 0; }
  }
  yield* pending;
}

// XML attribute whitespace and character references, decoded once after taking each quoted value whole.
function attrs(tag) {
  const values = Object.create(null);
  for (const [, name, double, single] of tag.matchAll(/\s([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)) {
    if (name !== "file" && name !== "classname" && name !== "time") continue;
    values[name] = (double ?? single).replace(/\r\n?|[\t\n]/gu, " ").replace(/&(amp|lt|gt|apos|quot|#\d+|#x[\da-fA-F]+);/gu, (ref, key) => {
      if (!key.startsWith("#")) return { amp: "&", lt: "<", gt: ">", apos: "'", quot: '"' }[key];
      const code = Number(key.slice(1).replace(/^x/u, "0x"));
      return [9, 10, 13].includes(code) || code >= 32 && code <= 0x10ffff ? String.fromCodePoint(code) : ref;
    });
  }
  return values;
}

// One run per file per report. Failures outrank skips, a run entirely skipped has no result.
export function fromJunit(reports) {
  const out = [];
  for (const [name, text] of Object.entries(reports)) {
    const files = new Map();
    if (typeof text !== "string") continue;
    for (const { tag, status } of junitCases(text)) {
      const a = attrs(tag), file = a.file || a.classname || "(unnamed)", f = files.get(file) ?? { seconds: 0, cases: { passed: 0, failed: 0, notRun: 0 } };
      const seconds = Number(a.time);
      if (Number.isFinite(seconds) && seconds > 0) f.seconds += seconds;
      f.cases[status]++;
      files.set(file, f);
    }
    for (const [test, f] of files) out.push({ test, key: name, at: name, ...f, passed: f.cases.failed ? false : f.cases.passed ? true : null });
  }
  return out;
}

// What each test alone catches, from a mutation report whose faults name the tests that caught them ("killedBy", by
// the ids "testFiles" gives a name): the test's name to the count; null where no fault names its tests. A named
// file with no tests ran against no fault (stryker.mjs leaves it out), so its count too is unknown.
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
  for (const [file, f] of Object.entries(report?.testFiles ?? {})) if (f.tests?.length === 0) counts.set(file, null);
  return named ? counts : null;
}

// ---- the record ----

// Each test's numbers and its verdict. `tests` the project's test files, `runs` the observations, `alone` the faults
// each alone catches (null where not counted), `named` the tests a rule names, `proof`, `screens`, `clocks` and
// `processes` sets of tests (the last two: those that reach a real clock and that start another process; #457).
export function record({ tests, runs, alone: caught, named, proof, screens, clocks = new Set(), processes = new Set() }) {
  return [...new Set([...tests, ...runs.map(r => r.test)])].sort().map(test => {
    const all = runs.filter(r => r.test === test), mine = all.filter(r => r.passed !== null), fails = mine.filter(r => !r.passed);
    const passedOn = new Set(mine.filter(r => r.passed).map(r => `${r.test}\n${r.key}`));
    const cases = Object.fromEntries(["passed", "failed", "notRun"].map(k => [k, all.reduce((n, r) => n + r.cases[k], 0)]));
    const flaky = fails.filter(r => passedOn.has(`${r.test}\n${r.key}`)), real = fails.filter(r => !passedOn.has(`${r.test}\n${r.key}`));
    const only = caught === null ? null : caught.has(test) ? caught.get(test) : 0;
    const keeps = [only ? `alone catches ${only}` : "", named.has(test) ? "it guards a stated rule" : "", real.length ? "failed for a real reason" : "", proof.has(test) ? "the project's proof" : ""].filter(Boolean);
    const verdict = keeps.length ? `kept: ${keeps.join(", ")}` : only === null ? "not weighed: no run counted what it alone catches" : "proposed: for removal, or for merging with its neighbour";
    return { test, runs: mine.length, seconds: median(mine.map(r => r.seconds)), real: real.length, last: real.map(r => r.at).sort().at(-1) ?? null, flaky: flaky.length, cases, alone: only, screen: screens.has(test), clock: clocks.has(test), process: processes.has(test), verdict };
  });
}

// The table the audit's report shows, and what it asks.
export function table(rows) {
  const label = r => "`" + JSON.stringify(r.test).slice(1, -1).replaceAll("`", "\\u0060") + "`";
  const cell = v => (v === null ? "-" : String(v));
  const lines = ["| Test | Runs | Passed | Failed | Not run | Seconds (median) | Real failures (last) | For no reason | Alone catches | Screen | Clock | Process | Verdict |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(r => `| ${label(r).replaceAll("|", "\\|")} | ${r.runs} | ${r.cases.passed} | ${r.cases.failed} | ${r.cases.notRun} | ${cell(r.seconds === null ? null : Math.round(r.seconds * 10) / 10)} | ${r.real}${r.last ? ` (${String(r.last).slice(0, 10)})` : ""} | ${r.flaky} | ${cell(r.alone)} | ${r.screen ? "yes" : ""} | ${r.clock ? "yes" : ""} | ${r.process ? "yes" : ""} | ${r.verdict} |`)];
  const flaky = rows.filter(r => r.flaky), proposed = rows.filter(r => r.verdict.startsWith("proposed")), screened = rows.filter(r => r.screen);
  const time = rs => Math.round(rs.reduce((s, r) => s + (r.seconds ?? 0), 0));
  // (each share from the summed medians as they stand, rounded only as it is shown)
  const sum = rs => rs.reduce((s, r) => s + (r.seconds ?? 0), 0);
  const share = rs => (sum(rows) ? ` (${Math.round(100 * sum(rs) / sum(rows))}%)` : "");
  const clocked = rows.filter(r => r.clock), spawning = rows.filter(r => r.process);
  const cases = k => rows.reduce((n, r) => n + r.cases[k], 0);
  lines.push("", `${rows.length} tests, ${time(rows)} s in all by their medians; their cases ${cases("passed")} passed, ${cases("failed")} failed, ${cases("notRun")} not run. ${screened.length} open a screen, ${time(screened)} s of it. ${clocked.length} reach a real clock, ${time(clocked)} s of it${share(clocked)}; ${spawning.length} start another process, ${time(spawning)} s of it${share(spawning)}.`);
  if (flaky.length) lines.push(`Failed for no reason, each to be mended or removed, never retried in silence: ${flaky.map(r => `${label(r)} (${r.flaky})`).join(", ")}.`);
  if (proposed.length) lines.push(`Proposed for removal or merging, for the reader to decide, each in a small pull request that leaves the tests' strength no worse: ${proposed.map(label).join(", ")}.`);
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
      for (const result of fromJobs([job], steps, read)) runs.push(result);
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
    catch { console.error("Incomplete test record: cannot read the workflow. Check its YAML and the core's parser and packages."); }
    if (steps) for (const r of workflowRuns(opts["--repo"], wf, Number(opts["--count"] ?? COUNT), steps, tests)) runs.push(r);
  }
  if (opts["--junit"]) {
    const dir = opts["--junit"], files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".xml")).sort() : refuse(`there is no folder at ${dir}`, "name the folder that holds the JUnit reports, one a run");
    // (a run's report can pass a mebibyte where it holds many tests)
    runs.push(...fromJunit(Object.fromEntries(files.map(f => [f, asOwn(() => readOwn(path.join(dir, f), { root: dir, bound: 64 * MIB }))]))));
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
