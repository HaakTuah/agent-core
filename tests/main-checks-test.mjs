// #2613: a project following main must not take a commit with a failed Windows check, even when its push passed.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { greenMain, OWN } from "../scripts/releases.mjs";
import { green } from "../scripts/daily-try.mjs";
import { TRIAL } from "../scripts/release-trial.mjs";
import { TESTS } from "../scripts/full-tests.mjs";
import { scratchCore } from "../scripts/releases-scratch.mjs";
import { removeScratch } from "../scripts/scratch-core.mjs";

const { tmp, fetched, c4, c3, core, commit, head } = scratchCore("main-checks-"), dir = fetched();
const push = { id: 1, path: TESTS, event: "push", status: "completed", conclusion: "success" };
const hourly = { ...push, event: "schedule", id: 4, run_started_at: "2026-11-30T00:00:00Z" };
const failed = { ...hourly, conclusion: "failure" };
const release = { ...failed, path: OWN };
const cut = { name: "release", status: "completed", conclusion: "failure" };
const windows = { ...cut, name: "upgrade (windows-latest, older-npm, main)" };
const list = workflow_runs => ({ total_count: workflow_runs.length, workflow_runs });

// The tip has the runs given. Its parent has a green push alone. Match the host's event filter on each call.
function answers(runs, jobs, more = 0, later = data => data) {
  return route => {
    if (route === `repos/${CORE}/actions/runs/4/jobs?per_page=100`) return JSON.stringify(jobs);
    const [path, query] = route.split("?"), params = new URLSearchParams(query);
    if (path !== `repos/${CORE}/actions/runs` || params.get("branch") !== "main") throw new Error(route);
    const sha = params.get("head_sha"), event = params.get("event");
    const all = sha === c4 ? runs : sha === c3 ? [push] : [];
    const data = list(all.filter(r => !event || r.event === event));
    if (sha === c4 && event !== "push") data.total_count += more;
    const page = Number(params.get("page") ?? 1), size = Number(params.get("per_page"));
    data.workflow_runs = data.workflow_runs.slice((page - 1) * size, page * size);
    return JSON.stringify(page > 1 ? later(data) : data);
  };
}
const selected = (...args) => greenMain(dir, answers(...args), 2).sha;

// Only the daily try runs inside the look itself. Read the commit its --green step prints.
function daily(runs, id, repo = CORE, event = "schedule") {
  const log = console.log;
  const out = [];
  try {
    console.log = sha => out.push(sha);
    assert.equal(green(dir, answers(runs), { GITHUB_REPOSITORY: repo, GITHUB_EVENT_NAME: event, GITHUB_RUN_ID: id }), 0);
  } finally { console.log = log; }
  assert.equal(out.length, 1);
  return out[0];
}

try {
  // A rerun can start between a push-only read and the all-event list. Keep the replies independent.
  const size = { ...push, id: 2, path: ".github/workflows/size.yml" };
  const old = answers([push, size]);
  function rerun(run) {
    const current = answers([push, run]);
    return greenMain(dir, route => route.includes("event=push") ? old(route) : current(route), 2).sha;
  }
  assert.equal(rerun(size), c4);
  assert.equal(rerun({ ...size, status: "in_progress", conclusion: null }), c3, "a pending push rerun holds the tip");
  assert.equal(rerun({ ...size, conclusion: "failure" }), c3, "a failed push rerun holds the tip");
  assert.equal(selected([push]), c4);
  assert.equal(selected([push, hourly]), c4);
  assert.equal(selected([hourly]), c3, "a scheduled pass cannot stand in for the push");
  assert.equal(selected([push, failed]), c3, "a failed hourly Windows run holds the commit");
  for (const conclusion of ["cancelled", "timed_out", "neutral", "skipped", null]) {
    assert.equal(selected([push, { ...hourly, conclusion }]), c3, "only a successful full run clears the commit");
  }
  assert.equal(selected([push, { ...hourly, status: "in_progress", conclusion: null }]), c3);
  assert.equal(selected([push, failed, { ...hourly, id: 5 }]), c4, "a newer successful full run clears the failure");
  const manual = { ...hourly, id: 5, event: "workflow_dispatch", display_title: "tests" };
  assert.equal(selected([push, failed, manual]), c4);
  assert.equal(selected([push, { ...failed, status: "queued" }, manual]), c3, "every full run must finish");
  assert.equal(selected([push, failed, { ...manual, display_title: "tests, only linux" }]), c3);
  assert.equal(selected([push, hourly, { ...manual, display_title: "tests, only windows", conclusion: "failure" }]), c3);
  const versions = { ...failed, path: ".github/workflows/versions.yml" };
  const look = { ...failed, path: ".github/workflows/own-look.yml", id: 6 };
  const active = { ...look, id: 7, status: "in_progress", conclusion: null };
  for (const event of [undefined, null, 1, ["schedule"], "", "schedule "]) {
    assert.equal(selected([push, { ...look, event }]), c3, "an unreadable event could be a failed schedule");
  }
  for (const run of [failed, versions, look]) {
    const retry = { ...run, id: run.id + 1, conclusion: "success" };
    for (const run_started_at of [undefined, null, 1, "", "2026-02-30T00:00:00Z"]) {
      assert.equal(selected([push, { ...run, run_started_at }, retry]), c3, "an undated failure could be a rerun");
      assert.equal(selected([push, run, { ...retry, run_started_at }]), c3, "an undated pass cannot clear a failure");
    }
    for (const id of [undefined, 0, "9", retry.id]) {
      assert.equal(selected([push, retry, { ...run, id }]), c3, "a tie needs distinct usable IDs");
    }
  }
  for (const run of [versions, look]) {
    const retry = { ...run, id: run.id + 10, conclusion: "success" };
    assert.equal(selected([push, run]), c3, `a failed schedule holds the commit: ${run.path}`);
    assert.equal(selected([push, retry, run]), c4, "a newer scheduled pass clears that workflow");
    assert.equal(selected([push, run, { ...retry, event: "workflow_dispatch" }]), c3, "a different event cannot clear it");
    assert.equal(selected([push, retry, { ...run, status: "queued", conclusion: null }]), c3, "an unfinished schedule still holds");
  }
  assert.equal(selected([push, versions, { ...look, conclusion: "success" }]), c3, "a different schedule cannot clear a failure");
  assert.equal(selected([push, active]), c3, "a project taking main cannot ignore an active look");
  assert.equal(daily([push, active], "7"), c4, "the daily try does not wait on itself");
  assert.equal(daily([push, look, active], "7"), c3, "the current look cannot hide a previous failed look");
  assert.equal(daily([push, versions, active], "7"), c3, "the current look cannot hide another failed schedule");
  assert.equal(daily([push, active, active], "7"), c3, "an ambiguous run cannot be set aside");
  assert.equal(daily([push, active], "7", "other/repo"), c3, "the run must belong to the core");
  assert.equal(daily([push, active], "7", CORE, "workflow_dispatch"), c3, "a manual caller cannot stand in for a scheduled look");
  assert.equal(daily([push, look], "6"), c3, "a completed failure is never the active caller");
  assert.equal(daily([push, { ...active, id: 0 }], "0"), c3, "the run needs a positive ID");
  assert.equal(daily([push, { ...active, path: versions.path }], "7"), c3, "the matching run must be the look");
  assert.equal(daily([push, { ...active, status: "queued" }], "7"), c3, "only an in-progress run can be the caller");
  for (const id of [undefined, "", "07", "6", "7x"]) assert.equal(daily([push, active], id), c3, "the daily try needs its own run ID");
  assert.equal(selected([push, hourly], null, 1), c3, "a partial list cannot clear the tip");
  // A stationary main gains an hourly run even when that run skips its suites. The original push can be pages back.
  const busy = n => [...Array.from({ length: n - 1 }, (_, i) => ({ ...hourly, id: 10 + i })), { ...push, id: 1 }];
  for (const count of [100, 101, 200, 201, 1000]) {
    assert.equal(selected(busy(count)), c4, `all ${count} runs passed`);
  }
  const many = busy(101);
  const newer = { ...versions, id: 5, conclusion: "success", run_started_at: "2026-12-01T00:00:00Z" };
  assert.equal(selected([versions, ...many, newer]), c4, "a retry on page two can clear the failure");
  assert.equal(selected([newer, ...many, { ...versions, run_started_at: "2026-12-02T00:00:00Z" }]), c3, "a later start on page two wins over a higher run ID");
  assert.equal(selected([...many, release], { total_count: 1, jobs: [windows] }), c3, "a failed upgrade on page two holds the commit");
  assert.equal(selected([...many, { ...failed, run_started_at: "2026-12-01T00:00:00Z" }]), c3, "a rerun on page two can be the newest full run");
  assert.equal(selected(many, null, 0, data => ({ ...data, total_count: 100 })), c3, "the count changed between pages");
  assert.equal(selected(many, null, 0, data => ({ ...data, workflow_runs: [] })), c3, "page two came back short");
  assert.equal(selected(many, null, 0, data => ({ ...data, workflow_runs: [many[0]] })), c3, "a repeated run could hide another");
  assert.equal(selected(many, null, 0, () => { throw new Error("unavailable"); }), null, "a failed page read takes no commit");
  assert.equal(selected(busy(1001)), c3, "past the host's limit there is no proof of a pass");
  for (const event of ["schedule", "push", "workflow_dispatch"]) {
    const runs = [push, { ...release, event }];
    assert.equal(selected(runs, { total_count: 2, jobs: [cut, windows] }), c3, "a failed Windows upgrade holds the commit");
    assert.equal(selected(runs, { total_count: 2, jobs: [cut, { ...windows, conclusion: "success" }] }), c4, "a refused cut alone is no check");
    assert.equal(selected(runs, { total_count: 2, jobs: [cut] }), c3, "an unread job could be a failed upgrade");
    assert.equal(selected(runs, { total_count: 0, jobs: [] }), c3);
  }
  assert.equal(selected([push, { ...release, conclusion: "success" }]), c4);
  assert.equal(selected([push, { ...release, status: "queued", conclusion: null }]), c3);
  for (const id of [null, -1, 1.5, 2 ** 53, "<x>", "../4", "4".repeat(1000)]) {
    assert.equal(selected([push, { ...release, id }]), c3, "an invalid run id reaches no route");
  }
  // One allowance covers every page and the jobs. A new commit gets its own.
  function timed(cost) {
    let elapsed = 0;
    const limits = [], tipRuns = answers([...busy(200), release], { jobs: [windows], total_count: 1 });
    const result = greenMain(dir, (route, timeout) => {
      limits.push(timeout);
      elapsed += cost;
      return tipRuns(route);
    }, 2, () => elapsed);
    return { sha: result.sha, limits };
  }
  assert.deepEqual(timed(7000), { sha: c3, limits: [30000, 23000, 16000, 9000, 30000] });
  assert.deepEqual(timed(10000), { sha: null, limits: [30000, 20000, 10000] }, "no further reads after 30 s");
  let elapsed = 0;
  const late = greenMain(dir, route => {
    elapsed += 16000;
    return answers(many)(route);
  }, 1, () => elapsed);
  assert.equal(late.sha, null, "a late answer cannot clear a commit");

  // B's release workflow tests A, recorded at B. Both A and C have a passing push and hourly run.
  assert.equal(TRIAL, "reports/release-trial.json", "the trial writer names the record release.yml reads");
  const record = path.join(core, TRIAL);
  fs.mkdirSync(path.dirname(record), { recursive: true });
  fs.writeFileSync(record, JSON.stringify({ commit: c4 }));
  const tip = commit(head), withTrial = fetched();
  const tried = { ...windows, name: "upgrade (windows-latest, older-npm, the release)" };
  const jobs = (...rows) => ({ jobs: rows, total_count: rows.length });
  function following(runs, first, second, repo = withTrial, last = tip, trial = "") {
    return greenMain(repo, route => {
      if (route.includes("/4/jobs?")) return JSON.stringify(first);
      if (route.includes("/5/jobs?")) return JSON.stringify(second);
      const params = new URLSearchParams(route.split("?")[1]), event = params.get("event");
      const all = params.get("head_sha") === last ? runs : [push, hourly];
      return JSON.stringify(list(all.filter(r => !event || r.event === event)));
    }, 3, undefined, "", trial).sha;
  }
  const atTip = [push, release], mixed = jobs({ ...windows, conclusion: "success" }, tried);
  const pinned = (runs, first) => following(runs, first, null, withTrial, tip, c4);
  assert.equal(pinned([push]), c4, "a newer green commit cannot replace a trial's requested commit");
  assert.equal(pinned(atTip, mixed), null, "a newer failed upgrade of the trial's commit prevents trying it");
  assert.equal(pinned(atTip, jobs(windows)), c4, "a newer failure on main alone leaves a trial of A clear");
  assert.equal(pinned(atTip, { jobs: [windows], total_count: 2 }), null, "a missing job may have tested the trial's commit");
  assert.equal(pinned([push, { ...release, status: "queued", conclusion: null }]), null, "a pending upgrade might test the trial's commit");
  assert.equal(greenMain(dir, answers([push, versions]), 2, undefined, "", c4).sha, null, "a failed schedule holds a pinned commit");
  assert.equal(greenMain(dir, answers([push, failed]), 2, undefined, "", c4).sha, null, "a failed full run holds a pinned commit");
  assert.equal(greenMain(dir, answers([push]), 1, undefined, "", c3).sha, c3, "a pinned trial can reach behind the usual search depth");
  elapsed = 0;
  const trialLimits = [];
  const end = greenMain(dir, (route, timeout) => {
    trialLimits.push(timeout);
    elapsed += 500;
    return answers([push])(route);
  }, 2, () => {
    if (elapsed === 0) { elapsed = 299500; return 0; }
    return elapsed;
  }, "", c3);
  assert.equal(end.sha, null, "a trial cannot take a late answer");
  assert.deepEqual(trialLimits, [500], "the remaining time for all commits limits the next read");
  assert.equal(following(atTip, mixed), c3, "B's failed upgrade of A holds A too, leaving C");
  assert.equal(following(atTip, jobs(windows, { ...tried, conclusion: "success" })), c4, "a failure on main alone leaves A clear");
  assert.equal(following(atTip, jobs(cut, { ...tried, conclusion: "success" })), tip, "a refused cut alone leaves B clear");
  assert.equal(following([push, release, { ...release, id: 5 }], jobs(windows), mixed), c3, "the second release run tested A");
  assert.equal(following([{ ...push, conclusion: "failure" }, release], mixed), c3, "a failed push cannot hide A's failure");
  assert.equal(following([push, { ...failed, id: 6 }, release], mixed), c3, "a failed hourly run cannot hide A's failure");
  assert.equal(following(atTip, { jobs: [windows], total_count: 2 }), c3, "a missing job may have tested A");
  assert.equal(following([push, { ...release, status: "queued", conclusion: null }]), c3, "A's upgrade may still be pending");
  assert.equal(following([push, { ...release, event: "push" }], mixed), c3, "a release started by a push can test A");
  assert.equal(following([push, { ...release, event: "workflow_dispatch" }], mixed), c3, "a release started by hand can test A");
  assert.equal(following([push, { ...release, id: null }]), c3, "an unreadable run may have tested A");
  assert.equal(following(atTip, mixed, null, dir, c4), null, "no record identifies the failed target");
  fs.writeFileSync(record, JSON.stringify({ commit: tip }));
  const next = commit(head);
  const chain = greenMain(core, route => {
    if (route.includes("/4/jobs?")) return JSON.stringify(mixed);
    const params = new URLSearchParams(route.split("?")[1]);
    return JSON.stringify(list(!params.has("event") && [next, tip].includes(params.get("head_sha")) ? atTip : [push]));
  }, 4);
  assert.equal(chain.sha, c3, "an already held commit can still have tested an older one, with a different record");
  fs.writeFileSync(record, JSON.stringify({ commit: c4.slice(0, 7) }));
  const broken = commit(head);
  assert.equal(following(atTip, mixed, null, fetched(), broken), null, "a shortened commit cannot identify the failed target");
  console.log("ok   main's green commits include the Windows checks that ran on them");
} finally { removeScratch(tmp); }
