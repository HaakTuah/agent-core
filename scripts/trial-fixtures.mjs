// #534, #1528. The Linux upgrade matrix in tests.yml already exercises fresh installs, real syncs
// between disposable repositories and regression checks. Require each step. A green job can skip it.
// Last line: yes
// Done: accept only complete successful fixtures on one current push attempt for this commit.
import { CORE, CORE_ID } from "./core-address.mjs";
import { TESTS } from "./full-tests.mjs";
import { aCommit, parseBounded } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { own } from "./own-mend.mjs";

export const PARTS = ["older-npm", "older-dotnet", "older-pre", "newer-npm", "newer-dotnet"];
export const STEP = "Run the core install and upgrade fixtures";
const complete = (list, rows) => Array.isArray(rows) && rows.length <= 100 && list.total_count === rows.length;
const positive = n => Number.isSafeInteger(n) && n > 0;
const passed = row => row?.status === "completed" && row.conclusion === "success";
const address = `repos/${CORE}/actions`;
const fromCore = repo => repo?.id === CORE_ID && repo.full_name === CORE;

export function fixturePush(sha, gh) {
  if (!aCommit(sha)) return null;
  const list = parseBounded(gh(`${address}/workflows/tests.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=100`));
  const runs = list?.workflow_runs;
  if (!complete(list, runs) || runs.length !== 1) return null;
  const [r] = runs;
  return passed(r) && r.path === TESTS && r.event === "push" && r.head_branch === "main" && r.head_sha === sha
    && fromCore(r.repository) && fromCore(r.head_repository) && positive(r.id) && positive(r.run_attempt)
    ? { run: r.id, attempt: r.run_attempt } : null;
}

function upgraded(job, sha, source) {
  if (!passed(job) || !positive(job.id) || job.head_sha !== sha || job.run_id !== source.run
    || job.run_attempt !== source.attempt || !Array.isArray(job.steps)) return false;
  const steps = job.steps.filter(s => s?.name === STEP);
  return steps.length === 1 && passed(steps[0]);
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
    const source = fixturePush(sha, gh);
    if (!source || !matrix(sha, source, gh)) return null;
    const latest = fixturePush(sha, gh);
    return latest?.run === source.run && latest.attempt === source.attempt ? source : null;
  } catch { return null; }
}

export const AGAIN = own`the core's fixture evidence is incomplete, failed, unreadable or superseded. Mend: check the tests.yml push on main at the commit tried. Require one successful attempt with every upgrade part. Repeat the trial and record the current attempt if it changed`;
export function verifyFixtures(sha, record, gh = ghApi) {
  const current = fixtures(sha, gh);
  return current && record?.commit === sha && record.fixtures === PARTS.length
    && record.run === current.run && record.attempt === current.attempt ? null : AGAIN;
}
