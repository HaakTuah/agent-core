// #3046: an incomplete Actions listing must never become a pruning record.
import assert from "node:assert/strict";
import { counts, runsRead } from "../scripts/pruning-read.mjs";

const from = "2026-12-17T00:00:00Z", to = "2026-12-18T00:00:00Z";
const path = ".github/workflows/demo.yml", key = path + "#Test";
const pass = { id: 42, path, status: "completed", conclusion: "success", run_attempt: 1, created_at: "2026-12-17T00:30:00Z" };
const fail = { ...pass, conclusion: "failure" };
const job = { id: 7, run_attempt: 1, status: "completed", conclusion: "failure", steps: [{ name: "Test", conclusion: "failure" }] };
const runs = (workflow_runs, total_count = workflow_runs.length) => ({ workflow_runs, total_count });
const jobs = (rows, total_count = rows.length) => ({ jobs: rows, total_count });
const hundred = row => Array.from({ length: 100 }, (_, i) => ({ ...row, id: i + 1 }));
function read(pages, options) {
  const calls = [];
  const gh = route => {
    assert.ok(pages.length, "unexpected lookup " + route);
    calls.push(route);
    assert.match(route, /&per_page=100&page=\d+$/u);
    if (route.includes("/jobs?")) assert.match(route, /\/jobs\?filter=all&/u);
    return JSON.stringify(pages.shift());
  };
  const result = runsRead({ repo: "demo/core", from, to, known: new Set([key]), steps: {}, gh, ...options });
  assert.equal(pages.length, 0);
  return { ...result, calls };
}
const badRuns = /workflow_runs.*--record/u, badJobs = /jobs.*--record/u;
assert.throws(() => read([runs([pass], 2)]), badRuns);
assert.throws(() => read([runs([pass, pass])]), badRuns);
assert.throws(() => read([runs([fail, fail]), jobs([job]), jobs([job])]), badRuns);
assert.deepEqual(read([runs([pass])]).fired, {});
assert.deepEqual(read([runs([])]).fired, {});

for (const [row, wrap, prefix, error] of [[pass, runs, [], badRuns], [job, jobs, [runs([fail])], badJobs]]) {
  const full = hundred(row), next = { ...row, id: 101 };
  for (const total of [0, 2, -1, null, "1", 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => read([...prefix, wrap([row], total)]), error);
  for (const id of [0, -1, undefined, null, "../x", "<b>", Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => read([...prefix, wrap([{ ...row, id }])]), error);
  assert.throws(() => read([...prefix, wrap([row, row])]), error);
  assert.throws(() => read([...prefix, wrap([...full, next])]), error);
  assert.throws(() => read([...prefix, wrap(full, 101), wrap([row], 101)]), error);
  assert.throws(() => read([...prefix, wrap(full, 102), wrap([next], 101)]), error);
  assert.throws(() => read([...prefix, wrap(full, 101), wrap([], 101)]), error);
  assert.throws(() => read([...prefix, wrap(full, 101), { [prefix.length ? "jobs" : "workflow_runs"]: [next] }]), error);
  assert.equal(read([...prefix, wrap(full)]).calls.length, prefix.length + 1);
  const complete = read([...prefix, wrap(full, 101), wrap([next], 101)]);
  assert.match(complete.calls.at(-1), /&page=2$/u);
  if (prefix.length) assert.equal(complete.fired[key], 101);
}
await assert.rejects(counts({ repo: "demo/core", from, to, requireTotals: true,
  gh: () => JSON.stringify({ workflow_runs: [] }) }), badRuns);
const at = ms => "2026-12-17T00:30:00." + ms + "Z";
const within = read([runs(["099", "100", "199", "200"].map((ms, i) => ({ ...fail, id: i + 1, created_at: at(ms) }))),
  jobs([{ ...job, run_id: 2 }]), jobs([{ ...job, id: 8, run_id: 3 }])], { from: at("100"), to: at("200"), requireTotals: true });
assert.equal(within.fired[key], 2);
assert.match(within.calls[1], /runs\/2\/jobs/u);
assert.match(within.calls[2], /runs\/3\/jobs/u);
const retry = { ...pass, run_attempt: 2 };
assert.equal(read([runs([retry]), jobs([job, { ...job, id: 8, run_attempt: 2 }])]).fired[key], 2);
assert.throws(() => read([{ workflow_runs: [pass] }], { requireTotals: true }), badRuns);
assert.throws(() => read([runs([fail]), { jobs: [job] }], { requireTotals: true }), badJobs);
assert.throws(() => read([runs([fail]), jobs(hundred(job), 5001)]), badJobs);
assert.throws(() => read([runs([fail]), jobs([{ ...job, run_id: 43 }])]), badJobs);
assert.throws(() => read([runs([fail]), ...Array(50).fill({ jobs: Array(100).fill({ steps: [] }) })]), badJobs);

// The record needs each job once over the entire span and evidence of each attempt.
const strict = (...pages) => read(pages, { requireTotals: true });
const linked = { ...job, run_id: 42 }, other = { ...job, run_id: 43 };
const pair = runs([fail, { ...fail, id: 43 }]);
assert.throws(() => strict(pair, jobs([linked]), jobs([other])), badJobs);
assert.throws(() => strict(pair, jobs([job]), jobs([job])), badJobs);
assert.equal(strict(pair, jobs([linked]), jobs([{ ...other, id: 8 }])).fired[key], 2);
for (const change of [{ run_id: undefined }, { run_attempt: 2 }, { run_attempt: 0 }, { steps: undefined }, { steps: {} }])
  assert.throws(() => strict(runs([fail]), jobs([{ ...linked, ...change }])), badJobs);
for (const path of [undefined, " ", 5]) assert.throws(() => strict(runs([{ ...fail, path }])), badRuns);
for (const run_attempt of [undefined, null, "2", -1, 1.5])
  assert.throws(() => strict(runs([{ ...pass, run_attempt }])), badRuns);
const later = { ...linked, id: 8, run_attempt: 2, conclusion: "success", steps: [] };
for (const list of [[], [later], [linked], [linked, { ...later, run_attempt: undefined }]])
  assert.throws(() => strict(runs([retry]), jobs(list)), badJobs);
assert.equal(strict(runs([retry]), jobs([later, linked])).fired[key], 1);
assert.deepEqual(strict(runs([{ ...pass, conclusion: "skipped" }])).fired, {});
assert.deepEqual(strict(runs([{ ...fail, conclusion: "cancelled" }]), jobs([])).fired, {});
assert.deepEqual(strict(runs([fail]), jobs([{ ...linked, steps: [] }])).fired, {});
assert.deepEqual(strict(runs([fail]), jobs([{ ...linked, conclusion: "skipped", steps: undefined }])).fired, {});

// A single day can exceed the 1,000-result search limit. Split by whole UTC seconds.
// Each parent response has only its first page. Jobs must be fetched once per selected run.
const n = 1001, noon = "2026-12-17T12:00:00Z", before = "2026-12-17T11:59:59Z";
const rows = Array.from({ length: n }, (_, i) => ({ ...([499, 500].includes(i) ? fail : pass), id: i + 1, created_at: i < 500 ? before : noon }));
const parent = runs(rows.slice(-100), n);
const pages = list => Array.from({ length: Math.ceil(list.length / 100) }, (_, i) => runs(list.slice(i * 100, i * 100 + 100), list.length));
const left = pages(rows.slice(0, 500)), right = pages(rows.slice(500));
for (const change of [{ run_attempt: 2, conclusion: "failure" }, { status: "in_progress", conclusion: null },
  { run_attempt: 2 }, { path: "other" }, { conclusion: "failure" }]) {
  const moved = runs([{ ...rows.at(-1), ...change }, ...rows.slice(-100, -1)], n);
  assert.throws(() => strict(moved, ...left, ...right), badRuns);
}
assert.equal(strict(parent, ...left, ...right, jobs([{ ...job, run_id: 500 }]), jobs([{ ...job, id: 8, run_id: 501 }])).fired[key], 2);
const split = read([parent, ...left, ...right, jobs([job]), jobs([{ ...job, id: 8 }])]);
assert.equal(split.fired[key], 2);
assert.ok(split.calls[1].includes("created=" + from + ".." + before));
assert.ok(split.calls[6].includes("created=" + noon + "..2026-12-17T23:59:59Z"));
assert.throws(() => read([parent, ...left, ...pages(rows.slice(501))]), badRuns);
assert.throws(() => read([parent, ...left, ...pages([{ ...rows[500], id: 1 }, ...rows.slice(501)])]), badRuns);
assert.throws(() => read([parent], { to: "2026-12-17T00:00:01Z" }), badRuns);
assert.equal(read(pages(rows.slice(1).map(row => ({ ...row, conclusion: "success" }))), { requireTotals: true }).calls.length, 10);
assert.throws(() => read([parent, ...left, ...pages([...rows.slice(500, -1), { ...pass, id: 1002, created_at: noon }])]), badRuns);
assert.throws(() => read([parent, ...left, ...pages([{ ...rows[500], created_at: before }, ...rows.slice(501)])]), badRuns);

// A broad total can saturate at 2,500 even though both halves together contain more.
const quarter = i => Array.from({ length: 750 }, (_, j) => ({ ...pass, id: 750 * i + j + 1,
  created_at: "2026-12-17T" + ["00", "06", "12", "18"][i] + ":00:00Z" }));
const half = i => [runs(quarter(i).slice(0, 100), 1500), ...pages(quarter(i)), ...pages(quarter(i + 1))];
const wide = total => [runs(quarter(0).slice(0, 100), total), ...half(0), ...half(2)];
assert.equal(read(wide(2500), { requireTotals: true }).calls.length, 35);
assert.throws(() => read(wide(2499)), badRuns);
assert.throws(() => read(wide(3001)), badRuns);
console.log("ok   pruning refuses partial and repeated Actions pages, preserving distinct attempts and split intervals");
