// Each test of the core runs in its tests workflow (#1546): every file tests/*-test.mjs is run either by a line of
// .github/workflows/tests.yml that is no comment, as `node [<option> …] tests/<file>`, wherever on the line (a run line,
// a loop, a command another script starts after `--`), or by the step that runs scripts/tests-run.mjs, in the part
// tests/parts.json gives it or, where it names none and no line runs it, its default there (#1133). A name only in a
// comment or in a step's condition runs nothing, so it is none. It fails each test nothing runs, so each where the
// workflow has no step of tests-run.mjs and no line of its own runs it, and each whose name holds a character other than
// a letter, a digit, "_", "." or "-", which tests-run.mjs does not run, and a map that names a file not there, a part
// no job of a pull request's run carries or the part network (tests-run.mjs, problems), each saying its mend. This
// repository only: no project runs it. Its tests workflow runs it on every pull request here and every push to main.
// It checks the repository it lies in, from any directory; Node's own modules only.
//
//   node scripts/tests-named.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { readOwn } from "./own-read.mjs";
import { WORKFLOW } from "./tests-parts.mjs";
import { MAP, TEST as RUNS, TESTS, partsCarried, problems, readMap, runIn } from "./tests-run.mjs";
import { own } from "./own-mend.mjs";

const TEST = /-test\.mjs$/u;
const RUNNER =
  /(?:^|[\s;&|(])node\s+(?:-[^\s;&|(]+\s+)*["']?scripts\/tests-run\.mjs(?=$|["'\s;&|)])/u;

// Whether a line of the workflow's text that is no comment runs scripts/tests-run.mjs.
export const runsRunner = (text) =>
  String(text)
    .split(/\r?\n/u)
    .some((line) => !/^\s*#/u.test(line) && RUNNER.test(line));

// The tests of `files` (the names in tests/) that the workflow's text runs nowhere, by a line of its own or, where
// `runner`, through tests-run.mjs, which runs only a name of letters, digits, "_", "." and "-": as "tests/<file>", in
// order.
export function unnamed(text, files, runner = runsRunner(text)) {
  const run = runIn(text);
  return files
    .filter((f) => TEST.test(f) && !(runner && RUNS.test(f)))
    .map((f) => `${TESTS}/${f}`)
    .filter((f) => !run.has(f))
    .sort();
}

// What the check prints and exits with, read where `root` stands: { status, out, err }.
export function report(root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")) {
  let text, files;
  try {
    text = readOwn(path.join(root, WORKFLOW), { root });
    files = fs.readdirSync(path.join(root, TESTS));
  } catch (e) {
    return {
      status: 1,
      out: [],
      err: [
        own`FAIL: ${WORKFLOW} or the folder ${TESTS}/ could not be read (${e.message}). Mend: run it from a clone of the core, where both stand`,
      ],
    };
  }
  const runner = runsRunner(text),
    err = [];
  if (runner) {
    let mapText = null;
    try {
      mapText = readOwn(path.join(root, MAP), { root });
    } catch (e) {
      err.push(
        own`FAIL: ${WORKFLOW} runs scripts/tests-run.mjs, but ${MAP} could not be read (${e.message}). Mend: write it as it stands on main`,
      );
    }
    const map = mapText === null ? null : readMap(mapText),
      carried = partsCarried(text);
    if (map?.refused) err.push(`FAIL: ${map.refused}`);
    else if (map && !carried)
      err.push(
        own`FAIL: ${WORKFLOW}: the parts its suites carry on a pull request could not be read from the matrix of its job suites. Mend: keep its matrix one line "include: \${{ fromJSON((github.event_name == 'pull_request' || github.event_name == 'push') && '<their list>' || ...) }}", as main's is`,
      );
    else if (map) err.push(...problems(map, files, carried).map((p) => `FAIL: ${p}`));
  }
  err.push(
    ...unnamed(text, files, runner).map(
      (f) =>
        own`FAIL: ${f} is run by no line of ${WORKFLOW}, so its cases hold nothing in CI. Mend: ${runner ? `rename it with letters, digits, "_", "." and "-" alone, the names scripts/tests-run.mjs runs` : `run node scripts/tests-run.mjs with the job's parts in a step of the job suites there, as main's does, which runs each test no line names in its part of ${MAP}`}`,
    ),
  );
  if (err.length) return { status: 1, out: [], err };
  return {
    status: 0,
    out: [
      `each of the ${files.filter((f) => TEST.test(f)).length} tests of ${TESTS}/ is run by ${WORKFLOW}, by a line of its own or in its part of ${MAP}`,
    ],
    err: [],
  };
}

function main() {
  const { status, out, err } = report();
  for (const line of err) console.error(asText(line));
  for (const line of out) console.log(asText(line));
  return status;
}

if (guard(import.meta.url)) process.exitCode = main();
