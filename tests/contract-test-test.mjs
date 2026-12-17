// #1852 point 1. Both sides have to run the same contract test for this entrance.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { run } from "node:test";
import reporter, { contract } from "../scripts/contract-test.mjs";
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
const reject = args => assert.ok(mended(contract(args).error), "expected refusal with a mend");

async function execute(side, file, skip = false) {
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
  reject([]);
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

  for (const text of ["", "{", "null", "<success/>", "../producer.json", good + " ".repeat(1 << 20),
    '{"passed":true}', '{"reportFormat":"CTRF","results":{"tests":[]}}']) {
    put("consumer.json", text);
    reject(args);
  }
  for (const change of [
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
  put("consumer.json", good);
  for (const text of ["", " ".repeat((1 << 20) + 1)]) {
    put(a, text);
    reject(args);
  }
  console.log("ok   two real contract runs, different paths, absent, stale, skipped, failed and conflicting results");
} finally {
  process.chdir(cwd);
}
