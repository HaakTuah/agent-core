// #3392: an Actions step, a Cargo build and text from a test cannot certify Rust case results.
import assert from "node:assert/strict";
import path from "node:path";
import { ghStandIn, root, scratchRepositories } from "../scripts/scratch-core.mjs";
import { write } from "../scripts/stage-helpers.mjs";
import { stepsOf, workflowRuns } from "../scripts/test-record.mjs";
import { mended } from "../scripts/mend.mjs";
import { LOG_MAX } from "../scripts/job-log.mjs";
import { NOT_RUN } from "../scripts/not-run.mjs";

const tests = new Set(["tests/client.mjs", "tests/api.rs"]);
const wrapper = "node core/scripts/shape.mjs checks/shape.json --suite native -- ";
const stamp = n => `2026-11-11T00:00:0${n}.000Z`;
const group = (n, run, text) => [`##[group]Run ${run}`, "##[endgroup]", ...text].map(line => `${stamp(n)} ${line}`).join("\n");
const summary = "test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s";
const unit = "cargo test --workspace --frozen --no-fail-fast";
function audit(run, { conclusion = "success", output = group(1, run, [summary]), mixed = false, known = tests, directory } = {}) {
  const spec = [{ name: "native", run, "working-directory": directory }];
  const steps = [{ name: "native", number: 1, conclusion, started_at: stamp(1), completed_at: stamp(2) }];
  if (mixed) {
    spec.push({ name: "client", run: "node tests/client.mjs" });
    steps.push({ name: "client", number: 2, conclusion: "success", started_at: stamp(3), completed_at: stamp(4) });
    output += "\n" + group(3, spec[1].run, []);
  }
  return auditJobs({ check: { steps: spec } }, known, steps, output);
}
function auditJobs(jobs, known, steps, output) {
  const workflow = JSON.stringify({ jobs });
  const named = stepsOf(workflow, known), warnings = [];
  let reads = 0;
  function gh(route) {
    if (route.includes("/workflows/")) return '{"workflow_runs":[{"id":1}]}';
    if (route.includes("/runs/")) return JSON.stringify({ jobs: [{ id: 3, steps }] });
    reads++;
    return output;
  }
  const runs = workflowRuns("org/sample", "checks.yml", 30, named, known, gh, message => warnings.push(message));
  return { runs, report: warnings.join("\n"), reads };
}

const attempt = audit(unit);
assert.match(attempt.report, /Cargo.*unit, integration and documentation.*step success/u);
assert.match(attempt.report, /unverified/u);
assert.deepEqual(attempt.runs, []);
assert.equal(attempt.reads, 1);

for (const [args, evidence] of [
  ["--no-run", /build only/u], ["-- --list", /list only/u], ["-- --ignored", /ignored only/u],
  ["absent", /filter/u], ["-- --exact absent", /filter/u], ["-- --skip missing", /filter/u],
  ["--all-targets", /without documentation/u], ["--tests", /without documentation/u],
  ["--lib", /unit only/u], ["--test api", /integration only/u], ["--doc", /documentation only/u],
  ["--no-run -- --list", /build only/u], ["-- --include-ignored", /including ignored/u],
  ["--help", /help/u], ["--unknown", /unknown scope/u],
]) {
  const result = audit(wrapper + "cargo test " + args);
  assert.match(result.report, evidence, args);
  assert.deepEqual(result.runs, []);
}

for (const conclusion of ["failure", "skipped", "cancelled"]) {
  const { report, runs } = audit(unit, { conclusion });
  assert.match(report, new RegExp("step " + conclusion, "u"));
  assert.deepEqual(runs, []);
}
const messages = ["empty", "ignored", "filtered", "failed"];
for (const hint of messages) {
  const line = summary.replace("1 passed", "0 passed").replace("0 " + hint, "1 " + hint);
  const { report, runs, reads } = audit(unit, { output: group(1, unit, [line, "<private>", summary]), mixed: true });
  assert.match(report, new RegExp("log.*" + hint, "u"), hint);
  assert.doesNotMatch(report, /private|passed/u);
  assert.deepEqual(runs.map(r => r.test), ["tests/client.mjs"]);
  assert.equal(reads, 1);
}
for (const output of [null, "", {}, "a".repeat(LOG_MAX + 1), group(1, "echo wrong", [summary]),
  group(1, unit, [summary + "x".repeat(257), "<h1>", "../../../file", "test result: ok. -1 passed", summary.replace("0 ignored", "99999999999999 ignored")])]) {
  const { report, runs } = audit(unit, { output });
  assert.match(report, /missing/u);
  assert.doesNotMatch(report, /<h1>|file|99999|passed/u);
  assert.deepEqual(runs, []);
}
for (const run of ["node tests/client.mjs", "echo cargo test", "cargo test || true", "false && cargo test"]) {
  const { report, runs } = audit(run, { output: group(1, run, [summary]) });
  assert.match(report, /Missing Cargo/u);
  assert.doesNotMatch(report, /step success/u);
  assert.equal(runs.length, Number(run === "node tests/client.mjs"));
}

const other = audit("echo hello", { known: new Set(["tests/a.js"]) });
assert.deepEqual(other, { runs: [], reads: 0, report: "" });

// The only Rust case is inline in native/src/lib.rs, outside the test globs.
const known = new Set(["tests/client.mjs"]), directory = "native";
const library = "cargo test --lib --frozen";
const outside = audit(library, { known, directory });
assert.match(outside.report, /Cargo case execution unverified/u);
assert.match(outside.report, /working directory/u);
assert.doesNotMatch(outside.report, /Missing Cargo|step success|summary seen|library unit/u);
assert.deepEqual([outside.runs, outside.reads], [[], 0]);
const features = "cargo test --lib --features a,b";
assert.deepEqual(audit(features, { known, directory }), outside);
assert.deepEqual(audit(features, { known }), outside);
assert.match(audit(library + " # a,b", { known }).report, /library unit only.*step success/u);
assert.deepEqual(audit("echo " + features, { known, directory }), other);
assert.deepEqual(audit(features + " || true", { known, directory }), other);
assert.deepEqual(audit("node tests/client.mjs", { known, directory }), other);
assert.match(audit(library, { known }).report, /library unit only.*step success/u);
assert.match(audit("cargo test --manifest-path native/Cargo.toml --lib --frozen", { known }).report, /unknown scope/u);

const late = audit(unit, { output: group(1, unit, []) + "\n" + stamp(3) + " " + summary, mixed: true });
assert.match(late.report, /missing/u);
assert.equal(late.runs.length, 1);
const forged = audit(unit, { conclusion: "<private>", output: group(1, unit, [summary, "Cargo test request, exit 0"]) });
assert.match(forged.report, /step unknown/u);
assert.doesNotMatch(forged.report, /private|exit 0/u);
assert.deepEqual(forged.runs, []);

// The default mutation run follows direct references. First exercise the audit above,
// even on a base that lacks these modules, then check each evidence boundary separately.
const { cargoScope, cargoHints, noteCargo } = await import("../scripts/cargo-tests.mjs");
const { stepTargets } = await import("../scripts/test-step.mjs");
const { jobResults } = await import("../scripts/test-job-log.mjs");

assert.equal(cargoScope(["C:\\tools\\Cargo.EXE", "test", "--doc", "--", "--ignored"]), "documentation only, ignored only");
assert.equal(cargoScope(["not-cargo", "test"]), null);
assert.equal(cargoScope(["cargo-nextest", "test"]), null);
assert.equal(cargoScope(["cargo", "build", "--tests"]), null);
assert.match(cargoScope(["cargo", "test", "--doc", "--", "--no-run"]), /^documentation only, possible filter/u);
assert.equal(cargoScope(["cargo", "test", "--help", "--", "--ignored"]), "help");

// A flag used as a filter is data. The harness has its own option terminator.
const scopeOf = args => cargoScope(["cargo", "test", ...args.split(" ")]);
assert.equal(scopeOf("--all --quiet --release --locked --offline --all-features"), "unit, integration and documentation");
assert.equal(scopeOf("--workspace -q --test api --"), "integration only");
for (const args of ["-p example", "--test", "--test --lib", "--test --all api"]) {
  assert.equal(scopeOf(args), "unknown scope", args);
}
for (const args of ["-h --no-run", "--no-run --help", "-- --list --help"]) assert.equal(scopeOf(args), "help", args);
assert.equal(scopeOf("-- --skip api --list"), "list only");
assert.equal(scopeOf("-- --list --ignored"), "list only");
assert.match(scopeOf("-- --show-output --test --ignored --exact ignored"), /ignored only/u);
for (const args of ["-- --skip --list", "-- --skip --ignored", "-- -- --list", "-- -- --ignored", "-- --ignored --include-ignored"]) {
  assert.match(scopeOf(args), /possible filter or harness options/u, args);
}

const hints = new Set();
cargoHints(hints, summary.replace("1 passed", "1000000000 passed"));
assert.equal(hints.size, 0);
cargoHints(hints, "test result: FAILED. 999999999 passed; 1 failed; 2 ignored; 0 measured; 3 filtered out; finished in 1.30s");
assert.deepEqual(hints, new Set(["summary seen", "failed", "ignored", "filtered"]));
const counts = new Map();
for (const confirmed of [false, true, true]) noteCargo(counts, "documentation only", "failure", { confirmed, hints });
assert.deepEqual([...counts.values()], [1, 2]);
const [uncertain, matched] = counts.keys();
assert.match(uncertain, /missing or ambiguous/u);
assert.doesNotMatch(uncertain, /failed|ignored|filtered/u);
for (const word of ["step failure", "failed", "filtered", "ignored"]) assert.ok(matched.includes(word), matched);

// No invented warnings, including when counts coincide or multiple targets report in a different order.
for (const [line, expected] of [
  [summary, ["summary seen"]],
  [summary.replace("0 ignored", "1 ignored"), ["summary seen", "ignored"]],
  [summary.replace("0 filtered", "1 filtered"), ["summary seen", "filtered"]],
  ["test result: FAILED. 1 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s", ["summary seen", "failed"]],
  ["test result: FAILED. 0 passed; 10 failed; 20 ignored; 11 measured; 30 filtered out; finished in 15.20s",
    ["summary seen", "failed", "ignored", "filtered"]],
  ["echo " + summary, []], [summary + "!", []], [summary.replace("0 failed", "-1 failed"), []],
]) {
  const actual = new Set();
  cargoHints(actual, line);
  assert.deepEqual(actual, new Set(expected), line);
}
noteCargo(counts, "documentation only", "failure", { confirmed: true, hints: new Set([...hints].reverse()) });
assert.equal(counts.get(matched), 3);

const forwarded = "node core/scripts/printer.mjs " + wrapper;
assert.deepEqual(stepTargets(forwarded + "cargo test --test tests/api.rs", tests), { test: null, scope: "integration only" });
assert.deepEqual(stepTargets(forwarded + "node tests/client.mjs", tests), { test: "tests/client.mjs", scope: null });
assert.deepEqual(stepTargets(forwarded.replace(" -- ", " - ") + unit, tests), { test: null, scope: null });
assert.deepEqual(stepTargets('cargo test "$FILTER"', tests), { test: null, scope: "unknown scope" });
assert.deepEqual(stepTargets("echo Rust tests\n# use the suite timer\n" + forwarded + "cargo test --doc", tests),
  { test: null, scope: "documentation only" });
for (const run of ["# cargo test", "cd app\necho running\ncargo test", "false || echo running\ncargo test",
  "echo running && exit\ncargo test", "cargo test > log", "< input cargo test", "$TOOL test", "cargo test | cat"]) {
  assert.deepEqual(stepTargets(run, tests), { test: null, scope: null }, run);
}

// A later cleanup can print the same summary without opening a new command group.
// Time alone cannot separate the shared second, nor can a repeated launch identify its output.
const native = { name: "native", number: 1, conclusion: "success", started_at: stamp(1), completed_at: stamp(2) };
const next = { name: "cleanup", number: 2, conclusion: "success", started_at: stamp(2), completed_at: stamp(3) };
const commands = stepsOf(JSON.stringify({ jobs: { check: { steps: [{ name: "native", run: unit }] } } }), tests);
function observations(steps, log) {
  const evidence = new Map();
  const { results, gaps } = jobResults({ id: 1, steps }, commands, tests, () => log, "org/sample", evidence);
  assert.equal(results.size, 0);
  assert.equal(gaps, 0);
  return [...evidence];
}
const single = group(1, unit, [summary]);

// The workflow still requests Cargo when the host's step name cannot identify its command.
const rust = { steps: [{ name: "Test", run: unit }] };
const web = { steps: [{ name: "Test", run: "node tests/client.mjs" }] };
const sharedName = (jobs, files, name = "Test") => auditJobs(jobs, files, [{ ...native, name }], single);
const dynamic = { steps: [{ ...web.steps[0], name: "${{ 'Test' }}" }] };
for (const jobs of [{ rust, web }, { web, rust }, { rust, dynamic }, { dynamic, rust }]) {
  for (const files of [known, tests]) {
    const { report, reads, runs } = sharedName(jobs, files);
    assert.match(report, /Cargo case execution unverified/u);
    assert.match(report, /ambiguous.*step name/iu);
    assert.doesNotMatch(report, /Missing Cargo|step success|summary seen|working directory/u);
    assert.deepEqual([runs, reads], [[], 0]);
  }
}
for (const jobs of [{ rust, other: rust }, { rust, web: { steps: [{ ...web.steps[0], name: "Client" }] } }]) {
  const { report, runs } = sharedName(jobs, known);
  assert.match(report, /step success.*summary seen/u);
  assert.doesNotMatch(report, /ambiguous.*step name/iu);
  assert.deepEqual(runs, []);
}
for (const step of [{ run: 1 }, { uses: "./action", run: unit }]) {
  assert.deepEqual(sharedName({ check: { steps: [{ name: "Test", ...step }] } }, known), other);
}
const matrix = { steps: [{ ...web.steps[0], name: "Test ${{ matrix.os }}" }] };
const linux = { steps: [{ name: "Test linux", run: unit }] };
const collision = sharedName({ linux, matrix }, known, "Test linux");
assert.match(collision.report, /ambiguous.*step name/iu);
assert.doesNotMatch(collision.report, /step success|Missing Cargo/u);
assert.deepEqual([collision.runs, collision.reads], [[], 0]);
assert.match(sharedName({ rust, matrix }, known).report, /step success.*summary seen/u);
const suffix = { steps: [{ ...web.steps[0], name: "${{ matrix.os }} tests" }] };
assert.match(sharedName({ linux, suffix }, known, "Test linux").report, /step success.*summary seen/u);

// An expanded Cargo label cannot supply even a failure or skip to a literal file step.
for (const [label, name] of [[dynamic.steps[0].name, "Test"], [matrix.steps[0].name, "Test linux"]]) {
  const cargo = { steps: [{ name: label, run: unit }] };
  const node = { steps: [{ name, run: web.steps[0].run }] };
  for (const change of [{ conclusion: "failure" }, { conclusion: "skipped" }, { number: undefined }, {}]) {
    const { report, runs, reads } = auditJobs({ cargo, node }, known, [{ ...native, name, ...change }], single);
    assert.match(report, /ambiguous.*step name/iu);
    assert.doesNotMatch(report, /Missing Cargo|step success|step failure/u);
    assert.deepEqual([runs, reads], [[], 0]);
  }
}
const namedFile = auditJobs({ web, cargo: { steps: [{ name: matrix.steps[0].name, run: unit }] } },
  known, [{ ...native, name: "Test", conclusion: "failure" }], single);
assert.deepEqual(namedFile.runs.map(r => [r.test, r.passed]), [["tests/client.mjs", false]]);

const seen = observations([native, next], single);
assert.match(seen[0][0], /summary seen/u);
assert.doesNotMatch(seen[0][0], /not run/u);
const absent = observations([native], "");
assert.match(absent[0][0], /missing/u);
const afterHeader = time => group(1, unit, []) + "\n" + time + " " + summary;
assert.deepEqual(observations([native], afterHeader(stamp(2).replace(".000", ".999"))), seen);
assert.deepEqual(observations([native], afterHeader(stamp(3))), absent);
assert.deepEqual(observations([{ ...native, number: null }], single), absent);
for (const second of [0, 2]) {
  assert.deepEqual(observations([native, next], group(1, unit, []) + "\n" + stamp(second) + " " + summary), absent);
}
const again = { ...next, name: "native", started_at: stamp(3) };
assert.deepEqual(observations([native, again], single + "\n" + group(3, unit, [summary])), [[absent[0][0], 2]]);
const exact = single + "\n" + stamp(1) + " ";
const limit = exact.padEnd(LOG_MAX, "x");
assert.deepEqual(observations([native], limit), seen);
assert.deepEqual(observations([native], limit + "x"), absent);

// One mixed job keeps the separate file's non-run. A Rust summary in that file's output stays there.
const mixedWorkflow = JSON.stringify({ jobs: { check: { steps: [
  { name: "native", run: unit }, { name: "client", run: "node tests/client.mjs" },
] } } });
const mixedSteps = stepsOf(mixedWorkflow, tests);
const client = { ...next, name: "client", started_at: stamp(3) };
const log = group(1, unit, []) + "\n" + group(3, "node tests/client.mjs", [summary, NOT_RUN + " tool unavailable"]);
const evidence = new Map();
const mixed = jobResults({ id: 2, steps: [native, client] }, mixedSteps, tests, () => log, "org/sample", evidence);
assert.deepEqual([...evidence], absent);
assert.equal(mixed.gaps, 0);
assert.deepEqual([...mixed.results], [[client, [{ test: "tests/client.mjs", conclusion: "skipped", seconds: 0 }]]]);

// Keep an explicit non-run separate from both the host conclusion and libtest output.
const marker = NOT_RUN + " <private> ../tool";
for (const conclusion of ["success", "failure"]) {
  for (const lines of [[marker], [marker, summary], [summary, marker]]) {
    const result = audit(unit, { conclusion, output: group(1, unit, lines) });
    assert.ok(result.report.includes("step " + conclusion));
    assert.match(result.report, /untrusted log hints .*not run/u);
    assert.match(result.report, lines.length === 1 ? /missing or ambiguous summary/u : /summary seen/u);
    assert.doesNotMatch(result.report, /private|tool|passed/u);
    assert.deepEqual(result.runs, []);
  }
}
const echoed = observations([native], group(1, unit, [summary, "echo " + marker]));
assert.doesNotMatch(echoed[0][0], /not run/u);
assert.deepEqual(echoed, seen);
assert.deepEqual(observations([native], group(1, unit, [marker]) + "\n" + single), absent);
assert.deepEqual(observations([native], single + "\n" + stamp(3) + " " + marker), absent);
assert.deepEqual(observations([native, next], single + "\n" + stamp(2) + " " + marker), absent);

// An unreadable neighbour rules out attribution by order, but the host still
// identifies the failed and omitted steps. Don't download or infer any success.
const failure = { ...native, conclusion: "failure" };
const broken = { ...client, conclusion: "failure" };
function partial(bad) {
  const warnings = [], requests = [];
  const jobs = [
    { id: 4, steps: [failure, bad, client, broken, { ...native, conclusion: "cancelled" }] },
    { id: 5, steps: [bad, { name: "native", conclusion: "skipped" }, { name: "<private>", conclusion: "failure" }] },
    { id: 6, steps: [native] },
  ];
  const gh = route => {
    if (route.includes("/workflows/")) return '{"workflow_runs":[{"id":1}]}';
    if (route.includes("/runs/")) return JSON.stringify({ jobs });
    requests.push(route);
    return single;
  };
  const runs = workflowRuns("org/sample", "checks.yml", 1, mixedSteps, tests, gh, w => warnings.push(w));
  assert.deepEqual(requests, ["repos/org/sample/actions/jobs/6/logs"]);
  assert.deepEqual(runs.map(r => [r.test, r.passed]), [["tests/client.mjs", false]]);
  const report = warnings.join("\n");
  for (const status of ["failure", "skipped", "cancelled"]) {
    assert.match(report, new RegExp("step " + status + ".*missing or ambiguous summary", "u"));
  }
  assert.match(report, /step success.*summary seen/u);
  assert.match(report, /2 test step/u);
  assert.doesNotMatch(report, /private|passed/u);
}
const unnamed = [{}, { name: null }, { name: "  " }, { name: 7 }];
for (const bad of [null, [], "<private>", 1, ...unnamed]) partial(bad);

// Broken pages and identities must neither hide another result nor choose a log URL.
const unreadable = { toString: "<private>" };
for (const page of ["{", null, '{"jobs":"../file"}', '{"jobs":null}', [1]]) {
  const warnings = [], requests = [];
  const jobs = [{ id: null, steps: [] }, { id: null, name: unreadable, steps: [failure] }];
  const gh = route => {
    requests.push(route);
    if (route.includes("/workflows/")) return '{"workflow_runs":[{"id":1},null,{"id":2},{"id":"../file"}]}';
    return route.includes("/runs/1/") ? JSON.stringify({ jobs }) : page;
  };
  assert.deepEqual(workflowRuns("org/sample", "checks.yml", 30, commands, tests, gh, w => warnings.push(w)), []);
  assert.equal(requests.length, 3);
  assert.match(requests[2], /\/runs\/2\/jobs\?/u);
  assert.match(warnings.join("\n"), /step failure.*missing or ambiguous summary/u);
  assert.match(warnings.join("\n"), /unreadable.*jobs/u);
  assert.doesNotMatch(warnings.join("\n"), /private|file|passed/u);
}

const { fromJobs, fromJunit, record } = await import("../scripts/test-record.mjs");
const same = { head_sha: "rev", name: "unit tests.xml" };
function pairing(passed, failed) {
  const runs = [...passed, ...fromJobs([{ run_id: 9, id: 51, run_attempt: 1, ...failed, steps: [broken] }], mixedSteps)];
  const [row] = record({ tests: new Set(), runs, proof: new Set(), named: new Set(), screens: new Set() });
  assert.equal(row.runs, 2);
  return [row.real, row.flaky];
}
const pass = identity => fromJobs([{ run_id: 9, id: 52, run_attempt: 2, ...identity, steps: [client] }], mixedSteps);
assert.deepEqual(pairing(pass(same), { ...same }), [0, 1]);
for (const missing of [{ head_sha: "rev" }, { name: same.name }]) assert.deepEqual(pairing(pass(missing), missing), [1, 0]);
for (const bad of [unreadable, null, "", " \t"]) {
  for (const identity of [{ ...same, name: bad }, { ...same, head_sha: bad }]) {
    assert.deepEqual(pairing(pass(identity), identity), [1, 0]);
  }
}
for (const other of [{ ...same, name: "unit tests.xml " }, { ...same, head_sha: "other" }, { head_sha: "rev unit", name: "tests.xml" }]) {
  assert.deepEqual(pairing(pass(same), other), [1, 0]);
}
const reportPass = fromJunit({ "rev unit tests.xml": '<testcase file="tests/client.mjs"/>' });
assert.deepEqual(pairing(reportPass, same), [1, 0]);
for (const other of [{ run_attempt: 1 }, { run_attempt: null }, { run_attempt: "2" }, { id: 51 }, { id: 0 }, { run_id: 10 }, { run_id: undefined }]) {
  assert.deepEqual(pairing(pass({ ...same, ...other }), same), [1, 0]);
}
assert.deepEqual(pairing(pass(same), { ...same, run_attempt: 3 }), [1, 0]);

// A later pass cannot resolve a name shared by two jobs, even when one gave no test result.
const lost = { ...same, id: 71, run_id: 8, run_attempt: 1, steps: [broken] };
const won = { ...lost, id: 72, run_attempt: 2, steps: [{ ...client, started_at: stamp(6), completed_at: stamp(7) }] };
const peer = { ...lost, id: 73, steps: [] };
const clientChecks = stepsOf("jobs:\n  test:\n    steps:\n      - { name: client, run: node tests/client.mjs }", tests);
function listed(pages, named = clientChecks, workflow_runs = pages.map((_, i) => ({ id: 8 + i, run_attempt: 2 }))) {
  const warnings = [], logs = [];
  let calls = 0;
  const gh = route => {
    if (route.includes("/workflows/")) return JSON.stringify({ workflow_runs });
    if (route.endsWith("/logs")) {
      logs.push(route);
      return group(6, "node tests/client.mjs", ["ok"]);
    }
    assert.ok(route.includes(`/runs/${workflow_runs[calls].id}/jobs?`));
    return JSON.stringify(pages[calls++]);
  };
  const runs = workflowRuns("org/sample", "checks.yml", pages.length, named, new Set(named.values()), gh, w => warnings.push(w));
  assert.equal(calls, pages.length);
  const [row] = record({ runs, tests: [], proof: new Set(), named: new Set(), screens: new Set() });
  return { row, warnings, logs };
}
function history(jobs, retried, gaps = 0, total_count) {
  const { row, warnings } = listed([{ jobs, total_count }]);
  assert.equal(warnings.length, gaps);
  assert.deepEqual([row.runs, row.real, row.flaky, row.last, row.verdict.includes("check failure")],
    retried ? [2, 0, 1, null, false] : [2, 1, 0, broken.started_at, true]);
  return warnings;
}
history([won, lost, lost], true);
history([lost, { ...won, run_attempt: 1 }], false);
history([won, { ...lost, steps: [null, broken] }, peer], false, 1);
history([won, peer, lost], false);
history([won, { ...peer, head_sha: undefined }, lost], false);
history([won, { ...peer, name: "another" }, lost], true);
history([lost, won, { ...peer, run_attempt: 2 }], false);
history([lost, { ...won, run_attempt: undefined }], false);
history([won, { ...lost, run_attempt: undefined }], false);
history([won, { ...lost, id: undefined }], false);
// Contradicted identities preserve failures without turning a foreign success into a retry.
for (const [one, two] of [[lost, { ...won, run_attempt: 3 }], [{ ...won, run_id: 9 }, { ...lost, run_id: 9 }]]) {
  for (const jobs of [[one, two], [two, one]]) {
    const { row, warnings, logs } = listed([{ jobs }]);
    assert.deepEqual([row.runs, row.real, row.flaky, row.last, row.cases.failed, row.cases.passed], [1, 1, 0, broken.started_at, 1, 0]);
    assert.match(row.verdict, /check failure/u);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /conflicting Actions job records/u);
    assert.deepEqual(logs, []);
  }
}

// A missing job could share either attempt's name. Limit the uncertainty to its run.
history([lost, won], true, 0, 2);
history([won, lost, lost], true, 0, 2);
const repeated = listed([{ jobs: [won, lost, { ...won, url: "<private>" }], total_count: 2 }]);
assert.deepEqual(repeated.logs, ["repos/org/sample/actions/jobs/72/logs"]);
assert.deepEqual(repeated.warnings, []);
assert.deepEqual([repeated.row.runs, repeated.row.flaky], [2, 1]);
for (const jobs of [[lost, won], [won, lost]]) {
  assert.match(history(jobs, false, 1, 3)[0], /partial Actions jobs list/u);
}
const full = [lost, won, ...Array.from({ length: 98 }, (_, i) => ({ id: i + 100, steps: [] }))];
history(full, true, 0, 100);
history(full, false, 1);
history(full, false, 1, 101);
history([...full, peer], false, 1, 100);
const independent = listed([{ jobs: [lost, won], total_count: 3 },
  { jobs: [lost, won].map(job => ({ ...job, run_id: 9, id: job.id + 10 })), total_count: 2 }]);
assert.equal(independent.warnings.length, 1);
assert.deepEqual([independent.row.runs, independent.row.real, independent.row.flaky], [4, 1, 1]);

// A retry needs one consistent history. A peer with no file results still belongs to the run.
const original = { jobs: [lost, won], total_count: 2 }, current = { id: 8, run_attempt: 2 };
function relisted(pages, retried, second = current) {
  const { row, warnings, logs } = listed(pages, clientChecks, [current, second]);
  assert.deepEqual([row.runs, row.real, row.flaky, row.last, row.verdict.includes("check failure")],
    retried ? [2, 0, 1, null, false] : [2, 1, 0, broken.started_at, true]);
  assert.equal(warnings.length, retried ? 0 : 1);
  assert.deepEqual(logs, ["repos/org/sample/actions/jobs/72/logs"]);
  return warnings[0];
}
relisted([original, { jobs: [won, { ...lost, url: "other" }, won] }], true, { ...current, url: "other" });
for (const [one, two] of [
  [original, { jobs: [peer, won], total_count: 2 }],
  [{ jobs: [lost] }, { jobs: [won] }],
  [original, { jobs: [] }],
]) {
  for (const pages of [[one, two], [two, one]]) assert.match(relisted(pages, false), /conflicting Actions job records/u);
}
// Even the same set of IDs is insufficient when a job changes identity.
const buildPeer = { ...peer, name: "build" };
for (const changed of [{ ...peer, name: "lint" }, { ...buildPeer, run_attempt: 2 }]) {
  relisted([{ jobs: [lost, won, buildPeer] }, { jobs: [won, changed, lost] }], false);
}
relisted([original, original], false, { ...current, run_attempt: 3 });
relisted([original, original], false, { ...current, head_sha: "other" });
relisted([original, { ...original, total_count: 3 }], false);
for (const pages of [[{}, original], [original, {}]]) assert.match(relisted(pages, false), /unreadable Actions jobs/u);
const separate = listed([original, { jobs: [lost, won].map(job => ({ ...job, run_id: 9, id: job.id + 10 })) },
  { jobs: [peer, won] }, original], clientChecks, [current, { ...current, id: 9 }, current, current]);
assert.deepEqual([separate.row.runs, separate.row.real, separate.row.flaky, separate.row.last], [4, 1, 1, broken.started_at]);
assert.equal(separate.warnings.length, 1);
assert.equal(separate.logs.length, 2);

// Contradictory attempt numbers for one ID leave an unrelated, verified retry intact.
for (const numbered of [true, false]) {
  const direct = job => numbered ? job : { ...job, steps: job.steps.map(step => ({ ...step, number: undefined })) };
  const other = { ...direct(won), id: 74, name: "build" }, earlier = { ...other, run_attempt: 1 };
  for (const [first, second] of [[other, earlier], [earlier, other]]) {
    const { row, warnings, logs } = listed([{ jobs: [first, direct(lost), second, direct(won)], total_count: 3 }]);
    assert.deepEqual([row.runs, row.real, row.flaky, row.last, row.cases.passed, row.cases.failed], [2, 0, 1, null, 1, 1]);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /conflicting Actions job records/u);
    assert.deepEqual(logs, numbered ? ["repos/org/sample/actions/jobs/72/logs"] : []);
  }
}

// The same ID cannot supply opposite conclusions, even under the same name and attempt.
for (const contrary of [{ ...won, id: lost.id }, { ...lost, steps: won.steps }, { ...lost, steps: [{ ...broken, conclusion: "success" }] }]) {
  for (const jobs of [[lost, contrary], [contrary, lost]]) {
    const { row, warnings, logs } = listed([{ jobs }]);
    assert.deepEqual([row.runs, row.real, row.flaky, row.last, row.cases.passed], [1, 1, 0, broken.started_at, 0]);
    assert.match(row.verdict, /check failure/u);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /conflicting Actions job records/u);
    assert.deepEqual(logs, []);
  }
}
const stillFailed = listed([{ jobs: [won, lost, { ...lost, steps: won.steps }] }]);
assert.deepEqual([stillFailed.row.real, stillFailed.row.flaky, stillFailed.row.last], [1, 0, broken.started_at]);
const damaged = { ...lost, steps: [failure, null, broken] };
const dispute = listed([{ jobs: [{ ...lost, name: "<private>", steps: [native] }, damaged, damaged] }], mixedSteps);
assert.equal(dispute.row.real, 1);
assert.deepEqual(dispute.logs, []);
const diagnostics = dispute.warnings.join("\n");
assert.match(diagnostics, /step failure.*: 1/u);
assert.doesNotMatch(diagnostics, /private|step success/u);
const partialList = listed([{ jobs: [lost, won], total_count: 3 }], mixedSteps);
assert.doesNotMatch(partialList.warnings.join("\n"), /Missing Cargo/u);
for (const job of [{}, { steps: [null] }]) {
  assert.doesNotMatch(listed([{ jobs: [job] }], commands).warnings.join("\n"), /Missing Cargo/u);
}
const gaps = unnamed.map(step => ({ ...lost, steps: [step, broken] }));
const sample = [{ ...current, head_sha: same.head_sha }];
for (const job of [{ ...lost, run_id: 9 }, { ...lost, head_sha: "other" }, { ...lost, run_attempt: 3 }, ...gaps]) {
  const { row, warnings } = listed([{ jobs: [job] }], mixedSteps, sample);
  assert.equal(row.real, 1);
  assert.match(warnings.join("\n"), /Cargo case execution unverified/u);
  assert.doesNotMatch(warnings.join("\n"), /Missing Cargo/u);
}
assert.match(listed([{ jobs: [lost] }], mixedSteps, sample).warnings.join("\n"), /Missing Cargo/u);

// One run cannot span two revisions, even if the run itself omitted its head.
const different = { ...buildPeer, head_sha: "other" };
for (const jobs of [[lost, different], [different, lost]]) {
  const { row, warnings } = listed([{ jobs, total_count: 2 }], mixedSteps, [current]);
  assert.equal(row.real, 1);
  assert.match(warnings.join("\n"), /conflicting Actions job records/u);
  assert.doesNotMatch(warnings.join("\n"), /Missing Cargo/u);
}
const verified = listed([{ jobs: [lost, won, different] }], mixedSteps, sample);
assert.deepEqual([verified.row.cases.passed, verified.row.flaky], [1, 1]);
for (const mismatch of [{ run_id: 9 }, { head_sha: "other" }, { run_attempt: 3 }]) {
  const contrary = { ...won, ...mismatch };
  for (const steps of [won.steps, [native], [{ ...client, number: undefined }]]) {
    const { row, warnings, logs } = listed([{ jobs: [lost, { ...contrary, steps }] }], mixedSteps, sample);
    assert.deepEqual([row.runs, row.real, row.cases.passed, logs], [1, 1, 0, []]);
    assert.doesNotMatch(warnings.join("\n"), /Missing Cargo|step success/u);
  }
}

// An empty listing can show an omission. A gap anywhere in the sample cannot.
for (const [page, missing, count = 30] of [
  [{ workflow_runs: [] }, true], [{ workflow_runs: [{ id: 1 }] }, true],
  [{ workflow_runs: [{ id: 1, run_attempt: 0 }] }, false],
  [{ workflow_runs: [], total_count: 1 }, false], [{ workflow_runs: [], total_count: "0" }, false],
  [{ workflow_runs: [{ id: 1 }], total_count: 2 }, true, 1],
  [{ workflow_runs: [{ id: 1 }, { id: 1 }], total_count: 2 }, false, 2],
  [{ workflow_runs: [{ id: 1 }, { id: 2 }] }, false, 1],
  [{}, false], [{ workflow_runs: [null, { id: "../private" }] }, false],
  [{ workflow_runs: [{ id: 1 }, { id: 0 }] }, false],
]) {
  const warnings = [], gh = route => {
    if (route.includes("/workflows/")) return JSON.stringify(page);
    assert.match(route, /\/runs\/1\/jobs\?/u);
    return '{"jobs":[]}';
  };
  assert.deepEqual(workflowRuns("org/sample", "checks.yml", count, commands, tests, gh, w => warnings.push(w)), []);
  assert.match(warnings.join("\n"), /Cargo case execution unverified/u);
  assert.equal(warnings.includes("Missing Cargo test steps."), missing);
  assert.doesNotMatch(warnings.join("\n"), /private/u);
}

const notices = [];
const failedList = () => { throw new SyntaxError("<private>"); };
assert.throws(() => workflowRuns("org/sample", "checks.yml", 1, commands, tests, failedList, w => notices.push(w)),
  error => /Incomplete test record: .*Mend:/u.test(error.message) && !error.message.includes("private"));
assert.deepEqual(notices, []);

// One bounded page of runs and jobs, including with a bad count.
for (const [count, expected] of [[-1, 0], [1, 1], [101, 100]]) {
  let pages = 0;
  const gh = route => {
    if (route.includes("/workflows/")) return JSON.stringify({ workflow_runs: Array(101).fill({ id: 1 }) });
    pages++;
    return JSON.stringify({ jobs: [...Array(100).fill({ steps: [] }), { steps: [failure] }] });
  };
  const warnings = [];
  workflowRuns("org/sample", "checks.yml", count, commands, tests, gh, w => warnings.push(w));
  assert.equal(pages, expected);
  assert.doesNotMatch(warnings.join("\n"), /step failure/u);
  assert.doesNotMatch(warnings.join("\n"), /Missing Cargo/u);
}

const { fresh, run, env, tmp } = scratchRepositories("cargo-suite-");
env.SHAPE_BASE = ""; // This new project has no commits. The caller's base belongs to another repository.
const dir = fresh("project");
write(dir, "checks/shape.json", JSON.stringify({ baseline: "baseline.json", code: ["."], suites: { native: 30 } }));
const suite = (...args) => run(dir, path.join(root, "scripts/shape.mjs"), "checks/shape.json", "--suite", "native", "--", ...args);
const unavailable = suite(path.join(dir, "missing", "cargo.exe"), "test", "--doc");
assert.equal(unavailable.status, 1);
assert.match(unavailable.out, /Cargo.*documentation only.*could not start/u);
assert.match(unavailable.out, /Mend:/u);
assert.ok(mended(unavailable.out));
const ordinary = suite(process.execPath, "-e", "console.log('cargo test')");
assert.equal(ordinary.status, 0);
assert.doesNotMatch(ordinary.out, /Cargo/u);

// The second jobs request fails. Report the earlier file and Cargo failures before refusing.
const stub = ghStandIn(env, tmp, dir);
Object.assign(env, stub.env);
write(tmp, path.basename(stub.ghData), JSON.stringify({
  "/workflows/": { workflow_runs: [{ id: 1 }, { id: 2 }] },
  "/runs/1/jobs": { jobs: [{ steps: [failure, broken] }] },
}));
write(dir, ".github/workflows/checks.yml", mixedWorkflow);
write(dir, "checks/record.json", JSON.stringify({ baseline: "baseline.json", code: ["tests"], tests: ["tests/"] }));
write(dir, "tests/client.mjs", "// #3392\n");
const recordRun = (...args) => run(dir, path.join(root, "scripts/test-record.mjs"),
  "checks/record.json", "--repo", "org/sample", "--workflow", "checks.yml", ...args);
const result = recordRun();
assert.equal(result.status, 1);
assert.equal(result.out.match(/step failure/gu)?.length, 1);
assert.ok(result.out.includes("| `tests/client.mjs` | 1 | 0 | 1 |"));
assert.match(result.out, /FAIL: Incomplete test record: .*Mend:/u);
assert.ok(mended(result.out));
assert.doesNotMatch(result.out, /HTTP 404|Not Found|unreadable Actions|Missing Cargo/u);

// Two replies for one run cannot stand in for two different runs in the audit.
for (const id of [1, 2]) {
  write(tmp, path.basename(stub.ghData), JSON.stringify({
    "/workflows/": { workflow_runs: [{ id: 1 }, { id }], total_count: 2 },
    "/runs/[12]/jobs": { jobs: [] },
  }));
  const { status, out } = recordRun("--count", "2");
  assert.equal(status, 0);
  assert.match(out, /Cargo case execution unverified/u);
  assert.equal(out.includes("Missing Cargo test steps."), id === 2);
}
