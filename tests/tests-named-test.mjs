// Tests the check that each test of the core runs in its tests workflow (scripts/tests-named.mjs; #1546): a test run by
// a line that is no comment, or by the step of tests-run.mjs in its part (#1133), passes; where no such step stands, one
// named only in a comment or a step's condition, or not at all, fails with its mend, and so does a map that tests-run.mjs
// could not run by (the forms of a line and of the map: tests/tests-run-test.mjs); and the core's own workflow runs
// every test. Uses the core's YAML and bash readers.
//
//   node tests/tests-named-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { report, runsRunner, unnamed } from "../scripts/tests-named.mjs";
import { read, runIn } from "../scripts/tests-run.mjs";
import { LONGEST } from "../scripts/yaml-keys.mjs";
import { root, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}`); } };

ok(unnamed("run: node tests/a-test.mjs\n", ["a-test.mjs", "b-test.mjs", "mutation", "c.mjs"]).join() === "tests/b-test.mjs",
  "of the files of tests/, only a test file no line runs is named; a folder or a file of another name is not");
ok(unnamed("steps:\r\n  - run: node tests/a-test.mjs\r\n  - run: node tests/b-test.mjs\r\n", ["b-test.mjs", "a-test.mjs"]).length === 0, "line ends of Windows are read as Unix's");
ok(runsRunner("        run: node scripts/printer.mjs node scripts/tests-run.mjs \"$PARTS\"\n") && !runsRunner("# run: node scripts/tests-run.mjs x\n") && !runsRunner("        run: node scripts/tests-run.mjsx\n")
  && unnamed("run: node scripts/tests-run.mjs x\n", ["a-test.mjs"]).length === 0, "the step of tests-run.mjs, by a line that is no comment, runs each test no line names");
ok(unnamed("run: node scripts/tests-run.mjs x\n", ["a+b-test.mjs", "a b-test.mjs", "c-test.mjs"]).join() === "tests/a b-test.mjs,tests/a+b-test.mjs",
  "but not one whose name holds a character the runner does not run, which nothing then runs");

const workflow = (...steps) => JSON.stringify({ jobs: { sample: { steps } } });
const mentions = workflow(
  { name: "node tests/a-test.mjs", run: "echo ok # node tests/b-test.mjs" },
  { run: "echo node tests/c-test.mjs\nprintf ' node tests/d-test.mjs '" },
  { run: "node other.mjs -- node tests/e-test.mjs" },
  { run: "node --check tests/f-test.mjs" },
  { run: "node --require tests/g-test.mjs other.mjs" });
ok(!runIn(mentions).size, "titles, trailing comments, printed names, arguments and syntax checks run no test");
const actual = workflow(
  { run: "node --require x './tests/a-test.mjs' tests/arg-test.mjs" },
  { run: "node --require=before --test --import setup tests/b-test.mjs ./tests/c-test.mjs # node tests/no-test.mjs" },
  { run: "node -r setup -- ./tests/d-test.mjs" });
ok([...runIn(actual)].sort().join() === "tests/a-test.mjs,tests/b-test.mjs,tests/c-test.mjs,tests/d-test.mjs",
  "Node option values are consumed and only --test takes more than one file");
const batch = "node scripts/tests-run.mjs rest";
for (const step of [{ name: batch, run: "true" }, { run: "true # " + batch }, { run: "echo " + batch },
  { run: batch + " --list" }, { if: false, run: batch }, { if: "${{ false }}", run: batch }])
  ok(!runsRunner(workflow(step)), "a mention, listing or disabled step runs no batch");
ok(runsRunner(workflow({ run: "node --require x ./scripts/printer.mjs node ./scripts/tests-run.mjs rest" })),
  "the printer forwards a real batch invocation");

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
  const matrix = `jobs:
  upgrade:
    strategy:
      matrix:
        include: \${{ fromJSON(github.event_name == 'pull_request' && '[{"os":"ubuntu-latest","part":"older"}]' || '[{"os":"ubuntu-latest","part":"older"}]') }}
    steps:
      - run: echo ok
  suites:
    strategy:
      matrix:
        include: \${{ fromJSON(${pull} && '[{"os":"ubuntu-latest","parts":"rest third"}]' || github.event_name == 'schedule' && '[{"os":"windows-latest","parts":"faults"}]' || '[{"os":"ubuntu-latest","parts":"rest third"},{"os":"windows-latest","parts":"faults"}]') }}
`;
  fs.writeFileSync(path.join(made, ".github/workflows/tests.yml"), `${matrix}    steps:\n      - run: node scripts/printer.mjs node scripts/tests-run.mjs "$PARTS"\n`);
  fs.writeFileSync(path.join(made, "tests/parts.json"), JSON.stringify({ default: "third", linux: [], parts: { "tests/a-test.mjs": "rest" } }));
  const file = path.join(made, ".github/workflows/tests.yml"), saved = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, saved + "      - run: echo node tests/b-test.mjs\n");
  ok(read(made, "third", {}).tests?.map(t => t.file).join() === "tests/b-test.mjs" && !report(made).status,
    "a printed test stays in the default batch even when the workflow passes the name check");
  const net = "tests/nuget-fetch-test.mjs";
  fs.writeFileSync(path.join(made, net), "");
  for (const line of [`name: node ${net}\n        run: echo ok`, `run: echo node ${net}`, `run: echo ok # node ${net}`, `run: node ${net}`]) {
    fs.writeFileSync(file, saved + "      - " + line + "\n");
    const check = report(made), refused = read(made, "third", {}).refused;
    ok(check.status === 1 && refused?.includes(net) && mended(`FAIL: ${refused}`, { from: made }),
      "a network test without its dedicated network step cannot fall into the ordinary batch");
  }
  fs.writeFileSync(file, saved + `      - if: contains(matrix.parts, 'network')\n        run: node ${net}\n`);
  const mapping = path.join(made, "tests/parts.json"), original = fs.readFileSync(mapping, "utf8");
  fs.writeFileSync(mapping, JSON.stringify({ default: "third", linux: [], parts: { [net]: "rest" } }));
  ok(report(made).status === 1 && read(made, "rest", {}).refused?.includes(net),
    "even beside a dedicated step, an ordinary map assignment cannot start a network test");
  fs.writeFileSync(mapping, original);
  fs.rmSync(path.join(made, net));
  for (const text of [workflow({ if: false, run: "node tests/b-test.mjs" }),
    "jobs:\n  sample:\n    if: ${{ false }}\n    steps:\n      - run: node tests/b-test.mjs",
    "jobs: [<invented>", "#".repeat(LONGEST + 1), workflow({ run: ["node tests/b-test.mjs"] })]) {
    fs.writeFileSync(file, text);
    const check = report(made), refused = read(made, "third", {}).refused;
    ok(check.status === 1 && mended(check.err.join("\n"), { from: made }) && refused && mended(`FAIL: ${refused}`, { from: made }),
      "unreadable or disabled dedicated steps fail with a mend instead of moving tests into the default batch");
  }
  fs.writeFileSync(file, saved);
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
const dedicated = runIn(fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8"));
ok(["nuget-fetch", "nuget-gate-network", "npm-mend", "init-dotnet", "own-inputs", "core-yml", "lint", "stryker",
  "upgrade", "staged-first", "staged-second", "staged-third", "staged-steps"].every(name => dedicated.has(`tests/${name}-test.mjs`)),
  "the network, staged and other dedicated tests retain their own steps");
ok(own.status === 0, `the core's own workflow runs each of its tests: ${own.err.join("; ")}`);

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
