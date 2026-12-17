// One changed entrance across a process or repository (tasks/code-shape.md, #1852).
// From the entrance's checkout, issue a fresh run ID. Keep it independently of the reports.
//   check=./core/scripts/contract-test.mjs
//   CONTRACT_RUN=$(node "$check" --start api.mjs v2) || exit 1
//   export CONTRACT_RUN
// On each side run the shared, single-case test against that side. Select the
// implementation in the test (here by CONTRACT_SIDE) or in its checkout. With Node 26:
//   CONTRACT_SIDE=producer node --test --test-reporter="$check" --test-reporter-destination=p.json contract.mjs
//   CONTRACT_SIDE=consumer node --test --test-reporter="$check" --test-reporter-destination=c.json contract.mjs
// Bring the two runner outputs to the first checkout. Keep runner failures fatal.
//   node "$check" api.mjs v2 contract.mjs "$CONTRACT_RUN" producer p.json consumer c.json
//
// Any runner can supply CTRF 0.3.0 with runId as issued, results.environment.appName
// the side and one test with a unique executionId (UUID), testId the lowercase
// SHA-256 of the test file actually run, and name the common case name. The paths
// need not agree. Trust only reports from the runs in question.
// Review checks their origin, the sides and version, coverage and any bump.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { inProject, parseBounded } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";

const label = s => typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,79}$/u.test(s);
const nonempty = s => typeof s === "string" && s.trim().length > 0;
function digest(file) {
  const bytes = ownText(file, { bytes: true, linked: false });
  return bytes?.length ? createHash("sha256").update(bytes).digest("hex") : null;
}

function passed(summary) {
  return summary?.tests === 1 && summary.passed === 1 && summary.failed === 0 && summary.skipped === 0
    && summary.pending === 0 && summary.other === 0 && Number.isSafeInteger(summary.start)
    && Number.isSafeInteger(summary.stop) && summary.start >= 0 && summary.stop >= summary.start;
}

function singlePass(r, testId) {
  if (!passed(r.summary) || !Array.isArray(r.tests) || r.tests.length !== 1) return false;
  if (r.errors !== undefined && !(Array.isArray(r.errors) && !r.errors.length)) return false;
  const t = r.tests[0];
  return t?.status === "passed" && t.testId === testId && nonempty(t.name)
    && Number.isFinite(t.duration) && t.duration >= 0;
}

// The audit's JUnit reader intentionally recovers fragments and aggregates by file.
// Here require one completed case and its run totals, without trusting either alone.
function result(file, run, side, testId) {
  const text = ownText(file, { linked: false });
  if (!text) return null;
  let report;
  try { report = parseBounded(text); } catch { return null; }
  const r = report?.results;
  if (report?.reportFormat !== "CTRF" || report.specVersion !== "0.3.0" || report.runId !== run
      || r?.environment?.appName !== side || !nonempty(r.tool?.name) || !singlePass(r, testId)) return null;
  const id = r.tests[0].executionId;
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(id)) return null;
  return { id: id.toLowerCase(), name: r.tests[0].name, report: report.reportId };
}

function compare(a, b, left, right) {
  if (!a || !b) return own`FAIL contract proof for ${!a ? left : right}. Mend: run the shared test for this ID and provide one passing CTRF 0.3.0 case in a report up to 1 MiB with a unique executionId (UUID), the side as appName and the test file's SHA-256 as testId`;
  if (a.id === b.id || a.name !== b.name || (a.report !== undefined && a.report === b.report))
    return own`FAIL contract reports repeat a run or name different cases. Mend: run the same single case separately against each side and give both original reports`;
  return null;
}

export function contract(args) {
  const start = args[0] === "--start";
  const [entry, version, test, run, left, first, right, second] = start ? args.slice(1) : args;
  if (args.length !== (start ? 3 : 8) || !label(version) || !inProject(entry))
    return { error: own`FAIL contract arguments. Mend: use --start <entrance-file> <version>, then <entrance-file> <version> <test-file> <run-id> <side> <report> <other-side> <other-report> from the project root` };
  const hash = digest(entry);
  if (!hash) return { error: own`FAIL contract entrance unreadable. Mend: supply the nonempty entrance file inside the project, up to 1 MiB, without a link` };
  const prefix = `${version}:${hash}:`;
  if (start) return { line: prefix + randomBytes(16).toString("hex") };
  if (!run.startsWith(prefix) || !/^[a-f0-9]{32}$/u.test(run.slice(prefix.length)))
    return { error: own`FAIL contract run ID does not match the entrance and version. Mend: issue a fresh ID with --start on this revision and repeat both runs` };
  if (![left, right].every(label) || left === right || ![test, first, second].every(inProject))
    return { error: own`FAIL contract sides or paths. Mend: give two distinct side names of up to 80 letters, digits, dots, pluses, dashes or underscores starting with a letter or digit and files inside the project` };
  const testId = digest(test);
  if (!testId) return { error: own`FAIL contract test unreadable. Mend: supply the nonempty shared test file inside the project, up to 1 MiB, without a link` };
  const a = result(first, run, left, testId), b = result(second, run, right, testId);
  const error = compare(a, b, left, right);
  if (error) return { error };
  return { line: `Contract ${version} passed on ${left} and ${right}.` };
}

// Node can count an entire file with no registered case as a passed test.
// Require the summary from inside the file as well as the runner's final one.
// Drain even a failed stream so the runner can finish and report its exit code.
function one(summary) {
  return summary?.success && summary.counts.tests === 1 && summary.counts.passed === 1 && summary.counts.suites === 0;
}

export default async function* reporter(events) {
  const start = Date.now();
  let test, file, summary;
  for await (const { type, data } of events) {
    if (type === "test:pass") test = data;
    if (type === "test:summary") {
      if (data.file) file = data;
      else summary = data;
    }
  }
  if (!one(summary) || !one(file) || !test || file.file !== test.file || test.skip || test.todo) return;
  const testId = digest(test.file);
  if (!testId) return;
  yield JSON.stringify({ reportFormat: "CTRF", specVersion: "0.3.0", runId: process.env.CONTRACT_RUN, results: {
    tool: { name: "node:test" }, environment: { appName: process.env.CONTRACT_SIDE },
    summary: { tests: 1, passed: 1, skipped: 0, failed: 0, pending: 0, other: 0, start, stop: Date.now() },
    tests: [{ name: test.name, testId, executionId: randomUUID(), status: "passed", duration: test.details.duration_ms }],
  } });
}

if (guard(import.meta.url)) {
  const { error, line } = contract(process.argv.slice(2));
  if (error) { console.error(error); process.exitCode = 1; }
  else console.log(line);
}
