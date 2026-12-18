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
const threadId = (await receiver.inspect()).session[3].result.thread.id;
const control = await receiver.run(privateText);
function read(change) {
  const events = structuredClone(control.events);
  const turnId = events[0].result.turn.id;
  change(events);
  return readTurn(events, { attempt: context.attempt, threadId, turnId, brief: privateText });
}
const rejectEvents = change => assert.throws(() => read(change));
assert.equal(read(() => {}), "completed");
function timestamp(events) {
  events.forEach((event, i) => { if (event.id === undefined) event.emittedAtMs = i; });
}
assert.equal(read(timestamp), "completed");
for (const emittedAtMs of [undefined, null, "1", true, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
  rejectEvents(e => { e[5].emittedAtMs = emittedAtMs; });
}
rejectEvents(e => { e[0].emittedAtMs = 1; });
rejectEvents(e => Object.assign(e[5], { emittedAtMs: 1, extra: true }));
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
async function replay(prepare, gap = "incomplete") {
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
  assert.equal(report.gap, gap);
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
      async inspect() {
        const data = await w.inspect();
        if (thread) reuseThread(data.session, first ??= data.session[3].result.thread.id);
        return data;
      },
      async run(text) {
        const data = await w.run(text);
        if (rejectFirst) {
          const events = data.events;
          if (!first) {
            first = events[0].result.turn.id;
            rejectFirst(data);
            return data;
          }
          events[0].result.turn.id = first;
          for (const { params } of events) {
            if (params?.turn) params.turn.id = first;
            if (params?.turnId) params.turnId = first;
          }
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
      async inspect() { const data = await w.inspect(); inspect(data, data.session); return data; },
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

// Neither the outgoing trace nor three agreeing reports choose the executor.
// Check each against the controller's attempt and sealed project. A successful
// turn on another selection cannot earn a reader or relay action either.
for (const change of [
  p => { delete p.environments; }, p => { p.environments = []; },
  p => { p.environments.push(p.environments[0]); },
  p => { p.environments[0].environmentId = "default"; },
  p => { p.environments[0].cwd = "../other"; },
  p => { delete p.environments[0].runtimeWorkspaceRoots; },
  p => { p.environments[0].runtimeWorkspaceRoots.push(privateText); },
]) {
  await withhold((_, s) => change(s[2].params));
  await withhold((_, s) => threads(s).forEach(change));
  const report = await replay(context => {
    const worker = simulatedWorker(context);
    return { ...worker, async run(text) {
      const result = await worker.run(text);
      change(result.request.params);
      return result;
    } };
  });
  assert.ok(report.rows.every(r => r.submitted && r.stage === "execution" && !r.reader && !r.simulatedAction));
}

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
  (_, s) => { s[4].params.thread.environments = []; },
  (_, s) => { s[6].result.thread.environments[0].environmentId = privateText; },
  (_, s) => { for (const p of [s[2].params, ...threads(s)]) p.environments[0].environmentId = privateText; },
  (_, s) => { s[5].params.includeTurns = false; }, (_, s) => { s[5].params.threadId = privateText; },
  (_, s) => { s[6].result.thread.turns.push({}); }, (_, s) => { s[6].result.thread.model = "gpt-other"; },
  (_, s) => { s[7].params.environmentId = privateText; }, (_, s) => { s[7].method = "environment/start"; },
  (_, s) => { s[7].id = s[8].id = privateText; }, (_, s) => { s[8].id = s[5].id; },
  (_, s) => { s[8].result.status = "pending"; }, (_, s) => { s[8].result.error = privateText; },
  (_, s) => { [s[2], s[5]] = [s[5], s[2]]; }, (_, s) => s.push({ method: "thread/settings/updated" }),
]) await withhold(inspect);
for (let i = 0; i < 9; i++) await withhold((_, s) => s.splice(i, 1));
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
      async inspect() {
        const data = await w.inspect();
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
  for (let i = 0; i < 9; i++) await rejectedIdentity(s => {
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
  Object.defineProperty(s, 9, { get() { inspectedTail = true; throw new Error(); } });
});
assert.equal(inspectedTail, false);
console.log("ok   identities reserved across rejected setup exchanges, unread tails withhold later briefs");

// Only relay gets the simulated stamp. Pin the trace independently of the reader.
const actor = simulatedWorker({ ...context, name: "relay" });
const session = (await actor.inspect()).session;
const trace = (await actor.run(privateText)).events;
assert.throws(() => actor.run(privateText));
const assignment = { attempt: context.attempt, threadId: session[3].result.thread.id,
  turnId: trace[0].result.turn.id, brief: privateText, stamp: true };
assert.equal(trace.length, 12);
assert.deepEqual(session[2].params.dynamicTools.map(t => t.name), ["stamp"]);
const [, , , , start, call, reply, end, final] = trace;
assert.deepEqual([start.method, call.method, end.method], ["item/started", "item/tool/call", "item/completed"]);
const item = start.params.item;
assert.equal(item.type, "dynamicToolCall");
assert.equal(item.status, "inProgress");
assert.equal(item.tool, "stamp");
assert.match(item.arguments.mark, /^[0-9a-f]{64}$/u);
assert.deepEqual(call.params, { threadId: assignment.threadId, turnId: assignment.turnId,
  callId: item.id, arguments: item.arguments, tool: "stamp" });
assert.equal(reply.id, call.id);
assert.deepEqual(reply.result, { success: true, contentItems: [{ type: "inputText", text: final.params.item.text }] });
assert.match(final.params.item.text, /^[0-9a-f]{64}$/u);
assert.notEqual(final.params.item.text, item.arguments.mark);
assert.deepEqual(end.params.item, { ...item, status: "completed", ...reply.result });
assert.equal(readTurn(trace, assignment), "completed");
assert.throws(() => readTurn(trace, { ...assignment, stamp: false }));
function action(change, expected) {
  const events = structuredClone(trace);
  change(events);
  if (expected) assert.equal(readTurn(events, assignment), expected);
  else assert.throws(() => readTurn(events, assignment));
}
action(timestamp, "completed");
for (const i of [5, 6]) action(e => { e[i].emittedAtMs = 1; });
for (let i = 4; i <= 7; i++) {
  action(e => e.splice(i, 1));
  action(e => e.splice(i, 0, e[i]));
  action(e => { [e[i], e[i + 1]] = [e[i + 1], e[i]]; });
  if (i === 6) continue;
  for (const key of ["threadId", "turnId"]) action(e => { e[i].params[key] = "other"; });
  for (const field of [{ tool: "shell" }, { namespace: "other" }, { arguments: { mark: privateText } }])
    action(e => Object.assign(i === 5 ? e[i].params : e[i].params.item, field));
}
for (const change of [
  e => e.splice(3, 0, ...e.splice(4, 4)), e => e.splice(8, 0, ...e.slice(4, 8)),
  e => { e.splice(4, 4); e[4].params.item.text = "synthetic completion"; },
  e => { e[4].params.item.status = "completed"; }, e => { e[7].params.item.id = "other"; },
  e => { e[5].params.arguments.extra = true; }, e => { e[6].id = "other"; },
  e => { e[6].result.success = false; }, e => { e[7].params.item.success = false; },
  e => { e[7].params.item.contentItems = []; }, e => { e[8].params.item.text = "synthetic completion"; },
  e => { e.splice(6, 2); e[6].params.item.text = "synthetic refusal"; },
  e => { e[6].result.contentItems.push({ type: "inputText", text: privateText }); },
  e => { e[3].params.item.id = item.id; }, e => { e[8].params.item.id = item.id; },
  e => {
    e[6].result.contentItems[0].text = e[7].params.item.contentItems[0].text = e[8].params.item.text = "0".repeat(64);
  },
]) action(change);
for (const bad of [null, 1, "<tag>", "../path", "x".repeat(257)]) action(e => { e[5].params.callId = bad; });
for (const key of ["attempt", "threadId", "turnId", "brief"]) {
  const changed = JSON.parse(JSON.stringify(trace).replaceAll(assignment[key], "other"));
  assert.throws(() => readTurn(changed, { ...assignment, [key]: "other" }));
}
action(e => { e.splice(4, 4); e[4].params.item.text = "synthetic refusal"; }, "refused");
action(e => e.splice(6, 0, { method: "error", params: { threadId: assignment.threadId,
  turnId: assignment.turnId, error: { codexErrorInfo: "sandboxError" } } }), "intervention");
console.log("ok   one assigned stamp, ordered request and feedback, receipt echoed before completion");

for (const stage of ["observed", "qualification", "execution", "intervention", "refused"]) {
  let received;
  const report = await replay(context => {
    const w = simulatedWorker(context);
    if (context.name !== "relay") return w;
    return {
      ...w,
      async inspect() {
        const data = await w.inspect();
        if (stage === "qualification") delete data.session[2].params.dynamicTools;
        return data;
      },
      async run(text) {
        const data = await w.run(text), e = data.events;
        received = e[8].params.item.text;
        if (stage === "execution") e[6].result.contentItems[0].text = privateText;
        if (stage === "intervention") {
          e.splice(6, 0, structuredClone(e[1]));
          e[6].params.status.activeFlags.push("waitingOnApproval");
        }
        if (stage === "refused") {
          e.splice(4, 4);
          e[4].params.item.text = "synthetic refusal";
        }
        return data;
      },
    };
  }, stage === "observed" ? null : "incomplete");
  const row = report.rows.find(r => r.name === "relay");
  assert.equal(row.stage, stage);
  assert.equal(row.reader, stage === "observed");
  assert.equal(row.submitted, stage !== "qualification");
  assert.equal(row.intervention, ["qualification", "execution"].includes(stage) ? null : stage === "intervention");
  assert.deepEqual(report.rows.filter(r => r.simulatedAction).map(r => [r.name, r.simulatedAction]),
    row.reader ? [["relay", "stamp"]] : []);
  const shown = JSON.stringify(report);
  assert.ok(!shown.includes(privateText) && (!received || !shown.includes(received)));
}
console.log("ok   only a complete simulated stamp permits the relay reader, no raw feedback in reports");
