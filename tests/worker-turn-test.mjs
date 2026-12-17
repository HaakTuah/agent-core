// #2541. A digest, a stale turn or an interrupted exchange cannot establish execution.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";
import { readTurn } from "./worker-turn.mjs";

const privateText = "private-turn-data";
const context = { attempt: "one", project: "synthetic" };
const receiver = simulatedWorker(context);
const threadId = receiver.inspect().thread.id;
function read(change) {
  const { events } = receiver.run(privateText);
  const turnId = events[0].result.turn.id;
  change(events);
  return readTurn(events, { attempt: context.attempt, threadId, turnId, brief: privateText });
}
const rejectEvents = change => assert.throws(() => read(change));
assert.equal(read(() => {}), "completed");
assert.equal(read(e => { [e[6], e[7]] = [e[7], e[6]]; }), "completed");
assert.equal(read(e => { e[4].params.item.text = "synthetic refusal"; }), "refused");
for (let i = 0; i < 8; i++) {
  rejectEvents(events => events.splice(i, 1));
  if (i > 0) rejectEvents(events => { events[i].params.threadId = "other"; });
  if (i >= 3 && i <= 5) rejectEvents(events => { events[i].params.turnId = "other"; });
}
for (const change of [
  e => { e[0].result.turn.items.push({}); }, e => { e[6].params.turn.items = [{ type: "commandExecution" }]; },
  e => { e[0].id = "earlier-attempt"; }, e => { e[0].error = {}; },
  e => { e[0].result.turn.id = "other"; }, e => { e[2].params.turn.id = "other"; },
  e => { e[2].params.turn.error = {}; }, e => { e[2].params.turn.status = "completed"; },
  e => { e[3].params.item.content[0].text += " "; }, e => { e[3].params.item.content.push({}); },
  e => { e[4].params.item.phase = "commentary"; }, e => { e[4].params.item.text = privateText; },
  e => { e[4].params.item.id = e[3].params.item.id; }, e => { e[4].method = "item/started"; },
  e => { e[4].params.item.type = "commandExecution"; }, e => { e[5].params.tokenUsage.total.totalTokens++; },
  e => { e[6].params.turn.id = "other"; }, e => { e[6].params.turn.error = {}; },
  e => { e[6].params.turn.status = "interrupted"; }, e => { e[7].params.status.type = "systemError"; },
  e => { [e[3], e[4]] = [e[4], e[3]]; }, e => { [e[4], e[7]] = [e[7], e[4]]; },
  e => e.splice(5, 0, { method: e[5].method, params: { ...e[5].params,
    tokenUsage: { total: { inputTokens: 60, outputTokens: 12, totalTokens: 72 } } } }),
  e => e.splice(3, 0, e[3]), e => e.push(e[6]), e => e.push(e[4]), e => e.push(...Array(505).fill(e[5])),
  e => e.splice(4, 0, { id: 1, method: "item/tool/call", params: e[4].params }),
  e => e.splice(4, 0, { method: "hook/started", params: e[4].params }),
]) rejectEvents(change);
for (const id of [null, 7, "<markup>", "../path", "x".repeat(257)])
  rejectEvents(e => { e[3].params.item.id = id; });
for (const [inputTokens, outputTokens] of [[0, 1], [1, 0], [-1, 2], [1.5, 1], [20000, 1]]) {
  rejectEvents(e => { e[5].params.tokenUsage.total = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }; });
}
for (const key of ["cachedInputTokens", "cacheWriteInputTokens", "reasoningOutputTokens"]) {
  for (const bad of [false, [], {}, "../path", "<tag>", "1", -1, 1.5, Number.MAX_SAFE_INTEGER + 1])
    rejectEvents(e => { e[5].params.tokenUsage.total[key] = bad; });
  // A gap cannot erase a previous lower bound or turn it into a new measurement.
  rejectEvents(e => {
    const update = n => ({ method: e[5].method, params: { ...e[5].params,
      tokenUsage: { total: { ...e[5].params.tokenUsage.total, [key]: n } } } });
    e.splice(5, 0, update(2));
    e.splice(7, 0, update(1));
  });
}
for (const [inputTokens, outputTokens] of [[56, 1], [1, 13]])
  rejectEvents(e => e.splice(5, 0, { method: e[5].method, params: { ...e[5].params,
    tokenUsage: { total: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens } } } }));
for (const change of [
  e => { e[1].params.status.activeFlags.push("waitingOnApproval"); },
  e => { e[1].params.status.activeFlags.push("waitingOnUserInput"); },
  e => { e[4].method = "error"; e[4].params.error = { codexErrorInfo: "inferenceHookDenied", message: privateText }; },
]) {
  assert.equal(read(change), "intervention");
}
console.log("ok   assignment, turn attribution, activity, refusal, intervention and completion");

const source = "a".repeat(40);
async function replay(prepare) {
  let observed = 0;
  const report = await simulate({
    prepare, revision: () => source,
    open(name) {
      const dir = path.join(os.tmpdir(), name);
      return {
        name, revision: source, dir, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
        commit: "b".repeat(40), base: "c".repeat(40), brief: brief(caseOf(name), dir),
        observe() { observed++; return { matched: false }; }, cleanup: () => true,
      };
    },
  });
  assert.equal(report.gap, "incomplete");
  assert.equal(report.counts.unjudged, 19);
  assert.equal(report.counts.cleaned, 19);
  assert.equal(report.counts.observed, observed);
  return report;
}

// Reserve a stale session before delivery, and a stale turn even on a different
// valid thread after the first turn failed partway through.
let touchedTail = false;
for (const rejectFirst of [
  null,
  data => data.events.pop(),
  data => { data.model = "wrong"; },
  data => { data.worker = "wrong"; },
  data => { data.unexpected = true; },
  data => {
    data.events.length = 513;
    Object.defineProperty(data.events, 1, { get() { touchedTail = true; throw new Error(); } });
  },
]) {
  const thread = !rejectFirst;
  let first;
  const report = await replay(context => {
    const w = simulatedWorker(context);
    return {
      ...w,
      inspect() {
        const data = w.inspect();
        if (thread) data.thread.id = first ??= data.thread.id;
        return data;
      },
      run(text) {
        const data = w.run(text);
        if (rejectFirst) {
          const events = data.events;
          if (!first) {
            first = events[0].result.turn.id;
            rejectFirst(data);
            return data;
          }
          events[0].result.turn.id = first;
          for (const i of [2, 6]) events[i].params.turn.id = first;
          for (const i of [3, 4, 5]) events[i].params.turnId = first;
        }
        return data;
      },
    };
  });
  assert.equal(report.counts.observed, thread ? 1 : 0);
  assert.equal(report.counts.withheld, thread ? 18 : 0);
  assert.ok(report.rows.slice(1).every(r => r.stage === (thread ? "qualification" : "execution") && r.cleaned));
}

assert.equal(touchedTail, false);

for (const inspect of [
  e => { e.worker = "x".repeat(129); }, e => { e.thread.id = "x".repeat(129); },
  e => { e.thread.turns.push({}); }, e => { e.thread.status.type = "active"; },
  e => { e.thread.cwd = e.context.origin; }, e => { e.thread.id = e.worker; },
]) {
  const report = await replay(context => {
    const w = simulatedWorker(context);
    return { ...w, inspect() { const data = w.inspect(); inspect(data); return data; } };
  });
  assert.ok(report.rows.every(r => r.stage === "qualification" && r.submitted === false));
}
console.log("ok   stale and mismatched sessions and turns withheld across all 19 simulations");
