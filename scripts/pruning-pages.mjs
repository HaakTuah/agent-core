// #3046: read complete Actions lists before pruning counts any of their steps.
import { isDeepStrictEqual } from "node:util";
import { parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";

function refuse(key, reason) {
  throw new Error(`GitHub ${key} ${reason}. Check the Actions listing and retry --record with complete, stable pages`);
}

// --record requires totals and IDs. Older supplied lists without totals end on a short
// page and may omit job IDs. Never mix counted and uncounted pages of the same list.
function readPage(route, key, gh, requireTotals, n, expected) {
  const page = parseBounded(gh(`${route}&per_page=100&page=${n}`) || "{}");
  const rows = page?.[key], total = page?.total_count;
  if (n > 1 && total !== expected) refuse(key, "total_count changed");
  if ((requireTotals || total !== undefined) && (!Number.isSafeInteger(total) || total < 0))
    refuse(key, "total_count missing or invalid");
  if (!Array.isArray(rows) || rows.length > 100 || total !== undefined && rows.length !== Math.min(100, total - (n - 1) * 100))
    refuse(key, `page ${n} missing or wrong size`);
  return { rows, total };
}

function rememberIds(rows, key, seen, anonymousJobs) {
  for (const row of rows) {
    const id = row?.id;
    if (anonymousJobs && id === undefined && Array.isArray(row?.steps)) continue;
    if (!Number.isSafeInteger(id) || id < 1 || seen.has(id)) refuse(key, "ID missing, invalid or repeated");
    seen.add(id);
  }
}

function pages(route, key, gh, requireTotals, seen, split) {
  const out = [];
  let expected;
  for (let n = 1; n <= 50; n++) {
    const { rows, total } = readPage(route, key, gh, requireTotals, n, expected);
    expected = total;
    rememberIds(rows, key, seen, key === "jobs" && total === undefined);
    if (split && total > 1000) return split(total, rows.map(summary));
    if (!split && total > 5000) refuse(key, "exceeds 50 pages");
    out.push(...(split ? rows.map(summary) : rows));
    if (out.length === total || rows.length < 100) return out;
  }
  refuse(key, "incomplete after 50 pages");
}

const positive = n => Number.isSafeInteger(n) && n > 0;

// A first success or skip needs no job lookup. An unknown attempt could hide a rerun.
export function checkRun(run) {
  if (!positive(run.run_attempt)) refuse("workflow_runs", `run ${run.id} has no valid attempt`);
  if (typeof run.path !== "string" || !run.path.trim()) refuse("workflow_runs", `run ${run.id} has no workflow path`);
}

// filter=all includes earlier executions. A later attempt starting between requests
// is also a change of snapshot. A single execution can legitimately have no jobs.
function checkAttempts(run, jobs) {
  const attempts = new Set(), key = `jobs for run ${run.id}`;
  for (const job of jobs) {
    if (job.run_id !== run.id || !positive(job.run_attempt) || job.run_attempt > run.run_attempt)
      refuse(key, "missing or conflicting run or attempt");
    if (!Array.isArray(job.steps) && (job.steps !== undefined || ["failure", "cancelled", "timed_out"].includes(job.conclusion)))
      refuse(key, `missing or invalid steps on job ${job.id}`);
    attempts.add(job.run_attempt);
  }
  if ((jobs.length || run.run_attempt > 1) && attempts.size !== run.run_attempt) refuse(key, "missing attempts");
}

export function jobsOf(repo, run, gh, requireTotals, seen) {
  const jobs = pages(`repos/${repo}/actions/runs/${run.id}/jobs?filter=all`, "jobs", gh, requireTotals, seen);
  if (requireTotals) checkAttempts(run, jobs);
  else if (jobs.some(job => job.run_id !== undefined && job.run_id !== run.id)) refuse("jobs", "belongs to a different run");
  return jobs;
}

// GitHub's filtered Actions search returns at most 1,000 results. Use disjoint
// inclusive UTC seconds covering [start,end), then keep the precise local cutoff.
// Share the request budget across splits. Retain only the fields pruning reads
// so a wide search doesn't keep entire repositories and commits for every run.
function summary({ id, path, event, head_sha, head_branch, pull_requests, created_at, run_attempt, status, conclusion }) {
  return { id, path, event, head_sha, head_branch, pull_requests, created_at, run_attempt, status, conclusion };
}
const stamp = second => new Date(second * 1000).toISOString().replace(".000Z", "Z");
export function runsOf(repo, start, end, gh, requireTotals) {
  const key = "workflow_runs";
  let calls = 0;
  const read = route => {
    if (++calls > 500) refuse(key, "incomplete after 500 requests");
    return gh(route);
  };
  function range(first, last, required) {
    const route = `repos/${repo}/actions/runs?event=pull_request&created=${stamp(first)}..${stamp(last)}`;
    const runs = pages(route, key, read, required, new Set(), (total, sample) => {
      if (first >= last) refuse(key, "exceeds the 1,000 results available in one second");
      const mid = Math.floor((first + last) / 2);
      const rows = range(first, mid, true).concat(range(mid + 1, last, true));
      const byId = new Map(rows.map(row => [row.id, row]));
      // On 19 Dec 2026 the 1–18 Dec search and BOTH halves each reported 2,500.
      // That saturated parent count is only a lower bound. Verify its first page too.
      if (byId.size !== rows.length || rows.length < total || total !== 2500 && rows.length !== total)
        refuse(key, "changed across date ranges");
      if (sample.some(row => !isDeepStrictEqual(row, byId.get(row.id))))
        refuse(key, "changed across date ranges");
      return rows;
    });
    if (required && runs.length <= 1000) for (const run of runs) {
      const created = timeOf(run.created_at);
      if (created === null || created < first * 1000 || created >= (last + 1) * 1000) refuse(key, "created_at outside the requested range");
    }
    return runs;
  }
  return range(Math.floor(start / 1000), Math.ceil(end / 1000) - 1, requireTotals);
}
