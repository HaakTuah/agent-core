// #3392: an Actions step, a Cargo build and text from a test cannot certify Rust case results.
import assert from "node:assert/strict";
import path from "node:path";
import { root, scratchRepositories } from "../scripts/scratch-core.mjs";
import { write } from "../scripts/stage-helpers.mjs";
import { stepsOf, workflowRuns } from "../scripts/test-record.mjs";
import { mended } from "../scripts/mend.mjs";
import { LOG_MAX } from "../scripts/job-log.mjs";

const tests = new Set(["tests/client.mjs", "tests/api.rs"]);
const wrapper = "node core/scripts/shape.mjs checks/shape.json --suite native -- ";
const stamp = n => `2026-11-11T00:00:0${n}.000Z`;
const group = (n, run, text) => [`##[group]Run ${run}`, "##[endgroup]", ...text].map(line => `${stamp(n)} ${line}`).join("\n");
const summary = "test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s";
const unit = "cargo test --workspace --frozen --no-fail-fast";
function audit(run, { conclusion = "success", output = group(1, run, [summary]), mixed = false, known = tests } = {}) {
  const spec = [{ name: "native", run }];
  const steps = [{ name: "native", number: 1, conclusion, started_at: stamp(1), completed_at: stamp(2) }];
  if (mixed) {
    spec.push({ name: "client", run: "node tests/client.mjs" });
    steps.push({ name: "client", number: 2, conclusion: "success", started_at: stamp(3), completed_at: stamp(4) });
    output += "\n" + group(3, spec[1].run, []);
  }
  const workflow = JSON.stringify({ jobs: { check: { steps: spec } } });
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
assert.equal(cargoScope(["cargo", "build", "--tests"]), null);
assert.match(cargoScope(["cargo", "test", "--doc", "--", "--no-run"]), /^documentation only, possible filter/u);
assert.equal(cargoScope(["cargo", "test", "--help", "--", "--ignored"]), "help");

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

const forwarded = "node core/scripts/printer.mjs " + wrapper;
assert.deepEqual(stepTargets(forwarded + "cargo test --test tests/api.rs", tests), { test: null, scope: "integration only" });
assert.deepEqual(stepTargets(forwarded + "node tests/client.mjs", tests), { test: "tests/client.mjs", scope: null });
assert.deepEqual(stepTargets(forwarded.replace(" -- ", " - ") + unit, tests), { test: null, scope: null });
assert.deepEqual(stepTargets('cargo test "$FILTER"', tests), { test: null, scope: "unknown scope" });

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
const seen = observations([native, next], single);
assert.match(seen[0][0], /summary seen/u);
const absent = observations([native], "");
assert.match(absent[0][0], /missing/u);
for (const second of [0, 2]) {
  assert.deepEqual(observations([native, next], group(1, unit, []) + "\n" + stamp(second) + " " + summary), absent);
}
const again = { ...next, name: "native", started_at: stamp(3) };
assert.deepEqual(observations([native, again], single + "\n" + group(3, unit, [summary])), [[absent[0][0], 2]]);
const exact = single + "\n" + stamp(1) + " ";
const limit = exact.padEnd(LOG_MAX, "x");
assert.deepEqual(observations([native], limit), seen);
assert.deepEqual(observations([native], limit + "x"), absent);

const { fresh, run, env } = scratchRepositories("cargo-suite-");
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
