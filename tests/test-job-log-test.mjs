// #1615: test-record reads tests-run's results from the matching job, never assigning a batch to one file.
import assert from "node:assert/strict";
import fs from "node:fs";
import { workflowRuns, record, stepsOf } from "../scripts/test-record.mjs";

import { LOG_MAX } from "../scripts/job-log.mjs";
import { NOT_RUN } from "../scripts/not-run.mjs";

const tests = new Set(["tests/a-test.mjs", "tests/b-test.mjs", "tests/c-test.mjs", "tests/d-test.mjs"]);
const flow = `jobs:
  suites:
    steps:
      - name: Combined
        run: |
          node tests/a-test.mjs
          node tests/b-test.mjs
      - name: Solo
        run: node tests/d-test.mjs
`;
assert.equal(stepsOf(flow, tests).has("Combined"), false);
assert.equal(stepsOf(flow.replace("b-test", "a-test"), tests).has("Combined"), false);
const command = 'node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"';
const steps = stepsOf(flow + `      - { name: Batch, run: '${command}' }\n`, tests);
const own = stepsOf(fs.readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8"), tests);
assert.equal([...own.values()].filter(v => v === command).length, 1);
assert.equal(stepsOf(flow + '      - name: Solo\n        run: echo other\n', tests).size, 0);
assert.equal(stepsOf(flow + '      - name: Solo\n        run: node "tests/a-test.mjs" && node tests/b-test.mjs\n', tests).size, 0);

// A known name in an argument, a message, another working directory or part of a batch
// supplies no timing, even where the other file has since been deleted.
const match = (run, extra = {}) => stepsOf(JSON.stringify({ jobs: { suite: { steps: [{ name: "check", run, ...extra }] } } }), tests).get("check");
for (const run of ["echo 'tests/a-test.mjs'", "echo node tests/a-test.mjs", "# node tests/a-test.mjs",
  'node "tests/a-test.mjs" && node tests/gone-test.mjs', "node tests/gone-test.mjs\nnode tests/a-test.mjs",
  "node --test tests/a-test.mjs tests/gone-test.mjs", "node tests/gone-test.mjs tests/a-test.mjs",
  "node tests/a-test.mjs || true", "false && node tests/a-test.mjs", "cat <<END\nnode tests/a-test.mjs\nEND"]) {
  assert.equal(match(run), undefined, run);
}
assert.equal(match("node tests/a-test.mjs", { "working-directory": "other" }), undefined);
for (const run of ["node 'tests/a-test.mjs'", 'node --test "./tests/a-test.mjs"', 'node tests/a-test.mjs --part "$PART"',
  "node tests/a-test.mjs --tool tests/mutation", "node scripts/printer.mjs node scripts/shape.mjs .github/shape.json --suite upgrade -- node tests/a-test.mjs"]) {
  assert.equal(match(run), "tests/a-test.mjs", run);
}
// #2480: a quoted Vitest filter can select both paths. A runner's selector, package
// script or project is not evidence of an individual file invocation.
const paths = new Set(["tests/a.test.js", "pkg/tests/a.test.js", "tests/test.py", "--help", "tests/*.js"]);
const selected = run => stepsOf(JSON.stringify({ jobs: { suite: { steps: [{ name: "run", run }] } } }), paths).get("run");
// Workflow data only. Exercise the same filter with and without the printer wrapper.
const filtersByRunner = { npx: ["vitest", "jest"], bun: ["test"], deno: ["test"], dotnet: ["test"], python: ["-m pytest"], python3: ["-m pytest"] };
for (const [program, filters] of Object.entries(filtersByRunner)) {
  for (const selector of filters) {
    const run = `${program} ${selector} "tests/a.test.js"`;
    assert.equal(selected(run), undefined, run);
    assert.equal(selected(`node scripts/printer.mjs ${run}`), undefined, run);
  }
}
for (const program of ["vitest", "jest", "bun", "pytest", "'node --test'"]) {
  assert.equal(selected(`${program} "tests/a.test.js"`), undefined, program);
}
assert.equal(selected("node --help"), undefined);
assert.equal(selected("node --test 'tests/*.js'"), undefined);
assert.equal(selected("node --test tests/a.test.js"), "tests/a.test.js");
assert.equal(selected("./tests/a.test.js"), "tests/a.test.js");
assert.equal(selected("python3 tests/test.py"), "tests/test.py");

const live = new Set(fs.readdirSync(new URL("../tests/", import.meta.url)).map(f => "tests/" + f));
const actual = stepsOf(fs.readFileSync(new URL("../.github/workflows/tests.yml", import.meta.url), "utf8"), live);
assert.ok([...actual.values()].includes("tests/upgrade-test.mjs"));
assert.ok(![...actual.values()].some(f => f.includes("staged-")));

const at = "2026-11-16T12:00:00Z", stamp = "2026-11-16T12:00:01.9523000Z ";
const batch = { name: "Batch", started_at: at, completed_at: "2026-11-16T12:00:05Z", conclusion: "failure" };
const solo = { ...batch, name: "Solo", conclusion: "success" };
const job = { id: 42, head_sha: "revision", name: "linux", steps: [batch, solo] };
const group = `##[group]Run ${command}`;
const start = "---- tests/a-test.mjs (the part rest)", pass = "---- tests/a-test.mjs passed in 0.1 s";
const lines = [group, "##[endgroup]", start, "ok  child output", pass, "---- tests/b-test.mjs (the part third)",
  "---- tests/b-test.mjs failed in 2.3 s (exit 1)", "---- tests/c-test.mjs (the part rest)",
  `---- tests/c-test.mjs ran in 0.5 s, but not whole: 2 lines "${NOT_RUN}"`,
  "ran 3 tests of the parts rest third: 1 passed, 1 failed, 1 not run whole"];
const log = list => list.map(line => stamp + line).join("\r\n");
const body = log(lines);
function audit(jobs, output) {
  const asked = [], warnings = [];
  const gh = (route, flag) => {
    if (route.includes("/workflows/")) return JSON.stringify({ workflow_runs: [{ id: 1, created_at: at }] });
    if (route.includes("/runs/")) return JSON.stringify({ jobs });
    asked.push([route, flag]);
    if (output instanceof Error) throw output;
    return typeof output === "function" ? output(route) : output;
  };
  const runs = workflowRuns("org/test", "tests.yml", 30, steps, tests, gh, s => warnings.push(s));
  return { runs, asked, warnings };
}

// #1549. Only an older CLI rejecting the flag warrants a second call.
const old = [], unavailable = [];
const older = audit([job], route => {
  old.push(route);
  if (old.length === 1) throw new Error("unknown flag: --allow-escape-sequences");
  return body;
});
assert.deepEqual(older.asked, [[old[0], "--allow-escape-sequences"], [old[0], undefined]]);
assert.equal(older.runs.length, 4);
const failed = audit([job], route => { unavailable.push(route); throw new Error("gh: Server Error (HTTP 502)"); });
assert.deepEqual(failed.asked, [[unavailable[0], "--allow-escape-sequences"]]);
assert.deepEqual(failed.runs.map(r => r.test), ["tests/d-test.mjs"]);

const result = audit([job, job], log(["##[group]Run unrelated", start, pass, ...lines, "##[group]Run next", start, pass]));
assert.deepEqual(result.asked, [["repos/org/test/actions/jobs/42/logs", "--allow-escape-sequences"]]);
assert.deepEqual(result.warnings, []);
assert.deepEqual(result.runs.map(r => [r.test, r.seconds, r.passed, r.key, r.at]), [
  ["tests/a-test.mjs", 0.1, true, "revision linux", at],
  ["tests/b-test.mjs", 2.3, false, "revision linux", at],
  ["tests/c-test.mjs", 0, null, "revision linux", at],
  ["tests/d-test.mjs", 5, true, "revision linux", at],
]);
const again = log([group, lines[5], "---- tests/b-test.mjs passed in 1.1 s", "ran 1 test of the parts third: 1 passed, 0 failed, 0 not run whole"]);
const retry = { ...job, id: 43, steps: [{ ...batch, conclusion: "success" }] };
const pair = audit([job, retry], route => route.includes("/42/") ? body : again);
assert.equal(pair.asked.length, 2);
const rows = record({ tests, runs: pair.runs, alone: null, named: new Set(), proof: new Set(), screens: new Set() });
assert.equal(rows[1].flaky, 1);
assert.deepEqual(rows[1].cases, { passed: 1, failed: 1, notRun: 0 });
assert.deepEqual(rows[2].cases, { passed: 0, failed: 0, notRun: 1 });
assert.equal(rows[2].seconds, null);
assert.equal(rows[2].runs, 0);
assert.equal(audit([retry], log([group, "ran 0 tests of the parts third: 0 passed, 0 failed, 0 not run whole"])).warnings.length, 0);
assert.equal(audit([job], body.replaceAll("tests/a-test.mjs", "tests/gone-test.mjs")).runs.length, 3);
// A rerun later than the workflow creation must supply its own failure date, or leave it unknown.
const later = "2026-11-19T12:00:00Z", first = "2026-11-19T11:59:58Z";
const delayed = { ...job, id: 44, created_at: at, started_at: first, steps: [
  { ...batch, started_at: later, completed_at: "2026-11-19T12:00:05Z" },
  { ...solo, started_at: later, completed_at: "2026-11-19T12:00:09Z", conclusion: "failure" }] };
const laterRuns = audit([delayed], body.replaceAll("11-16", "11-19")).runs;
assert.deepEqual(laterRuns.map(r => r.at), [later, later, later, later]);
const laterRows = record({ tests, runs: laterRuns, alone: null, named: new Set(), proof: new Set(), screens: new Set() });
assert.equal(laterRows[1].last, later);
assert.equal(laterRows[3].last, later);
const noStart = { ...delayed, steps: [{ ...batch, started_at: null }] };
assert.equal(audit([noStart], body).runs[1].at, first);
assert.equal(audit([{ ...noStart, started_at: "2026-02-30T12:00:00Z" }], body).runs[1].at, null);

// Before #1615 an unterminated diagnostic could hide the genuine result after a false one.
// Both arrangements would give identical totals and the same overall failure.
const mixed = body.replace(pass, "---- tests/a-test.mjs failed in 2.3 s (exit 1)\n" + stamp + "progress" + pass)
  .replace("---- tests/b-test.mjs failed", "---- tests/b-test.mjs passed in 1.1 s\n" + stamp + "progress---- tests/b-test.mjs failed");
const many = [group];
for (let i = 0; i < 10001; i++) many.push(start.replace("a-test", i + "-test"), pass.replace("a-test", i + "-test"));
many.push("ran 10001 tests of the parts rest: 10001 passed, 0 failed, 0 not run whole");
assert.equal(audit([retry], log(many)).warnings.length, 1);
for (const invalid of [mixed, "", {}, new Error("private text"), "x".repeat(LOG_MAX + 1) + "\n" + body, log(lines.slice(0, -1)),
  body + "\n" + body, body.replace("parts rest", "parts " + "x".repeat(4096) + " rest"), body.replace(start, ""), body.replace(group, "##[group]Run echo " + command), body.replace(pass, pass + "\n" + stamp + pass),
  body.replaceAll("tests/a-test.mjs", "../path"), body.replace(start, "<tag>"), body.replace("0.1 s", "100000.0 s"),
  body.replace("2.3 s", "-3.0 s"), body.replace("1 passed", "2 passed"), body.replaceAll("b-test", "a-test"), again]) {
  const lost = audit([job], invalid);
  assert.deepEqual(lost.runs, [result.runs[3]]);
  assert.equal(lost.warnings.length, 1);
  assert.ok(!lost.warnings[0].includes("private text"));
}
for (const other of [{ ...job, id: "../" }, { ...job, steps: [solo] }, { ...job, steps: [batch, batch] },
  ...["skipped", "cancelled"].map(conclusion => ({ ...job, steps: [{ ...batch, conclusion }] }))]) {
  assert.deepEqual(audit([other], body).asked, []);
}
console.log("ok   #1615 runner results, retries, ambiguous batches and unreadable logs");
