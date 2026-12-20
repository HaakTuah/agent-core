// Checks that the core meets, in its own repository, what floor topic 5 asks of every project (#359; AGENTS.md, "The
// core abides by its own rules"): its SECURITY.md lists under rule 5 each input anyone but the user at hand can shape,
// each naming its hostile tests, as the sync's step "16 November 2026, hostile tests for every named input" reads it in a
// project (scripts/steps.mjs), which the core, holding no copy and running no sync, would otherwise never
// read. And that the list and the tests stand together: each file of hostile tests here (`tests/hostile-*-test.mjs`)
// is named by an input and run by the tests workflow; and that each reader that gives a pull request's files to the
// parser is named by that input (#791). Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/own-inputs-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { notDone, project, STEPS } from "../scripts/steps.mjs";
import { inputList } from "../scripts/step-checks-hostile.mjs";
import { runsRunner } from "../scripts/tests-named.mjs";
import { MAP, NETWORK, partsCarried, readMap, runIn } from "../scripts/tests-run.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = f => fs.readFileSync(path.join(root, f), "utf8").replace(/\r\n/gu, "\n");

const step = STEPS.filter(s => s.lead === "16 November 2026, hostile tests for every named input");
ok(step.length === 1, "the sync's step for named inputs is there to read the core with");
const missed = notDone(root, step);
ok(!missed.length, `the core's SECURITY.md lists its inputs under rule 5, each naming hostile tests that are there${missed.length ? `: ${missed.map(m => m.mend).join(" ")}` : ""}`);

const workflow = read(".github/workflows/tests.yml"), map = readMap(read(MAP)), carried = partsCarried(workflow);
const rule5 = missed.some(m => m.unread) ? "" : inputList(project(root)).block.join("\n");
// (an input names its hostile tests after those words, each in backticks, up to the sentence's or clause's end: one file, or a file for each reader)
const named = new Set([...rule5.matchAll(/hostile\s+tests:((?:[^`.;]|`[^`]*`)*)/gu)].flatMap(m => [...m[1].matchAll(/`(tests\/hostile-[a-z-]+-test\.mjs)`/gu)].map(x => x[1])));
const files = fs.readdirSync(path.join(root, "tests")).filter(f => /^hostile-[a-z-]+-test\.mjs$/u.test(f)).map(f => `tests/${f}`);
ok(files.length > 0 && named.size > 0, "the core has files of hostile tests, and its rule 5 names them");
for (const f of files) {
  ok(named.has(f), `${f} is named by an input in SECURITY.md, rule 5${named.has(f) ? "" : `. Mend: name it there, after the words "hostile tests:" of the input it tries, or take the file out`}`);
  // (by a line of its own, or by the step of tests-run.mjs in its part of tests/parts.json, or its default there, which
  // a job of a pull request's run carries and is not network; #1133)
  const part = map.parts?.[f] ?? map.default;
  const run = runIn(workflow).has(f) || (runsRunner(workflow) && !map.refused && part !== NETWORK && Boolean(carried?.has(part)));
  ok(run, `${f} is run by the tests workflow on every pull request${run ? "" : `. Mend: run it in .github/workflows/tests.yml by the step of scripts/tests-run.mjs, as main's does, its part in ${MAP} one a job of a pull request's run carries`}`);
}
for (const f of named) ok(files.includes(f), `${f}, named in SECURITY.md, rule 5, is there${files.includes(f) ? "" : ". Mend: write it, or name the file that holds that input's hostile tests"}`);

// The readers of a pull request's files that give their text to the parser (#791): each script that takes parseWithin
// from tree-walk.mjs, and the shape check that runs them on a pull request, is named by the input of what a pull request
// changes, as the selection is, so that a reader added later stands where its hostile tests are asked.
const changes = rule5.split(/\n(?= {3}- )/u).find(item => /^ {3}- what a pull request changes\b/u.test(item)) ?? "";
const onParser = fs.readdirSync(path.join(root, "scripts")).filter(f => f.endsWith(".mjs") && /\bparseWithin\b[^;]*from "\.\/tree-walk\.mjs"/u.test(read(`scripts/${f}`))).map(f => `scripts/${f}`);
ok(onParser.length > 0, "the core's readers that give a file to the parser are found, each taking parseWithin from tree-walk.mjs");
for (const f of ["scripts/select.mjs", "scripts/shape.mjs", ...onParser]) ok(changes.includes(`\`${f}\``), `${f}, a reader of a pull request's files, is named by the input of what a pull request changes in SECURITY.md, rule 5${changes.includes(`\`${f}\``) ? "" : ". Mend: name it there, with its limits, and its hostile tests after the words \"hostile tests:\""}`);

process.exit(failed ? 1 : 0);
