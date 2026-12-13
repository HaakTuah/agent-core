// #2613: a project following main must not take a commit with a failed Windows check, even when its push passed.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { greenMain, OWN } from "../scripts/releases.mjs";
import { TRIAL } from "../scripts/release-trial.mjs";
import { TESTS } from "../scripts/full-tests.mjs";
import { scratchCore } from "../scripts/releases-scratch.mjs";
import { removeScratch } from "../scripts/scratch-core.mjs";

const { tmp, fetched, c4, c3, core, commit, head } = scratchCore("main-checks-"), dir = fetched();
const push = { path: TESTS, event: "push", status: "completed", conclusion: "success" };
const hourly = { ...push, event: "schedule", id: 4 };
const failed = { ...hourly, conclusion: "failure" };
const release = { ...failed, path: OWN };
const cut = { name: "release", status: "completed", conclusion: "failure" };
const windows = { ...cut, name: "upgrade (windows-latest, older-npm, main)" };
const list = workflow_runs => ({ total_count: workflow_runs.length, workflow_runs });

// The tip has the runs given. Its parent has a green push alone. Match the host's event filter on each call.
function selected(runs, jobs, more = 0, later = data => data) {
  return greenMain(dir, route => {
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
  }, 2).sha;
}

try {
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
  assert.equal(selected([push, { ...failed, path: ".github/workflows/own-look.yml", status: "in_progress" }]), c4, "the daily try does not wait on itself");
  assert.equal(selected([push, hourly], null, 1), c3, "a partial list cannot clear the tip");
  // A stationary main gains an hourly run even when that run skips its suites. The original push can be pages back.
  const busy = n => [...Array.from({ length: n - 1 }, (_, i) => ({ ...hourly, id: 10 + i })), { ...push, id: 1 }];
  for (const count of [100, 101, 200, 201, 1000]) {
    assert.equal(selected(busy(count)), c4, `all ${count} runs passed`);
  }
  const many = busy(101);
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
  // One allowance covers both run lists, later pages and jobs. A new commit gets its own.
  function timed(cost) {
    let elapsed = 0;
    const limits = [];
    const result = greenMain(dir, (route, timeout) => {
      limits.push(timeout);
      elapsed += cost;
      if (route.includes("/4/jobs?")) return JSON.stringify({ jobs: [windows], total_count: 1 });
      if (route.includes("event=push") || route.includes(c3)) return JSON.stringify(list([push]));
      return JSON.stringify({ total_count: 101, workflow_runs: route.includes("page=2") ? [release] : busy(100) });
    }, 2, () => elapsed);
    return { sha: result.sha, limits };
  }
  assert.deepEqual(timed(7000), { sha: c3, limits: [30000, 23000, 16000, 9000, 30000, 23000] });
  assert.deepEqual(timed(10000), { sha: null, limits: [30000, 20000, 10000] }, "no further reads after 30 s");
  let elapsed = 0;
  const late = greenMain(dir, () => {
    elapsed += 16000;
    return JSON.stringify(list([push]));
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
  function following(runs, first, second, repo = withTrial, last = tip) {
    return greenMain(repo, route => {
      if (route.includes("/4/jobs?")) return JSON.stringify(first);
      if (route.includes("/5/jobs?")) return JSON.stringify(second);
      const params = new URLSearchParams(route.split("?")[1]), event = params.get("event");
      const all = params.get("head_sha") === last ? runs : [push, hourly];
      return JSON.stringify(list(all.filter(r => !event || r.event === event)));
    }, 3).sha;
  }
  const atTip = [push, release], mixed = jobs({ ...windows, conclusion: "success" }, tried);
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
