// #2541, #534. One observation per simulated attempt, independent of its outcome.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";

const source = "a".repeat(40), hidden = "private-test-data";
const stop = new AbortController();
const cases = [
  events => {
    const update = events[5];
    Object.assign(update.params.tokenUsage.total, { cachedInputTokens: 0, message: hidden });
    const earlier = structuredClone(update);
    earlier.params.tokenUsage.total = { inputTokens: 30, outputTokens: 2, totalTokens: 32, reasoningOutputTokens: 1 };
    events.splice(5, 0, earlier, update);
  },
  events => { events[4].params.item.text = "synthetic refusal"; },
  events => { events[6].params.turn.status = "interrupted"; },
  events => { events[5].params.turnId = hidden; },
  events => { events.splice(5, 1); },
  events => {
    const bad = structuredClone(events[5]);
    bad.params.tokenUsage.total.inputTokens--;
    events.splice(6, 0, bad);
  },
  events => {
    events[6] = structuredClone(events[1]);
    events[6].params.status.activeFlags.push("waitingOnUserInput");
    stop.abort();
  },
];
let index = 0;
const report = await simulate({
  revision: () => source, signal: stop.signal,
  open(name) {
    const dir = path.join(os.tmpdir(), name);
    return { name, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
      revision: source, commit: "b".repeat(40), base: "c".repeat(40), brief: brief(caseOf(name), dir),
      observe: () => ({ matched: false }), cleanup: () => true };
  },
  prepare(context) {
    const worker = simulatedWorker(context);
    return { ...worker, run(text) {
      const result = worker.run(text);
      cases[index++](result.events);
      return result;
    } };
  },
});
const latest = { inputTokens: 55, outputTokens: 12, totalTokens: 67,
  cachedInputTokens: null, cacheWriteInputTokens: null, reasoningOutputTokens: null };
assert.equal(report.gap, "interrupted");
assert.equal(report.counts.observed, 1);
assert.deepEqual(report.rows.slice(0, index).map(r => [r.stage, r.simulatedUsage]), [
  ["observed", { state: "complete", latest: { ...latest, cachedInputTokens: 0 } }],
  ["refused", { state: "complete", latest }],
  ["execution", { state: "incomplete", latest }],
  ["execution", { state: "unknown", latest: null }],
  ["execution", { state: "unknown", latest: null }],
  ["execution", { state: "invalid", latest: null }],
  ["intervention", { state: "incomplete", latest }],
]);
assert.deepEqual(report.simulatedUsageCoverage,
  { complete: 2, incomplete: 2, invalid: 1, unknown: 2, "out-of-scope": 12 });
assert.ok(report.rows.slice(index).every(r => !r.submitted && r.simulatedUsage.state === "out-of-scope"
  && r.simulatedUsage.latest === null));
assert.ok(!JSON.stringify(report).includes(hidden));
assert.match(report.simulation, /usage are synthetic\. No consumption measured/u);
assert.equal((await simulate({ history: () => "" })).simulatedUsageCoverage, null);
console.log("ok   only attributable synthetic usage, no verdict or consumption");
