// Checks beyond the push for a project following main (#2613). The two workflows that test Windows are
// tests.yml and release.yml (tasks/hosts.md, #2600). The scheduled look itself calls greenMain for its daily try.
import { TESTS, fullRun, inFull } from "./full-tests.mjs";

export const OWN = ".github/workflows/release.yml";
export const CUT_JOB = "release";
export const passed = r => r?.status === "completed" && ["success", "skipped", "neutral"].includes(r.conclusion);

// A refused cut is no check of the commit (#2355). Set it aside only where every other job passed, the Windows
// upgrade included. Unlike the merge line, a project taking the commit cannot set aside a platform failure.
function cutAlone(run, read) {
  if (run.status !== "completed" || run.conclusion !== "failure" || !Number.isSafeInteger(run.id) || run.id < 1) return false;
  const list = read(`/${run.id}/jobs?per_page=100`), jobs = list?.jobs;
  if (!Array.isArray(jobs) || jobs.length !== list.total_count) return false;
  const failed = jobs.filter(j => !passed(j));
  return failed.length === 1 && failed[0]?.name === CUT_JOB && failed[0].status === "completed" && failed[0].conclusion === "failure";
}

// Unlike a release, following main need not wait for the first full run. Once present, read those runs as the
// release does (none unfinished, newest passed). A run of selected parts cannot clear a full run's failure.
export function platformChecks(list, read) {
  const runs = list?.workflow_runs;
  if (!Array.isArray(runs) || !runs.length || runs.length !== list.total_count || runs.some(r => typeof r?.path !== "string")) return false;
  const full = inFull(list);
  if (full.length && fullRun(list)) return false;
  if (runs.some(r => r.path === TESTS && !full.includes(r) && !passed(r))) return false;
  return runs.filter(r => r.path === OWN).every(r => passed(r) || cutAlone(r, read));
}
