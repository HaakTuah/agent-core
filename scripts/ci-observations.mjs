// Observed GitHub Actions job time for runs selected by the caller for a pull request (#534).
// Supply one REST response or an array of pages from /repos/{owner}/{repo}/actions/runs/{run_id}/jobs?filter=all.
// filter=all includes earlier attempts. Combine pages from selected runs to retain failed or superseded runs.
// The PR number labels the selection. The jobs endpoint cannot attest that the selection covers the whole PR.
// Wall span runs from the earliest observed job start to the latest end and includes gaps. Job seconds add intervals,
// including intervals that overlap. Neither describes billable time, queue time, or workflow start and finish.
//
//   node scripts/ci-observations.mjs <owner/repo> <pr> < jobs.json
//   node scripts/ci-observations.mjs <owner/repo> <pr> --runs <run-id> [<run-id> ...]
import { ghCall } from "./gh-pages.mjs";
import { aCommit, aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";
import { inputText } from "./own-read.mjs";
import { started } from "./started.mjs";

const COMMAND = "node scripts/ci-observations.mjs <owner/repo> <pr>";
const MAX_RUNS = 20, MAX_PAGES = 5, PAGE_SIZE = 100, PAGE_BYTES = 4 << 20, READ_MS = 30_000;
const positive = n => Number.isSafeInteger(n) && n > 0;
const numberArg = value => /^\d{1,16}$/u.test(value ?? "") && positive(Number(value));
const ordered = map => [...map].sort(([a], [b]) => a - b);

// Keep only fields that affect the calculation. Skipped jobs can have placeholder timestamps.
function factsOf(job) {
  const conclusion = job.status === "completed" && typeof job.conclusion === "string"
    && /^[a-z_]{1,32}$/u.test(job.conclusion) ? job.conclusion : null;
  const time = conclusion && conclusion !== "skipped";
  return [job.run_id, job.run_attempt, conclusion, time ? timeOf(job.started_at) : null, time ? timeOf(job.completed_at) : null];
}

const newRun = () => ({ attempts: new Map(), totals: new Set(), heads: new Set(), jobs: new Map(),
  malformedRows: 0, unreadablePages: 0, inconsistentPages: 0 });

function runOf(rows) {
  const ids = new Set(rows?.map(job => job?.run_id).filter(positive));
  return ids.size === 1 ? [...ids][0] : null;
}

function readJobs(rows, id, run, jobs) {
  let duplicate = false;
  for (const job of rows) {
    if (job?.run_id !== id || !positive(job.id) || !positive(job.run_attempt)) {
      run.malformedRows++;
      continue;
    }
    if (aCommit(job.head_sha)) run.heads.add(job.head_sha);
    const facts = factsOf(job);
    if (!jobs.has(job.id)) jobs.set(job.id, { facts, conflicting: false });
    const record = jobs.get(job.id);
    if (facts.some((v, i) => v !== record.facts[i])) record.conflicting = true;
    if (!run.attempts.has(job.run_attempt)) run.attempts.set(job.run_attempt, new Map());
    run.attempts.get(job.run_attempt).set(job.id, record);
    duplicate ||= run.jobs.has(job.id);
    run.jobs.set(job.id, record);
  }
  return duplicate;
}

function readPages(pages, selection) {
  const runs = new Map(selection.map(id => [id, newRun()])), jobs = new Map();
  let unreadablePages = 0;
  for (const { page, selected, inconsistent } of pages) {
    const rows = Array.isArray(page?.jobs) ? page.jobs : null;
    const id = selected ?? runOf(rows);
    if (id === null || rows === null) {
      unreadablePages++;
      if (selected !== undefined) runs.get(selected).unreadablePages++;
      continue;
    }
    if (!runs.has(id)) runs.set(id, newRun());
    const run = runs.get(id);
    run.totals.add(positive(page.total_count) || selected !== undefined && page.total_count === 0 ? page.total_count : null);
    const duplicate = readJobs(rows, id, run, jobs);
    if (inconsistent || selected !== undefined && duplicate) run.inconsistentPages++;
  }
  return { runs, jobs, unreadablePages };
}

function summary(jobs, pagesComplete) {
  const conclusions = new Map();
  let timedJobs = 0, skippedJobs = 0, untimedJobs = 0, conflictingJobs = 0;
  let first = Infinity, last = -Infinity, duration = 0n;
  for (const { facts: [, , conclusion, start, end], conflicting } of jobs.values()) {
    if (conflicting) {
      conflictingJobs++;
      continue;
    }
    if (conclusion) conclusions.set(conclusion, (conclusions.get(conclusion) ?? 0) + 1);
    if (conclusion === "skipped") skippedJobs++;
    else if (start === null || end === null || end < start) untimedJobs++;
    else {
      timedJobs++;
      duration += BigInt(end - start);
      first = Math.min(first, start);
      last = Math.max(last, end);
    }
  }
  const complete = pagesComplete && untimedJobs === 0 && conflictingJobs === 0;
  return {
    snapshotCoverage: complete ? "complete" : "partial",
    observedJobSeconds: timedJobs || (complete && skippedJobs) ? Number(duration) / 1000 : null,
    observedWallSpanSeconds: timedJobs ? (last - first) / 1000 : null,
    timedJobs, skippedJobs, untimedJobs, conflictingJobs,
    conclusions: Object.fromEntries([...conclusions.keys()].sort().map(key => [key, conclusions.get(key)])),
  };
}

export function observations(repo, pullRequest, pages) {
  const entries = (Array.isArray(pages) ? pages : [pages]).map(page => ({ page }));
  return reportOf(repo, pullRequest, entries, []);
}

function reportOf(repo, pullRequest, entries, selection) {
  const { runs, jobs, unreadablePages } = readPages(entries, selection);
  const rows = ordered(runs).map(([runId, run]) => {
    const expectedJobs = run.totals.size === 1 ? [...run.totals][0] : null;
    const headSha = run.heads.size === 1 ? [...run.heads][0] : null;
    const conflictingHeads = run.heads.size > 1;
    const attempts = ordered(run.attempts);
    const complete = expectedJobs === run.jobs.size && run.malformedRows === 0 && !conflictingHeads
      && !run.unreadablePages && !run.inconsistentPages
      && attempts.length === attempts.at(-1)?.[0];
    return {
      runId, headSha, conflictingHeads, expectedJobs, malformedRows: run.malformedRows,
      ...run.unreadablePages ? { unreadablePages: run.unreadablePages } : {},
      ...run.inconsistentPages ? { inconsistentPages: run.inconsistentPages } : {},
      ...summary(run.jobs, complete),
      attempts: attempts.map(([attempt, records]) => ({ attempt, ...summary(records, complete) })),
    };
  });
  const known = rows.length > 0 && unreadablePages === 0 && rows.every(run => run.snapshotCoverage === "complete");
  return {
    source: "github-actions-rest-jobs", repo, pullRequest, unreadablePages,
    ...summary(jobs, known), coverage: "partial", runs: rows,
  };
}

function askPage(route, timeout) {
  return ghCall([route], { maxBuffer: PAGE_BYTES, timeout, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"] });
}

function* pagesForRun(repo, selected, read) {
  const route = `repos/${repo}/actions/runs/${selected}/jobs?filter=all&per_page=${PAGE_SIZE}`;
  for (let n = 1; n <= MAX_PAGES; n++) {
    const page = read(`${route}&page=${n}`), count = page?.jobs?.length, total = page?.total_count;
    if (!Array.isArray(page?.jobs) || count > PAGE_SIZE) {
      yield { selected, page: null };
      return;
    }
    const hasTotal = Number.isSafeInteger(total) && total >= 0;
    const inconsistent = hasTotal
      && count !== Math.min(PAGE_SIZE, Math.max(0, total - (n - 1) * PAGE_SIZE));
    yield { selected, page, inconsistent };
    if (count < PAGE_SIZE || hasTotal && n * PAGE_SIZE >= total) return;
  }
}

function* selectedPages(repo, ids, ask, now) {
  const end = now() + READ_MS;
  const read = route => {
    const left = Math.floor(end - now());
    if (left < 1) return null;
    try {
      const text = ask(route, left);
      return Buffer.byteLength(text) <= PAGE_BYTES ? parseBounded(text) : null;
    } catch { return null; }
  };
  for (const id of ids) yield* pagesForRun(repo, id, read);
}

export function main(args, { ask = askPage, now = () => performance.now(), input = inputText,
  say = console.log, warn = console.error } = {}) {
  if (args.length === 1 && args[0] === "--help") {
    say(`${COMMAND} < jobs.json\n${COMMAND} --runs <run-id> [<run-id> ...]`);
    return 0;
  }
  const [repo, pr, mode, ...ids] = args;
  const validPr = mode === undefined ? /^\d+$/u.test(pr ?? "") && positive(Number(pr)) : numberArg(pr);
  if (!aRepository(repo) || mode !== undefined && repo.length > 140 || !validPr) {
    warn(own`FAIL the repository or pull request number is invalid. Mend: give owner/name and a positive PR number to node core/scripts/ci-observations.mjs`);
    return 1;
  }
  if (mode !== undefined) {
    if (mode !== "--runs" || !ids.length || ids.length > MAX_RUNS || !ids.every(numberArg)) {
      warn(own`FAIL the selected workflow runs are invalid. Mend: give --runs followed by 1 to ${MAX_RUNS} positive workflow run IDs, or omit --runs to read an export`);
      return 1;
    }
    const selected = [...new Set(ids.map(Number))];
    say(JSON.stringify(reportOf(repo, Number(pr), selectedPages(repo, selected, ask, now), selected), null, 2));
    return 0;
  }
  try {
    say(JSON.stringify(observations(repo, Number(pr), parseBounded(input())), null, 2));
    return 0;
  } catch {
    warn(own`FAIL the jobs export could not be read. Mend: pipe a GitHub jobs response or an array of job pages as JSON (up to 64 MiB) to node core/scripts/ci-observations.mjs`);
    return 1;
  }
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
