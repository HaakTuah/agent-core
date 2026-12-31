// Last line: yes
// Done: require a fresh reading on confirmed supersession. Keep the workflow warning and scheduled issue on unreadable evidence.
// Whether a release's trial is due in the core (AGENTS.md, "One batch, then one release"; #1413, point 4): once LINES
// lines of QUEUE.md have merged since the newest release, or DAYS days have passed since it with at least one merged.
// A line merged is an issue a line of QUEUE.md named, at the newest release's commit or in any version of the file
// since, that closed as completed after that commit, its close made by an account that can write the repository or by
// a merged pull request's commit, as the issue itself, its events and the closer's right on GitHub say (closesRead): a
// close it cannot read so is not counted, and the count says so with its mend; the count runs from the commit the release stands on, not the day
// of its cut, since a release is cut from the commit its trial tried (#1413, point 3) and what merged after it is the
// next batch's. A trial whose record on main names a commit past the newest release and holds no cut has run, and no
// second one is due until that release is cut, save where GitHub lets the cut tag none on it, its workflows not main's
// newest's, and something that ships changed since: then a renewed trial on main's newest commit is due whatever the
// count (release-way.mjs, #2413), and so is one where the commit tried has a fault of its own that main's newest is
// clear of, so its cut can never stand (faultOf; #2376, point 2); one whose record holds the cut is to be run again.
// A superseded fixture record needs a fresh reading on that same commit (#534).
// From the commit a trial tries to its cut, a trial runs, and a pull request that changes a workflow waits (trialRuns,
// which the merge line prints: merge-line.mjs; #2445). The scheduled look keeps the issue TITLE while one is due (look.mjs, `dueIssue`), a task
// the orchestrator gives a lane like any other. In the core alone: a project cuts no release. QUEUE.md's text and
// GitHub's answers are untrusted (SECURITY.md, rule 5): each is checked against its form, a version of the file past
// LARGEST bytes is refused unread, and only the repository's name, a date, an issue's number, a commit's whole SHA and a
// login each in its form reach gh's route. Git and Node's own modules, and gh.
//
//   node scripts/release-due.mjs      whether a trial is due, and what the count rests on; it writes nothing
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CORE, CORE_ID } from "./core-address.mjs";
import { aBranch, aCommit, aLogin, aRepository, oneLine, parseBounded } from "./guards.mjs";
import { LARGEST, linesOf } from "./queue.mjs";
import { RECORD_HOLD, TRIAL, TRIAL_BRANCH, trialAt } from "./release-trial.mjs";
import { PARTS, fixturePush } from "./trial-fixtures.mjs";
import { TESTS, fullRun, inFull } from "./full-tests.mjs";
import { MAIN_LEG, RUN_FIELDS, TRIED_LEG, runsAt } from "./main-checks.mjs";

import { timeOf } from "./moment.mjs";
import { OWN, going, held, releasesIn } from "./releases.mjs";
import { cutWay } from "./release-way.mjs";
import { writersOf } from "./review-writers.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
// The release, queue and trial record must all see the same original history.
import { coreGit as gitExec } from "./releases.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const LINES = 10, DAYS = 7, PAGES = 30, EVENT_PAGES = 10, CLOSES = 100;
export const TITLE = "A release's trial is due";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DAY = 86400000;
const UNREAD_MEND = own`Mend: run node scripts/release-due.mjs again once gh answers; where it still cannot read one whose work merged, an account that can write the repository reopens it and closes it as completed`;

const gitIn = dir => args => gitExec(args, { cwd: dir, encoding: "utf8",
  stdio: ["ignore", "pipe", args[0] === "merge-base" ? "pipe" : "ignore"], maxBuffer: 1 << 26 }).trim();
// A route as a failure names it, and gh's own words: its query left out, and the login of a right's route masked
// wherever it stands, an account being no part of what the look may log.
export const loginsMasked = text => text.replace(/\/collaborators\/[^/\s"]+/gu, "/collaborators/<login>");
export const routeSaid = route => loginsMasked(route.split("?")[0]);
const TEST_RUNS = `/actions/workflows/${path.basename(TESTS)}/runs?`;
export const ghApi = (route, head = false, run = spawnSync) => {
  // Only full-test reads can drop the repository and attempt needed for fixture pushes.
  const fields = route.includes(TEST_RUNS) && !route.includes("&event=push") ? ["--jq", RUN_FIELDS] : [];
  const r = run("gh", ["api", ...(head ? ["-i"] : []), route, ...fields], { encoding: "utf8", maxBuffer: 1 << 26, timeout: 60000 });
  if (r.status !== 0) throw new Error(`gh could not read ${routeSaid(route)}: ${loginsMasked(String(r.stderr ?? r.error)).trim().slice(0, 200)}`);
  return r.stdout;
};

// Only a successful tree lookup can establish that a file is absent.
function present(git, rev, file) {
  const entry = git(["ls-tree", "-z", rev, "--", file]);
  if (entry === "") return false;
  if (!/^100(?:644|755) blob /u.test(entry)) throw new Error(`${file} is not a regular file`);
  return true;
}

function queueLines(git, sha, head) {
  const range = `${sha}..${head}`;
  const log = git(["log", "--first-parent", "--format=%H", range, "--", "QUEUE.md"]);
  const lines = new Set();
  const versions = new Set(log ? [sha, ...log.split("\n")] : [sha]);
  // An ordered release can be on a side parent. The path log omits a merge that
  // keeps main's queue. Read the initial state too, before even a later deletion.
  const count = git(["rev-list", "--first-parent", "--count", range]);
  if (!/^\d+$/u.test(count) || !Number.isSafeInteger(Number(count))) throw new Error("the queue history could not be counted");
  if (count !== "0") versions.add(git(["rev-parse", "--verify", `${head}~${Number(count) - 1}^{commit}`]));
  for (const v of versions) {
    if (!aCommit(v)) throw new Error("the queue history names no valid commit");
    if (!present(git, v, "QUEUE.md")) continue;
    const size = git(["cat-file", "-s", `${v}:QUEUE.md`]);
    if (!/^\d+$/u.test(size)) throw new Error("the size of QUEUE.md could not be read");
    if (Number(size) > LARGEST) throw new Error(`QUEUE.md at ${v.slice(0, 7)} is past the ${LARGEST} bytes the reader takes`);
    const text = git(["show", `${v}:QUEUE.md`]);
    for (const line of linesOf(text)) for (const n of line.issues) lines.add(n);
  }
  return [...lines].sort((a, b) => a - b);
}

// The newest release on main and what the count rests on, read from git: { release: { name, sha, at }, lines, trialed }
// or null where no release is merged into `head`. `at` is the time of the commit the release stands on; `lines` the
// issues the lines of QUEUE.md named at that commit and in each version of the file since, on main's newest commit `head`;
// `trialed` the commit the trial's record on `head` names where it is past the release and holds no cut (trialAt), else
// null: a trial that stopped the cut is to be run again; `renew` as trialOf says. Main's own versions alone (--first-parent); a shallow clone throws.
export function readGit(git, head = "HEAD") {
  if (git(["rev-parse", "--is-shallow-repository"]) !== "false") throw new Error("the clone is shallow or its full history could not be confirmed");
  const [release] = releasesIn(git(["rev-parse", "--absolute-git-dir"]), head);
  if (!release) return null;
  const { name, sha } = release;
  const at = git(["show", "-s", "--format=%cI", sha]);
  if (timeOf(at) === null) throw new Error("the release commit has no valid time");
  return { release: { name, sha, at }, lines: queueLines(git, sha, head), ...trialOf(git, head, sha) };
}

// The trial readGit reads on `head` past the release at `sha`: `trialed` as readGit says, and `renew` where the commit
// tried is one GitHub lets the cut tag none on, something that ships changed since, so a renewed trial on main's newest
// commit is due whatever the count (#2413): { tried, files }, `trialed` then null; else null. `tip`, where `trialed`
// stands, is `head`'s commit, and `since` the time the record last changed on it, which faultOf reads.
function trialOf(git, head, sha) {
  const none = { trialed: null, renew: null };
  if (!present(git, head, TRIAL)) return none;
  const text = git(["show", `${head}:${TRIAL}`]);
  const commit = parseBounded(text)?.commit;
  if (!aCommit(commit)) throw new Error("the trial record names no valid commit");
  if (commit === sha) return none;
  try {
    git(["merge-base", "--is-ancestor", sha, commit]);
  } catch (error) {
    if (error?.refused) throw error;
    if (error?.status === 1 && !error.signal && !error.code && !error.stderr && !error.stdout) return none;
    throw new Error("Git could not verify the trial's ancestry");
  }
  // A target past the release holds workflows even if this same record cannot qualify a cut.
  const { record } = trialAt(commit, () => text, head);
  if (!record) return { ...none, pending: commit };
  const trialed = record.commit;
  const tip = git(["rev-parse", "--verify", `${head}^{commit}`]);
  const way = cutWay(git, trialed, tip);
  if (way.way === "unread") throw new Error("the changes since the trial could not be read");
  if (way.way === "renew") return { trialed: null, renew: { tried: trialed, files: way.files } };
  return { trialed, record, renew: null, tip, since: git(["log", "-1", "--first-parent", "--format=%cI", head, "--", TRIAL]) };
}

// A check's reason, as releases.mjs's held gives it, that waits rather than fails: a run still going, or none passed yet.
const waiting = r => going(r) || r === "no check has passed on it yet";
const DONE = ["success", "skipped", "neutral"];
const RESULTS = [...DONE, "failure", "timed_out", "cancelled", "action_required", "startup_failure", "stale"];
const finished = r => r?.status === "completed" && RESULTS.includes(r.conclusion);
const readable = r => finished(r) || (typeof r?.status === "string" && /^\w+$/u.test(r.status) && going(`: ${r.status}`));

const fromCore = repo => repo?.id === CORE_ID && repo.full_name === CORE;

// The record proves a success on that attempt alone. A failed retry can justify
// renewal but cannot qualify as a successful fixture (trial-fixtures.mjs).
function failedRetry(r, record) {
  return finished(r) && !DONE.includes(r.conclusion) && r.id === record.run && Number.isSafeInteger(r.run_attempt)
    && r.run_attempt > record.attempt && r.path === TESTS && r.event === "push" && r.head_sha === record.commit
    && r.head_branch === "main" && fromCore(r.repository) && fromCore(r.head_repository);
}

function currentAttempt(record, ask) {
  // Keep the response for comparison, so a retry cannot change between two reads.
  let answer;
  const success = fixturePush(record.commit, route => { answer = ask(route); return answer; });
  const list = parseBounded(answer);
  const rows = list?.workflow_runs;
  if (!Array.isArray(rows) || list.total_count !== 1 || rows.length !== 1) return null;
  const [r] = rows;
  if (success) return success.run === record.run && success.attempt >= record.attempt ? r : null;
  return failedRetry(r, record) ? r : null;
}

function atCommit(r, sha) {
  return (r.head_sha === undefined || r.head_sha === sha) && (r.head_branch === undefined || r.head_branch === "main");
}

function pushChecks(list, sha) {
  const rows = list?.workflow_runs;
  if (!Array.isArray(rows) || list.total_count !== rows.length || rows.length > 100 || !distinctIds(rows)) return null;
  if (rows.some(r => typeof r.path !== "string" || !r.path.trim() || !readable(r)
    || (r.event !== undefined && r.event !== "push") || !atCommit(r, sha))) return null;
  const reasons = held(list);
  return { sha, rows, reasons, pending: reasons.some(waiting) };
}

// The tests listing projects away some push fields. Compare everything it
// supplies against the push, including the attempt when available.
function samePush(r, push) {
  return r.event === "push" && push.path === TESTS && r.id === push.id && r.status === push.status
    && r.conclusion === push.conclusion && (r.run_attempt === undefined || r.run_attempt === push.run_attempt)
    && (r.run_started_at === undefined || timeOf(r.run_started_at) === timeOf(push.run_started_at))
    && (r.repository === undefined || fromCore(r.repository)) && (r.head_repository === undefined || fromCore(r.head_repository));
}

function matchesAttempt(original, current) {
  const tests = original.rows.filter(r => r.path === TESTS);
  return tests.length === 1 && tests[0].run_attempt === current.run_attempt && samePush(tests[0], current);
}

// #2376, point 2: why the commit tried, `tried`, has a fault of its own that main's newest commit, `tip`, is clear of, so
// its cut can never stand and a renewed trial on `tip` is due, while every check the push of `tip` started has passed,
// so the fix has merged: a check the push of `tried` started finished other than passed; its tests in full failed where
// those on `tip` passed (full-tests.mjs; a trial may start while they still run, trial-brief.mjs); or its upgrade test
// on Windows failed in the newest finished run of the release workflow on main started after the record last changed
// (`since`, a time) that tested main's newest too, where the same part passed there and no later result clears the
// failure (windowsAfter). The reasons, or null where there is none, a check is still going, or a list was not read
// whole: a reading never makes a trial due. Only a repository's name, two whole SHAs and a run's number reach gh's route.
export function faultOf(repo, tried, tip, since, ask = ghApi) {
  return renewal(repo, tried, tip, since, ask)?.fault ?? null;
}

// Choose one destination only after comparing the observations of each run.
// A fresh record cannot mend a fault main has cleared. Neither decision permits a cut.
function renewal(repo, tried, tip, since, ask, record = null) {
  const changed = timeOf(since);
  if (!aRepository(repo) || !aCommit(tried) || !aCommit(tip) || changed === null) return null;
  const current = record && currentAttempt(record, ask);
  if (record && !current) throw new Error("the current fixture attempt could not be confirmed");
  const superseded = current?.conclusion === "success" && current.run_attempt > record.attempt
    ? { run: current.id, attempt: current.run_attempt } : null;
  const settled = { fault: null, superseded };
  if (tried === tip) return settled;
  const read = route => { try { return parseBounded(ask(route)); } catch { return undefined; } };
  const reasons = compareChecks(repo, tried, tip, changed, read, current, superseded);
  if (!reasons) return null;
  return reasons.length ? { fault: reasons, superseded: null } : settled;
}

function compareChecks(repo, tried, tip, changed, read, current, superseded) {
  const pushed = sha => pushChecks(read(`repos/${repo}/actions/runs?head_sha=${sha}&branch=main&event=push&per_page=100`), sha);
  const original = pushed(tried);
  if (!original || original.pending) return null;
  if (current && !matchesAttempt(original, current)) return null;
  const main = pushed(tip);
  if (main && !distinctIds([...original.rows, ...main.rows])) return null;
  // Only a renewal on main needs its push to pass. A successful retry still
  // needs a fresh record on the tried commit if that commit is clear.
  const green = main && !main.reasons.length;
  if (!green && !superseded) return main && !main.pending ? [] : null;
  const reasons = faults(repo, original, main, changed, read, superseded);
  return reasons?.length && !green ? null : reasons;
}

function faults(repo, original, main, changed, read, superseded) {
  const windows = windowsAfter(repo, changed, read, superseded);
  // An unfinished paired comparison holds the decision. Otherwise an independent
  // fault suffices if a source is missing. Contradictory observations do not.
  if (windows === undefined) return null;
  const full = fullFault(repo, original, main, read, superseded);
  if (full === undefined) return null;
  const reasons = [...original.reasons, ...(full ?? []), ...(windows ?? [])];
  return !reasons.length && (full === null || windows === null) ? null : reasons;
}

function distinctIds(rows) {
  const ids = rows.map(row => row?.id);
  return ids.every(id => Number.isSafeInteger(id) && id > 0) && new Set(ids).size === ids.length;
}

// A missing run can hide a later retry. runsAt checks counts and distinct IDs across pages but hands a
// single page back as it came. First check the fields that classify runs.
function readableTests(list) {
  const runs = list?.workflow_runs;
  if (!Array.isArray(runs) || runs.length !== list.total_count) return false;
  if (runs.length <= 100 && !distinctIds(runs)) return false;
  return runs.every(r => r.path === TESTS && ["push", "pull_request", "workflow_dispatch", "schedule"].includes(r.event)
    && (r.event !== "workflow_dispatch" || typeof r.display_title === "string"));
}

const settledTests = list => inFull(list).every(r => finished(r) && timeOf(r.run_started_at) !== null);

// The lists overlap exactly on the tests pushes of this commit.
function consistentTests(list, push, other) {
  const runs = list.workflow_runs;
  if (other && !distinctIds([...runs, ...other.rows])) return false;
  const byId = new Map(push.rows.map(r => [r.id, r]));
  for (const row of runs) {
    if (!atCommit(row, push.sha)) return false;
    const pushed = byId.get(row.id);
    if (pushed ? !samePush(row, pushed) : row.event === "push") return false;
    byId.delete(row.id);
  }
  return ![...byId.values()].some(r => r.path === TESTS && r.event === "push");
}

// Compare only a confirmed full-test failure. Missing evidence is null and
// conflicting observations of the same run are undefined.
function fullFault(repo, original, main, read, superseded) {
  const full = push => runsAt(`repos/${repo}${TEST_RUNS}head_sha=${push.sha}&branch=main`, read);
  const tried = full(original);
  if (!readableTests(tried)) return null;
  if (!consistentTests(tried, original, main)) return undefined;
  if (!settledTests(tried)) return null;
  if (!inFull(tried).length) return [];
  const why = fullRun(tried);
  if (!why) return [];
  if (!main || main.reasons.length) return null;
  const tip = full(main);
  if (!readableTests(tip)) return null;
  if (!consistentTests(tip, main, original) || !distinctIds([...tried.workflow_runs, ...tip.workflow_runs])) return undefined;
  if (!settledTests(tip)) return null;
  // A shared failure proves no renewal but also cannot direct a replacement to the tried commit.
  if (fullRun(tip) !== null) return superseded ? null : [];
  return [oneLine(why).slice(0, 120)];
}

function windowsRuns(page, since) {
  const runs = page?.workflow_runs;
  if (!Array.isArray(runs) || runs.length > 20) return null;
  const count = page.total_count;
  if (!Number.isSafeInteger(count) || runs.length !== Math.min(count, 20) || !distinctIds(runs)) return null;
  const dated = runs.map(r => ({ id: r.id, at: timeOf(r.created_at) })).filter(r => r.at !== null);
  const after = dated.filter(r => r.at > since).sort((a, b) => b.at - a.at);
  // A malformed time cannot establish a later pass, nor can it prove that no failure stands.
  const malformed = dated.length !== runs.length;
  const more = count > runs.length && after.length === runs.length;
  // The next page can start at this page's last instant. Do not decide on part of a tie.
  return { after: more ? after.filter(r => r.at > after.at(-1).at) : after, malformed, more };
}

function windowsJobs(list) {
  const jobs = list?.jobs;
  if (!Array.isArray(jobs) || jobs.length > 100 || list.total_count !== jobs.length || !distinctIds(jobs)) return null;
  if (jobs.some(j => typeof j?.name !== "string" || !j.name || !readable(j))) return null;
  const legs = jobs.filter(j => TRIED_LEG.test(j.name) || MAIN_LEG.test(j.name));
  return new Set(legs.map(j => j.name)).size === legs.length ? legs : null;
}

// A record push can test the tried commit alone. For a fresh record, its newest
// results for this part must agree on a pass, whether or not main was tested too.
function windowsPart(rows) {
  const tested = job => !["neutral", "skipped"].includes(job.conclusion);
  const tried = rows.filter(r => tested(r.job));
  const unresolved = tried.some(r => r.at === tried[0].at && (!finished(r.job) || r.job.conclusion !== "success"));
  const pairs = tried.filter(r => r.main && tested(r.main));
  return { unresolved, ...windowsComparison(rows, pairs) };
}

// Compare only matching parts in the same run. A retry on the tried commit alone can
// clear a fault only if every newest finished retry passed strictly after that comparison.
function windowsComparison(rows, pairs) {
  const [newest] = pairs;
  if (!newest) return { compared: false };
  const paired = pairs.filter(r => r.at === newest.at);
  if (paired.some(r => !finished(r.job) || !finished(r.main))) return { pending: true };
  const retries = rows.filter(r => r.at > newest.at && finished(r.job));
  if (retries.length && retries.filter(r => r.at === retries[0].at).every(r => r.job.conclusion === "success"))
    return { compared: true };
  const faults = paired.filter(r => r.job.conclusion !== "success" && r.main.conclusion === "success");
  if (!faults.length) return { compared: true };
  if (faults.length !== paired.length) return { conflict: true };
  const outcomes = [...new Set(faults.map(r => r.job.conclusion))].sort();
  return { compared: true, fault: `${newest.job.name}: ${outcomes.join(", ")}` };
}

function windowsRows(jobs, at) {
  const paired = jobs.some(j => MAIN_LEG.test(j.name));
  const rows = [];
  for (const job of jobs.filter(j => TRIED_LEG.test(j.name))) {
    const main = jobs.find(j => j.name === job.name.replace(/, the release\)$/u, ", main)"));
    if (paired && !main && !DONE.includes(job.conclusion)) return null;
    rows.push({ at, job, main });
  }
  return rows;
}

// Keep each part's history newest first, including all runs tied at the same instant.
// A partial comparison says nothing about the parts it did not test. Once the entire
// matrix has been compared, older runs cannot change the decision.
function windowsAfter(repo, since, read, superseded) {
  const page = windowsRuns(read(`repos/${repo}/actions/workflows/${path.basename(OWN)}/runs?branch=main&status=completed&per_page=20`), since);
  if (!page) return null;
  const rows = [];
  const results = new Map();
  for (const [at, runs] of Map.groupBy(page.after, r => r.at)) {
    for (const { id } of runs) {
      const jobs = windowsJobs(read(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`));
      const batch = jobs && windowsRows(jobs, at);
      if (!batch) return null;
      rows.push(...batch);
    }
    for (const [name, group] of Map.groupBy(rows, r => r.job.name)) results.set(name, windowsPart(group));
    if (PARTS.every(part => results.get(`upgrade (windows-latest, ${part}, the release)`)?.compared)) {
      page.more = false;
      break;
    }
  }
  const parts = [...results.values()];
  if (parts.some(p => p.pending)) return undefined;
  const faults = parts.filter(p => p.fault).map(p => p.fault).sort();
  const incomplete = page.more || page.malformed || parts.some(p => p.conflict || (superseded && p.unresolved));
  return incomplete && !faults.length ? null : faults;
}

// readGit's answer `r` with `fault` where its trial has run (faultOf, through `ask`), so dueness can read it.
export function withFault(r, repo, ask = ghApi) {
  if (!r?.trialed) return r;
  const decision = renewal(repo, r.trialed, r.tip, r.since, ask, r.record);
  if (!decision) throw new Error("the checks for a renewed trial could not be read consistently");
  return { ...r, ...decision };
}

// One page of GitHub's list of closed issues, as rows checked against their form: an answer that is not a list, or a
// row that is no issue with its number and times, throws, as does gh failing: the reading never guesses.
function pageOf(text) {
  let rows;
  try { rows = parseBounded(text); } catch (e) { throw new Error(e instanceof SyntaxError ? "GitHub's list of closed issues is no JSON" : e.message); }
  if (!Array.isArray(rows)) throw new Error("GitHub's list of closed issues is no list");
  const closedIssue = row => row !== null && typeof row === "object" && Number.isSafeInteger(row.number) && row.number >= 1 && row.state === "closed" && !Number.isNaN(Date.parse(row.closed_at));
  if (!rows.every(closedIssue)) throw new Error("GitHub's list of closed issues holds a row that is no closed issue with its number and the time it closed");
  return rows;
}

// The issues of `repo` closed as completed after `since` (a time), read from GitHub a page at a time: a Set of their
// numbers, pull requests left out, the reading bound to PAGES pages.
export function closedSince(repo, since, ask = ghApi) {
  if (!aRepository(repo)) throw new Error(`${String(repo).slice(0, 80)} is no repository's name`);
  const from = new Date(since);
  if (Number.isNaN(from.getTime())) throw new Error(`${String(since).slice(0, 40)} is no time`);
  const closed = new Set();
  for (let page = 1; ; page++) {
    const rows = pageOf(ask(`repos/${repo}/issues?state=closed&since=${encodeURIComponent(from.toISOString())}&per_page=100&page=${page}`));
    for (const row of rows) if (!("pull_request" in row) && row.state_reason === "completed" && Date.parse(row.closed_at) > from.getTime()) closed.add(row.number);
    if (rows.length < 100) break;
    if (page >= PAGES) throw new Error(`GitHub's list of closed issues runs past ${PAGES} pages`);
  }
  return closed;
}

// Who made each close of `numbers` (issues of `repo` closed as completed), read from GitHub: { counted, unread, other }.
// Counted, a Set, where the issue itself names as its closer an account whose right on the repository is write,
// maintain or admin (writersOf), or where its close, found in its events from the newest page back, names a commit that
// a pull request merged into the repository's default branch brought in; other, the numbers whose close was made by neither; unread, [{ number, why }], those
// whose issue, closer, right or events gave no answer in its form, or past the bounds: counted neither way, never
// guessed. A close made by a merge is read so twice, since GitHub names the merger as its closer and the commit, where a
// pull request's "Fixes #n" closed it, is null. An answer read is held to its form, the events to EVENT_PAGES pages
// back from the newest and the closes to CLOSES; a 404 is an answer that reads nothing, and gh failing otherwise throws,
// as an unread host does.
export function closesRead(repo, numbers, ask = ghApi) {
  if (!aRepository(repo)) throw new Error(`${String(repo).slice(0, 80)} is no repository's name`);
  const read = (route, head = false) => {
    let text;
    try { text = ask(route, head); } catch (e) { if (/\(HTTP 404\)/u.test(String(e?.message))) return undefined; throw e; }
    try { return head ? headed(text) : parseBounded(text); } catch { return undefined; }
  };
  const counted = new Set(), unread = [], other = [];
  for (const [i, number] of numbers.filter(n => Number.isSafeInteger(n) && n >= 1).entries()) {
    const how = i < CLOSES ? closer(repo, number, read) : `past the ${CLOSES} closes one reading takes`;
    if (how === true) counted.add(number);
    else if (how === false) other.push(number);
    else unread.push({ number, why: how });
  }
  return { counted, unread, other };
}

// An answer gh gave with its head (gh api -i): { last, body }, `last` the number of the last page its Link names, or 1.
export function headed(text) {
  const at = /\r?\n\r?\n/u.exec(text);
  if (!at) throw new Error("no head");
  const link = text.slice(0, at.index).split(/\r?\n/u).find(line => /^link:/iu.test(line)) ?? "";
  const address = /<([^<>\s]{1,2000})>; rel="last"/u.exec(link)?.[1];
  const page = address === undefined ? null : URL.parse(address)?.searchParams.get("page") ?? null;
  return { last: page !== null && /^\d{1,6}$/u.test(page) ? Number(page) : 1, body: parseBounded(text.slice(at.index + at[0].length)) };
}

// The close of issue `number` the issue names, the newest close at or after `at` (its closed_at; GitHub writes the event
// a second or two after it, and an earlier close is one a reopening followed), read from its events, newest page first, to
// EVENT_PAGES pages: { commit } (its commit, or null), or undefined where it is not found within them or not read.
function closeAt(repo, number, at, read) {
  const route = page => `repos/${repo}/issues/${number}/events?per_page=100&page=${page}`;
  const first = read(route(1), true);
  if (!Array.isArray(first?.body)) return undefined;
  for (let page = first.last; page >= 1 && page > first.last - EVENT_PAGES; page--) {
    const rows = page === 1 ? first.body : read(route(page));
    if (!Array.isArray(rows)) return undefined;
    const close = rows.findLast(e => e?.event === "closed" && Date.parse(e.created_at) >= Date.parse(at));
    if (close) return { commit: aCommit(close.commit_id) ? close.commit_id : null };
  }
  return undefined;
}

// Whether issue `number`'s close at `at` was made by the commit of a pull request merged into the repository's default
// branch: true, false, or undefined unread.
function mergedClose(repo, number, at, read) {
  const close = closeAt(repo, number, at, read);
  if (close === undefined) return undefined;
  if (close.commit === null) return false;
  const pulls = read(`repos/${repo}/commits/${close.commit}/pulls`);
  if (!Array.isArray(pulls)) return undefined;
  return pulls.some(p => typeof p?.merged_at === "string" && !Number.isNaN(Date.parse(p.merged_at)) && intoDefault(p, repo));
}

// Whether a pull request was made into `repo`'s default branch, as its own base says.
const intoDefault = (pull, repo) => typeof pull.base?.ref === "string" && pull.base.ref === pull.base.repo?.default_branch
  && typeof pull.base.repo.full_name === "string" && pull.base.repo.full_name.toLowerCase() === repo.toLowerCase();

// How issue `number` was closed: true by a writer or a merge, false by neither, else why it could not be read. An
// app's account (a login with "[bot]") is no writer, so its right is not asked.
function closer(repo, number, read) {
  const issue = read(`repos/${repo}/issues/${number}`);
  if (issue?.state !== "closed" || !/^\d{4}-\d\d-\d\dT/u.test(issue.closed_at) || Number.isNaN(Date.parse(issue.closed_at))) return "its close could not be read from the issue";
  const login = issue.closed_by?.login;
  const app = typeof login === "string" && login.endsWith("[bot]") && aLogin(login.slice(0, -5));
  const right = aLogin(login) ? read(`repos/${repo}/collaborators/${login}/permission`) : undefined;
  const writer = typeof right?.permission === "string" ? writersOf([right]).has(login.toLowerCase()) : undefined;
  if (writer) return true;
  const merge = mergedClose(repo, number, issue.closed_at, read);
  if (merge) return true;
  if (!app && !aLogin(login)) return "who closed it could not be read";
  if (!app && writer === undefined) return "the right of the account that closed it could not be read";
  if (merge === undefined) return "whether a merged pull request made it could not be read";
  return false;
}

// The lines of `lines` closed as completed after `since`, each close read by closesRead: its answer.
export const closesSince = (repo, since, lines, ask = ghApi) => {
  const closed = closedSince(repo, since, ask);
  return closesRead(repo, lines.filter(n => closed.has(n)), ask);
};

// readGit's answer where it found a release: the core has cut releases, so none merged into main is a checkout with no
// tags, never a core with none to count from.
function released(r) {
  if (r === null) throw new Error("no release tag is merged into main here, and the core has cut releases: the checkout holds no tags (git fetch --tags)");
  return r;
}

// The count dueness says: the lines merged since the release, and the closes `left` names as not counted.
function countSaid(release, merged, days, left) {
  const since = `since ${release.name} (its commit ${release.sha.slice(0, 7)}, ${release.at.slice(0, 10)}, ${days} ${days === 1 ? "day" : "days"} ago)`;
  const other = left.other.length ? `; not counted, closed by no merge and no account that can write: ${left.other.map(n => `#${n}`).join(", ")}` : "";
  const unread = left.unread.length ? `; not counted, since who made its close could not be read: ${left.unread.map(u => `#${u.number} (${u.why})`).join(", ")}. ${UNREAD_MEND}` : "";
  return `${merged.length} ${merged.length === 1 ? "line" : "lines"} of QUEUE.md merged ${since}${merged.length ? `: ${merged.map(n => `#${n}`).join(", ")}` : ""}${other}${unread}`;
}

// Whether a trial is due, from what was read: { due, merged, days, said }. `read` is readGit's answer, `closed` the
// numbers counted (closesRead), `now` the time of the reading, `left` closesRead's closes not counted, which `said` names.
export function dueness(read, closed, now, left = { unread: [], other: [] }) {
  const { release, lines, trialed, renew, fault } = read;
  const merged = lines.filter(n => closed.has(n));
  const days = Math.floor((Date.parse(now) - Date.parse(release.at)) / DAY);
  const count = countSaid(release, merged, days, left);
  if (trialed && read.superseded) {
    const { run, attempt } = read.superseded;
    return { due: true, merged, days, said: `Due for a fresh reading and record on ${trialed}. Run ${run}, attempt ${attempt} superseded attempt ${read.record.attempt}. Require all five Linux upgrade jobs together. Rerun the whole workflow if needed. ${count}.` };
  }
  if (trialed && fault) return { due: true, merged, days, said: `Due (a renewed trial, on main's newest commit): the trial's record names ${trialed.slice(0, 7)}, which has a fault of its own that main's newest commit is clear of (${fault.join("; ").slice(0, 400)}). Even if a retry passes, replace any superseded fixture record locally only when authorised and respect all release holds (core-changes/releases.md, "A release is cut from the commit its trial tried"; #2376, point 2). ${count}.` };
  if (trialed) return { due: false, merged, days, said: `Not due: the trial's record names ${trialed.slice(0, 7)}, past ${release.name}, so its trial has run. The daily workflow retries the cut subject to all holds (core-changes/releases.md, "A release is cut on the owner's word"). ${count}.` };
  if (renew) return { due: true, merged, days, said: `Due (a renewed trial, on main's newest commit): the trial's record names ${renew.tried.slice(0, 7)}, whose workflows are not main's, so GitHub lets the cut tag none on it, and what ships changed since (${renew.files.slice(0, 10).join(", ")}${renew.files.length > 10 ? ` and ${renew.files.length - 10} more` : ""}). If authorised, prepare the record locally on core fixtures only. Hold record submission, merge and publication pending #3193 activation and qualification (core-changes/releases.md, "A release is cut from the commit its trial tried"; #2413). ${count}.` };
  const due = merged.length >= LINES || (days >= DAYS && merged.length >= 1);
  const why = merged.length >= LINES ? `${LINES} or more lines merged` : due ? `${DAYS} days or more with at least one merged` : `under ${LINES} lines, and ${days >= DAYS ? "none merged" : `under ${DAYS} days`}`;
  return { due, merged, days, said: `${due ? "Due" : "Not due"} (${why}): ${count}.` };
}

// The scheduled look's reader (look.mjs, DUE): the issue TITLE kept while a trial is due, closed once none is; in the
// core alone, and left as it stands where git or GitHub cannot be read. `read`, `closed` stand in for git and gh.
export function dueIssue({ manifest, at, repo }, read = () => readGit(gitIn(ROOT)), closed = (since, lines) => closesSince(repo ?? CORE, since, lines), ask = ghApi) {
  if (manifest !== null || fs.existsSync(path.join(ROOT, "..", "core-manifest.md"))) return null;
  let d, target;
  try {
    const r = withFault(released(read()), repo ?? CORE, ask);
    target = r.superseded ? "the same commit after its checks pass" : "main's newest commit whose checks all passed";
    const c = closed(r.release.at, r.lines);
    d = dueness(r, c.counted, at, c);
    // (not due on what was read, but due were the closes it could not read counted: the reading decides nothing)
    if (!d.due && c.unread.length && dueness(r, new Set([...c.counted, ...c.unread.map(u => u.number)]), at).due) {
      return { title: TITLE, body: null, unread: `whether a release's trial is due could not be read: who made the closes of ${c.unread.slice(0, 20).map(u => `#${u.number}`).join(", ")}${c.unread.length > 20 ? ` and ${c.unread.length - 20} more` : ""} could not be read, and counted they would make one due (node scripts/release-due.mjs names why). ${UNREAD_MEND}` };
    }
  }
  catch (e) { return { title: TITLE, body: null, unread: `whether a release's trial is due could not be read: ${String(e.message).slice(0, 200)}` }; }
  if (!d.due) return { title: TITLE, body: null };
  return {
    title: TITLE,
    owner: false,
    body: [
      `A release's trial is due (\`node scripts/release-due.mjs\`; AGENTS.md, "One batch, then one release"). ${d.said}`,
      "",
      RECORD_HOLD,
      "The orchestrator assigns a builder at the strongest tier to try the release on " + target + ", from the brief `node scripts/trial-brief.mjs <that commit>` prints, and prepare the record with `node scripts/release.mjs --trial`. Only after activation and qualification submit the record alone in its own pull request (core-changes/releases.md, \"Each release is tried on core fixtures first\"). Merging the qualifying record closes this issue and starts the release workflow (#2355). The lines that merge after the commit tried go to the next batch.",
    ].join("\n"),
  };
}

// #2445: whether a release's trial runs, from the commit it tries to its release's cut, while a pull request that
// changes a file of .github/workflows waits in the merge line (merge-line.mjs prints it): where the trial's record on
// `head` names a commit past the newest release, a renewed trial's too, or the branch TRIAL_BRANCH, which the trial
// pushes at its start (trial-brief.mjs), marks a commit of main past it. { runs (true, false, or null where it could not
// be read, which holds such a pull request as one that runs does), said }. Read at `head`, main's newest commit as the
// host gives it, in the core's clone, which must hold it and the tags; `read` and `ask` stand in for git and gh.
export function trialRuns({ head = "HEAD", repo = CORE } = {}, read = () => readGit(gitIn(ROOT), head), ask = ghApi) {
  try {
    const r = released(read());
    const recorded = r.trialed ?? r.renew?.tried ?? r.pending;
    if (recorded) return { runs: true, said: `the trial's record names ${recorded.slice(0, 7)}, past ${r.release.name}, whose release is not cut yet` };
    const marked = markOf(repo, r.release.sha, ask);
    if (marked) return { runs: true, said: `the branch ${TRIAL_BRANCH} marks ${marked.slice(0, 7)}, past ${r.release.name}, as the commit a trial tries, whose release is not cut yet` };
    return { runs: false, said: `no trial runs: neither the trial's record nor the branch ${TRIAL_BRANCH} names a commit of main past ${r.release.name}` };
  } catch (e) { return { runs: null, said: `whether a release's trial runs could not be read (${oneLine(String(e.message)).slice(0, 200)}); fetch main and the tags (git fetch --tags origin main), and sign gh in, and run it again` }; }
}

// The commit the branch TRIAL_BRANCH marks, where it is of main and past the newest release at `sha`, else null; it
// throws where the branch or a comparison could not be read. Only a repository's name and whole SHAs reach gh's route.
function markOf(repo, sha, ask) {
  if (!aRepository(repo) || !aCommit(sha)) throw new Error("the repository or the release's commit is out of its form");
  const refs = parseBounded(ask(`repos/${repo}/git/matching-refs/heads/${TRIAL_BRANCH}`));
  const ref = `refs/heads/${TRIAL_BRANCH}`;
  if (!Array.isArray(refs) || refs.some(row => !aBranch(row?.ref) || !row.ref.startsWith(ref)))
    throw new Error(`the refs of ${TRIAL_BRANCH} could not be read`);
  const exact = refs.filter(row => row.ref === ref);
  if (!exact.length) return null;
  const mark = exact[0].object?.sha;
  if (exact.length !== 1 || !aCommit(mark)) throw new Error(`the branch ${TRIAL_BRANCH} names no single commit in its form`);
  if (mark === sha) return null;
  const status = route => {
    const value = parseBounded(ask(route))?.status;
    if (!["ahead", "behind", "diverged", "identical"].includes(value)) throw new Error(`the comparison of ${TRIAL_BRANCH} could not be read`);
    return value;
  };
  const past = status(`repos/${repo}/compare/${sha}...${mark}?per_page=1`);
  if (past === "identical") throw new Error("the comparison reports distinct commits as identical");
  if (past !== "ahead") return null;
  return ["ahead", "identical"].includes(status(`repos/${repo}/compare/${mark}...main?per_page=1`)) ? mark : null;
}

function main(argv) {
  if (argv.length) { console.error(own`FAIL: ${argv[0]} is no option of this script. Mend: run node scripts/release-due.mjs with nothing`); return 1; }
  if (fs.existsSync(path.join(ROOT, "..", "core-manifest.md"))) { console.error(own`FAIL: run it in the core's own repository: a project cuts no release. Mend: run it from a clone of the core`); return 1; }
  try {
    const r = withFault(released(readGit(gitIn(ROOT))), CORE);
    const c = closesSince(CORE, r.release.at, r.lines);
    console.log(dueness(r, c.counted, new Date().toISOString(), c).said);
    return 0;
  } catch (e) {
    console.error(own`FAIL: whether a release's trial is due could not be read: ${String(e.message).slice(0, 300)}. Mend: run it from a clone of the core with its whole history and tags (git fetch --tags, with --unshallow where the clone is shallow), and with gh signed in`);
    return 1;
  }
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
