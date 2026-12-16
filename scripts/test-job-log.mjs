// The core's tests-run step only (#1615). A job log includes earlier steps and arbitrary test output.
// Require GitHub's command group and the runner's file pairs and final counts, including zero tests.
// Never infer a file's result from the step's conclusion or print anything the log supplied.
import { jobLog, LOG_MAX } from "./job-log.mjs";
import { NOT_RUN } from "./not-run.mjs";

export const RUNNER = 'node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"';
const GROUP = "##[group]Run ";
const RESULT = /^(passed|failed|ran) in (\d{1,5}\.\d) s(.*)$/u;
const TOTAL = /^ran (\d+) tests? of the parts ([a-z ]+): (\d+) passed, (\d+) failed, (\d+) not run whole$/u;

function outcome(text) {
  const m = RESULT.exec(text);
  if (!m) return null;
  const [, word, time, tail] = m;
  if (word === "passed" && !tail) return { seconds: Number(time), conclusion: "success" };
  if (word === "failed" && /^ \(.+\)$/u.test(tail)) return { seconds: Number(time), conclusion: "failure" };
  const skipped = /^, but not whole: [1-9]\d* lines? "(.+)"$/u.exec(tail);
  return word === "ran" && skipped?.[1] === NOT_RUN ? { seconds: 0, conclusion: "skipped" } : null;
}

// Keep only the runner's own report lines. A second command group makes the job ambiguous.
function report(log) {
  if (Buffer.byteLength(log) > LOG_MAX) return null;
  let active = false, found = false;
  const lines = [];
  for (const line of log.matchAll(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z (.*)$/gmu)) {
    const text = line[1];
    // Older runners could append the true outcome to unfinished child output. Never take
    // a diagnostic in its place, even where the totals happen to agree.
    if (active && text.indexOf("---- tests/", 1) >= 0 && /---- tests\/[\w.-]+-test\.mjs (?:passed|failed|ran) in /u.test(text)) return null;
    if (text.startsWith(GROUP)) {
      active = text === GROUP + RUNNER;
      if (active && found) return null;
      found ||= active;
    } else if (active && (text.startsWith("---- tests/") || TOTAL.test(text))) {
      if (lines.length >= 2 * 10000 + 1) return null;
      lines.push(text);
    }
  }
  return lines;
}

function read(log, step, tests) {
  const lines = report(log);
  if (!lines?.length) return null;
  const last = lines.pop();
  const total = last.length <= 4096 && TOTAL.exec(last);
  if (!total || lines.length !== 2 * Number(total[1])) return null;
  const files = new Map(), parts = new Set(total[2].split(" "));
  for (let i = 0; i < lines.length; i += 2) {
    const start = /^---- (tests\/[\w.-]+-test\.mjs) \(the part ([a-z]+)\)$/u.exec(lines[i]);
    if (!start || files.has(start[1]) || !parts.has(start[2])) return null;
    const prefix = `---- ${start[1]} `;
    if (!lines[i + 1].startsWith(prefix)) return null;
    const result = outcome(lines[i + 1].slice(prefix.length));
    if (!result) return null;
    files.set(start[1], result);
  }
  return verified(files, total, step, tests);
}

function verified(files, total, step, tests) {
  const counts = { success: 0, failure: 0, skipped: 0 }, rows = [];
  for (const [test, result] of files) {
    counts[result.conclusion]++;
    if (tests.has(test)) rows.push({ test, ...result });
  }
  if (counts.success !== Number(total[3]) || counts.failure !== Number(total[4]) || counts.skipped !== Number(total[5])
    || (counts.failure > 0) !== (step.conclusion === "failure")) return null;
  return rows;
}

// No guesses for interrupted, expired or ambiguous jobs. A failed log read leaves separate steps intact.
export function runnerResults(job, step, steps, tests, gh, repo) {
  if (!Number.isSafeInteger(job.id) || job.id <= 0 || job.steps.filter(s => steps.get(s.name) === RUNNER).length !== 1) return null;
  try { return read(jobLog(gh, `repos/${repo}/actions/jobs/${job.id}/logs`), step, tests); }
  catch { return null; }
}
