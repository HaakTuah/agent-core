// #534, #1528. The Linux upgrade matrix in tests.yml already exercises fresh installs, real syncs
// between disposable repositories and regression checks. Require each step. A green job can skip it.
// Last line: yes
// Done: accept only complete successful fixtures on one current push attempt for this commit.
import { CORE, CORE_ID } from "./core-address.mjs";
import { TESTS } from "./full-tests.mjs";
import { aCommit, parseBounded } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { timeOf } from "./moment.mjs";
import { own } from "./own-mend.mjs";

export const PARTS = ["older-npm", "older-dotnet", "older-pre", "newer-npm", "newer-dotnet"];
export const STEP = "Run the core install and upgrade fixtures";
const complete = (list, rows) => Array.isArray(rows) && rows.length <= 100 && list.total_count === rows.length;
const positive = n => Number.isSafeInteger(n) && n > 0;
const passed = row => row?.status === "completed" && row.conclusion === "success";
const address = `repos/${CORE}/actions`;
const fromCore = repo => repo?.id === CORE_ID && repo.full_name === CORE;

function readPush(sha, gh) {
  if (!aCommit(sha)) return null;
  const list = parseBounded(gh(`${address}/workflows/tests.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=100`));
  const runs = list?.workflow_runs;
  if (!complete(list, runs) || runs.length !== 1) return null;
  const [r] = runs;
  return passed(r) && r.path === TESTS && r.event === "push" && r.head_branch === "main" && r.head_sha === sha
    && fromCore(r.repository) && fromCore(r.head_repository) && positive(r.id) && positive(r.run_attempt)
    ? { run: r.id, attempt: r.run_attempt, started: r.run_attempt === 1 ? null : timeOf(r.run_started_at) } : null;
}

// A newer attempt supersedes the record even when it cannot qualify for a new one.
const reference = push => push && { run: push.run, attempt: push.attempt };
export function fixturePush(sha, gh) {
  return reference(readPush(sha, gh));
}

function inAttempt(source, job, step) {
  // A selective rerun can label earlier successes with the new attempt number.
  if (source.attempt === 1) return true;
  const times = [source.started, timeOf(job.started_at), timeOf(step.started_at),
    timeOf(step.completed_at), timeOf(job.completed_at)];
  return times.every((at, i) => at !== null && (i === 0 || times[i - 1] <= at));
}

function upgraded(job, sha, source) {
  if (!passed(job) || !positive(job.id) || job.head_sha !== sha || job.run_id !== source.run
    || job.run_attempt !== source.attempt || !Array.isArray(job.steps)) return false;
  const steps = job.steps.filter(s => s?.name === STEP);
  return steps.length === 1 && passed(steps[0]) && inAttempt(source, job, steps[0]);
}

function matrix(sha, source, gh) {
  const list = parseBounded(gh(`${address}/runs/${source.run}/attempts/${source.attempt}/jobs?per_page=100`));
  const jobs = list?.jobs;
  if (!complete(list, jobs) || new Set(jobs.map(j => j.id)).size !== jobs.length) return false;
  const upgrades = jobs.filter(j => typeof j.name === "string" && j.name.startsWith("upgrade ("));
  return upgrades.length === PARTS.length && PARTS.every(part => {
    const job = upgrades.find(j => j.name === `upgrade (ubuntu-latest, ${part})`);
    return upgraded(job, sha, source);
  });
}

// Read the run again after the jobs. A rerun, even a successful partial rerun, invalidates the earlier evidence.
export function fixtures(sha, gh = ghApi) {
  try {
    const source = readPush(sha, gh);
    if (!source || (source.attempt > 1 && source.started === null) || !matrix(sha, source, gh)) return null;
    const latest = readPush(sha, gh);
    return latest?.run === source.run && latest.attempt === source.attempt && latest.started === source.started
      ? reference(source) : null;
  } catch { return null; }
}

export const AGAIN = own`the core's fixture evidence is incomplete, failed, unreadable or superseded. Mend: check the tests.yml push on main at the commit tried. On a retry, compare the start and finish times of all five upgrade jobs and their steps with the retry start. Hold the record and cut until all five ran and passed in one attempt. Repeat the trial and record any new attempt. Keep all release holds`;
export function verifyFixtures(sha, record, gh = ghApi) {
  const current = fixtures(sha, gh);
  return current && record?.commit === sha && record.fixtures === PARTS.length
    && record.run === current.run && record.attempt === current.attempt ? null : AGAIN;
}
