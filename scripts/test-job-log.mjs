// A job log includes earlier steps and arbitrary test output (#1615, #2020).
// Require GitHub's command group and the runner's file pairs and final counts, including zero tests.
// Never infer a runner file's result from the step's conclusion or print anything the log supplied.
import { jobLog, LOG_MAX } from "./job-log.mjs";
import { cargoHints, noteCargo } from "./cargo-tests.mjs";
import { NOT_RUN } from "./not-run.mjs";
import { timeOf } from "./moment.mjs";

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

const heading = run => run?.split("\n", 1)[0];

// The job log has commands, not step names. Match the exact launch in a numbered,
// ordered step. Refuse repeated commands and any output that could belong to the
// next step (even a cleanup step without a Run group). Host times have second precision.
function launches(job, steps) {
  const wanted = new Map();
  let number = 0, last = 0, previous;
  for (const step of job.steps ?? []) {
    if (!Number.isSafeInteger(step.number) || step.number <= number) return null;
    number = step.number;
    if (step.conclusion === "skipped") continue;
    const start = timeOf(step.started_at), end = timeOf(step.completed_at);
    if (start === null || end === null || start < last || end < start) return null;
    const current = { start, until: end + 1000, last: start };
    if (previous) previous.next = current;
    last = end;
    const run = steps.commands?.get(step.name);
    previous = current;
    if (run) {
      current.run = run;
      wanted.set(step, current);
    }
  }
  return wanted;
}

// A shared first line can locate a script only in disjoint windows. The
// full echo still has to agree. Advance through each title's steps once.
function byHeading(wanted) {
  const groups = Map.groupBy(wanted.values(), match => heading(match.run));
  for (const group of groups.values()) {
    // Keep ambiguous windows in order so their echoes cannot be attributed to a neighbour.
    const seen = new Map();
    let previous;
    for (const match of group) {
      const repeated = seen.get(match.run);
      if (repeated) repeated.invalid = match.invalid = true;
      if (previous && match.start < previous.until) previous.invalid = match.invalid = true;
      seen.set(match.run, match);
      previous = match;
    }
    group.reverse();
  }
  return (title, at) => {
    const group = groups.get(title);
    if (!group) return;
    while (group.length > 1 && at >= group.at(-1).until) group.pop();
    return group.at(-1);
  };
}

// The final second can be shared. There a distinct next command must actually
// follow the marker, in the job's order, to separate the two steps.
function consistent(match) {
  if (!match?.closed || match.invalid) return false;
  const next = match.next;
  return !next || (!match.sharedMarker && match.last < next.start) ||
    (match.following === next && next.confirmed && match.last <= next.opened);
}

// Run headings can come from a test, even several before one marker. Check
// every displaced command once at the first marker after it.
function sharedMarker(pending, at) {
  for (const match of pending) {
    if (at === null || at < match.until) match.sharedMarker = true;
  }
  pending.clear();
}

function atStep(match, stamp) {
  const at = timeOf(stamp);
  return at !== null && at >= match.last && at < match.until && (!match.next || at < match.next.start);
}

function separate(log, wanted) {
  const pending = new Set();
  const find = byHeading(wanted);
  let active;
  for (const [raw] of log.matchAll(/[^\n]+/gu)) {
    const parsed = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{1,9}Z) (.*)\r?$/u.exec(raw);
    if (!parsed) return false;
    const [, stamp, line] = parsed;
    if (line.startsWith(NOT_RUN)) sharedMarker(pending, timeOf(stamp));
    if (line.startsWith(GROUP)) {
      const at = timeOf(stamp);
      const next = find(line.slice(GROUP.length), at);
      if (active) {
        if (!active.next || at === null || at < active.next.start) active.invalid = true;
        active.following = next;
        pending.add(active);
      }
      active = next;
    } else if (active?.closed && !line.startsWith(NOT_RUN)) {
      if (active.hints && line.startsWith("test result:") && atStep(active, stamp)) cargoHints(active.hints, line);
      continue;
    }
    if (active) observe(active, timeOf(stamp), line);
  }
  // Verify later commands first so shared-second boundaries require a
  // consistent sequence, including any repeated or missing headings.
  for (const match of [...wanted.values()].reverse()) {
    match.confirmed = consistent(match);
  }
  return true;
}

// Actions prints the first line as a heading, then the script in cyan,
// then shell and environment details. A heading alone can identify only
// a one-line command. Never accept a different script with the same title.
function headerLine(match, line) {
  if (line === "##[endgroup]") {
    const script = match.echo.length || match.shell ? match.echo.join("\n").trim() : heading(match.run);
    if (script !== match.run) match.invalid = true;
    match.closed = true;
  } else if (line.startsWith("shell: ")) match.shell = true;
  else if (match.shell) {
    if (line !== "env:" && !line.startsWith("  ")) match.invalid = true;
  } else if (!line.startsWith(NOT_RUN)) {
    match.echo.push(/^\x1b\[36;1m(.*)\x1b\[0m$/u.exec(line)?.[1] ?? line);
  }
}

function observe(match, at, line) {
  // A later action can print its own groups and markers without a Run heading.
  if (match.closed && line.startsWith(NOT_RUN) && at >= match.until && at >= match.next?.start) return;
  if (at === null || at < match.last || at >= match.until) match.invalid = true;
  match.last = at;
  if (line.startsWith(GROUP)) {
    if (match.opened !== undefined) match.invalid = true;
    match.opened = at;
    match.echo = [];
  } else if (!match.closed) headerLine(match, line);
  else match.skipped = true;
}

function download(job, gh, repo) {
  if (!Number.isSafeInteger(job.id) || job.id <= 0) return null;
  try {
    const log = jobLog(gh, `repos/${repo}/actions/jobs/${job.id}/logs`);
    return typeof log === "string" && Buffer.byteLength(log) <= LOG_MAX ? log.replace(/^\uFEFF/u, "") : null;
  } catch { return null; }
}

function separateResults(wanted, singles, steps, results) {
  let read = 0;
  for (const step of singles) {
    const match = wanted.get(step);
    if (!match?.confirmed) continue;
    read++;
    if (match.skipped) results.set(step, [{ test: steps.get(step.name), conclusion: "skipped", seconds: 0 }]);
    else results.delete(step); // Use the host's measured success only after checking its log.
  }
  return read;
}

// One bounded read even where different test commands share a job.
function jobSteps(job, steps, singles, runner, counts, gh, repo) {
  const cargo = steps.cargo?.size ? job.steps.filter(s => steps.cargo.has(s.name)) : [];
  const wanted = singles.length || cargo.length ? launches(job, steps) : null;
  for (const step of cargo) {
    const match = wanted?.get(step);
    if (match) match.hints = new Set();
  }
  const log = (runner || wanted?.size) && download(job, gh, repo);
  const matched = log && wanted?.size && separate(log, wanted);
  for (const step of cargo) noteCargo(counts, steps.cargo.get(step.name), step.conclusion, matched && wanted.get(step));
  return { log, matched: matched ? wanted : null };
}

export function jobResults(job, steps, tests, gh, repo, counts) {
  const results = new Map(), all = job.steps ?? [];
  const runners = all.filter(step => steps.get(step.name) === RUNNER);
  const runner = runners.length === 1 && ["success", "failure"].includes(runners[0].conclusion) && runners[0];
  // Keep the older, wholly unnumbered records. In a numbered job a missing
  // or malformed number cannot turn an unverified result into a pass.
  const numbered = all.some(step => Object.hasOwn(step, "number"));
  const singles = numbered ? all.filter(s => s.conclusion === "success" && steps.has(s.name) && steps.get(s.name) !== RUNNER) : [];
  for (const step of singles) results.set(step, []);
  let gaps = singles.length + runners.filter(s => ["success", "failure"].includes(s.conclusion)).length;
  const { log, matched } = jobSteps(job, steps, singles, runner, counts, gh, repo);
  if (!log) return { results, gaps };
  if (runner) {
    const rows = read(log, runner, tests);
    if (rows) { results.set(runner, rows); gaps--; }
  }
  if (matched) gaps -= separateResults(matched, singles, steps, results);
  return { results, gaps };
}
