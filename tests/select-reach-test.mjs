// A change to the core's QUEUE.md must run the test that reads its rows (#2517, tasks/tests.md).
// A change to the archive must run the tests that read the core's own items (#2650).
// Use the config the suites read. A project's own queue may be a file no test reads (select-test.mjs).
//
//   node tests/select-reach-test.mjs
import { coreText } from "../scripts/own-read.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { matcher } from "../scripts/select-matcher.mjs";
import { selection } from "../scripts/select-reach.mjs";
import { parseConfig } from "../scripts/shape-config.mjs";

const { ok, done } = tally();
const config = parseConfig(coreText(".github/shape.json"));
const form = "tests/queue-only-test.mjs";
const reasons = "tests/reasons-test.mjs", holders = "tests/holders-test.mjs";
const tests = new Set([form, reasons, holders].filter(matcher(config.tests)));
const texts = Object.fromEntries([...tests].map(file => [file, coreText(file)]));
const pick = changed => selection({ changed, config, texts, tests, reach: new Map() });

const report = "reports/example.md";
for (const changed of [["QUEUE.md"], [report, "QUEUE.md"]]) {
  const run = pick(changed);
  ok(run.all && run.tests.includes(form), `a change to ${changed.join(" and ")} runs the whole suite including the queue form test`, JSON.stringify(run.tests));
}
for (const item of ["archive/instructions/items-244.md", "archive/instructions/issue-744.md"]) {
  const run = pick([item]);
  ok(run.all && run.tests.includes(reasons) && run.tests.includes(holders), `a change to ${item} alone runs the whole suite including the reasons and holders tests`, JSON.stringify(run.tests));
}
const alone = pick([report]);
ok(!alone.all && !alone.tests.includes(form), "an ordinary report alone leaves the queue form test out");
ok(!alone.tests.includes(reasons) && !alone.tests.includes(holders), "an ordinary report alone leaves the archive readers out");
done("the core's selection for queue and archive changes");
