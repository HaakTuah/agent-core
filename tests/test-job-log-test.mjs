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
const job = { id: 42, run_id: 1, run_attempt: 2, head_sha: "revision", name: "linux", steps: [batch, solo] };
const group = `##[group]Run ${command}`;
const start = "---- tests/a-test.mjs (the part rest)", pass = "---- tests/a-test.mjs passed in 0.1 s";
const lines = [group, "##[endgroup]", start, "ok  child output", pass, "---- tests/b-test.mjs (the part third)",
  "---- tests/b-test.mjs failed in 2.3 s (exit 1)", "---- tests/c-test.mjs (the part rest)",
  `---- tests/c-test.mjs ran in 0.5 s, but not whole: 2 lines "${NOT_RUN}"`,
  "ran 3 tests of the parts rest third: 1 passed, 1 failed, 1 not run whole"];
const log = list => list.map(line => stamp + line).join("\r\n");
const body = log(lines);
function audit(jobs, output, named = steps) {
  const asked = [], warnings = [];
  const gh = (route, flag) => {
    if (route.includes("/workflows/")) return JSON.stringify({ workflow_runs: [{ id: 1, created_at: at }] });
    if (route.includes("/runs/")) return JSON.stringify({ jobs });
    asked.push([route, flag]);
    if (output instanceof Error) throw output;
    return typeof output === "function" ? output(route) : output;
  };
  const runs = workflowRuns("org/test", "tests.yml", 30, named, tests, gh, s => warnings.push(s));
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
const retry = { ...job, id: 43, run_attempt: 3, steps: [{ ...batch, conclusion: "success" }] };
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

// #2020. A non-run in a numbered, successful step must not turn a real failure into a flaky one.
const direct = { ...solo, number: 2 }, only = { ...job, steps: [direct] };
const launch = "##[group]Run node tests/d-test.mjs", header = [launch, "##[endgroup]"];
const mark = NOT_RUN + " no tool", partial = log([...header, "ok  first case", mark, mark]);
const skipped = audit([only, only], partial);
assert.deepEqual(skipped.runs.map(r => [r.test, r.passed, r.seconds, r.cases]),
  [["tests/d-test.mjs", null, 0, { passed: 0, failed: 0, notRun: 1 }]]);
assert.deepEqual(skipped.asked, result.asked);
assert.deepEqual(skipped.warnings, []);
assert.deepEqual(audit([only], "\uFEFF" + partial.replaceAll("\r\n", "\n")).runs, skipped.runs);
// Actions gives a bare run step its command as the display name. Both
// that name and the command group must match before a non-run counts.
const bare = stepsOf("jobs:\n  check:\n    steps:\n      - run: node tests/d-test.mjs\n", tests);
const auto = { ...only, steps: [{ ...direct, name: "Run node tests/d-test.mjs" }] };
assert.deepEqual(audit([auto], partial, bare), skipped);
assert.deepEqual(audit([auto], log(header), bare).runs, [result.runs[3]]);
assert.deepEqual(audit([auto], partial.replace("d-test", "a-test"), bare).runs, []);
const broken = { ...only, id: 44, run_attempt: 1, steps: [{ ...direct, conclusion: "failure" }] };
const both = audit([broken, only], partial);
assert.equal(both.asked.length, 1);
const row = record({ tests, runs: both.runs, alone: null, named: new Set(), proof: new Set(), screens: new Set() }).at(-1);
assert.deepEqual([row.real, row.flaky, row.last, row.seconds, row.cases], [1, 0, at, 5, { passed: 0, failed: 1, notRun: 1 }]);
const laterSolo = { ...direct, started_at: "2026-11-16T12:00:05Z", completed_at: "2026-11-16T12:00:09Z" };
const shared = { ...job, steps: [{ ...batch, number: 1 }, laterSolo] };
const laterLog = partial.replaceAll(":01.952", ":06.952");
const combined = audit([shared], body + "\n" + laterLog);
assert.deepEqual(combined.asked, result.asked);
assert.deepEqual(combined.runs.slice(0, 3), result.runs.slice(0, 3));
assert.equal(combined.runs[3].passed, null);
assert.deepEqual(combined.warnings, []);
const laterOther = { ...laterSolo, number: 3, name: "Other" };
const unrelated = log(["##[group]Run unrelated", "##[endgroup]", mark]).replaceAll(":01.952", ":06.952");
const untouched = audit([{ ...job, steps: [direct, laterOther] }],
  log([mark, launch, mark, "##[endgroup]", " " + mark, "ok " + mark]) + "\n" + unrelated);
assert.deepEqual(untouched.runs, [result.runs[3]]);
const pairSteps = stepsOf(flow + "      - name: Second\n        run: node tests/a-test.mjs\n", tests);
const fast = { ...direct, started_at: stamp.slice(0, 19) + "Z", completed_at: stamp.slice(0, 19) + "Z" };
const second = { ...fast, name: "Second", number: 3 };
const close = { ...job, steps: [fast, second] };
const otherHeader = [launch.replace("d-test", "a-test"), "##[endgroup]"];
// A test can print a Run group before the next step starts in the same
// second. Its marker must not disappear into an unverified boundary.
const touching = { ...job, steps: [direct, { ...laterOther, name: "Second" }] };
const overlap = items => audit([touching], log(header) + "\n" +
  log([...items, ...otherHeader, "ok"]).replaceAll(":01.952", ":05.952"), pairSteps);
const nested = "##[group]Run nested";
for (const headings of [[nested], [otherHeader[0]], [otherHeader[0], nested], [...otherHeader, nested]]) {
  const unmarked = overlap([...headings, "ok"]);
  assert.equal(unmarked.runs[0].test, "tests/d-test.mjs");
  assert.equal(unmarked.runs[0].passed, true);
  const marked = overlap([...headings, mark]);
  assert.deepEqual(marked.runs, unmarked.runs.slice(1));
  assert.deepEqual(marked.asked, result.asked);
  assert.equal(marked.warnings.length, 1);
}
assert.deepEqual(overlap([mark]).runs.map(r => r.passed), [null, true]);
for (const [a, b] of [[mark, "ok"], ["ok", mark], [mark, mark]]) {
  const adjacent = audit([close], log([...header, a, ...otherHeader, b]), pairSteps);
  assert.deepEqual(adjacent.runs.map(r => r.passed), [a === mark ? null : true, b === mark ? null : true]);
  assert.deepEqual(adjacent.asked, result.asked);
  assert.deepEqual(adjacent.warnings, []);
}
for (const after of [{ ...second, name: "Post cleanup" }, { ...second, name: "Solo" }, { ...second, number: 2 },
  { ...second, started_at: null }]) {
  const uncertain = audit([{ ...job, steps: [fast, after] }], partial, pairSteps);
  assert.deepEqual(uncertain.runs, []);
  assert.equal(uncertain.warnings.length, 1);
}
// The older unnumbered job shape above retains its host records. A missing
// number within a numbered job, or an invalid number, proves no success.
for (const number of [null, 0, -1, "2", Number.MAX_SAFE_INTEGER + 1]) {
  const invalid = audit([{ ...job, steps: [{ ...direct, number }] }], partial);
  assert.deepEqual(invalid.runs, []);
  assert.deepEqual(invalid.asked, []);
  assert.equal(invalid.warnings.length, 1);
}
const missingNumber = audit([{ ...job, steps: [{ ...batch, number: 1 }, solo] }], body);
assert.deepEqual(missingNumber.runs, result.runs.slice(0, 3));
assert.equal(missingNumber.warnings.length, 1);
const absent = audit([broken, only], new Error("private text"));
assert.deepEqual(absent.runs.map(r => r.passed), [false]);
assert.equal(absent.warnings.length, 1);
const malformed = audit([{ ...only, steps: [null, direct] }, broken], partial);
assert.deepEqual(malformed.runs, absent.runs);
assert.deepEqual(malformed.asked, []);
assert.equal(malformed.warnings.length, 1);
for (const data of [new Error("private text"), [], [partial], "", partial + "\n" + partial, laterLog,
  log([...header, "##[group]Run unrelated", "##[endgroup]", mark]),
  partial.replace(launch, launch + " && echo other"), partial.replace(launch, "##[group]Run ../d-test.mjs"),
  partial.replace(launch, "##[group]Run <tag>"), partial.replace("##[endgroup]", ""), partial.replaceAll("11-16", "02-30"),
  partial.replaceAll("\r\n", "\u2028"), partial.replace(stamp, stamp.replace(":01.", ":04.")),
  partial + "x".repeat(LOG_MAX)]) {
  const uncertain = audit([only], data);
  assert.deepEqual(uncertain.runs, []);
  assert.equal(uncertain.warnings.length, 1);
  assert.ok(!uncertain.warnings[0].includes("private text"));
}
// Actions heads the group with the first line and echoes the full script
// in cyan before its shell and environment (actions/runner, ScriptHandler).
const one = "node tests/d-test.mjs", more = "node tests/a-test.mjs";
const scriptLog = (commands, output) => log(["##[group]Run " + commands[0],
  ...commands.map(c => "\x1b[36;1m" + c + "\x1b[0m"), "shell: /usr/bin/bash -e {0}",
  "env:", "  TEST: example", "##[endgroup]", output]);
const block = stepsOf(flow.replace("run: " + one, "run: |\n          echo first\n          " + one), tests);
const clean = { ...laterSolo, completed_at: "2026-11-16T12:00:07Z" };
const post = { ...laterOther, name: "Post cleanup", started_at: "2026-11-16T12:00:08Z" };
// Distinct scripts can share their first line. Require both the echo and the step's own window.
const two = { ...job, steps: [clean, { ...post, name: "Second" }] };
function scripts(first, last) {
  const steps = [first, last].map((run, i) => ({ name: two.steps[i].name, run: "echo first\n" + run }));
  return stepsOf(JSON.stringify({ jobs: { suite: { steps } } }), tests);
}
const sameTitle = (a, b, last = more) => scriptLog(["echo first", one], a).replaceAll(":01.952", ":06.952") + "\n" +
  scriptLog(["echo first", last], b).replaceAll(":01.952", ":08.952");
const distinctScripts = scripts(one, more);
for (const [a, b] of [[mark, "ok"], ["ok", mark]]) {
  const distinct = audit([two], sameTitle(a, b), distinctScripts);
  assert.deepEqual(distinct.runs.map(r => [r.test, r.passed, r.seconds]), [
    ["tests/d-test.mjs", a === mark ? null : true, a === mark ? 0 : 2],
    ["tests/a-test.mjs", b === mark ? null : true, b === mark ? 0 : 1]]);
  assert.deepEqual(distinct.asked, result.asked);
  assert.deepEqual(distinct.warnings, []);
}
const touchingScripts = { ...two, steps: [clean, { ...two.steps[1], started_at: clean.completed_at }] };
for (const uncertain of [audit([two], sameTitle("ok", mark), scripts(more, one)),
  audit([two], sameTitle("ok", mark, one), scripts(one, one)),
  audit([touchingScripts], sameTitle("ok", mark), distinctScripts)]) {
  assert.deepEqual(uncertain.runs, []);
  assert.equal(uncertain.warnings.length, 1);
}
// An ambiguous pair must not erase another pair's evidence under the same heading.
const secondAt = s => at.replace(":00Z", ":" + String(s).padStart(2, "0") + "Z");
const prior = { ...broken, steps: [{ ...broken.steps[0], completed_at: secondAt(4) }] };
function fourScripts({ touch, repeat } = {}) {
  const files = ["d", "a", "b", "c"];
  if (repeat) files[repeat] = files[repeat - 1];
  const steps = files.map((file, i) => ({ name: i ? "step " + i : direct.name, run: `echo first\nnode tests/${file}-test.mjs` }));
  const workflow = stepsOf(JSON.stringify({ jobs: { suite: { steps } } }), tests);
  const ends = [7, 9, 14, 18];
  const timed = steps.map(({ name }, i) => ({ ...direct, name, number: i + 1, completed_at: secondAt(ends[i]),
    started_at: secondAt(i === touch ? ends[i - 1] : [5, 8, 11, 15][i]) }));
  const text = steps.map(({ run }, i) => scriptLog(run.split("\n"), i % 2 ? mark : "ok")
    .replaceAll(stamp, secondAt([6, 8, 12, 16][i]).replace("Z", ".2Z "))).join("\n");
  return audit([prior, { ...job, steps: timed }], text, workflow);
}
const allFour = fourScripts();
assert.deepEqual(allFour.runs.map(r => r.passed), [false, true, null, true, null]);
const [failedD, passedD, skippedA, passedB, skippedC] = allFour.runs;
for (const end of [1, 3]) {
  for (const part of [fourScripts({ touch: end }), fourScripts({ repeat: end })]) {
    assert.deepEqual(part.runs, end === 1 ? [failedD, passedB, skippedC] : [failedD, passedD, skippedA]);
    assert.deepEqual(part.asked, result.asked);
    assert.match(part.warnings[0], /2 test step/u);
    const d = record({ tests, runs: part.runs, alone: null, named: new Set(), proof: new Set(), screens: new Set() }).at(-1);
    assert.deepEqual([d.seconds, d.real, d.flaky], end === 3 ? [3, 0, 1] : [4, 1, 0]);
  }
}
const after = log(["##[group]Cleanup", "##[endgroup]"]).replaceAll(":01.952", ":08.952");
const cleaned = (output, cleanup = after) => audit([{ ...job, steps: [clean, post] }],
  scriptLog([one], output).replaceAll(":01.952", ":06.952") + "\n" + cleanup);
const damaged = audit([{ ...broken, steps: [...broken.steps, 17, laterSolo] }], partial);
const cases = [
  audit([only], scriptLog(["echo first", one], mark), block),
  audit([only], scriptLog(["echo first", one], "ok"), block),
  audit([only], scriptLog([one, more], mark)),
  audit([only], scriptLog(["echo first", more], mark), block),
  damaged, cleaned(mark), cleaned("ok")
];
assert.deepEqual(cases.map(c => c.runs.map(r => r.passed)), [[null], [true], [], [], [false], [null], [true]]);
assert.deepEqual(cases.map(c => c.warnings.length), [0, 0, 1, 1, 1, 0, 0]);
assert.deepEqual(cases.map(c => c.asked.length), [1, 1, 1, 1, 0, 1, 1]);
assert.deepEqual(damaged.runs, absent.runs);
const cleanupMark = after + "\n" + log([mark]).replace(":01.952", ":08.952");
assert.deepEqual(cleaned("ok", cleanupMark), cleaned("ok"));
const overlapCleanup = audit([{ ...job, steps: [clean, { ...post, started_at: clean.completed_at }] }],
  scriptLog([one], "ok").replaceAll(":01.952", ":06.952") + "\n" + cleanupMark.replaceAll(":08.952", ":07.952"));
assert.deepEqual(overlapCleanup.runs, []);
assert.equal(overlapCleanup.warnings.length, 1);
for (const script of [["echo first"], ["echo first", one, more], ["echo first", one, one]]) {
  const incomplete = audit([only], scriptLog(script, mark), block);
  assert.deepEqual(incomplete.runs, []);
  assert.equal(incomplete.warnings.length, 1);
}
console.log("ok   #2020 non-runs in separate steps, including a job shared with tests-run");
