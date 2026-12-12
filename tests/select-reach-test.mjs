// A change to the core's QUEUE.md must run the test that reads its rows (#2517, tasks/tests.md).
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
const tests = new Set([form].filter(matcher(config.tests)));
const texts = { [form]: coreText(form) };
const pick = changed => selection({ changed, config, texts, tests, reach: new Map() });

const report = "reports/example.md";
for (const changed of [["QUEUE.md"], [report, "QUEUE.md"]]) {
  const run = pick(changed);
  ok(run.all && run.tests.includes(form), `a change to ${changed.join(" and ")} runs the whole suite including the queue form test`, JSON.stringify(run.tests));
}
const alone = pick([report]);
ok(!alone.all && !alone.tests.includes(form), "an ordinary report alone leaves the queue form test out");
done("the core's selection for a queue change");
