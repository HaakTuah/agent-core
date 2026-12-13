// Checks beyond the push for a project following main (#2613). The two workflows that test Windows are
// tests.yml and release.yml (tasks/hosts.md, #2600). The scheduled look itself calls greenMain for its daily try.
// Last line: yes
// Done: stop a project following main from taking a commit without a passing push or with a scheduled or Windows check still held on it.
import { execFileSync } from "node:child_process";
import { CORE } from "./core-address.mjs";
import { aCommit, parseBounded } from "./guards.mjs";
import { TESTS, fullRun, inFull, lastOf } from "./full-tests.mjs";
import { TRIAL } from "./trial-path.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

export const OWN = ".github/workflows/release.yml";
export const LOOK = ".github/workflows/own-look.yml";
export const CUT_JOB = "release";
// release.yml names each Windows upgrade job by the commit it tests. The trial's due check reads both too.
export const TRIED_LEG = /^upgrade \(windows-latest, [\w-]{1,40}, the release\)$/u;
export const MAIN_LEG = /^upgrade \(windows-latest, [\w-]{1,40}, main\)$/u;
export const passed = r => r?.status === "completed" && ["success", "skipped", "neutral"].includes(r.conclusion);

// A page of 100 runs can exceed the 1 MB read limit just in repository and commit details. Have gh keep only
// the fields the checks and full-tests.mjs use, leaving other answers (including jobs) alone.
export const RUN_FIELDS = 'if (.workflow_runs | type) == "array" then {total_count, workflow_runs: [.workflow_runs[] | {id,path,event,status,conclusion,display_title,run_started_at}]} else . end';

// A quiet main accumulates hourly runs. GitHub returns at most 1,000 results for a filtered run search. A list
// that moves between pages can repeat a run and omit another even if its total has not changed.
export function runsAt(query, read) {
  const route = `${query}&per_page=100`, first = read(route), count = first?.total_count;
  if (!Number.isSafeInteger(count) || count > 1000) return null;
  if (count <= 100) return first; // releasesAt checks the count even on a single page
  const runs = [];
  for (let page = 1; runs.length < count; page++) {
    const part = page === 1 ? first : read(`${route}&page=${page}`), rows = part?.workflow_runs;
    if (part?.total_count !== count || !Array.isArray(rows) || rows.length !== Math.min(100, count - runs.length)) return null;
    runs.push(...rows);
  }
  const ids = runs.map(r => r?.id);
  if (ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== count) return null;
  return { total_count: count, workflow_runs: runs };
}

// A refused cut alone is no check (#2355). A failed upgrade holds the run head and, for "the release",
// the commit its record names (release.yml, job upgrade). An incomplete answer can hide either failure.
function releaseCheck(run, read) {
  if (run.status !== "completed" || !Number.isSafeInteger(run.id) || run.id < 1) return "unknown";
  const list = read(`/${run.id}/jobs?per_page=100`), jobs = list?.jobs;
  if (!Array.isArray(jobs)) return "unknown";
  const failed = jobs.filter(j => !passed(j));
  if (failed.some(j => TRIED_LEG.test(j?.name))) return "trial";
  if (!failed.length || jobs.length !== list.total_count) return "unknown";
  if (run.conclusion === "failure" && failed.length === 1 && failed[0]?.name === CUT_JOB
      && failed[0].status === "completed" && failed[0].conclusion === "failure") return "cut";
  return failed.every(j => j?.name === CUT_JOB || MAIN_LEG.test(j?.name)) ? "main" : "unknown";
}

// Read the same record as release.yml, at the run's SHA even in a work tree. Where no record stood there
// the workflow could only test main. A job explicitly testing another commit must have a readable target.
function trialTarget(sha, git, required) {
  const entry = git(["ls-tree", "-z", sha, "--", TRIAL]);
  if (!entry && !required) return null;
  if (!/^100(?:644|755) blob /u.test(entry)) throw new Error("no trial record");
  const target = parseBounded(git(["cat-file", "blob", `${sha}:${TRIAL}`]))?.commit;
  if (!aCommit(target) || target === sha) throw new Error("unknown trial target");
  return target;
}

// Even a commit already held can have tested an older one. Take every release run into account before
// looking at the push and hourly verdicts. The two lists can overlap or change between reads.
function releasesAt(lists, read, sha, git, blocked) {
  const seen = new Map(), results = new Set();
  for (const list of lists) {
    const runs = list?.workflow_runs;
    if (!Array.isArray(runs)) { results.add("unknown"); continue; }
    if (runs.length !== list.total_count || runs.some(r => typeof r?.path !== "string")) results.add("unknown");
    for (const run of runs) {
      if (run?.path !== OWN || passed(run)) continue;
      const prior = seen.get(run.id);
      if (prior && prior.status === run.status && prior.conclusion === run.conclusion) continue;
      results.add(releaseCheck(run, read));
      seen.set(run.id, run);
    }
  }
  if (results.has("trial") || results.has("unknown")) {
    const target = trialTarget(sha, git, results.has("trial"));
    if (target) blocked.add(target);
  }
  return !results.size || (results.size === 1 && results.has("cut"));
}

// Unlike a release, following main need not wait for the first full run. Once present, read those runs as the
// release does (none unfinished, newest passed). A run of selected parts cannot clear a full run's failure.
function platformChecks(list) {
  const runs = list?.workflow_runs;
  if (!runs.length) return false;
  const full = inFull(list);
  if (full.length && fullRun(list)) return false;
  return !runs.some(r => r.path === TESTS && !full.includes(r) && !passed(r));
}

// Each other schedule on this commit, including versions and the daily look, must finish and its newest
// run pass. Only the daily try can name its own running look. An older completed failure still counts.
function schedulesPass(runs, dailyRun) {
  const mine = runs.filter(r => Number.isSafeInteger(r.id) && r.id > 0 && String(r.id) === dailyRun);
  const current = mine.length === 1 ? mine[0] : null;
  const self = current?.path === LOOK && current.status === "in_progress" && current.conclusion === null ? current : null;
  const scheduled = runs.filter(r => r.event === "schedule" && r.path !== TESTS && r.path !== OWN && r !== self);
  if (scheduled.some(r => r.status !== "completed")) return false;
  for (const group of Map.groupBy(scheduled, r => r.path).values()) {
    if (lastOf(group).conclusion !== "success") return false;
  }
  return true;
}

const askHost = (route, timeout) => execFileSync("gh", ["api", route, "--jq", RUN_FIELDS],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout, killSignal: "SIGKILL" });

// One 30 s allowance per commit (SECURITY.md), across all pages, jobs and the local trial record.
export function checksAt(sha, { ask = askHost, now, readGit, held, blocked, dailyRun }) {
  const end = now() + 30000;
  const left = () => {
    const ms = Math.floor(end - now());
    if (ms < 1) throw new Error("the time for this commit's checks ran out");
    return ms;
  };
  const read = query => parseBounded(ask(`repos/${CORE}/actions/runs${query}`, left()));
  const git = args => readGit(args, left());
  const at = `?head_sha=${sha}&branch=main`;
  const push = runsAt(`${at}&event=push`, read), all = runsAt(at, read);
  const clear = releasesAt([all, push], read, sha, git, blocked) && !blocked.has(sha) && !held(push).length
    && platformChecks(all) && schedulesPass(all.workflow_runs, dailyRun);
  left();
  return clear;
}
