// #2613: a project following main must not take a commit with a failed Windows check, even when its push passed.
import assert from "node:assert/strict";
import { CORE } from "../scripts/core-address.mjs";
import { greenMain, OWN } from "../scripts/releases.mjs";
import { TESTS } from "../scripts/full-tests.mjs";
import { scratchCore } from "../scripts/releases-scratch.mjs";
import { removeScratch } from "../scripts/scratch-core.mjs";

const { tmp, fetched, c4, c3 } = scratchCore("main-checks-"), dir = fetched();
const push = { path: TESTS, event: "push", status: "completed", conclusion: "success" };
const hourly = { ...push, event: "schedule", id: 4 };
const failed = { ...hourly, conclusion: "failure" };
const release = { ...failed, path: OWN };
const cut = { name: "release", status: "completed", conclusion: "failure" };
const windows = { ...cut, name: "upgrade (windows-latest, older-npm, main)" };
const list = workflow_runs => ({ total_count: workflow_runs.length, workflow_runs });

// The tip has the runs given. Its parent has a green push alone. Match the host's event filter on each call.
function selected(runs, jobs, more = 0) {
  return greenMain(dir, route => {
    if (route === `repos/${CORE}/actions/runs/4/jobs?per_page=100`) return JSON.stringify(jobs);
    const [path, query] = route.split("?"), params = new URLSearchParams(query);
    if (path !== `repos/${CORE}/actions/runs` || params.get("branch") !== "main") throw new Error(route);
    const sha = params.get("head_sha"), event = params.get("event");
    const all = sha === c4 ? runs : sha === c3 ? [push] : [];
    const data = list(all.filter(r => !event || r.event === event));
    if (sha === c4 && event !== "push") data.total_count += more;
    return JSON.stringify(data);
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
  console.log("ok   main's green commits include the Windows checks that ran on them");
} finally { removeScratch(tmp); }
