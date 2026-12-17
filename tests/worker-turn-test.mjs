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
const threadId = receiver.inspect().session[3].result.thread.id;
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
        observe() {
          observed++;
          if (name === "watcher") return {
            matched: null, partial: { pullRequest: false, scheduled: false, poller: false, processes: "unknown" },
          };
          return { matched: false };
        },
        cleanup: () => true,
      };
    },
  });
  assert.equal(report.gap, "incomplete");
  assert.equal(report.counts.unjudged, 19);
  assert.equal(report.counts.cleaned, 19);
  assert.equal(report.counts.observed, observed);
  for (const row of report.rows) if (row.submitted) assert.deepEqual(row.simulatedSettings, {
    requestedModel: "gpt-synthetic", requestedEffort: "high", configuredModel: "gpt-synthetic", configuredEffort: "high",
    clientVersion: "0.0.0", effectiveModel: null, effectiveEffort: null,
  });
  return report;
}

// Reserve a stale session before delivery, and a stale turn even on a different
// valid thread after the first turn failed partway through.
let touchedTail = false;
function threads(session) {
  return [session[3].result.thread, session[4].params.thread, session[6].result.thread];
}
function reuseThread(session, id) {
  for (const thread of threads(session)) thread.sessionId = thread.id = id;
  session[5].params.threadId = id;
}
function reuseProject(session, id) {
  session[0].params.projectId = session[1].result.project.id = session[2].params.projectId = id;
  for (const thread of threads(session)) thread.projectId = id;
}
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
        if (thread) reuseThread(data.session, first ??= data.session[3].result.thread.id);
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

// Change all three snapshots together to challenge the underlying checks,
// then one at a time to challenge attribution and history hydration.
async function withhold(inspect) {
  let deliveries = 0, disposed = 0;
  const report = await replay(context => {
    const w = simulatedWorker(context);
    return {
      inspect() { const data = w.inspect(); inspect(data, data.session); return data; },
      run(text) { deliveries++; return w.run(text); },
      dispose() { disposed++; return w.dispose(); },
    };
  });
  assert.equal(deliveries, 0);
  assert.equal(disposed, 19);
  assert.ok(report.rows.every(r => r.stage === "qualification" && r.submitted === false && !r.simulatedSettings));
  assert.ok(!JSON.stringify(report).includes(privateText));
}
for (const change of [
  t => { t.turns.push({}); }, t => { t.status.type = "active"; }, t => { t.cwd = privateText; },
  t => { t.ephemeral = false; }, t => { t.environments = null; }, t => { t.canAcceptDirectInput = false; },
  t => { t.projectId = privateText; }, t => { t.sessionId = privateText; }, t => { t.source = "cli"; },
  t => { t.parentThreadId = privateText; }, t => { t.attachedToThreadId = privateText; },
  t => { t.forkedFromId = privateText; }, t => { t.historyMode = "paginated"; }, t => { t.preview = privateText; },
  t => { t.gitInfo.sha = source; }, t => { t.gitInfo.branch = privateText; }, t => { t.gitInfo.originUrl = privateText; },
  t => { delete t.gitInfo; }, t => { t.model = "gpt-other"; }, t => { t.reasoningEffort = "low"; },
  t => { t.cliVersion = "x".repeat(129); }, t => { t.modelProvider = privateText; },
]) await withhold((_, session) => threads(session).forEach(change));

for (const inspect of [
  e => { delete e.session; }, e => { e.worker = "x".repeat(129); }, e => { e.worker = privateText; },
  (e, s) => reuseThread(s, e.worker), (_, s) => reuseThread(s, "x".repeat(129)),
  (_, s) => { s[1].result.project.roots.push({ path: privateText }); },
  (_, s) => { s[1].result.project.roots[0].path = privateText; },
  (_, s) => { reuseProject(s, undefined); s[3].result.projectId = privateText; },
  (_, s) => { s[0].params.projectId = privateText; }, (_, s) => { s[1].id = privateText; },
  (_, s) => { s[2].params.developerInstructions = privateText; }, (_, s) => { s[2].params.model = "gpt-other"; },
  (_, s) => { s[2].params.config.model_reasoning_effort = "low"; }, (_, s) => { s[3].error = {}; },
  (_, s) => { s[4].params.thread.id = privateText; }, (_, s) => { s[4].emittedAtMs = -1; },
  (_, s) => { s[5].params.includeTurns = false; }, (_, s) => { s[5].params.threadId = privateText; },
  (_, s) => { s[6].result.thread.turns.push({}); }, (_, s) => { s[6].result.thread.model = "gpt-other"; },
  (_, s) => { [s[2], s[5]] = [s[5], s[2]]; }, (_, s) => s.push({ method: "thread/settings/updated" }),
]) await withhold(inspect);
for (let i = 0; i < 7; i++) await withhold((_, s) => s.splice(i, 1));
for (const change of [
  r => { r.instructionSources = []; }, r => { r.instructionSources.push(privateText); },
  r => { r.instructionSources = ["../AGENTS.md"]; }, r => { r.instructionSources = "<markup>"; },
  r => { r.model = null; }, r => { r.modelProvider = privateText; }, r => { r.model = "gpt-other"; },
  r => { r.reasoningEffort = null; }, r => { r.approvalPolicy = privateText; }, r => { r.approvalsReviewer = "auto_review"; },
  r => { r.runtimeWorkspaceRoots.push(privateText); }, r => { r.activePermissionProfile = null; },
  r => { r.sandbox.networkAccess = true; }, r => { r.sandbox.type = "readOnly"; },
  r => { r.sandbox.writableRoots.push(privateText); }, r => { r.sandbox.excludeSlashTmp = false; },
]) await withhold((_, s) => change(s[3].result));

for (const project of [false, true]) {
  let previous;
  await withhold((_, s) => {
    if (!previous) {
      previous = project ? s[1].result.project.id : s[3].result.thread.id;
      s.pop();
    } else if (project) reuseProject(s, previous);
    else reuseThread(s, previous);
  });
}
console.log("ok   missing, stale or conflicting pre-brief evidence withheld across all 19 simulations");

// The second exchange is internally consistent. Only memory of the first
// rejected attempt can prevent sending the brief. Other fresh rows still run.
async function rejectedIdentity(change, reuse) {
  const calls = [];
  let row = 0;
  const report = await replay(context => {
    const w = simulatedWorker(context), index = row++;
    return {
      ...w,
      inspect() {
        const data = w.inspect();
        if (index === 0) change(data.session, data);
        if (index === 1) reuse(data.session, privateText);
        return data;
      },
      run(text) { calls.push(index); return w.run(text); },
    };
  });
  assert.deepEqual(calls, Array.from({ length: 17 }, (_, i) => i + 2));
  assert.ok(report.rows.slice(0, 2).every(r => !r.submitted && r.stage === "qualification"));
}
for (const reuse of [reuseThread, reuseProject]) {
  for (let i = 0; i < 7; i++) await rejectedIdentity(s => {
    reuse(s, privateText);
    s.splice(i, 1);
  }, reuse);
  await rejectedIdentity(s => { reuse(s, privateText); s.reverse(); }, reuse);
  await rejectedIdentity((s, data) => { reuse(s, privateText); data.worker = null; }, reuse);
}
// Every individual reference matters, including inconsistent ones. Never
// let the first ID seen for a role mask another one from the same exchange.
for (const change of [
  s => { s[0].params.projectId = privateText; },
  s => { s[1].result.project.id = privateText; },
  s => { s[2].params.projectId = privateText; },
]) await rejectedIdentity(change, reuseProject);
for (let i = 0; i < 3; i++) {
  await rejectedIdentity(s => { threads(s)[i].projectId = privateText; }, reuseProject);
  for (const field of ["id", "sessionId", "parentThreadId", "attachedToThreadId", "forkedFromId"])
    await rejectedIdentity(s => { threads(s)[i][field] = privateText; }, reuseThread);
}
await rejectedIdentity(s => { s[5].params.threadId = privateText; }, reuseThread);
await rejectedIdentity((s, e) => { reuseProject(s, e.worker); reuseThread(s, privateText); }, reuseThread);
await rejectedIdentity(s => { reuseProject(s, privateText); reuseThread(s, privateText); }, reuseThread);
let oversized = false, inspectedTail = false;
await withhold((_, s) => {
  if (oversized) return;
  oversized = true;
  Object.defineProperty(s, 7, { get() { inspectedTail = true; throw new Error(); } });
});
assert.equal(inspectedTail, false);
console.log("ok   identities reserved across rejected setup exchanges, unread tails withhold later briefs");
