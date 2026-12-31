// #2697. The same PR head can have expected draft tests, failed verification and a later pass.
import assert from "node:assert/strict";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { coreText } from "../scripts/own-read.mjs";
import { pullLists } from "../scripts/tests-parts.mjs";
import { readyEvidence } from "../scripts/ready-evidence.mjs";

const head = "a".repeat(40), base = "b".repeat(40);
const args = ["--repo", CORE, "--pr", "44", "--head", head, "--base", base, "--authority", "assigned issue #23", "--local", "unit and before-ready passed"];
const message = "a draft is not tested here (#733, point 2), so this check stands failed on its head. Mend: run the suites the change reaches in your own working copy, then mark the pull request ready, which starts this run again";
const workflow = coreText(".github/workflows/tests.yml");
const annotations = [message, "Process completed with exit code 1."].map(message => ({ message, annotation_level: "failure" }));
const repository = { id: CORE_ID, full_name: CORE };
const at = s => `2026-01-01T00:00:${String(s).padStart(2, "0")}Z`;
const event = (name, second) => ({ event: name, created_at: at(second) });
const history = "issues/44/events?per_page=100";
const pull = { number: 44, created_at: at(0), state: "open", draft: true, head: { sha: head, repo: repository }, base: { sha: base, repo: repository } };
const page = (key, rows) => ({ total_count: rows.length, [key]: rows });

const lists = pullLists(workflow);
const executed = [
  ...lists.suites.map(({ os, parts }) => "suites (" + [os, parts].join(", ") + ")"),
  ...lists.upgrade.map(({ os, part }) => (part === "staged" ? "staged" : "upgrade") + " (" + [os, part].join(", ") + ")"),
];

function sample(number, draft, failed = false) {
  const run = {
    id: number, run_number: number, created_at: at(number * 10), run_attempt: 1, path: ".github/workflows/tests.yml", event: "pull_request", check_suite_id: number + 10,
    head_sha: head, repository, head_repository: repository, pull_requests: [pull], status: "completed", conclusion: draft || failed ? "failure" : "success",
  };
  const suites = draft ? ["suites (${{ matrix.os }})", "${{ 'staged' || 'upgrade' }}"] : executed;
  const jobs = ["tests", ...suites, "pick", "moved"].map((name, i) => ({
    id: number * 100 + i, name, head_sha: head, run_id: number, run_attempt: 1, status: "completed",
    conclusion: i === 0 ? run.conclusion : draft || i > suites.length ? "skipped" : failed && i === 1 ? "failure" : "success",
  }));
  const checks = jobs.map(job => ({
    ...job, app: { slug: "github-actions", id: 15368 }, check_suite: { id: run.check_suite_id },
    output: { annotations_count: job.conclusion === "failure" ? 2 : 0 },
  }));
  return { run, jobs, checks };
}

function fixture(draft = true, failed = false) {
  const older = sample(1, true), latest = sample(2, draft, failed);
  const routes = {
    [history]: [event("ready_for_review", 12)],
    "pulls/44": { ...pull, draft },
    [`actions/workflows/tests.yml/runs?event=pull_request&head_sha=${head}&per_page=100`]: page("workflow_runs", [latest.run, older.run]),
    "actions/runs/2/jobs?filter=latest&per_page=100": page("jobs", latest.jobs),
    [`commits/${head}/check-runs?filter=latest&per_page=100`]: page("check_runs", [...older.checks, ...latest.checks]),
    "check-runs/200/annotations?per_page=100": structuredClone(annotations),
  };
  return { ...latest, routes, read: (a = args) => readyEvidence(a, route => routes[route]) };
}

const expected = "draft, tests expected";
function withheld() {
  const f = fixture();
  f.run.conclusion = "success";
  f.jobs[0].name = f.checks[0].name = expected;
  f.jobs[0].conclusion = f.checks[0].conclusion = "skipped";
  f.checks[0].output.annotations_count = 0;
  delete f.routes["check-runs/200/annotations?per_page=100"];
  return f;
}

const pending = withheld().read();
assert.equal(pending.state, "unexecuted", "only a distinct, skipped draft job leaves verification expected");
assert.match(pending.lines.join("\n"), /draft, tests expected/u);
// GitHub returned the unevaluated gate expression without delimiters on the skipped run of #2909.
const literal = "github.event_name == 'pull_request' && github.event.pull_request.draft && 'draft, tests expected' || github.event_name == 'workflow_dispatch' && inputs.only != '' && 'tests, only the parts named' || 'tests'";
const skipped = withheld();
skipped.run.conclusion = "skipped";
for (const [index, name] of [literal,
  "suites (${{ matrix.os }}, ${{ matrix.parts }}${{ (((matrix.node == '.node-least') && ', the least Node') || '') }})",
  "${{ (((((matrix.os == 'windows-latest') || (matrix.part == 'staged'))) && 'staged') || 'upgrade') }} (${{ matrix.os }}, ${{ matrix.part }})",
].entries()) skipped.jobs[index].name = skipped.checks[index].name = name;
assert.equal(skipped.read().state, "unexecuted", "all five jobs skipped, required gate absent");
for (const other of [literal + " ", "prefix " + literal, literal.replace("pull_request", "push"), "tests"]) {
  skipped.jobs[0].name = skipped.checks[0].name = other;
  assert.equal(skipped.read().state, "unresolved", "a lookalike or skipped required check gives no proof");
}
skipped.jobs[0].name = skipped.checks[0].name = literal;
skipped.routes["pulls/44"].draft = false;
assert.equal(skipped.read().state, "unresolved", "a skipped draft gate cannot count after readiness");
const draft = fixture().read();
assert.equal(draft.state, "unexecuted", draft.lines.join("\n"));
assert.match(draft.lines.join("\n"), /assigned issue #23[\s\S]*unit and before-ready passed/u);
assert.equal(fixture(false, true).read().state, "failure");
assert.equal(fixture(false).read().state, "success");
assert.match(fixture(false).read().lines.join("\n"), /Run created .*00:00:20Z .*00:00:12\.000Z/u);

assert.match(draft.lines.join("\n"), /Run 2, attempt 1[\s\S]*job 200[\s\S]*did not run/u);
assert.ok(draft.lines.includes(`${CORE}#44 head ${head} base ${base}`));
const held = fixture().read([...args, "--hold", "owner reserved promotion"]);
assert.match(held.lines.join("\n"), /Hold: owner reserved promotion[\s\S]*Do not take[\s\S]*approvals still apply/u);
const mark = "check-runs/200/annotations?per_page=100";
const changed = { ...pull, draft: false };
const cases = {
  "already ready, previous draft result still visible": f => { f.routes["pulls/44"] = changed; },
  "closed": f => { f.routes["pulls/44"].state = "closed"; },
  "wrong PR": f => { f.run.pull_requests = [{ ...pull, number: 45 }]; },
  "wrong base": f => { f.routes["pulls/44"].base = { ...pull.base, sha: head }; },
  "wrong host repository": f => { f.run.repository = { ...repository, id: 55 }; },
  "conflicting source": f => { f.run.head_repository = { id: 55 }; },
  "stale run even when the linked PR now points to the new head": f => { f.run.head_sha = base; },
  "old job": f => { f.jobs[1].head_sha = base; },
  "wrong event": f => { f.run.event = "push"; },
  "wrong workflow": f => { f.run.path = ".github/workflows/build.yml"; },
  "mixed attempts": f => { f.jobs[1].run_attempt++; },
  "invalid attempt": f => { for (const row of [f.run, ...f.jobs, ...f.checks]) row.run_attempt = 0; },
  "invalid suite": f => { f.run.check_suite_id = 0; for (const c of f.checks) c.check_suite.id = 0; },
  "unrelated run": f => { f.jobs[0].run_id++; },
  "check from another suite": f => { f.checks[0].check_suite.id++; },
  "same name, different app": f => { f.checks[0].app.id++; },
  "pending new run": f => { f.run.status = "in_progress"; },
  "tied runs": f => { f.run.run_number = 1; },
  "duplicate job id": f => { f.jobs[1].id = f.jobs[0].id; },
  "conflicting check": f => { f.checks[2].conclusion = "failure"; },
  "partial jobs": f => { f.jobs.pop(); },
  "missing marker": f => { f.routes[mark].shift(); },
  "similar marker": f => { f.routes[mark][0].message += "."; },
  "wrong severity": f => { f.routes[mark][0].annotation_level = "notice"; },
  "another failure": f => { f.routes[mark].push({ annotation_level: "failure", message: "fault" }); },
  "annotations truncated": f => { f.checks[0].output.annotations_count++; },
  "cancellation": f => { f.jobs[1].conclusion = f.checks[1].conclusion = "cancelled"; },
  "job past limit": f => { f.jobs[1].name = f.checks[1].name = "x".repeat(513); },
  "number out of range": f => { f.run.id = 2 ** 53; },
  "wrong type": f => { f.routes["pulls/44"].draft = "true"; },
  "nothing": f => { f.routes["pulls/44"] = null; },
};
for (const [name, change] of Object.entries(cases)) {
  const f = fixture();
  change(f);
  assert.equal(f.read().state, "unresolved", name);
}
const changedDuringRead = fixture();
let reads = 0;
assert.equal(readyEvidence(args, route => route === "pulls/44" && reads++ ? changed : changedDuringRead.routes[route]).state, "unresolved");
const annotationFault = readyEvidence(args, route => {
  if (route === mark) throw new Error("sensitive error");
  return changedDuringRead.routes[route];
});
assert.equal(annotationFault.state, "unresolved");
assert.doesNotMatch(annotationFault.lines.join("\n"), /sensitive/u);

for (const change of [
  f => { f.routes["pulls/44"].draft = false; },
  f => { f.jobs[0].name = f.checks[0].name = "tests"; },
  f => { f.jobs[1].name = f.checks[1].name = "tests"; },
  f => { f.jobs[0].name = f.checks[0].name += " "; },
  f => { f.run.conclusion = "cancelled"; },
  f => { f.jobs[1].conclusion = f.checks[1].conclusion = "success"; },
  f => { f.checks[0].output.annotations_count++; },
]) {
  const f = withheld();
  change(f);
  assert.equal(f.read().state, "unresolved", String(change));
}
const withheldFailure = withheld();
withheldFailure.jobs[1].conclusion = withheldFailure.checks[1].conclusion = "failure";
assert.equal(withheldFailure.read().state, "failure", "the expected marker cannot excuse an actual failure");

function lifecycle(events) {
  const f = fixture(false);
  f.routes[history] = events;
  return f.read().state;
}
assert.equal(lifecycle([]), "success", "opened ready, no later transition");
assert.equal(lifecycle([event("closed", 5), event("reopened", 15)]), "success");
const redraft = [event("ready_for_review", 12), event("convert_to_draft", 14)];
assert.equal(lifecycle([...redraft, event("ready_for_review", 18)]), "success", "the newest run is after the second ready event");
for (const historyCase of [
  null, [null], [{}], [event("<b>", 14)], [event("../events", 14)], [event("a".repeat(65), 14)], [{ event: "ready_for_review", created_at: "2026-02-30T00:00:01Z" }],
  Array(100).fill(event("assigned", 3)), redraft, [...redraft, event("ready_for_review", 20)],
  [...redraft, event("ready_for_review", 21)], [event("closed", 12)],
  [event("closed", 13), event("reopened", 22)], [event("base_ref_changed", 21)], [event("head_ref_force_pushed", 23)],
]) assert.equal(lifecycle(historyCase), "unresolved", "missing, ambiguous or newer transitions invalidate an older result");
for (const change of [
  f => { f.routes["pulls/44"].draft = true; },
  f => { delete f.run.created_at; },
  f => { f.run.conclusion = "cancelled"; },
  f => { f.run.status = "in_progress"; },
  f => { f.jobs[0].conclusion = f.checks[0].conclusion = "skipped"; },
  f => { f.jobs[1].conclusion = f.checks[1].conclusion = "skipped"; },
  f => { f.jobs[1].conclusion = f.checks[1].conclusion = "cancelled"; },
  f => { f.run.run_attempt++; },
]) {
  const f = fixture(false);
  change(f);
  assert.equal(f.read().state, "unresolved", String(change));
}
const rerun = fixture(false);
rerun.run.run_started_at = at(25);
rerun.run.run_attempt++;
for (const job of rerun.jobs) job.run_attempt++;
rerun.routes[history] = [...redraft, event("ready_for_review", 23)];
assert.equal(rerun.read().state, "unresolved", "rerunning an old workflow run cannot refresh its trigger");
for (const update of [{ run_attempt: 2 }, { id: 3, run_number: 3 }, { status: "queued", conclusion: null }]) {
  const f = fixture(false);
  let listsRead = 0;
  const result = readyEvidence(args, path => {
    if (path.startsWith("actions/workflows/") && listsRead++) return page("workflow_runs", [{ ...f.run, ...update }]);
    return f.routes[path];
  });
  assert.equal(result.state, "unresolved", "a new run or attempt during inspection invalidates the earlier success");
}

const active = fixture(false, true);
active.run.status = "in_progress";
active.run.conclusion = null;
active.jobs.shift();
active.routes["actions/runs/2/jobs?filter=latest&per_page=100"].total_count--;
const activeChecks = active.routes[`commits/${head}/check-runs?filter=latest&per_page=100`];
activeChecks.check_runs = activeChecks.check_runs.filter(c => c.id !== 200);
activeChecks.total_count--;
active.jobs[1].status = active.checks[2].status = "in_progress";
active.jobs[1].conclusion = active.checks[2].conclusion = null;
assert.equal(active.read().state, "failure", "report a verified failure before the gate starts");
assert.match(active.read().lines.join("\n"), /unfinished[\s\S]*Failed jobs: 201/u);
active.jobs[0].head_sha = base;
assert.equal(active.read().state, "unresolved", "a different revision's failure cannot stand for this run");
const broken = fixture(false, true);
broken.run.conclusion = "cancelled";
assert.equal(broken.read().state, "failure", "an actual suite failure survives cancellation of the overall run");
assert.match(broken.read().lines.join("\n"), /Failed jobs: 201/u);
for (const status of ["failure", "timed_out", "startup_failure", "success"]) {
  const f = fixture();
  f.jobs[1].conclusion = f.checks[1].conclusion = status;
  assert.equal(f.read().state, "failure", "a red gate with a job that ran cannot use the draft exception");
}
for (const draftMode of [false, true]) {
  const f = fixture(draftMode);
  const removed = f.jobs.splice(1, 1)[0];
  const jobs = f.routes["actions/runs/2/jobs?filter=latest&per_page=100"];
  jobs.total_count--;
  const checks = f.routes[`commits/${head}/check-runs?filter=latest&per_page=100`];
  checks.check_runs = checks.check_runs.filter(c => c.id !== removed.id);
  checks.total_count--;
  assert.equal(f.read().state, "unresolved", "even matching totals cannot replace missing core suites");
}

const badArgs = [
  args.slice(0, -2), [...args, "--pr", "44"], [...args, "--workflow", "../build.yml"],
  [...args, "--marker", "any failure"], [...args, "--hold", " "], [...args, "--unknown"],
];
for (const arg of ["../<script>", "../path", "x".repeat(513), "bad\n::error::", ""]) {
  badArgs.push(args.map(v => v === CORE ? arg : v));
}
let calls = 0;
for (const bad of badArgs) assert.equal(readyEvidence(bad, () => calls++).state, "unresolved");
assert.equal(calls, 0, "invalid input made no call");

// A project with its own workflow, exact marker and a single differently named verification job.
const repo = { full_name: "example/project", id: 22 };
function projectCase(draftMode, source) {
  const { run, jobs, checks } = sample(2, draftMode);
  run.repository = repo;
  run.head_repository = { ...source };
  run.pull_requests = [{ number: 44, base: { sha: base, repo: { id: 22 } }, head: { sha: head, repo: { id: source.id } } }];
  run.path = ".github/workflows/verify.yml";
  jobs[0].name = checks[0].name = "gate";
  jobs[1].name = checks[1].name = "compiler";
  for (const check of checks) check.pull_requests = [];
  const jobPath = "actions/runs/2/jobs?filter=latest&per_page=100";
  const checkPath = `commits/${head}/check-runs?filter=latest&per_page=100`;
  const runPath = `actions/workflows/verify.yml/runs?event=pull_request&head_sha=${head}&per_page=100`;
  const routes = {
    [history]: [event("ready_for_review", 12)],
    "pulls/44": { ...pull, draft: draftMode, base: { sha: base, repo }, head: { sha: head, repo: { ...source } } },
    [runPath]: page("workflow_runs", [run]),
    [jobPath]: page("jobs", jobs.slice(0, 2)),
    [checkPath]: page("check_runs", checks.slice(0, 2)),
    [mark]: [{ ...annotations[0], message: "Draft only" }, annotations[1]],
  };
  const project = ["--repo", repo.full_name, ...args.slice(2), "--workflow", "verify.yml", "--gate", "gate", "--marker", "Draft only"];
  const read = (a = project) => readyEvidence(a, route => routes[route]);
  const report = read();
  assert.equal(report.state, draftMode ? "unexecuted" : "success", `source ${source.id}, draft ${draftMode}`);
  if (draftMode) {
    run.conclusion = "skipped";
    jobs[0].name = checks[0].name = "compiler expected";
    jobs[0].conclusion = checks[0].conclusion = "skipped";
    checks[0].output.annotations_count = 0;
    assert.equal(read().state, "unresolved");
    assert.equal(read([...project, "--expected", jobs[0].name]).state, "unexecuted");
    jobs[0].name = checks[0].name = literal;
    assert.equal(read().state, "unresolved", "core expression is scoped to the core");
    assert.equal(read([...project, "--expected", literal]).state, "unexecuted");
    run.pull_requests = [];
    assert.equal(read([...project, "--expected", literal]).state, "unresolved");
    return;
  }
  // Same commit, but incomplete or conflicting proof on the first or second read.
  const older = { ...sample(1, false).run, path: run.path, repository: repo, head_repository: { ...repo },
    pull_requests: [{ ...run.pull_requests[0], number: 45, head: { sha: head, repo: { id: 22 } } }] };
  const otherBase = "c".repeat(40);
  const differentBranch = structuredClone(older);
  differentBranch.pull_requests[0].base.sha = otherBase;
  function changedRun(change, when = 1, subject = run) {
    let seen = 0;
    return readyEvidence(project, path => {
      if (path !== runPath || ++seen !== when) return routes[path];
      const copy = structuredClone(subject);
      change(copy, copy.pull_requests[0]);
      return page("workflow_runs", subject === run ? [copy] : [run, copy]);
    });
  }
  const empty = r => { r.pull_requests = []; };
  const missing = changedRun(empty);
  assert.equal(missing.state, "unresolved");
  assert.ok(missing.lines.includes(`PR repository IDs: destination 22, source ${source.id}.`));
  assert.match(missing.lines.join("\n"), /unique matching PR association/u);
  assert.doesNotMatch(missing.lines.join("\n"), /other\/project/u);
  const conflicts = [
    empty, r => { r.pull_requests.push({ ...r.pull_requests[0], number: 45 }); },
    r => { r.pull_requests = { ...r.pull_requests, length: 1 }; }, r => { r.repository.full_name += "x"; },
    r => { r.head_repository = null; }, r => { r.head_repository.id++; },
    r => { r.repository.id++; }, (r, p) => { p.head.repo = null; }, (r, p) => { p.head.repo.id++; },
    (r, p) => { p.base.repo.id++; }, (r, p) => { p.base.sha = head; }, (r, p) => { p.head.sha = base; },
  ];
  const disputed = [
    r => { r.path += "x"; }, r => { r.run_number = 2; }, r => { r.run_number = 3; }, r => { r.run_number = 3; empty(r); },
  ];
  if (source.id !== repo.id) disputed.push(...conflicts,
    (r, p) => { delete p.base.sha; }, (r, p) => { p.base.sha = "x".repeat(40); },
    (r, p) => { p.base.sha = [otherBase]; }, (r, p) => { p.base.sha = otherBase + "c"; },
    (r, p) => { p.number = 44; }, (r, p) => { p.number = 0; }, (r, p) => { r.head_repository.id = p.head.repo.id = 0; },
    r => { r.run_attempt = 0; }, r => { r.check_suite_id = 0; });
  for (const when of [1, 2]) {
    for (const change of conflicts) assert.equal(changedRun(change, when).state, "unresolved", String(change));
    for (const change of disputed) assert.equal(changedRun(change, when, older).state, "unresolved", String(change));
    assert.equal(changedRun((r, p) => { p.base.sha = otherBase; }, when).state, "unresolved", "the latest PR needs the requested base");
    assert.equal(changedRun(r => { r.run_number = 3; }, when, differentBranch).state, "unresolved", "no fallback past a newer PR on another base");
  }
  const invalid = structuredClone(routes);
  const badRun = invalid[runPath].workflow_runs[0];
  invalid["pulls/44"].base.repo.id = badRun.repository.id = badRun.pull_requests[0].base.repo.id = 0;
  assert.equal(readyEvidence(project, path => invalid[path]).state, "unresolved", "invalid destination throughout");
  for (const change of [
    p => { p.head.repo.id = 55; }, p => { p.base.repo.id = 55; },
    p => { p.head.sha = base; }, p => { p.base.repo.full_name += "x"; },
  ]) {
    let seen = 0;
    const moved = readyEvidence(project, path => {
      if (path !== "pulls/44" || !seen++) return routes[path];
      const copy = structuredClone(routes[path]);
      change(copy);
      return copy;
    });
    assert.equal(moved.state, "unresolved", String(change));
  }
  jobs[1].conclusion = checks[1].conclusion = "skipped";
  assert.equal(read().state, "unresolved");

  // Synthetic attempts on one run and revision. Only matching jobs and checks prove execution.
  run.triggering_actor = { id: 71 };
  run.conclusion = "action_required";
  routes[jobPath] = page("jobs", []);
  routes[checkPath] = page("check_runs", []);
  assert.equal(read().state, "unresolved", "awaiting approval");
  run.triggering_actor = { id: 72 };
  const outcomes = [];
  for (const conclusion of ["failure", "success"]) {
    run.conclusion = conclusion;
    const run_attempt = ++run.run_attempt;
    assert.equal(read().state, "unresolved", "missing or previous attempt's jobs");
    const current = (row, i) => ({ ...row, id: run_attempt * 100 + i, run_attempt, conclusion });
    routes[jobPath] = page("jobs", jobs.slice(0, 2).map(current));
    routes[checkPath] = page("check_runs", checks.slice(0, 2).map(current));
    const result = read();
    assert.equal(result.state, conclusion);
    routes[runPath] = page("workflow_runs", [older, run]);
    assert.equal(read().state, conclusion, `source ${source.id}, older PR 45 from 22`);
    routes[runPath] = page("workflow_runs", [differentBranch, run]);
    outcomes.push(read().state);
    routes[runPath] = page("workflow_runs", [run]);
    if (conclusion === "failure") assert.match(result.lines.join("\n"), /Failed jobs: 201/u);
    assert.equal(changedRun(empty).state, "unresolved", `${conclusion} without a PR link`);
  }
  assert.deepEqual(outcomes, ["failure", "success"], `source ${source.id}, older PR 45 from 22 on a different base`);
}
for (const source of [repo, { full_name: "other/project", id: 33 }]) {
  projectCase(false, source);
  projectCase(true, source);
}
for (const id of [undefined, null, "33", 0, -1, 2 ** 53]) {
  let reads = 0;
  const result = readyEvidence(args, () => {
    reads++;
    return { ...pull, head: { sha: head, repo: { id } } };
  });
  assert.equal(result.state, "unresolved");
  assert.equal(reads, 1, "require a positive safe source ID on the PR");
}
assert.ok(workflow.includes(expected), "the alternate name still matches the workflow");
console.log("ok   draft, ready, failure, success, holds, project gate and incomplete evidence");
