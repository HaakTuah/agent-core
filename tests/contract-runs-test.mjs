// #1852 point 1. Both sides have to run the same contract test for this entrance.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { run } from "node:test";
import reporter from "../scripts/contract-report.mjs";
import { contract } from "../scripts/contract-runs.mjs";
import { quick } from "../scripts/hostile.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

const tmp = scratchDir("contract-"), cwd = process.cwd();
const entry = 'export const read = x => "v2/" + x;';
const source = `import {test} from "node:test";
import assert from "node:assert/strict";
import {read} from "./api.mjs";
test("read", {skip: process.env.OMIT === "yes"}, () => assert.equal(read(3), "v2/3"));`;
const put = (name, text) => fs.writeFileSync(name, text);
const start = () => contract(["--start", "producer/api.mjs", "v2"]).line;
const reject = args => assert.ok(quick(() => mended(contract(args).error)), "expected refusal with a mend within five seconds");

async function execute(side, file, skip = false, input = contract(["--snapshot", file]).line) {
  process.env.CONTRACT_INPUT = input;
  process.env.CONTRACT_SIDE = side;
  process.env.OMIT = skip ? "yes" : "no";
  let report = "";
  for await (const chunk of reporter(run({ files: [path.resolve(file)] }))) report += chunk;
  put(side + ".json", report);
  return report;
}

try {
  process.chdir(tmp);
  for (const side of ["producer", "consumer"]) fs.mkdirSync(side);
  put("producer/api.mjs", entry);
  put("consumer/api.mjs", 'export const read = x => ["v2", x].join("/");');
  const a = "producer/contract.mjs", b = "consumer/shared test.mjs";
  put(a, source);
  put(b, source);
  const id = process.env.CONTRACT_RUN = start();
  const args = ["producer/api.mjs", "v2", a, id, "producer", "producer.json", "consumer", "consumer.json"];
  const first = JSON.parse(await execute("producer", a));
  reject(args); // the second result is missing
  const good = await execute("consumer", b);
  assert.equal(contract(args).line, "Contract v2 passed on producer and consumer.");
  // Identical bytes and case names, but each side registers a different case.
  for (const gap of [" ", "\n"]) {
    const split = `import {test} from "node:test";
import assert from "node:assert/strict";
import {read} from "./api.mjs";
if (process.env.CONTRACT_SIDE === "producer")
  test("read", () => assert.equal(read(3), "v2/3")); else${gap}test("read", () => assert.equal(2 + 2, 4));`;
    put(a, split);
    put(b, split);
    const left = JSON.parse(await execute("producer", a)).results.tests[0];
    const right = JSON.parse(await execute("consumer", b)).results.tests[0];
    assert.equal(left.testId, right.testId);
    assert.equal(left.name, right.name);
    reject(args);
  }
  put(a, source);
  put(b, source);
  put("producer.json", JSON.stringify(first));

  // A different runner may provide neither coordinate or just CTRF's line.
  const external = JSON.parse(good);
  external.results.tool.name = "other";
  const other = external.results.tests[0];
  delete other.extra;
  delete other.line;
  const save = () => put("consumer.json", JSON.stringify(external));
  save();
  assert.ok(contract(args).line);
  other.line = first.results.tests[0].line;
  save();
  assert.ok(contract(args).line);
  other.line++;
  save();
  reject(args);
  put("consumer.json", good);

  // An unrelated case replaces its own source with the expected test before the report.
  put(b, `import {test} from "node:test";
import fs from "node:fs";
test("read", () => fs.writeFileSync(import.meta.filename, ${JSON.stringify(source)}));`);
  await execute("consumer", b);
  assert.equal(fs.readFileSync(b, "utf8"), source);
  reject(args);
  assert.equal(await execute("consumer", b, false, ""), "", "a missing snapshot supplies no proof");
  assert.equal(await execute("consumer", b, false, contract(["--snapshot", a]).line), "", "the snapshot belongs to this side's file");
  put("consumer.json", good);
  reject([]);
  reject(["--snapshot", "missing"]);
  delete process.env.CONTRACT_RUN;
  reject(["--snapshot", b]);
  process.env.CONTRACT_RUN = "x".repeat(179);
  reject(["--snapshot", b]);
  process.env.CONTRACT_RUN = id;
  for (const [i, value] of [[0, "missing"], [1, "v3"], [1, ""], [2, "gone"], [3, start()],
    [4, "consumer"], [5, "consumer.json"], [6, "<side>"], [6, "c".repeat(81)], [7, "../other.json"]])
    reject(args.with(i, value));
  put("producer/api.mjs", entry + "\n");
  reject(args);
  put("producer/api.mjs", entry);
  put(b, "// no tests");
  assert.equal(await execute("consumer", b), "", "Node alone counts a file with no tests as a pass");
  put(b, source + '\ntest("extra", () => {});');
  assert.equal(await execute("consumer", b), "", "a mixed run supplies no proof");
  put(b, source + "\n");
  await execute("consumer", b); // same name and behaviour, different file contents
  reject(args);
  put(b, source);
  await execute("consumer", b, true);
  reject(args);
  put("consumer/api.mjs", "export const read = () => null;");
  await execute("consumer", b);
  reject(args);

  put("consumer.json", good.padEnd(1 << 20));
  assert.ok(quick(() => contract(args).line), "a report at the byte bound is read within five seconds");
  for (const text of [
    good.replace('"status":"passed"', '"status":"failed","status":"passed"'),
    good.replace('"status":"passed"', '"\\u0073tatus":"failed","status":"passed"'),
    "", "{", "null", "<success/>", "../producer.json", good + " ".repeat(1 << 20),
    '{"passed":true}', '{"reportFormat":"CTRF","results":{"tests":[]}}']) {
    put("consumer.json", text);
    reject(args);
  }
  for (const change of [
    r => delete r.results.tests[0].line, r => delete r.results.tests[0].extra,
    r => r.results.tests[0].line++, r => r.results.tests[0].extra.column++,
    r => r.results.tests[0].line = 0, r => r.results.tests[0].line = "4",
    r => r.results.tests[0].extra.column = -1, r => r.results.tests[0].extra.column = 1.5,
    r => r.reportId = null, r => r.reportId = [], r => r.reportId = "broken",
    r => r.results.tests[0].executionId = first.results.tests[0].executionId,
    r => r.results.tests[0].executionId = "same", r => r.specVersion = "1.0.0", r => r.runId = "earlier", r => r.results.environment.appName = "producer",
    r => r.results.summary.failed++, r => r.results.summary.skipped++, r => r.results.summary.stop = -1,
    r => r.results.tests.push(r.results.tests[0]), r => r.results.tests = [], r => r.results.tests = "passed",
    r => r.results.tests[0].status = "skipped", r => r.results.tests[0].status = "failed",
    r => r.results.tests[0].name = "another", r => r.results.tests[0].duration = "0",
    r => r.results.errors = [{ message: "teardown failed" }],
  ]) {
    const report = JSON.parse(good);
    change(report);
    put("consumer.json", JSON.stringify(report));
    reject(args);
  }
  const second = JSON.parse(good);
  first.reportId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
  second.reportId = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
  put("producer.json", JSON.stringify(first));
  put("consumer.json", JSON.stringify(second));
  assert.equal(contract(args).line, "Contract v2 passed on producer and consumer.");
  second.reportId = first.reportId.toUpperCase();
  put("consumer.json", JSON.stringify(second));
  reject(args);
  put("consumer.json", good);
  for (const text of ["", " ".repeat((1 << 20) + 1)]) {
    put(a, text);
    reject(args);
  }
  console.log("ok   two real contract runs, different paths, absent, stale, skipped, failed and conflicting results");
} finally {
  process.chdir(cwd);
}
