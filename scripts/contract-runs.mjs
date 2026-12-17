// One changed entrance across a process or repository (tasks/code-shape.md, #1852).
// Last line: yes
// Done: refuse missing, ambiguous, stale or inconsistent evidence of two distinct
// passing executions of the same test for this entrance, version and run ID.
// From the entrance's checkout, issue a fresh run ID. Keep it independently of the reports.
//   check=./core/scripts/contract-runs.mjs
//   CONTRACT_RUN=$(node "$check" --start api.mjs v2) || exit 1
//   export CONTRACT_RUN
// On each side run the shared, single-case test against that side. Select the
// implementation in the test (here by CONTRACT_SIDE) or in its checkout. With Node 26:
//   CONTRACT_INPUT=$(node "$check" --snapshot contract.mjs) || exit 1
//   export CONTRACT_INPUT
//   CONTRACT_SIDE=producer node --test --test-reporter=./core/scripts/contract-report.mjs --test-reporter-destination=p.json contract.mjs
// Repeat from --snapshot on the consumer side with CONTRACT_SIDE=consumer and c.json.
// Use stable checkouts throughout. Before and after observations cannot exclude
// concurrent writers who restore the file and its metadata between observations.
// Bring the two runner outputs to the first checkout. Keep runner failures fatal.
//   node "$check" api.mjs v2 contract.mjs "$CONTRACT_RUN" producer p.json consumer c.json
//
// Any runner can supply CTRF 0.3.0 with runId as issued, results.environment.appName
// the side and one test with a unique executionId (UUID), testId the lowercase
// SHA-256 of the test file actually run, and name the common case name. The paths
// need not agree. Supply one-based registration coordinates in test.line and
// test.extra.column for node:test. Other runners can omit them. Compare the
// coordinates both supply. Trust only reports from the runs in question.
// Review covers missing locations and branching within a case, as well as
// runner origin, the sides and version, coverage and any bump.
import { randomBytes } from "node:crypto";
import { digest, label, snapshot } from "./contract-report.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { inProject, parseBounded } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { ownText } from "./own-read.mjs";

const nonempty = s => typeof s === "string" && s.trim().length > 0;
const uuid = id => typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu.test(id);

function passed(summary) {
  return summary?.tests === 1 && summary.passed === 1 && summary.failed === 0 && summary.skipped === 0
    && summary.pending === 0 && summary.other === 0 && Number.isSafeInteger(summary.start)
    && Number.isSafeInteger(summary.stop) && summary.start >= 0 && summary.stop >= summary.start;
}

// CTRF defines a line and leaves the column to extensions.
const coordinate = n => Number.isSafeInteger(n) && n > 0;
function validSite({ line, extra }, tool) {
  if (extra !== undefined && (!extra || typeof extra !== "object" || Array.isArray(extra))) return false;
  const column = extra?.column;
  if (tool === "node:test" || column !== undefined) return coordinate(line) && coordinate(column);
  return line === undefined || coordinate(line);
}

function singlePass(r, testId) {
  if (!passed(r.summary) || !Array.isArray(r.tests) || r.tests.length !== 1) return false;
  if (r.errors !== undefined && !(Array.isArray(r.errors) && !r.errors.length)) return false;
  const t = r.tests[0];
  return t?.status === "passed" && t.testId === testId && nonempty(t.name)
    && Number.isFinite(t.duration) && t.duration >= 0 && validSite(t, r.tool.name);
}

// The audit's JUnit reader intentionally recovers fragments and aggregates by file.
// Here require one completed case and its run totals, without trusting either alone.
function result(file, run, side, testId) {
  const text = ownText(file, { linked: false });
  if (!text) return null;
  let report;
  try { report = parseBounded(text); } catch { return null; }
  if (duplicateKeys(text).length) return null;
  const r = report?.results;
  if (report?.reportFormat !== "CTRF" || report.specVersion !== "0.3.0" || report.runId !== run
      || r?.environment?.appName !== side || !nonempty(r.tool?.name) || !singlePass(r, testId)) return null;
  const { executionId: id, name, line, extra } = r.tests[0];
  if (!uuid(id) || (report.reportId !== undefined && !uuid(report.reportId))) return null;
  return { id: id.toLowerCase(), name, line, column: extra?.column, report: report.reportId?.toLowerCase() };
}

function compare(a, b, left, right) {
  if (!a || !b) return own`FAIL contract proof for ${!a ? left : right}. Mend: run the shared test for this ID (with Node, refresh CONTRACT_INPUT using --snapshot first) and provide one passing CTRF 0.3.0 case in a report up to 1 MiB with a unique executionId (UUID), the side as appName, the test file's SHA-256 as testId and for node:test its one-based line and extra.column`;
  if (["line", "column"].some(k => a[k] !== undefined && b[k] !== undefined && a[k] !== b[k]))
    return own`FAIL contract reports locate different cases. Mend: register the shared case at one location and run it against both sides`;
  if (a.id === b.id || a.name !== b.name || (a.report !== undefined && a.report === b.report))
    return own`FAIL contract reports repeat a run or name different cases. Mend: run the same single case separately against each side and give both original reports`;
  return null;
}

function before(args) {
  const line = args.length === 2 && inProject(args[1]) && snapshot(args[1])?.stamp;
  if (line) return { line };
  return { error: own`FAIL contract test snapshot unavailable. Mend: export the run ID as CONTRACT_RUN and give --snapshot the nonempty local test file inside the project, up to 1 MiB, without a link` };
}

export function contract(args) {
  if (args[0] === "--snapshot") return before(args);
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

if (guard(import.meta.url)) {
  const { error, line } = contract(process.argv.slice(2));
  if (error) { console.error(error); process.exitCode = 1; }
  else console.log(line);
}
