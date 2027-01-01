// File evidence for the audit (tasks/tests.md, #275 and #534). No gate.
// --every reports with exclusions prove catches only within the eligible set.
// Non-runs count separately. Shape supplies screens, clocks and processes.
// Read separate steps' non-runs and the core's tests-run results from the same
// job log (one download per job). Each JUnit report gives one run
// per file, counting each <testcase> under its "file", else its "classname".
//
//   node core/scripts/test-record.mjs [<config>] [--repo <owner>/<name> --workflow <file> [--count <n>]]
//                                     [--junit <folder>] [--mutation <report>]
//       Reads only; gh, git, Node and the core's installed packages.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { timeOf } from "./moment.mjs";
import { rustPath } from "./rust-source.mjs";
import { noteCargo } from "./cargo-tests.mjs";
import { stepTargets } from "./test-step.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { RUNNER, jobResults } from "./test-job-log.mjs";
import { ghApi } from "./labels.mjs";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { coreItself, rulesFile } from "./core-path.mjs";
import { andHidden } from "./hidden.mjs";
import { ownFiles } from "./own-files.mjs";
import { INPUTS, inputRule } from "./rule-files.mjs";
import { separateInputs } from "./step-checks-hostile.mjs";
import { Unread } from "./workflow-calls.mjs";
import { matcher } from "./select-matcher.mjs";
import { notLinked, parseFields, standing, survey, where } from "./shape.mjs";
import { isObject, refuse, Refused } from "./shape-config.mjs";
import { testsListed } from "./shape-files.mjs";
import { CAUGHT, SURVIVED, statusOf } from "./strength-report.mjs";
import { started } from "./started.mjs";
import { median } from "./wait.mjs";
import { loggedAlone, parseBounded } from "./guards.mjs";
import { ownParts } from "./own-mend.mjs";

// What shape.mjs reads for it (the config: held inside the project, through no link, and in its form), its refusal
// taken as this script's own, its mend kept.
const asOwn = read => { try { return read(); } catch (e) { const { what, mend } = ownParts(e?.message); if (mend === null) throw e; return refuse(what, mend); } };
export const COUNT = 30;

// ---- the runs ----

function remember(map, name, value) {
  map.set(name, map.has(name) && map.get(name) !== value ? null : value);
}

function rootTargets(step, job, wf, tests) {
  const dir = step["working-directory"] ?? job.defaults?.run?.["working-directory"] ?? wf.defaults?.run?.["working-directory"] ?? ".";
  const run = typeof step.run === "string" && !step.uses ? step.run.trim() : "";
  const targets = run === RUNNER ? { test: RUNNER } : stepTargets(run, tests);
  // A comma in a feature list is outside the literal reader. Mask it only to warn, never to assign a step.
  const unsupported = !targets.scope && run.includes(",") && stepTargets(run.replaceAll(",", "_"), tests).scope;
  if (!unsupported && [".", "./"].includes(dir)) return { run, ...targets };
  // A different working directory can change the workspace and configuration.
  return { run: "", test: null, outsideCargo: Boolean(targets.scope || unsupported) };
}

// Only a step naming exactly one test gives that file its time. The core's runner has its own
// results instead. GitHub gives a step's name, so leave out a name that could mean another step.
export function stepsOf(workflowText, tests) {
  const named = new Map(), commands = new Map(), cargo = new Map();
  let outsideCargo = false;
  const wf = parseYaml(workflowText);
  for (const job of Object.values(wf.jobs ?? {})) {
    if (!Array.isArray(job?.steps)) continue;
    for (const step of job.steps) {
      if (!isObject(step)) continue;
      const name = step.name ?? (typeof step.run === "string" ? `Run ${step.run.split("\n", 1)[0].trim()}` : null);
      if (typeof name !== "string") continue;
      const { run, test, scope, outsideCargo: outside } = rootTargets(step, job, wf, tests);
      if (outside) outsideCargo = true;
      if (scope) cargo.set(name, scope);
      remember(commands, name, run);
      remember(named, name, test);
    }
  }
  const ambiguousCargo = removeAmbiguousSteps(commands, named, cargo);
  return Object.assign(new Map([...named].filter(([, test]) => test)), { commands, cargo, outsideCargo, ambiguousCargo });
}

function removeAmbiguousSteps(commands, named, cargo) {
  // Only the literal ends of an expression label can rule out a collision.
  const dynamic = [...commands.keys()].filter(label => label.includes("${{"))
    .map(label => [label.slice(0, label.indexOf("${{")), label.slice(label.lastIndexOf("}}") + 2)]);
  const requested = cargo.size;
  for (const name of commands.keys()) {
    if (dynamic.some(([start, end]) => name.startsWith(start) && name.endsWith(end))) {
      named.delete(name);
      commands.set(name, null);
    }
    if (!commands.get(name)) cargo.delete(name);
  }
  return requested !== cargo.size;
}

// A skipped step counts as one non-run, except after a failure stopped the job. A skipped
// runner has no file list. Its completed runs supply their own seconds and conclusions.
const CASES = { success: { passed: 1, failed: 0, notRun: 0 }, failure: { passed: 0, failed: 1, notRun: 0 }, skipped: { passed: 0, failed: 0, notRun: 1 } };
function stepRuns(test, step, stopped, results) {
  const { conclusion, started_at, completed_at } = step;
  if (!test) return [];
  if (conclusion === "skipped" && !stopped && test !== RUNNER) return [{ test, conclusion, seconds: 0 }];
  if (!["success", "failure"].includes(conclusion)) return [];
  if (results.has(step)) return results.get(step);
  if (test === RUNNER) return [];
  const start = timeOf(started_at), end = timeOf(completed_at);
  if (start === null || end === null) return [];
  const seconds = (end - start) / 1000;
  return seconds >= 0 ? [{ test, conclusion, seconds }] : [];
}

const positive = n => Number.isSafeInteger(n) && n > 0;

// A display name shared by two jobs in one attempt cannot identify either on a retry.
// Repeated observations of the same job are harmless unless the identities disagree.
function ambiguous(rows) {
  const revisions = new Map(), slots = new Map(), ids = new Map(), unclear = new Set();
  for (const { key, jobKey, jobId, attempt } of rows) {
    if (!jobKey) continue;
    if (!key || !positive(jobId) || !positive(attempt)) { unclear.add(jobKey); continue; }
    const slot = `${attempt} ${jobKey}`;
    remember(revisions, jobKey, key);
    remember(slots, slot, jobId);
    remember(ids, jobId, slot);
  }
  for (const { jobKey, jobId, attempt } of rows) {
    if (jobKey && (revisions.get(jobKey) === null || slots.get(`${attempt} ${jobKey}`) === null || ids.get(jobId) === null)) unclear.add(jobKey);
  }
  return unclear;
}

// Older listings omit fields. Explicit contradictions leave the sample incomplete.
const revision = head => typeof head === "string" && /^\S+$/u.test(head);
const validRun = run => (run.run_attempt === undefined || positive(run.run_attempt))
  && (run.head_sha === undefined || revision(run.head_sha));

function agreesWithRun(job, run) {
  if (!validRun(run)) return false;
  if (job.run_id !== undefined && job.run_id !== run.id) return false;
  if (job.head_sha !== undefined && (!revision(job.head_sha) || run.head_sha !== undefined && job.head_sha !== run.head_sha)) return false;
  return job.run_attempt === undefined || positive(job.run_attempt) && (run.run_attempt === undefined || job.run_attempt <= run.run_attempt);
}

function validAttempt(job, run) {
  if (!positive(job.run_attempt)) return false;
  if (!run) return true;
  return job.run_id !== undefined && (run.head_sha === undefined || job.head_sha !== undefined) && agreesWithRun(job, run);
}

// Include namesakes with no usable steps. The run list's attempt is the latest,
// never a substitute for the individual jobs' attempts in a filter=all reply.
function jobsWithKeys(jobs, run) {
  const rows = jobs.map(job => {
    const named = typeof job?.name === "string" && job.name.trim();
    const key = named && revision(job.head_sha) ? `${job.head_sha} ${job.name}` : null;
    const runId = run?.id ?? job?.run_id;
    const jobKey = named && positive(runId) ? `${runId} ${job.name}` : null;
    const jobId = positive(job?.id) ? job.id : null;
    const attempt = jobKey && validAttempt(job, run) ? job.run_attempt : null;
    return { job, key, jobKey, jobId, attempt };
  });
  const unclear = ambiguous(rows);
  for (const row of rows) if (unclear.has(row.jobKey)) row.attempt = null;
  return rows;
}

export function fromJobs(jobs, steps, results = new Map()) {
  return jobsWithKeys(jobs).flatMap(({ job, ...identity }) => jobRuns(job, identity, steps, results));
}

function jobRuns(job, identity, steps, results = new Map()) {
  const out = [];
  let stopped = false;
  for (const step of job.steps ?? []) {
    const at = [step.started_at, job.started_at].find(t => timeOf(t) !== null) ?? null;
    for (const { test, seconds, conclusion } of stepRuns(steps.get(step.name), step, stopped, results)) {
      out.push({ test, ...identity, at, seconds, passed: conclusion === "skipped" ? null : conclusion === "success", cases: CASES[conclusion] });
    }
    if (step.conclusion === "failure") stopped = true;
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
      if (a.time?.trim() && Number.isFinite(seconds) && seconds >= 0) f.seconds += seconds;
      else if (status !== "notRun") f.untimed = true;
      f.cases[status]++;
      files.set(file, f);
    }
    for (const [test, f] of files) out.push({ test, key: name, at: name, ...f, passed: f.cases.failed ? false : f.cases.passed ? true : null });
  }
  return out;
}

// Resolve report names against known test files. Never open a reported path.
function testPath(name, tests) {
  if (typeof name !== "string") return null;
  const file = name.replaceAll("\\", "/");
  if (file.split("/").includes("..") || file.endsWith("/") || file.endsWith("/.")) return null;
  const relative = path.relative(".", file).split(path.sep).join("/");
  return tests.has(relative) ? relative : null;
}

// Without an id table, the report can name test files directly.
function testNames(roster, tests) {
  if (roster === undefined) return name => testPath(name, tests);
  if (!isObject(roster)) return null;
  const names = new Map();
  for (const [file, f] of Object.entries(roster)) {
    if (!Array.isArray(f?.tests)) return null;
    const name = testPath(file, tests);
    for (const t of f.tests) {
      if (typeof t?.id !== "string" || !t.id || names.has(t.id)) return null;
      names.set(t.id, name);
    }
  }
  return id => names.get(id);
}

function catchers(m, lookup) {
  if (!isObject(m)) return null;
  const { status, killedBy = [] } = m;
  if (!Array.isArray(killedBy)) return null;
  if (SURVIVED.includes(status)) return killedBy.length ? null : new Set();
  if (Object.hasOwn(m, "status") && !CAUGHT.includes(status)) return null;
  return killedBy.length ? new Set(killedBy.map(lookup)) : null;
}

// Zero means shared catches only. A roster alone cannot show a file ran.
export function alone(report, tests) {
  if (!isObject(report?.files) || !tests) return null;
  const lookup = testNames(report.testFiles, tests), counts = new Map();
  const eligibleOnly = report.config?.eligibleOnly === true;
  if (!lookup) return null;
  for (const f of Object.values(report.files)) {
    if (!Array.isArray(f?.mutants)) return null;
    for (const m of f.mutants) {
      if (eligibleOnly && m && statusOf(m) === "Unmeasured" && m.killedBy === undefined) continue;
      const files = catchers(m, lookup);
      if (!files) return null;
      for (const file of files) {
        if (!file) return null;
        counts.set(file, (counts.get(file) ?? 0) + Number(files.size === 1));
      }
    }
  }
  return counts.size ? Object.assign(counts, { eligibleOnly }) : null;
}

// ---- the record ----

export function record({ tests, runs, alone: caught, named, claims = new Set(), proof, screens, clocks = new Set(), processes = new Set() }) {
  const unclear = ambiguous(runs); // Callers can combine observations from separate reads.
  return [...new Set([...tests, ...runs.map(r => r.test)])].sort().map(test => {
    const all = runs.filter(r => r.test === test), mine = all.filter(r => r.passed !== null), fails = mine.filter(r => !r.passed);
    // A JUnit report name can equal a job's key without identifying that job.
    const passedOn = new Map();
    for (const { passed, jobKey, attempt } of mine) {
      if (passed && jobKey && !unclear.has(jobKey)) passedOn.set(jobKey, Math.max(attempt, passedOn.get(jobKey) ?? 0));
    }
    const matched = r => passedOn.get(r.jobKey) > r.attempt;
    const cases = Object.fromEntries(["passed", "failed", "notRun"].map(k => [k, all.reduce((n, r) => n + r.cases[k], 0)]));
    const flaky = fails.filter(matched), real = fails.filter(r => !matched(r));
    const only = caught?.get(test) ?? null;
    const review = proof.has(test) ? "kept: the project's proof" : only === null ? "not weighed" : caught.eligibleOnly ? "not weighed (eligible tests only)" : only ? `alone catches ${only}` : "proposed";
    const verdict = [review, claims.has(test) && "opening claim", named.has(test) && "rule reference", real.length && "check failure"].filter(Boolean).join(", ");
    return { test, runs: mine.length, seconds: median(mine.filter(r => !r.untimed).map(r => r.seconds)), real: real.length, last: real.map(r => r.at).sort().at(-1) ?? null, flaky: flaky.length, cases, alone: only, eligibleOnly: caught?.eligibleOnly, screen: screens.has(test), clock: clocks.has(test), process: processes.has(test), verdict };
  });
}

// The table the audit's report shows, and what it asks.
export function table(rows) {
  const label = r => "`" + JSON.stringify(r.test).slice(1, -1).replaceAll("`", "\\u0060") + "`";
  const cell = v => (v === null ? "-" : String(v));
  const lines = ["| Test | Runs | Passed | Failed | Not run | Seconds (median) | Failures without pass (last) | With pass | Alone catches | Screen | Clock | Process | Evidence |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map(r => `| ${label(r).replaceAll("|", "\\|")} | ${r.runs} | ${r.cases.passed} | ${r.cases.failed} | ${r.cases.notRun} | ${cell(r.seconds === null ? null : Math.round(r.seconds * 10) / 10)} | ${r.real}${r.last ? ` (${String(r.last).slice(0, 10)})` : ""} | ${r.flaky} | ${cell(r.eligibleOnly ? null : r.alone)} | ${r.screen ? "yes" : ""} | ${r.clock ? "yes" : ""} | ${r.process ? "yes" : ""} | ${r.verdict} |`)];
  const flaky = rows.filter(r => r.flaky), proposed = rows.filter(r => r.verdict.startsWith("proposed")), screened = rows.filter(r => r.screen);
  const timed = rows.filter(r => r.seconds !== null);
  const sum = rs => rs.reduce((s, r) => s + (r.seconds ?? 0), 0);
  const total = sum(timed);
  const time = rs => {
    if (!rs.some(r => r.seconds !== null)) return "time unknown";
    const seconds = sum(rs);
    return `${Math.round(seconds)} s${total ? ` (${Math.round(100 * seconds / total)}%)` : ""}`;
  };
  const clocked = rows.filter(r => r.clock), spawning = rows.filter(r => r.process);
  const cases = k => rows.reduce((n, r) => n + r.cases[k], 0);
  const measured = timed.length ? `Observed medians total ${Math.round(total)} s. Shares use only those medians.` : "Total and shares unknown.";
  const matched = files => `${files.length} ${files.length === 1 ? "file" : "files"}, ${time(files)}`;
  lines.push("", `${timed.length} of ${rows.length} files timed. ${measured} Across all files, their cases ${cases("passed")} passed, ${cases("failed")} failed, ${cases("notRun")} not run.`,
    `Shares cover whole files and may overlap. Screen imports matched ${matched(screened)}. Clock names or imports matched ${matched(clocked)}. Process names or imports matched ${matched(spawning)}.`);
  lines.push("Compare individual cases and cost. Verify claims, references and failure causes. A dash means unknown. Keep project proof.");
  if (flaky.length) lines.push(`Mixed results, investigate: ${flaky.map(r => `${label(r)} (${r.flaky})`).join(", ")}.`);
  if (proposed.length) lines.push(`Proposed for case review (shared catches only): ${proposed.map(label).join(", ")}.`);
  return lines;
}

// ---- reading the project ----

// Whether a test's opening line, a comment, names a rule file (a path ending .md) or an issue (#n): what the test
// says it guards (tasks/test-writing.md, "A new test says what it guards").
export const saysWhatItGuards = text => {
  const first = String(text).split(/\r?\n/u).find(l => l.trim()) ?? "";
  return /^\s*(\/\/|#|\/\*|<!--|"{3}|'{3})/u.test(first) && /(#\d+\b|[\w./-]+\.md\b)/u.test(first);
};

// Inline references keep their own reader. Only a declaration needs the project's file list.
function securityTexts() {
  const security = ownText("SECURITY.md");
  const texts = [andHidden(".", "SECURITY.md", security, ownText)];
  try {
    if (security === null && fs.existsSync("SECURITY.md")) throw new Unread(`cannot read SECURITY.md within ${MIB} bytes`);
    const rule = inputRule(security);
    if (!rule?.separate) return texts;
    const { listed, safe } = ownFiles(".");
    if (!safe("SECURITY.md")) throw new Unread(`the declaration of ${INPUTS} must be in the project's SECURITY.md`);
    const read = f => ownText(f, { linked: false, bound: MIB });
    texts.push(separateInputs({ root: ".", files: listed, read, bound: MIB }, rule));
  } catch (e) {
    if (!(e instanceof Unread)) throw e;
    console.error(`Incomplete test record: ${e.message}. Check rule 5 and its files.`);
  }
  return texts;
}

// Keep external mentions separate from the file's own claim.
function references(tests) {
  const entries = fs.existsSync("scripts/holders") ? fs.readdirSync("scripts/holders").map(f => `scripts/holders/${f}`) : [];
  const read = f => andHidden(".", f, ownText(f), ownText);
  if (!coreItself(".")) entries.push("core-manifest.md");
  const rules = [...securityTexts(), read("AGENTS.md"), ...entries.map(read)].filter(t => t !== null).join("\n");
  return new Set([...tests].filter(t => rules.includes(t)));
}

function reportCargo(cargo, steps, tests, warn, incomplete) {
  const unobserved = steps.outsideCargo || steps.ambiguousCargo;
  if (cargo.size || steps.cargo?.size || unobserved || [...tests].some(rustPath)) {
    warn("Incomplete test record: Cargo case execution unverified. Match step names to the current workflow and check unit, integration and documentation results separately.");
    if (steps.outsideCargo) warn("Cargo test scope unobserved. Check the command, working directory, target, revision and job attempt.");
    if (steps.ambiguousCargo) warn("Ambiguous Cargo step name. Check which command each job requested.");
    if (!unobserved && !incomplete && !cargo.size) warn("Missing Cargo test steps.");
    for (const [label, count] of cargo) warn(`${label}: ${count}`);
  }
}

// Broken ordering rules out log attribution. Keep known file failures and
// negative Cargo conclusions without treating the surviving steps as a full job.
function partialRuns(job, identity, steps, cargo) {
  const failures = [];
  for (const step of job.steps) {
    if (!isObject(step)) continue;
    const scope = steps.cargo?.get(step.name);
    if (scope && step.conclusion !== "success") noteCargo(cargo, scope, step.conclusion);
    if (step.conclusion === "failure") failures.push(step);
  }
  return jobRuns({ ...job, steps: failures }, identity, steps);
}

// A malformed reply leaves independent runs readable. A failed request stops the audit.
function records(gh, route, field, limit, warn) {
  let text, page;
  try { text = gh(route); }
  catch { return null; }
  try { if (typeof text === "string") page = parseBounded(text); }
  catch (error) { if (!(error instanceof SyntaxError)) throw error; }
  const rows = page?.[field];
  if (Array.isArray(rows)) return { rows: rows.slice(0, limit), total: page.total_count, cropped: rows.length > limit };
  warn(`Incomplete test record: unreadable Actions ${field} list. Check the workflow and job records.`);
  return { rows: [], unreadable: true };
}

function workflowPage(base, wf, count, gh, warn) {
  if (!Number.isSafeInteger(count) || count <= 0) {
    warn("Incomplete test record: use a positive integer for the workflow run count.");
    return { rows: [], unreadable: true };
  }
  const limit = Math.min(100, count);
  const page = records(gh, `${base}/workflows/${wf}/runs?status=completed&per_page=${limit}`, "workflow_runs", limit, warn);
  if (!page || page.unreadable) return page;
  // The host's total can exceed the requested sample.
  const { rows, total, cropped } = page;
  if (cropped || total !== undefined && (!Number.isSafeInteger(total) || rows.length !== Math.min(total, limit))) {
    warn("Incomplete test record: partial Actions runs list. Check the workflow history.");
    return { rows, unreadable: true };
  }
  return page;
}

// The audit reads each job once, including separate attempts of the same job on one commit.
export function workflowRuns(repo, wf, count, steps, tests, gh = ghApi, warn = console.error) {
  return checked(workflowEvidence(repo, wf, count, steps, tests, gh, warn));
}

function checked({ runs, failed }) {
  if (failed) refuse("Incomplete test record: cannot list Actions runs or jobs", "check gh access to the workflow and rerun the audit");
  return runs;
}

// Older responses have no total. Only a short page then shows the list ended.
function completeJobs({ rows, total, cropped }, ids) {
  if (cropped) return false;
  if (total === undefined) return rows.length < 100;
  return !ids.has(null) && total === ids.size;
}

// Compare just the observations the audit uses. Leave unrelated host data on its page.
function jobFacts(job) {
  const { id, name, run_id, run_attempt, head_sha, conclusion, started_at } = job ?? {};
  const steps = Array.isArray(job?.steps) ? job.steps.map(step => {
    if (typeof step?.name !== "string" || !step.name.trim()) return null;
    const { name, conclusion, started_at, completed_at } = step;
    const facts = { name, conclusion, started_at, completed_at };
    if (Object.hasOwn(step, "number")) facts.number = step.number;
    return facts;
  }) : null;
  return { id, name, run_id, run_attempt, head_sha, conclusion, started_at, steps };
}

// Compare membership across replies, including jobs without file results.
// A contradictory job alone cannot invalidate a retry under a different name.
function collectJobs({ groups, disputed, revisions }, page, run) {
  const ids = new Map();
  for (const { job, ...identity } of jobsWithKeys(page.rows, run)) {
    if (!ids.has(identity.jobId)) ids.set(identity.jobId, new Set());
    const attempt = positive(job?.run_attempt) ? job.run_attempt : null;
    const name = identity.key ?? identity.jobKey;
    ids.get(identity.jobId).add(JSON.stringify([name, identity.key !== null, attempt, job?.run_id === run.id]));
    const id = identity.jobId ?? identity; // An invalid ID never merges unrelated observations.
    const facts = jobFacts(job), first = groups.get(id);
    const consistent = agreesWithRun(facts, run);
    if (consistent && run.head_sha === undefined && facts.head_sha !== undefined) remember(revisions, run.id, facts.head_sha);
    if (!first) groups.set(id, { run: run.id, job: facts, identity, consistent });
    else if (first.run === run.id && isDeepStrictEqual(first.job, facts)) {
      first.consistent ||= consistent;
      if (identity.attempt === null) first.identity.attempt = null;
    } else {
      if (first.run !== run.id) {
        disputed.add(first.run);
        disputed.add(run.id);
      }
      first.conflicts ??= [first.job];
      first.conflicts.push(facts);
    }
  }
  return { ids, head: run.head_sha, attempt: run.run_attempt };
}

// No log or success can be attributed safely to contradictory observations.
// Keep each file's latest failure and each negative Cargo outcome once for the ID.
function conflictingRuns(jobs, steps, cargo) {
  const failures = new Map(), counts = new Map();
  for (const job of jobs) {
    if (!job.steps) continue;
    for (const row of partialRuns(job, { key: null, jobKey: null, jobId: job.id, attempt: null }, steps, counts)) {
      const prior = failures.get(row.test);
      if (!prior || row.at > prior.at || row.at === prior.at && row.seconds > prior.seconds) failures.set(row.test, row);
    }
  }
  for (const label of counts.keys()) cargo.set(label, (cargo.get(label) ?? 0) + 1);
  return failures.values();
}

function workflowJobs(repo, wf, count, gh, warn) {
  const base = `repos/${repo}/actions`, seen = new Map();
  const history = workflowPage(base, wf, count, gh, warn);
  if (!history) return null;
  const listing = { groups: new Map(), revisions: new Map(), disputed: new Set(), incomplete: new Set(),
    partial: false, failed: false, unobserved: history.unreadable };
  for (const run of history.rows) {
    if (!positive(run?.id)) {
      warn("Incomplete test record: unreadable Actions run ID. Check the workflow history.");
      listing.unobserved = true;
      continue;
    }
    const page = records(gh, `${base}/runs/${run.id}/jobs?filter=all&per_page=100`, "jobs", 100, warn);
    if (!page || page.unreadable) {
      listing.incomplete.add(run.id);
      if (!page) { listing.failed = true; break; }
      continue;
    }
    const observed = collectJobs(listing, page, run);
    if (seen.has(run.id) || !validRun(run)) listing.unobserved = true;
    if (!completeJobs(page, observed.ids)) {
      listing.incomplete.add(run.id);
      listing.partial = true;
    } else if (!seen.has(run.id)) seen.set(run.id, observed);
    else if (observed.ids.has(null) || !isDeepStrictEqual(seen.get(run.id), observed)) listing.disputed.add(run.id);
  }
  return listing;
}

// Without a run head, conflicting job revisions leave no basis for choosing a success.
function conflictingJobs(group, revisions) {
  if (group.conflicts) return group.conflicts;
  if (!group.consistent || revisions.get(group.run) === null) return [group.job];
  return null;
}

function workflowEvidence(repo, wf, count, steps, tests, gh = ghApi, warn = console.error) {
  const listing = workflowJobs(repo, wf, count, gh, warn);
  if (!listing) return { runs: [], failed: true };
  const { groups, incomplete, disputed, failed } = listing;
  const runs = [], cargo = new Map();
  let missing = 0, conflict = disputed.size > 0, unobserved = listing.unobserved;
  for (const group of groups.values()) {
    const { run, job, identity } = group;
    const conflicts = conflictingJobs(group, listing.revisions);
    if (conflicts) {
      conflict = true;
      for (const result of conflictingRuns(conflicts, steps, cargo)) runs.push(result);
      continue;
    }
    if (!job.steps) { missing++; unobserved = true; continue; }
    if (incomplete.has(run) || disputed.has(run)) identity.attempt = null;
    if (!job.steps.every(isObject)) {
      missing++;
      unobserved = true;
      for (const result of partialRuns(job, identity, steps, cargo)) runs.push(result);
      continue;
    }
    const { results, gaps } = jobResults(job, steps, tests, gh, repo, cargo);
    missing += gaps;
    for (const result of jobRuns(job, identity, steps, results)) runs.push(result);
  }
  if (listing.partial) warn("Incomplete test record: partial Actions jobs list. Check the full run before matching retries.");
  if (conflict) warn("Incomplete test record: conflicting Actions job records. Check the run and its jobs before matching retries.");
  reportCargo(cargo, steps, tests, warn, unobserved || incomplete.size > 0 || conflict);
  if (missing) warn(`Incomplete test record: ${missing} test step(s) had no readable, consistent job log. Check Actions log access and retention.`);
  return { runs, failed };
}

function runsOf(opts, tests) {
  let evidence = { runs: [], failed: false };
  if (opts["--repo"]) {
    const wf = opts["--workflow"];
    if (!/^[\w.-]+\/[\w.-]+$/u.test(opts["--repo"]) || !/^[\w.-]+\.ya?ml$/u.test(wf ?? "")) refuse("--repo needs <owner>/<name> and --workflow the file of the workflow that runs the tests", "run it with --repo <owner>/<name> --workflow <file>.yml");
    const at = `.github/workflows/${wf}`, workflow = fs.existsSync(at) ? readOwn(at) : refuse(`there is no workflow at ${at}`, "name the workflow that runs the tests, as it stands under .github/workflows/");
    let steps;
    try { steps = stepsOf(workflow, tests); }
    catch { console.error("Incomplete test record: cannot read the workflow. Check its YAML and the core's parser and packages."); }
    if (steps) evidence = workflowEvidence(opts["--repo"], wf, Number(opts["--count"] ?? COUNT), steps, tests);
  }
  if (!evidence.failed && opts["--junit"]) {
    const dir = opts["--junit"], files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith(".xml")).sort() : refuse(`there is no folder at ${dir}`, "name the folder that holds the JUnit reports, one a run");
    // (a run's report can pass a mebibyte where it holds many tests)
    evidence.runs.push(...fromJunit(Object.fromEntries(files.map(f => [f, asOwn(() => readOwn(path.join(dir, f), { root: dir, bound: 64 * MIB }))]))));
  }
  return evidence;
}

function main(argv) {
  const named = argv[0] && !argv[0].startsWith("--") ? argv[0] : null, rest = named ? argv.slice(1) : argv, opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    if (!["--repo", "--workflow", "--count", "--junit", "--mutation"].includes(rest[i]) || rest[i + 1] === undefined) refuse(`the record does not know ${rest.slice(i).join(" ")}`, "run node core/scripts/test-record.mjs [<config>] [--repo <owner>/<name> --workflow <file>] [--count <n>] [--junit <folder>] [--mutation <report>]");
    opts[rest[i]] = rest[i + 1];
  }
  const rules = rulesFile(), at = named ?? where(rules ? andHidden(".", rules, readOwn(rules)) : "");
  if (!fs.existsSync(asOwn(() => notLinked(at)))) refuse(`there is no shape check's config at ${at}`, "write it as the starter kit does, with the project's test files under \"tests\"");
  const config = asOwn(() => parseFields(readOwn(at), at)), now = standing(config);
  let mutation = null;
  if (opts["--mutation"]) try { mutation = JSON.parse(readOwn(opts["--mutation"], { root: path.dirname(opts["--mutation"]), bound: 64 * MIB })); } catch { refuse(`the mutation report ${opts["--mutation"]} could not be read as JSON`, "name the report of a whole run, in the mutation-testing-elements schema"); }
  const ids = [...survey(now.texts, config, now.tests).entries.keys()];
  const of = kind => new Set(ids.filter(id => id.startsWith(`${kind}: `)).map(id => id.slice(kind.length + 2, id.indexOf(" -> "))));
  const proof = matcher(config.select.proof);
  const caught = mutation ? alone(mutation, new Set(testsListed(config))) : null;
  const evidence = runsOf(opts, now.tests);
  const rows = record({ tests: now.tests, runs: evidence.runs, alone: caught, named: references(now.tests), claims: new Set([...now.tests].filter(t => saysWhatItGuards(now.texts[t] ?? ""))), proof: new Set([...now.tests].filter(proof)), screens: of("screen"), clocks: of("timed"), processes: of("process") });
  console.log(table(rows).join("\n"));
  checked(evidence);
  return 0;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { if (!(e instanceof Refused)) throw e; console.error(`FAIL: ${loggedAlone(e.message)}`); process.exitCode = 1; }
}
