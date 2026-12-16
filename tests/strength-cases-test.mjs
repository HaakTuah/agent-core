// #1968: the core's extra strength trials choose the changed lines alone and never count their budget as a catch.
// The four kinds through the check itself are in tests/strength-test.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { branches, read } from "../scripts/strength-branches.mjs";
import { bounded, details, judge, spread, summary, trialText, workflow, workflowReaders } from "../scripts/strength-cases.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { LARGEST } from "../scripts/tree-walk.mjs";
import { LONGEST as YAML_LIMIT } from "../scripts/yaml-keys.mjs";
import { MARK } from "../scripts/own-mend.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

const one = new Set([1]);
const change = (text, f) => text.slice(0, f.at) + f.replacement + text.slice(f.at + f.length);
const part = (text, f) => text.slice(f.at, f.at + f.length);
{
  const text = "name: test\r\n  # not a step\r\n\n  run: echo one\r\n  run: echo two";
  const found = workflow(text, new Set([2, 3, 4, 5]));
  assert.deepEqual(found.map(f => f.line), [4, 5]);
  assert.equal(change(text, found[0]), text.replace("  run: echo one\r\n", ""));
  assert.equal(change(text, found[1]), text.replace("  run: echo two", ""));
}
{
  const all = "tests/job-holds-test.mjs", direct = "tests/tests-parts-test.mjs";
  const tests = { [all]: "reads all", [direct]: "reads the matrix", "tests/own-description-test.mjs": "runWorkflow", "tests/workflows-test.mjs": "shell" };
  const same = (f, text) => text === tests[f];
  assert.deepEqual(workflowReaders(".github/workflows/tests.yml", tests, same), [direct, all]);
  assert.deepEqual(workflowReaders(".github/workflows/own-description.yml", tests, same), [all]);
  assert.deepEqual(workflowReaders(".github/workflows/tests.yml", { ...tests, [direct]: "changed" }, same), [all]);
  assert.deepEqual(workflowReaders(".github/workflows/trial.yaml", { ...tests, [all]: "" }, same), []);
  assert.deepEqual(workflowReaders(".github/workflows/tests.yml", {}, same), []);
  const others = ["tests/other/job-holds-test.mjs", "other/job-holds-test.mjs", "tests/Job-holds-test.mjs",
    "tests/job-holds-test.js", "tests/job-holds-test-test.mjs", "tests/tests-parts-test.mjs.bak"];
  assert.deepEqual(workflowReaders(".github/workflows/tests.yml", Object.fromEntries(others.map(t => [t, "other"])), () => true), []);
}
{
  const root = scratchDir("strength-bounds-");
  try {
    const file = "input.js";
    fs.writeFileSync(path.join(root, file), "a".repeat(MIB));
    assert.equal(trialText(file, root).length, MIB);
    fs.appendFileSync(path.join(root, file), "b");
    assert.equal(trialText(file, root), null);
    for (const name of [null, "", "./", "../outside", "gone", path.join(root, file)]) assert.equal(trialText(name, root), null);
  } finally { removeScratch(root); }
  assert.equal(workflow("a".repeat(YAML_LIMIT), one)[0].length, YAML_LIMIT);
  assert.equal(workflow("a".repeat(YAML_LIMIT + 1), one), null);
  assert.equal(workflow(null, one), null);
  assert.deepEqual(workflow("", one), []);
  assert.deepEqual(workflow("name: hi", new Set([-1, 0, 2])), []);
  assert.equal(branches("a && b".padEnd(LARGEST.javascript), one, false).length, 2);
  assert.equal(branches("a && b".padEnd(LARGEST.javascript + 1), one, false), null);
  assert.equal(branches({}, one, false), null);
}
{
  // The worker returns only the result. Call its reader here to check that even a rejected tree is freed once.
  let freed = 0;
  const parse = () => ({ rootNode: { hasError: true }, delete() { freed++; } });
  assert.equal(read(parse, "if (", one, false), null);
  assert.equal(freed, 1);
  assert.equal(read(() => null, "a && b", one, false), null);
}
{
  const text = "const ok = a && !said && inSet(x); // && no";
  const terms = branches(text, one, false);
  assert.deepEqual(terms.map(f => part(text, f)).sort(), ["!said", "a", "inSet(x)"]);
  assert.equal(change(text, terms.find(f => f.column === 17)), text.replace("!said", "true"));
  assert.deepEqual(branches("const x = 'a && b'; const y = /&&/;", one, false), []);
  assert.deepEqual(branches("const x = a || b;", one, false), []);
  const already = "const x = a && true;";
  assert.deepEqual(branches(already, one, false).map(f => part(already, f)), ["a"]);
  assert.deepEqual(branches("if (x) y(); else z();", one, false).map(f => f.kind), ["branch", "branch"]);
  const ternary = "const a = b ?\n  1 :\n  2;";
  assert.deepEqual(branches(ternary, new Set([3]), false).map(f => part(ternary, f)), ["2"]);
  const multi = "if (x) {\n a();\n}";
  assert.deepEqual(branches(multi, one, false), []);
  assert.equal(branches(multi, new Set([1, 2, 3]), false).length, 1);
  assert.equal(branches("const a = ", one, false), null);
  assert.equal(branches("a &&\rb", one, false), null);
}
{
  const source = "assert.ok(xs.every(p), ys.every(q));";
  const found = branches(source, one, true);
  assert.deepEqual(found.map(f => f.kind), ["assertion", "every assertion"]);
  assert.equal(change(source, found[1]), "assert.ok(xs.every(() => false), ys.every(q));");
  assert.deepEqual(branches("ok(/* none */); assert(true);", one, true).map(f => f.replacement), [null, null]);
  assert.deepEqual(branches("xs.every(p); logger.ok(true);", one, true), []);
  assert.deepEqual(branches("ok(xs.some(p)); ok(Boolean(x)); ok(xs.every());", one, true).map(f => f.kind), ["assertion", "assertion", "assertion"]);
  assert.deepEqual(branches(source, new Set([2]), true), []);
}
{
  const jobs = ["branch", "branch", "assertion", "workflow line", "&& term"].map(kind => ({ kind, tests: ["one"] }));
  jobs[0].tests.push("two");
  assert.equal(spread(jobs)[0], jobs[1]);
  assert.deepEqual(spread(jobs).map(j => j.kind), ["branch", "assertion", "workflow line", "&& term", "branch"]);
  const first = { file: "a.mjs", kind: "branch", status: "Killed", line: 1 };
  const missed = { ...first, status: "Survived", file: "a\n::[]<x>.mjs", column: 22 };
  const shown = details([...Array(100).fill(first), missed, { ...first, status: "Pending" }], []);
  assert.match(shown[0], /Survived \(column 22\)$/u);
  assert.doesNotMatch(shown[0], /[\n<\[]|::/u);
  assert.equal(shown.at(-1), "1 more locations omitted.");
  const empty = { file: "t.mjs", kind: "empty assertion", line: 2 };
  const crowded = details([missed], Array(100).fill(empty));
  assert.equal(crowded[0], shown[0]);
  assert.match(crowded[1], /empty assertion/u);
  assert.equal(crowded.at(-1), "1 more locations omitted.");
}
{
  let calls = [];
  const timeout = async (test, dir, limit, env) => { calls.push(limit); assert.equal(env[MARK], undefined); return { result: "timeout" }; };
  const trial = bounded(5000, timeout, () => 1000);
  assert.equal((await trial("t", ".", 7)).result, "pending");
  assert.equal((await trial("t", ".", 2)).result, "timeout");
  assert.deepEqual(calls, [3, 2]);
  const job = { tests: ["t"], file: "unknown.js", text: "a", at: 0, length: 1, replacement: "b" };
  const dir = scratchDir("strength-cases-");
  try {
    await judge([job], dir, 1, timeout, () => 1);
    assert.equal(job.status, "Pending");
    assert.deepEqual(calls, [3, 2]);
    const afterStart = { ...job, status: undefined };
    let clock = 0;
    const passes = async () => { clock = 5000; return { result: "passed", took: 0 }; };
    await judge([afterStart], dir, 5000, passes, () => clock);
    assert.equal(afterStart.status, "Pending");
    const pair = () => ({ ...job, tests: ["slow", "fast"], status: undefined });
    const first = pair(), next = pair(), seen = [];
    const runPair = async name => {
      seen.push(name);
      if (name === "slow") return { result: "timeout" };
      return { result: seen.length === 3 ? "failed" : "passed", took: 0 };
    };
    await judge([first, next], dir, 5000, runPair, () => 1);
    assert.deepEqual(seen, ["slow", "fast", "fast", "fast"]);
    assert.equal(first.status, "Killed");
    assert.deepEqual(first.killedBy, ["fast"]);
    assert.equal(next.status, "Pending");
    // A launch failure after a clean run is no catch. Another test can still catch the same fault.
    const alone = { ...job, status: undefined }, both = { ...pair(), tests: ["t", "fast"] };
    const target = path.join(dir, job.file);
    fs.writeFileSync(target, job.text);
    const launches = async name => {
      if (fs.readFileSync(target, "utf8") === job.text) return { result: "passed", took: 0 };
      return name === "t" ? { result: "failed", launchError: "EAGAIN" } : { result: "failed" };
    };
    await judge([alone, both], dir, 5000, launches, () => 1);
    assert.equal(alone.status, "Pending");
    assert.match(summary([alone, both]), /1 of 1 .*1 pending\.$/u);
    assert.equal(both.status, "Killed");
    assert.deepEqual(both.killedBy, ["fast"]);
    assert.equal(fs.readFileSync(target, "utf8"), job.text);
    const withoutStart = { ...job, status: undefined };
    const refused = async () => ({ result: "failed", launchError: "ENOENT" });
    assert.deepEqual(await judge([withoutStart], dir, 5000, refused, () => 1), []);
    assert.equal(withoutStart.status, "Pending");
    const broken = { ...job, status: undefined };
    assert.deepEqual(await judge([broken], dir, 5000, async () => ({ result: "failed" }), () => 1), ["t"]);
    assert.equal(broken.status, "NoCoverage");
    const during = pair();
    const late = async name => ({ result: fs.readFileSync(target, "utf8") === job.text ? "passed" : name === "slow" ? "timeout" : "failed", took: 0 });
    await judge([during], dir, 5000, late, () => 1);
    assert.equal(during.status, "Killed");
    assert.deepEqual(during.killedBy, ["fast"]);
  } finally { removeScratch(dir); }
}
{
  // Changing a term must not join it to return or turn a new statement into a call.
  const dir = scratchDir("strength-terms-");
  try {
    const file = "allow.mjs", test = "test.mjs";
    fs.writeFileSync(path.join(dir, test), 'import assert from "node:assert/strict"; import {allow} from "./allow.mjs"; assert.equal(allow(false,true),true);');
    for (const body of ["return !a&&b", "return!a&&b", "return(!a)&&b", "String()\n!a&&b;return true"]) {
      const text = `export function allow(a,b){${body}}`;
      fs.writeFileSync(path.join(dir, file), text);
      const jobs = branches(text, new Set([1, 2]), false).map(f => ({ ...f, file, text, tests: [test] }));
      await judge(jobs, dir, 5000, undefined, () => 1);
      assert.deepEqual(jobs.map(j => j.status), ["Survived", "Survived"], body);
    }
  } finally { removeScratch(dir); }
}
console.log("ok   changed workflow and JavaScript lines, empty assertions, the budget and plain locations");
