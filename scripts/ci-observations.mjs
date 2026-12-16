// Observed GitHub Actions job time for runs selected by the caller for a pull request (#534).
// Supply one REST response or an array of pages from /repos/{owner}/{repo}/actions/runs/{run_id}/jobs?filter=all.
// filter=all includes earlier attempts. Combine pages from selected runs to retain failed or superseded runs.
// The PR number labels the selection. The jobs endpoint cannot attest that the selection covers the whole PR.
// Wall span runs from the earliest observed job start to the latest end and includes gaps. Job seconds add intervals,
// including intervals that overlap. Neither describes billable time, queue time, or workflow start and finish.
//
//   node scripts/ci-observations.mjs <owner/repo> <pr> < jobs.json
import { aCommit, aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";
import { inputText } from "./own-read.mjs";
import { started } from "./started.mjs";

const USAGE = "node scripts/ci-observations.mjs <owner/repo> <pr> < jobs.json";
const positive = n => Number.isSafeInteger(n) && n > 0;
const ordered = map => [...map].sort(([a], [b]) => a - b);

// Keep only fields that affect the calculation. Skipped jobs can have placeholder timestamps.
function factsOf(job) {
  const conclusion = job.status === "completed" && typeof job.conclusion === "string"
    && /^[a-z_]{1,32}$/u.test(job.conclusion) ? job.conclusion : null;
  const time = conclusion && conclusion !== "skipped";
  return [job.run_id, job.run_attempt, conclusion, time ? timeOf(job.started_at) : null, time ? timeOf(job.completed_at) : null];
}

function readPages(pages) {
  const runs = new Map(), jobs = new Map();
  let unreadablePages = 0;
  for (const page of Array.isArray(pages) ? pages : [pages]) {
    const rows = Array.isArray(page?.jobs) ? page.jobs : [];
    const runIds = new Set(rows.map(job => job?.run_id).filter(positive));
    if (runIds.size !== 1) {
      unreadablePages++;
      continue;
    }
    const [id] = runIds;
    if (!runs.has(id)) runs.set(id, { attempts: new Map(), totals: new Set(), heads: new Set(), jobs: new Map(), malformedRows: 0 });
    const run = runs.get(id);
    run.totals.add(positive(page.total_count) ? page.total_count : null);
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
      run.jobs.set(job.id, record);
    }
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
  const { runs, jobs, unreadablePages } = readPages(pages);
  const rows = ordered(runs).map(([runId, run]) => {
    const expectedJobs = run.totals.size === 1 ? [...run.totals][0] : null;
    const headSha = run.heads.size === 1 ? [...run.heads][0] : null;
    const conflictingHeads = run.heads.size > 1;
    const attempts = ordered(run.attempts);
    const complete = expectedJobs === run.jobs.size && run.malformedRows === 0 && !conflictingHeads
      && attempts.length === attempts.at(-1)?.[0];
    return {
      runId, headSha, conflictingHeads, expectedJobs, malformedRows: run.malformedRows, ...summary(run.jobs, complete),
      attempts: attempts.map(([attempt, records]) => ({ attempt, ...summary(records, complete) })),
    };
  });
  const known = rows.length > 0 && unreadablePages === 0 && rows.every(run => run.snapshotCoverage === "complete");
  return {
    source: "github-actions-rest-jobs", repo, pullRequest, unreadablePages,
    ...summary(jobs, known), coverage: "partial", runs: rows,
  };
}

if (started(import.meta.url)) {
  const [repo, pr, ...rest] = process.argv.slice(2);
  if (repo === "--help" && pr === undefined) console.log(USAGE);
  else if (rest.length || !aRepository(repo) || !/^\d+$/u.test(pr ?? "") || !positive(Number(pr))) {
    console.error(own`FAIL the repository or pull request number is invalid. Mend: give owner/name and a positive PR number to node core/scripts/ci-observations.mjs`);
    process.exitCode = 1;
  } else {
    try {
      const report = observations(repo, Number(pr), parseBounded(inputText()));
      console.log(JSON.stringify(report, null, 2));
    } catch {
      console.error(own`FAIL the jobs export could not be read. Mend: pipe a GitHub jobs response or an array of job pages as JSON (up to 64 MiB) to node core/scripts/ci-observations.mjs`);
      process.exitCode = 1;
    }
  }
}
