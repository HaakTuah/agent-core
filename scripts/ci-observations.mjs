// Observed GitHub Actions job time for selected runs of a pull request (#534).
// Supply one REST response or an array of pages from /repos/{owner}/{repo}/actions/runs/{run_id}/jobs?filter=all.
// filter=all includes earlier attempts. Combine pages from selected runs to retain failed or superseded runs.
// In PR mode, GitHub's explicit workflow-run associations select the runs. No mode can attest whole-PR coverage.
// Wall span runs from the earliest observed job start to the latest end and includes gaps. Row seconds sum timed
// IDs. Job seconds exclude carried successes and stay unknown where retries are ambiguous. Neither measures billing.
//
//   node scripts/ci-observations.mjs <owner/repo> <pr> < jobs.json
//   node scripts/ci-observations.mjs <owner/repo> <pr> --runs <run-id> [<run-id> ...]
//   node scripts/ci-observations.mjs <owner/repo> <pr> --pr
import { createHash } from "node:crypto";
import { ghCall } from "./gh-pages.mjs";
import { aBranch, aCommit, aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";
import { inputText } from "./own-read.mjs";
import { started } from "./started.mjs";

const COMMAND = "node scripts/ci-observations.mjs <owner/repo> <pr>";
const MAX_RUNS = 20, MAX_PAGES = 5, PAGE_SIZE = 100, PAGE_BYTES = 4 << 20, READ_MS = 30_000;
const BRANCH_BYTES = 255;
const positive = n => Number.isSafeInteger(n) && n > 0;
const numberArg = value => /^\d{1,16}$/u.test(value ?? "") && positive(Number(value));
const ordered = map => [...map].sort(([a], [b]) => a - b);

export const jobConclusion = job => conclusions.has(job.conclusion) ? job.conclusion : null;

// Keep only fields that affect the calculation. Skipped jobs can have placeholder timestamps.
function factsOf(job, result) {
  const conclusion = job.status === "completed" ? result : null;
  const time = conclusion && conclusion !== "skipped";
  return [job.run_id, job.run_attempt, conclusion, time ? timeOf(job.started_at) : null, time ? timeOf(job.completed_at) : null,
    conclusion === "success" ? timeOf(job.created_at) : null, conclusion === "success" && aCommit(job.head_sha) ? job.head_sha : null];
}

const newRun = (metadata = null) => ({ metadata, attempts: new Map(), totals: new Set(),
  heads: new Set(metadata?.headSha ? [metadata.headSha] : []), jobs: new Map(),
  malformedRows: 0, unreadablePages: 0, inconsistentPages: 0 });

function runOf(rows) {
  const ids = new Set(rows?.map(job => job?.run_id).filter(positive));
  return ids.size === 1 ? [...ids][0] : null;
}

function completedStep(step) {
  return typeof step?.name === "string" && (step.number === undefined || positive(step.number))
    && (step.status === undefined || step.status === "completed") && conclusions.has(step.conclusion);
}

// Supplied job times constrain every executed step, even without job status.
function jobBounds({ started_at, completed_at }, conclusion) {
  const start = started_at == null ? -Infinity : timeOf(started_at);
  const end = completed_at == null ? Infinity : timeOf(completed_at);
  if (conclusion === "skipped" || start === null || end === null || start > end) return null;
  return { start, end, success: conclusion === "success", unplaced: conclusion == null };
}

// Missing bounds add no evidence. Disagreeing bounds cannot prove distinct
// work, so retain the outer limits for detecting a possible repeat.
function combineBounds(a, b) {
  if (a === undefined) return b;
  if (!a || !b) return null;
  const differs = (x, y) => x !== y && Number.isFinite(x) && Number.isFinite(y);
  const disputed = a.disputed || differs(a.start, b.start) || differs(a.end, b.end)
    || !a.unplaced && !b.unplaced && a.success !== b.success;
  const start = differs(a.start, b.start) ? Math.min(a.start, b.start) : Math.max(a.start, b.start);
  const end = differs(a.end, b.end) ? Math.max(a.end, b.end) : Math.min(a.end, b.end);
  return { start, end, disputed, success: a.success || b.success, unplaced: a.unplaced && b.unplaced };
}

function stepTimes({ started_at, completed_at, conclusion }) {
  if (conclusion === "skipped") return [null, null];
  const a = timeOf(started_at), b = timeOf(completed_at);
  if (started_at != null && a === null || completed_at != null && b === null
    || a !== null && b !== null && a > b) return null;
  return [a, b];
}

// Digest the list for copy confirmation and individual results for detecting a
// possible repeat. Parallel candidates never scan each other's text.
function stepKey(job, samples) {
  if (!Array.isArray(job.steps)) return null;
  const key = createHash("sha256");
  for (const step of job.steps) {
    if (!completedStep(step)) return null;
    const times = stepTimes(step);
    if (!times) return null;
    const [a, b] = times;
    key.update(JSON.stringify([step.name.length, step.number, step.conclusion, a, b])).update(step.name, "utf16le");
    if (step.conclusion !== "skipped") samples.push({
      key: createHash("sha256").update(step.conclusion + "/").update(step.name, "utf16le").digest("hex"),
      a, b,
    });
  }
  return key.digest("hex");
}

function observeSteps(record, job, result) {
  // An unsupported result cannot rule out a carry, even when the step list is omitted.
  if (result === null && (job.status === "completed" || job.conclusion != null)) record.ambiguous = true;
  record.bounds = combineBounds(record.bounds, jobBounds(job, result));
  if (job.steps === undefined) return;
  const samples = [], key = stepKey(job, samples);
  record.steps = record.steps === undefined || record.steps === key ? key : null;
  if (record.steps === null) record.ambiguous = true;
  else record.samples ??= samples;
}

function readJobs(rows, id, run, jobs) {
  let duplicate = false;
  for (const job of rows) {
    if (job?.run_id !== id || !positive(job.id) || !positive(job.run_attempt)) {
      run.malformedRows++;
      continue;
    }
    if (aCommit(job.head_sha)) {
      run.heads.add(job.head_sha);
      if (run.metadata?.headSha && job.head_sha !== run.metadata.headSha) {
        run.malformedRows++;
        continue;
      }
    }
    const result = jobConclusion(job), facts = factsOf(job, result);
    if (!jobs.has(job.id)) jobs.set(job.id, { facts, conflicting: false });
    const record = jobs.get(job.id);
    if (facts.some((v, i) => v !== record.facts[i])) record.conflicting = true;
    else observeSteps(record, job, result);
    if (!run.attempts.has(job.run_attempt)) run.attempts.set(job.run_attempt, new Map());
    run.attempts.get(job.run_attempt).set(job.id, record);
    duplicate ||= run.jobs.has(job.id);
    run.jobs.set(job.id, record);
  }
  return duplicate;
}

function timedSuccess({ conflicting, facts: [, , conclusion, start, end] }) {
  return !conflicting && conclusion === "success" && start !== null && end !== null && end >= start;
}

// A new job ID can carry an old success (#3474). Require an earlier execution on this head
// and completion before the new ID was created. A matching interval alone proves nothing.
function markRetries(run) {
  const earlier = new Map(), attempts = ordered(run.attempts);
  markSamples(attempts);
  for (const [attempt, records] of attempts) {
    const candidates = new Map();
    for (const record of records.values()) {
      if (!timedSuccess(record)) continue;
      record.timedSuccess = true;
      const [, , , start, end, created, head] = record.facts;
      const key = `${start}/${end}`, prior = earlier.get(key);
      if (prior?.attempt < attempt || created !== null && created > start || record.steps && record.ambiguous) {
        record.ambiguous = true;
        if (canMatch(prior, record, run)) {
          if (!candidates.has(prior)) candidates.set(prior, []);
          candidates.get(prior).push(record);
        }
      } else {
        if (!prior) earlier.set(key, { attempt, count: 0, steps: new Map() });
        if (head && record.steps !== null) remember(earlier.get(key), record.steps);
      }
    }
    for (const [prior, copies] of candidates) matchCopies(prior, copies);
  }
}

function remember(prior, key) {
  prior.count++;
  prior.steps.set(key, (prior.steps.get(key) ?? 0) + 1);
}

function canMatch(prior, { facts: [, attempt, , , end, created, head], steps }, run) {
  return created !== null && created > end && head && run.heads.size === 1 && prior?.attempt < attempt && steps !== null;
}

// An original can be carried once per attempt. Match supplied evidence first, then allow
// omitted lists to fill the remaining places. No page order can pick a winner.
function matchCopies(prior, copies) {
  if (copies.length > prior.count) return;
  let missing = 0;
  const claims = new Map();
  for (const { steps } of copies) {
    if (steps === undefined) continue;
    const count = (claims.get(steps) ?? 0) + 1;
    claims.set(steps, count);
    if (count > (prior.steps.get(steps) ?? 0)) missing++;
  }
  const omitted = prior.steps.get(undefined) ?? 0;
  if (missing > omitted) return;
  for (const record of copies) {
    record.ambiguous = false;
    record.copied = true;
    record.unverifiedSteps = (claims.get(record.steps) ?? 0) > (prior.steps.get(record.steps) ?? 0);
  }
  // An omitted list can stand for only one set of results, even on later attempts.
  if (missing) {
    prior.steps.set(undefined, omitted - missing);
    for (const [key, count] of claims) prior.steps.set(key, Math.max(count, prior.steps.get(key) ?? 0));
  }
}

// Completed observations use exact endpoint pairs. Keep the latest enclosing end,
// because a new job starting on that boundary can independently run a zero-time step.
function completeSamples() {
  const finished = new Map();
  const key = ({ a, b }) => `${a}/${b}`;
  return {
    add: s => finished.set(key(s), Math.max(finished.get(key(s)) ?? -Infinity, s.end)),
    matches: s => finished.get(key(s)) > s.start,
  };
}

// Each earlier sample with a known end is indexed by that end. With neither
// endpoint known index the job start, otherwise the known start. A range maximum
// answers the remaining inequality without comparing all pairs of parallel jobs.
function rangeIndex(rows, point, value) {
  rows.sort((l, r) => point(l) - point(r) || l.end - r.end);
  const positions = new Map(rows.map((r, i) => [r, i + rows.length]));
  const tree = new Float64Array(2 * rows.length).fill(-Infinity);
  function add(row) {
    for (let i = positions.get(row); i; i >>= 1) tree[i] = Math.max(tree[i], value(row));
  }
  function before(test) {
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (test(rows[mid])) lo = mid + 1;
      else hi = mid;
    }
    return lo + rows.length;
  }
  function best(min, max, start = -Infinity) {
    // Tied ends sort by job end. Exclude a job finishing exactly as this one starts.
    let l = before(r => point(r) < min || point(r) === start && r.end === start);
    let r = before(row => point(row) <= max), result = -Infinity;
    for (; l < r; l >>= 1, r >>= 1) {
      if (l & 1) result = Math.max(result, tree[l++]);
      if (r & 1) result = Math.max(result, tree[--r]);
    }
    return result === -Infinity ? undefined : result;
  }
  return { add, best };
}

// Both observations must allow the same ordered pair of endpoints. Shared
// endpoints must agree. Missing ones can range only inside their own job.
function partialSamples(group) {
  const complete = group.filter(s => s.a !== null && s.b !== null);
  /** @type {Map<number, ReturnType<typeof rangeIndex>>} */
  const byStart = new Map();
  for (const [a, rows] of Map.groupBy(complete, s => s.a)) byStart.set(a, rangeIndex(rows, s => s.b, s => s.end));
  const both = rangeIndex(complete, s => s.b, s => s.a);
  const ends = rangeIndex(group.filter(s => s.a === null && s.b !== null), s => s.b, s => -s.start);
  const starts = rangeIndex(group.filter(s => s.a !== null && s.b === null), s => s.a, s => s.end);
  const neither = rangeIndex(group.filter(s => s.a === null && s.b === null), s => s.start, s => s.end);
  function add(s) {
    if (s.b === null) return (s.a === null ? neither : starts).add(s);
    if (s.a === null) return ends.add(s);
    both.add(s);
    byStart.get(s.a).add(s);
  }
  function matches({ a, b, start, end }) {
    const firstStart = a ?? start, lastStart = a ?? b ?? end;
    const firstEnd = b ?? a ?? start, lastEnd = b ?? end;
    // For a fixed end, the earlier start must fit. For an omitted end,
    // its job must reach the earliest possible end and finish after our start.
    const finish = Math.max(firstEnd, start + 1); // integer milliseconds
    return (a === null ? both.best(firstEnd, lastEnd, start) >= start : byStart.get(a)?.best(firstEnd, lastEnd) > start)
      || ends.best(firstEnd, lastEnd, start) >= -lastStart
      || starts.best(firstStart, lastStart) >= finish || neither.best(-Infinity, lastStart) >= finish;
  }
  return { add, matches };
}

// Index only preceding attempts. Parallel workers on one attempt cannot
// provide evidence against each other, even if their observations coincide.
function compareSamples(group, query) {
  if (group.length < 2 || group[0].attempt === group.at(-1).attempt) return;
  const prior = group.every(s => s.a !== null && s.b !== null) ? completeSamples() : partialSamples(group);
  let i = 0;
  for (const sample of group) {
    while (group[i].attempt !== sample.attempt) prior.add(group[i++]);
    if (query(sample) && prior.matches(sample)) sample.record.ambiguous = true;
  }
}

// Validate once per ID after every delivery, including those omitting steps.
function collectSamples(record, attempt, groups) {
  const { samples, bounds } = record;
  delete record.samples;
  delete record.bounds;
  if (record.conflicting || !record.steps || !samples.length) return;
  const outside = t => t !== null && (t < bounds.start || t > bounds.end);
  if (!bounds || bounds.start > bounds.end || samples.some(s => outside(s.a) || outside(s.b))) {
    record.ambiguous = true;
    record.steps = null;
    return;
  }
  if (bounds.disputed) record.ambiguous = true;
  if (!groups) return;
  for (const sample of samples) {
    if (!groups.has(sample.key)) groups.set(sample.key, []);
    groups.get(sample.key).push({ ...sample, ...bounds, record, attempt });
  }
}

// Copies may supply previously omitted steps. Only a successful job can be
// carried. A step-only row has no such evidence, so compare it in both directions.
function markSamples(attempts) {
  const groups = new Map();
  for (const [attempt, records] of attempts) {
    for (const record of records.values()) collectSamples(record, attempt, attempts.length > 1 ? groups : null);
  }
  const unplaced = s => s.unplaced;
  for (const group of groups.values()) {
    compareSamples(group.filter(s => s.success), () => true);
    if (group.some(unplaced)) {
      compareSamples(group, unplaced);
      compareSamples(group.reverse(), unplaced);
    }
  }
}

export function retryIntervals(rows) {
  return readPages([{ page: { jobs: rows } }], []).jobs;
}

function readPages(pages, selection) {
  const runs = new Map([...selection].map(([id, metadata]) => [id, newRun(metadata)])), jobs = new Map();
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
  for (const run of runs.values()) markRetries(run);
  return { runs, jobs, unreadablePages };
}

function totalsOf(jobs) {
  const conclusions = new Map();
  let timedJobs = 0, skippedJobs = 0, untimedJobs = 0, conflictingJobs = 0;
  let first = Infinity, last = -Infinity, duration = 0n, copied = 0n, copiedJobs = 0, ambiguousJobs = 0;
  for (const { facts: [, , conclusion, start, end], conflicting, copied: carried, ambiguous } of jobs.values()) {
    if (conflicting) {
      conflictingJobs++;
      continue;
    }
    if (conclusion) conclusions.set(conclusion, (conclusions.get(conclusion) ?? 0) + 1);
    if (ambiguous) ambiguousJobs++;
    if (carried) {
      copiedJobs++;
      copied += BigInt(end - start);
    } else if (conclusion === "skipped") skippedJobs++;
    else if (start === null || end === null || end < start) untimedJobs++;
    else {
      timedJobs++;
      duration += BigInt(end - start);
      first = Math.min(first, start);
      last = Math.max(last, end);
    }
  }
  return { first, last, duration, copied, conclusions,
    counts: { timedJobs, skippedJobs, untimedJobs, conflictingJobs, copiedJobs, ambiguousJobs } };
}

function summary(jobs, pagesComplete) {
  const { counts, first, last, duration, copied, conclusions } = totalsOf(jobs);
  const { timedJobs, skippedJobs, untimedJobs, conflictingJobs, copiedJobs, ambiguousJobs } = counts;
  const complete = pagesComplete && untimedJobs === 0 && conflictingJobs === 0 && ambiguousJobs === 0;
  const measured = timedJobs || copiedJobs || complete && skippedJobs;
  return {
    snapshotCoverage: complete ? "complete" : "partial",
    observedRowSeconds: measured ? Number(duration + copied) / 1000 : null,
    observedJobSeconds: measured && !ambiguousJobs ? Number(duration) / 1000 : null,
    observedWallSpanSeconds: timedJobs ? (last - first) / 1000 : null,
    ...counts,
    conclusions: Object.fromEntries([...conclusions.keys()].sort().map(key => [key, conclusions.get(key)])),
  };
}

export function observations(repo, pullRequest, pages) {
  const entries = (Array.isArray(pages) ? pages : [pages]).map(page => ({ page }));
  return reportOf(repo, pullRequest, entries, []);
}

function completeRun(run, expectedJobs, attempts) {
  if (expectedJobs !== run.jobs.size || run.malformedRows || run.heads.size > 1 || run.unreadablePages
    || run.inconsistentPages || attempts.length !== attempts.at(-1)?.[0]) return false;
  const { metadata } = run;
  return !metadata || metadata.headSha && metadata.status === "completed" && metadata.conclusion
    && metadata.latestAttempt === attempts.length;
}

function reportOf(repo, pullRequest, entries, selection, discovery = null) {
  const { runs, jobs, unreadablePages } = readPages(entries, selection);
  const rows = ordered(runs).map(([runId, run]) => {
    const expectedJobs = run.totals.size === 1 ? [...run.totals][0] : null;
    const { metadata } = run;
    const { status, conclusion, latestAttempt } = metadata ?? {};
    const headSha = metadata ? metadata.headSha : run.heads.size === 1 ? [...run.heads][0] : null;
    const conflictingHeads = run.heads.size > 1;
    const attempts = ordered(run.attempts);
    const complete = completeRun(run, expectedJobs, attempts);
    return {
      runId, headSha, conflictingHeads, expectedJobs, malformedRows: run.malformedRows,
      ...metadata && { status, conclusion, latestAttempt },
      ...run.unreadablePages ? { unreadablePages: run.unreadablePages } : {},
      ...run.inconsistentPages ? { inconsistentPages: run.inconsistentPages } : {},
      ...summary(run.jobs, complete),
      attempts: attempts.map(([attempt, records]) => ({ attempt, ...summary(records, complete) })),
    };
  });
  const known = rows.length > 0 && unreadablePages === 0 && rows.every(run => run.snapshotCoverage === "complete")
    && (!discovery || !Object.values(discovery).some(Boolean));
  return {
    source: "github-actions-rest-jobs", repo, pullRequest, unreadablePages,
    ...summary(jobs, known), coverage: "partial", ...discovery && { discovery }, runs: rows,
  };
}

function askPage(route, timeout) {
  return ghCall([route], { maxBuffer: PAGE_BYTES, timeout, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "ignore"] });
}

function* restPages(route, key, read) {
  for (let n = 1; n <= MAX_PAGES; n++) {
    const page = read(`${route}&per_page=${PAGE_SIZE}&page=${n}`), rows = page?.[key], total = page?.total_count;
    if (!Array.isArray(rows) || rows.length > PAGE_SIZE) {
      yield { page: null };
      return;
    }
    const hasTotal = Number.isSafeInteger(total) && total >= 0;
    const inconsistent = hasTotal
      && rows.length !== Math.min(PAGE_SIZE, Math.max(0, total - (n - 1) * PAGE_SIZE));
    const last = rows.length < PAGE_SIZE || hasTotal && n * PAGE_SIZE >= total;
    yield { page, inconsistent, hasTotal, capped: n === MAX_PAGES && !last };
    if (last) return;
  }
}

function* selectedPages(repo, selection, read) {
  for (const selected of selection.keys()) {
    const route = `repos/${repo}/actions/runs/${selected}/jobs?filter=all`;
    for (const { page, inconsistent } of restPages(route, "jobs", read)) yield { selected, page, inconsistent };
  }
}

function boundedRead(ask, now) {
  const end = now() + READ_MS;
  return route => {
    const left = Math.floor(end - now());
    if (left < 1) return null;
    try {
      const text = ask(route, left);
      return Buffer.byteLength(text) <= PAGE_BYTES ? parseBounded(text) : null;
    } catch { return null; }
  };
}

const branch = ref => typeof ref === "string" && ref.length <= BRANCH_BYTES && ref.isWellFormed()
  && Buffer.byteLength(ref) <= BRANCH_BYTES && aBranch(ref);
const repoName = (value, repo) => aRepository(value) && value.toLowerCase() === repo.toLowerCase();

function pullIdentity(pull, repo, pr) {
  const base = pull?.base?.repo, head = pull?.head?.repo, ref = pull?.head?.ref;
  if (pull?.number !== pr || !positive(base?.id) || !repoName(base.full_name, repo)
    || !positive(head?.id) || !branch(ref)) return null;
  return { base: base.id, head: head.id, ref };
}

const statuses = new Set(["requested", "queued", "pending", "waiting", "in_progress", "completed"]);
const conclusions = new Set(["action_required", "cancelled", "failure", "neutral", "skipped", "stale", "startup_failure", "success", "timed_out"]);
const linkedPull = (linked, pull, pr) => linked?.number === pr && linked.base?.repo?.id === pull.base
  && linked.head?.repo?.id === pull.head && linked.head.ref === pull.ref;

function runMetadata(run, pull, repo, pr) {
  const associations = run.pull_requests;
  if (!Array.isArray(associations) || associations.length > 1) return null;
  if (run.event !== "pull_request" || run.head_branch !== pull.ref || run.repository?.id !== pull.base
    || !repoName(run.repository.full_name, repo) || run.head_repository?.id !== pull.head) return null;
  const associated = associations.length === 1;
  if (associated && !linkedPull(associations[0], pull, pr)) return null;
  // The nested PR association may show the PR's current head rather than the revision this run used.
  const status = statuses.has(run.status) ? run.status : null;
  return {
    associated,
    headSha: aCommit(run.head_sha) ? run.head_sha : null,
    status, conclusion: status === "completed" && conclusions.has(run.conclusion) ? run.conclusion : null,
    latestAttempt: positive(run.run_attempt) ? run.run_attempt : null,
  };
}

function discoverRuns(repo, pr, read) {
  const discovery = { pullRequestUnreadable: false, unreadablePages: 0, inconsistentPages: 0,
    excludedRuns: 0, malformedRows: 0, omittedRuns: 0, pageLimitReached: false };
  const pull = pullIdentity(read(`repos/${repo}/pulls/${pr}`), repo, pr), candidates = new Map();
  if (!pull) {
    discovery.pullRequestUnreadable = true;
    return { selection: candidates, discovery };
  }
  const route = `repos/${repo}/actions/runs?event=pull_request&branch=${encodeURIComponent(pull.ref)}`;
  let expected;
  for (const { page, inconsistent, hasTotal, capped } of restPages(route, "workflow_runs", read)) {
    if (!page) { discovery.unreadablePages++; break; }
    expected ??= page.total_count;
    let changed = inconsistent || !hasTotal || page.total_count !== expected;
    for (const run of page.workflow_runs) {
      if (!positive(run?.id)) { discovery.malformedRows++; continue; }
      const metadata = runMetadata(run, pull, repo, pr);
      if (!candidates.has(run.id)) candidates.set(run.id, metadata);
      else {
        changed = true;
        const previous = candidates.get(run.id);
        if (previous && (!metadata || Object.keys(previous).some(key => previous[key] !== metadata[key]))) {
          candidates.set(run.id, null);
        }
      }
    }
    if (changed) discovery.inconsistentPages++;
    discovery.pageLimitReached ||= capped;
  }
  const ranked = ordered(candidates).reverse();
  const verified = ranked.filter(([, metadata]) => metadata?.associated);
  const unassigned = ranked.filter(([, metadata]) => metadata?.associated === false)
    .map(([runId, { headSha }]) => ({ runId, headSha }));
  discovery.excludedRuns = candidates.size - verified.length - unassigned.length;
  discovery.omittedRuns = Math.max(0, verified.length - PAGE_SIZE);
  const selection = new Map(verified.slice(0, PAGE_SIZE));
  return { selection, discovery: { ...discovery, ...unassigned.length && { unassignedRuns: unassigned } } };
}

function workflowSelection(repo, pr, mode, ids, read) {
  if (mode === "--pr" && !ids.length) return discoverRuns(repo, pr, read);
  if (mode === "--runs" && ids.length && ids.length <= MAX_RUNS && ids.every(numberArg)) {
    return { selection: new Map(ids.map(id => [Number(id), null])) };
  }
  return null;
}

export function main(args, { ask = askPage, now = () => performance.now(), input = inputText,
  say = console.log, warn = console.error } = {}) {
  if (args.length === 1 && args[0] === "--help") {
    say(`${COMMAND} < jobs.json\n${COMMAND} --runs <run-id> [<run-id> ...]\n${COMMAND} --pr`);
    return 0;
  }
  const [repo, pr, mode, ...ids] = args;
  const validPr = mode === undefined ? /^\d+$/u.test(pr ?? "") && positive(Number(pr)) : numberArg(pr);
  if (!aRepository(repo) || mode !== undefined && repo.length > 140 || !validPr) {
    warn(own`FAIL the repository or pull request number is invalid. Mend: give owner/name and a positive PR number to node core/scripts/ci-observations.mjs`);
    return 1;
  }
  if (mode !== undefined) {
    const read = boundedRead(ask, now), chosen = workflowSelection(repo, Number(pr), mode, ids, read);
    if (!chosen) {
      warn(own`FAIL the workflow run selection is invalid. Mend: give --pr alone, --runs followed by 1 to ${MAX_RUNS} positive workflow run IDs, or no option to read an export`);
      return 1;
    }
    const { selection, discovery } = chosen;
    say(JSON.stringify(reportOf(repo, Number(pr), selectedPages(repo, selection, read), selection, discovery), null, 2));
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
