// Tests the check that each test of the core runs in its tests workflow (scripts/tests-named.mjs; #1546): a test run by
// a line that is no comment, or by the step of tests-run.mjs in its part (#1133), passes; where no such step stands, one
// named only in a comment or a step's condition, or not at all, fails with its mend, and so does a map that tests-run.mjs
// could not run by (the forms of a line and of the map: tests/tests-run-test.mjs); and the core's own workflow runs
// every test. Node's own modules.
//
//   node tests/tests-named-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { report, runsRunner, unnamed } from "../scripts/tests-named.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}`); } };

ok(unnamed("run: node tests/a-test.mjs\n", ["a-test.mjs", "b-test.mjs", "mutation", "c.mjs"]).join() === "tests/b-test.mjs",
  "of the files of tests/, only a test file no line runs is named; a folder or a file of another name is not");
ok(unnamed("run: node tests/a-test.mjs\r\nrun: node tests/b-test.mjs\r\n", ["b-test.mjs", "a-test.mjs"]).length === 0, "line ends of Windows are read as Unix's");
ok(runsRunner("        run: node scripts/printer.mjs node scripts/tests-run.mjs \"$PARTS\"\n") && !runsRunner("# run: node scripts/tests-run.mjs x\n") && !runsRunner("        run: node scripts/tests-run.mjsx\n")
  && unnamed("run: node scripts/tests-run.mjs x\n", ["a-test.mjs"]).length === 0, "the step of tests-run.mjs, by a line that is no comment, runs each test no line names");
ok(unnamed("run: node scripts/tests-run.mjs x\n", ["a+b-test.mjs", "a b-test.mjs", "c-test.mjs"]).join() === "tests/a b-test.mjs,tests/a+b-test.mjs",
  "but not one whose name holds a character the runner does not run, which nothing then runs");

const made = scratchDir("tests-named-");
try {
  fs.mkdirSync(path.join(made, ".github/workflows"), { recursive: true });
  fs.mkdirSync(path.join(made, "tests/mutation"), { recursive: true });
  for (const f of ["a-test.mjs", "b-test.mjs"]) fs.writeFileSync(path.join(made, "tests", f), "");
  // (the runner its mend names, there by name, as in a clone of the core)
  fs.mkdirSync(path.join(made, "scripts"));
  fs.writeFileSync(path.join(made, "scripts/tests-run.mjs"), "");
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), "steps:\n  - run: node tests/a-test.mjs\n  - run: node tests/b-test.mjs\n");
  const fine = report(made);
  ok(fine.status === 0 && fine.err.length === 0 && /each of the 2 tests/u.test(fine.out.join()), `a root whose tests all run passes: ${fine.out}`);
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), "steps:\n  # - run: node tests/b-test.mjs\n  - run: node tests/a-test.mjs\n");
  const bad = report(made);
  ok(bad.status === 1 && bad.err.length === 1 && bad.err[0].startsWith("FAIL: tests/b-test.mjs is run by no line") && mended(bad.err.join("\n"), { from: made }),
    `a test no line runs fails, saying its mend: ${bad.err}`);
  // (the step of tests-run.mjs and its map: each test runs in its part, or its default; a map line for a file not
  // there, or for a part only the hourly run carries, fails, saying its mend)
  const pull = "(github.event_name == 'pull_request' || github.event_name == 'push')";
  const matrix = `jobs:\n  suites:\n    strategy:\n      matrix:\n        include: \${{ fromJSON(${pull} && '[{"os":"ubuntu-latest","parts":"rest third"}]' || github.event_name == 'schedule' && '[{"os":"windows-latest","parts":"faults"}]' || '[{"os":"ubuntu-latest","parts":"rest third"},{"os":"windows-latest","parts":"faults"}]') }}\n  upgrade:\n    strategy:\n      matrix:\n        include: \${{ fromJSON(${pull} && '[{"os":"ubuntu-latest","part":"older"}]' || '[{"os":"ubuntu-latest","part":"older"}]') }}\n`;
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), `${matrix}    steps:\n      - run: node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"\n`);
  fs.writeFileSync(path.join(made, "tests/parts.json"), JSON.stringify({ default: "third", linux: [], parts: { "tests/a-test.mjs": "rest" } }));
  fs.writeFileSync(path.join(made, "tests/a+b-test.mjs"), "");
  const odd = report(made);
  ok(odd.status === 1 && odd.err.length === 1 && odd.err[0].startsWith("FAIL: tests/a+b-test.mjs is run by no line") && /Mend: rename it/u.test(odd.err[0]) && mended(odd.err.join("\n"), { from: made }),
    `a test whose name the runner does not run fails, saying its mend: ${odd.err}`);
  fs.rmSync(path.join(made, "tests/a+b-test.mjs"));
  const mapped = report(made);
  ok(mapped.status === 0 && /in its part of tests\/parts\.json/u.test(mapped.out.join()), `a root that runs its tests through tests-run.mjs, by their parts, passes: ${mapped.err}`);
  fs.writeFileSync(path.join(made, "tests/parts.json"), JSON.stringify({ default: "third", linux: [], parts: { "tests/a-test.mjs": "faults" } }));
  const hourly = report(made);
  ok(hourly.status === 1 && hourly.err.length === 1 && hourly.err[0].includes("tests/a-test.mjs is given the part faults, which no job of a pull request's run carries") && mended(hourly.err.join("\n"), { from: made }),
    `a map line for a part only the hourly run carries, which would take the test off every pull request's run, fails, saying its mend: ${hourly.err}`);
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), `${matrix.replace(pull, "github.event_name == 'push'")}    steps:\n      - run: node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"\n`);
  const unread = report(made);
  ok(unread.status === 1 && unread.err.length === 1 && /carry on a pull request could not be read/u.test(unread.err[0]) && mended(unread.err.join("\n"), { from: made }),
    `a workflow whose matrix gives a pull request's run no list of its own fails, saying its mend: ${unread.err}`);
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), `${matrix}    steps:\n      - run: node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"\n`);
  fs.writeFileSync(path.join(made, "tests/parts.json"), JSON.stringify({ default: "third", linux: [], parts: { "tests/gone-test.mjs": "rest" } }));
  const stale = report(made);
  ok(stale.status === 1 && stale.err.length === 1 && stale.err[0].includes("tests/gone-test.mjs is no test") && mended(stale.err.join("\n"), { from: made }), `a map line for a file not there fails, saying its mend: ${stale.err}`);
  fs.rmSync(path.join(made, "tests/parts.json"));
  const noMap = report(made);
  ok(noMap.status === 1 && /could not be read/u.test(noMap.err.join()) && mended(noMap.err.join("\n"), { from: made }), `a workflow that runs tests-run.mjs with no map fails, saying its mend: ${noMap.err}`);
  fs.rmSync(path.join(made, ".github"), { recursive: true });
  const gone = report(made);
  ok(gone.status === 1 && /could not be read/u.test(gone.err.join()) && mended(gone.err.join("\n"), { from: made }), "a workflow that is not there fails, saying so and its mend");
} finally { fs.rmSync(made, { recursive: true, force: true }); }

const own = report();
ok(own.status === 0, `the core's own workflow runs each of its tests: ${own.err.join("; ")}`);

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
