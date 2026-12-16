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
const many = [group];
for (let i = 0; i < 10001; i++) many.push(start.replace("a-test", i + "-test"), pass.replace("a-test", i + "-test"));
many.push("ran 10001 tests of the parts rest: 10001 passed, 0 failed, 0 not run whole");
assert.equal(audit([retry], log(many)).warnings.length, 1);
for (const invalid of ["", {}, new Error("private text"), "x".repeat(LOG_MAX + 1) + "\n" + body, log(lines.slice(0, -1)),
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
