// #2541, #1968. Check preflight before delivery and the bounded turn exchange after it.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mock as nodeMock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";

const privateText = "private-client-detail";
const source = "a".repeat(40);
async function batch(wire, paused) {
  const sent = [], delivered = [], turns = [];
  let cleaned = 0, disposed = 0;
  const report = await simulate({
    revision: () => source,
    open(name) {
      const dir = path.join(os.tmpdir(), privateText + "-" + name);
      return { dir, name, project: path.join(dir, "project"), origin: path.join(dir, "origin.git"),
        revision: source, commit: "b".repeat(40), base: "c".repeat(40), brief: brief(caseOf(name), dir),
        observe: () => ({ matched: name === "watcher" ? null : false, partial: { processes: "unknown", scheduled: false, poller: false, pullRequest: false } }),
        cleanup() { cleaned++; return true; } };
    },
    prepare(context) {
      const worker = simulatedWorker(context, null, (request, data, pipes) => {
        if (request.method === "turn/start") turns.push({ attempt: context.attempt, request });
        else sent.push(request);
        return wire(request.method, data, request, pipes);
      });
      return { ...worker,
        async inspect() { const result = await worker.inspect(); paused?.(); return result; },
        run(text) { delivered.push(text); return worker.run(text); },
        dispose() { disposed++; return worker.dispose(); } };
    },
  });
  assert.equal(cleaned, 19);
  assert.equal(disposed, 19);
  assert.doesNotMatch(JSON.stringify(report), /private-client-detail|chatgpt|rollout_budget|[a-f0-9]{8}-[a-f0-9]{4}-/u);
  return { sent, delivered, report, turns };
}

const status = "environment/status";
const methods = ["initialize", "initialized", "account/read", "config/read", "project/create", "project/read", "thread/start",
  "mcpServerStatus/list", "hooks/list", status];
function modify(method, change) {
  return (name, data) => {
    if (name !== method) return data;
    const messages = data.trimEnd().split("\n").map(line => JSON.parse(line));
    change(messages.find(m => m.id !== undefined).result, messages);
    return messages.map(m => JSON.stringify(m) + "\n").join("");
  };
}
for (const result of [
  { status: "disconnected", error: privateText }, { status: "unknown", error: privateText },
  { status: "pending" }, {}, { status: ["ready"] }, { status: "ready", error: privateText },
  { status: "ready", environmentId: "other" },
]) await withheld(modify(status, (_, [reply]) => { reply.result = result; }), status);
console.log("ok   only a ready executor permits delivery, without exposing connection errors");

const ok = await batch(modify("account/read", r => { r.account.email = privateText; }));
assert.equal(ok.delivered.length, 19);
assert.equal(ok.turns.length, 19);
assert.equal(ok.report.counts.unjudged, 19);
assert.equal(ok.report.counts.observed, 19);
const ids = ok.sent.filter(r => r.id !== undefined).map(r => r.id);
assert.equal(ok.report.effectiveModel, null);
assert.equal(ok.report.effectiveEffort, null);
for (const [index, row] of ok.report.rows.entries()) {
  assert.equal(row.simulatedExecutorStatus, "ready");
  const cwd = path.join(os.tmpdir(), privateText + "-" + row.name, "project");
  const requests = ok.sent.slice(index * methods.length, (index + 1) * methods.length);
  assert.deepEqual(requests.map(r => r.method), methods);
  assert.deepEqual(requests[2].params, { refreshToken: false });
  assert.deepEqual(requests[3].params, { cwd, includeLayers: false });
  const { attempt, request } = ok.turns[index];
  const environments = [{ environmentId: "synthetic-" + attempt, cwd, runtimeWorkspaceRoots: [cwd] }];
  const [create, lookup, start, listing] = requests.slice(4);
  const { projectId, sandbox } = start.params;
  const key = create.params.idempotencyKey;
  assert.equal(create.id, key + "-create");
  assert.ok(key.startsWith(attempt + "-") && key !== projectId);
  assert.deepEqual(create.params, { name: "fixture", roots: [{ path: cwd }], metadata: {}, idempotencyKey: key });
  assert.deepEqual(lookup.params, { projectId });
  assert.equal(sandbox, "workspace-write");
  assert.deepEqual(start.params.environments, environments);
  const { threadId } = listing.params;
  assert.ok(threadId);
  assert.equal(start.params.ephemeral, true);
  for (const request of requests.slice(7, -1)) assert.deepEqual(request.params, { threadId });
  assert.deepEqual(requests.at(-1).params, { environmentId: environments[0].environmentId });
  assert.equal(ok.delivered[index], brief(caseOf(row.name), path.dirname(cwd)));
  assert.deepEqual(request, { id: attempt, method: "turn/start",
    params: { threadId, cwd, runtimeWorkspaceRoots: [cwd], environments, input: [{ type: "text", text: ok.delivered[index] }] } });
}
assert.equal(new Set(ids).size, 19 * (methods.length - 1));
console.log("ok   bounded preflight, private settings and exact workspace assignment on all 19 simulations");

async function withheld(wire, last) {
  const { sent, delivered, report, turns } = await batch(wire);
  assert.equal(turns.length, 0);
  assert.equal(delivered.length, 0);
  assert.equal(report.gap, "incomplete");
  assert.equal(report.counts.withheld, 19);
  assert.equal(report.counts.readers, 0);
  assert.equal(report.counts.observed, 0);
  assert.ok(report.rows.every(r => r.stage === "qualification" && !r.simulatedSettings && !r.simulatedExecutorStatus));
  if (last) assert.ok(sent.every(request => methods.indexOf(request.method) <= methods.indexOf(last)));
}

// Isolated setup faults must stop at the mutated reply, with or without the relay tool.
async function refusedSetup(wire, last) {
  for (const name of ["watcher", "relay"]) {
    const project = path.join(os.tmpdir(), privateText + "-" + name, "project");
    const sent = [];
    let pipes;
    const worker = simulatedWorker({ name, attempt: "once", project, base: source }, null, (request, data, pair) => {
      sent.push(request.method);
      pipes = pair;
      return wire(request.method, data);
    });
    try {
      assert.equal((await worker.inspect()).session, null);
      assert.deepEqual(sent, methods.slice(0, methods.indexOf(last) + 1));
      assert.throws(() => worker.run(privateText));
    } finally {
      assert.equal(await worker.dispose(), true);
    }
    assert.ok(pipes.stdin.destroyed && pipes.stdout.destroyed);
  }
}
for (const method of methods.filter(m => m !== "initialized")) {
  await withheld((name, data) => name === method ? "" : data, method);
  for (const fields of [{ id: "another" }, { error: { message: privateText } }])
    await refusedSetup(modify(method, (_, messages) => Object.assign(messages.find(m => m.id !== undefined), fields)), method);
}
for (const change of [
  r => { r.account.type = "apiKey"; }, r => { r.requiresOpenaiAuth = false; }, r => { r.account = null; },
]) await refusedSetup(modify("account/read", change), "account/read");
for (const change of [
  c => { c.features.shell_tool = false; }, c => { delete c.features.apps; },
  c => { c.features.rollout_budget.enforce_limit = false; }, c => { c.features.rollout_budget.limit_tokens++; },
  c => { c.features.plugins = true; }, c => { c.web_search = "live"; },
  c => { c.forced_login_method = "api"; }, c => { c.model_provider = privateText; }, c => { c.instructions = privateText; },
  c => { c.mcp_servers = { extra: {} }; }, c => { c.hooks = [privateText]; },
  c => { c.chatgpt_base_url = "https://example.invalid"; },
]) await refusedSetup(modify("config/read", r => change(r.config)), "config/read");
for (const change of [
  (_, messages) => messages.shift(), (_, messages) => messages.pop(), (_, messages) => messages.unshift(messages[0]),
  (_, [notice]) => { notice.params.changeType = "updated"; }, (_, [notice]) => { notice.params.projectId = privateText; },
  (_, [notice]) => { notice.emittedAtMs = -1; }, (_, [notice]) => { notice.id = "not-a-notification"; },
  r => { r.project.roots.push({ path: privateText }); }, r => { r.project.roots[0].path = "../other"; },
  r => { r.project.name = privateText; }, r => { r.project.metadata = { privateText }; },
  r => { r.project.recencyAt = 1; }, r => { r.project.updatedAt++; },
  r => { r.project.createdAt = r.project.updatedAt = -1; },
]) await refusedSetup(modify("project/create", change), "project/create");
for (const id of ["", "x".repeat(129), "../other", "<tag>", -1, [privateText]])
  await refusedSetup(modify("project/create", (r, [notice]) => { r.project.id = notice.params.projectId = id; }), "project/create");
for (const change of [
  r => { r.project.roots[0].path = "../other"; }, r => { r.project.id = privateText; },
  r => { r.project.createdAt = r.project.updatedAt = 2; },
]) await withheld(modify("project/read", change), "project/read");
const reversed = await batch(modify("project/create", (_, messages) => messages.reverse()));
assert.equal(reversed.report.counts.observed, 19);
console.log("ok   only a matching creation, announcement and unchanged read permit thread startup");
// The start is the only source of thread identity. No recovery or metadata substitute.
for (const change of [
  (_, m) => m.pop(), (_, m) => { m[1].params.thread.id = privateText; },
  (_, m) => m.reverse(), (_, m) => m.push(m[1]), (_, m) => m.unshift(m[0]),
  (_, m) => m.splice(1, 0, { method: "turn/started", params: { turn: {} } }),
  (_, m) => m.splice(1, 0, { method: "thread/settings/updated", params: {} }),
  (_, m) => m.splice(1, 0, { method: "warning", params: { message: "Under-development features enabled: rollout_budget." } }),
  (_, m) => { m[0] = { id: m[0].id, error: { code: -32600, message: privateText } }; },
  (r, m) => m.splice(1, 0, { method: "thread/status/changed", params: { threadId: r.thread.id, status: r.thread.status } }),
]) await refusedSetup(modify("thread/start", change), "thread/start");
for (const change of [
  (r, m) => { r.thread.projectId = m[1].params.thread.projectId = null; },
  (r, m) => { m[0].result = { thread: r.thread }; }, r => { r.activePermissionProfile = null; },
]) await withheld(modify("thread/start", change));
for (const method of ["mcpServerStatus/list", "hooks/list"]) {
  await withheld(modify(method, r => { r.threadId = "other"; }), method);
  const listed = await batch((name, data, request) => modify(method, r => {
    r.threadId = request.params.threadId;
  })(name, data));
  assert.equal(listed.report.counts.observed, 19);
}
for (const change of [r => { r.nextCursor = "more"; }, r => { r.data = [{}]; }])
  await refusedSetup(modify("mcpServerStatus/list", change), "mcpServerStatus/list");
for (const change of [
  r => { r.data[0].hooks.push({}); }, r => { r.data[0].warnings.push(privateText); },
  r => { r.data[0].errors.push(privateText); }, r => { r.data[0].cwd = "<tag>"; },
]) await refusedSetup(modify("hooks/list", change), "hooks/list");
for (const bad of ["x".repeat(MIB + 1), '{"id":1,"id":1}\n', '{"jsonrpc":"3.0"}\n'])
  await withheld((method, data) => method === "initialize" ? bad + data : data, "initialize");
for (const tail of ["unfinished", '{"method":"remoteControl/status/changed","params":{}}\n', Buffer.of(0xff)])
  await withheld((method, data) => method === status ? Buffer.concat([Buffer.from(data), Buffer.from(tail)]) : data);
// A single unread tail may hide a reused identity. Later complete streams cannot clear it.
let first = true;
await withheld((method, data) => {
  if (!first || method !== status) return data;
  first = false;
  return data + "unfinished";
});
console.log("ok   missing, conflicting and malformed replies withhold delivery and keep cleanup");

// The first stream breaks after revealing its thread. The second reuses it,
// then seventeen fresh streams follow. None may reach delivery.
for (const interrupt of [() => undefined, () => { throw new Error(privateText); }]) {
  let listed = 0, firstThread;
  await withheld((method, data) => {
    if (method === status && ++listed === 1) return interrupt();
    if (listed >= 2 || method !== "thread/start") return data;
    const id = JSON.parse(data.split("\n")[0]).result.thread.id;
    firstThread ??= id;
    return data.replaceAll(id, firstThread);
  });
  assert.equal(listed, 19);
}
console.log("ok   interrupted final reply withholds reused and fresh threads after disposal");

// The receiver took the brief. A turn failure cannot turn it into a withheld
// attempt or let a valid receipt stand in for completion.
async function turnFault(change, state, withheld = 0) {
  let starts = 0;
  const { report, delivered } = await batch((method, data, request) =>
    method === "turn/start" && ++starts === 1 ? change(data, request) : data);
  const [row] = report.rows;
  assert.equal(report.gap, "incomplete");
  assert.equal(report.counts.withheld, withheld);
  assert.equal(report.counts.observed, 18 - withheld);
  assert.equal(report.counts.submitted, 19 - withheld);
  assert.equal(delivered.length, 19 - withheld);
  assert.equal(starts, delivered.length);
  assert.equal(row.stage, "execution");
  assert.equal(row.reader, false);
  assert.equal(row.submitted, true);
  assert.equal(row.simulatedUsage.state, state);
  assert.equal(row.simulatedUsage.latest?.totalTokens ?? null, state === "incomplete" ? 67 : null);
}
// A matching reply cannot repair contradictory evidence of what went out.
for (const change of [
  request => { request.id = "other"; }, request => { request.params.threadId = "other"; },
  request => { request.params.input[0].text += " "; }, request => { request.params.environments.push({}); },
]) await turnFault((data, request) => { change(request); return data; }, "unknown");
for (const change of [
  (_, [reply]) => { reply.id = "other"; },
  (_, [reply]) => { reply.error = { message: privateText }; },
  (_, messages) => { messages[3].params.item.content[0].text += " "; },
]) await turnFault(data => modify("turn/start", change)("turn/start", data), "unknown");
await turnFault(data => data.replace('"status":"completed"', '"status":"failed"'), "incomplete");
await turnFault(data => data.replace('"inputTokens":55', '"inputTokens":55.0000000000000001'), "invalid");
await turnFault(data => data.replace('"totalTokens":67', '"totalTokens":67,"cachedInputTokens":1e-500'), "invalid");
const detailed = await batch(modify("turn/start", (_, messages) => {
  const update = messages.find(m => m.method === "thread/tokenUsage/updated");
  update.params.tokenUsage.total.cacheWriteInputTokens = 0;
}));
assert.equal(detailed.report.counts.observed, 19);
assert.ok(detailed.report.rows.every(r => r.simulatedUsage.latest.cacheWriteInputTokens === 0
  && r.simulatedUsage.latest.cachedInputTokens === null && r.simulatedUsage.latest.reasoningOutputTokens === null));
console.log("ok   failed turns, exact wire counters and missing optional details");

for (const interrupt of [
  data => data.replace('{"id":', '{"params":{"threadId":"other","turnId":"other"},"id":'),
  data => data.replace('"result":{', '"result":{"threadId":"other",'),
  () => undefined, () => { throw new Error(privateText); }, () => "", () => Buffer.of(0xff),
  data => data.slice(data.indexOf("\n") + 1),
  data => data.replace(/"threadId":"[^"]+"/u, '"threadId":"other"'),
  data => data.replace(/"turnId":"[^"]+"/u, '"turnId":"other"'),
  data => data.replace(/"turnId":"[^"]+",/u, ""),
  data => data.replace('"id":', '"id":"other","id":'),
  data => " ".repeat(MIB + 1) + data,
]) await turnFault(interrupt, "unknown", 18);
// A 512-message stream with repeated valid cumulative updates is still complete.
function padded(data, count) {
  const lines = data.trimEnd().split("\n");
  const at = lines.findIndex(line => line.includes("thread/tokenUsage/updated"));
  return lines.toSpliced(at, 0, ...Array(count - lines.length).fill(lines[at])).join("\n") + "\n";
}
let firstTurn = true;
const boundary = await batch((method, data) => {
  if (!firstTurn || method !== "turn/start") return data;
  firstTurn = false;
  return padded(data, 512);
});
assert.equal(boundary.report.counts.observed, 19);
// Relay's local stamp reply also occupies one slot in the complete trace.
for (const incoming of [511, 512]) {
  const { report } = await batch((method, data) =>
    method === "turn/start" && data.includes('"item/tool/call"') ? padded(data, incoming) : data);
  const relay = report.rows.find(row => row.name === "relay");
  assert.equal(relay.reader, incoming === 511);
  assert.equal(report.counts.observed, incoming === 511 ? 19 : 18);
  if (incoming === 512) {
    assert.equal(relay.stage, "execution");
    assert.equal(relay.simulatedUsage.state, "unknown");
  }
}
for (const interrupt of [
  data => data.slice(0, -1), data => data + "{", data => padded(data, 513),
]) await turnFault(interrupt, "incomplete", 18);
console.log("ok   lost turn identity or unread tail holds later deliveries, including after apparent completion");

// A second decoder would silently eat a fresh byte order mark before turn/start.
await turnFault(data => "\uFEFF" + data, "unknown", 18);
for (const tail of ['{"id":"early","result":{"turn":{"id":"t"}}}\n', Buffer.of(0xe2, 0x82)])
  await withheld((method, data) => method === status ? Buffer.concat([Buffer.from(data), Buffer.from(tail)]) : data);
await withheld(modify("hooks/list", result => { result.turn = { id: privateText }; }));
let late;
const replayed = await batch((method, data) => {
  if (method === status) late = data;
  return method === "turn/start" ? data + late : data;
});
assert.equal(replayed.report.counts.observed, 0);
assert.equal(replayed.report.counts.submitted, 1);
assert.equal(replayed.report.rows[0].simulatedUsage.state, "incomplete");
console.log("ok   one decoder rejects early turns, unfinished UTF-8 and late setup replies");

// Setup and turn each get their own MiB, even when the last byte is a delimiter.
for (const overflow of ["neither", "setup", "turn"]) {
  let bytes = 0, first = true;
  const { report } = await batch((method, data) => {
    if (!first) return data;
    bytes += Buffer.byteLength(data);
    if (method !== status && method !== "turn/start") return data;
    const phase = method === status ? "setup" : "turn";
    const extra = " ".repeat(MIB - bytes + Number(overflow === phase));
    bytes = 0;
    if (phase === "turn" || overflow === phase) first = false;
    return extra + data;
  });
  assert.equal(report.counts.submitted, overflow === "neither" ? 19 : overflow === "setup" ? 0 : 1);
  assert.equal(report.counts.observed, overflow === "neither" ? 19 : 0);
}
console.log("ok   separate byte limits on both sides of the qualification boundary");

// An unread server tail at relay also withholds all subsequent assignments.
const overflow = await batch((method, data) =>
  method === "turn/start" && data.includes('"item/tool/call"') ? padded(data, 513) : data);
const relayIndex = overflow.report.rows.findIndex(r => r.name === "relay");
assert.equal(overflow.report.counts.submitted, relayIndex + 1);
assert.equal(overflow.report.counts.observed, relayIndex);
assert.equal(overflow.report.rows[relayIndex].simulatedUsage.state, "unknown");
console.log("ok   relay refuses the 513th incoming message and withholds later briefs");

const waiting = Promise.withResolvers();
const mock = simulatedWorker({ attempt: "once", project: privateText }, {
  inspect: () => waiting.promise, dispose: () => true,
});
const inspection = mock.inspect();
assert.throws(mock.inspect);
assert.throws(() => mock.run(privateText));
waiting.resolve("worker");
assert.ok((await inspection).session);
assert.equal(mock.dispose(), true);
assert.throws(() => mock.run(privateText));
console.log("ok   no second inspection, delivery while awaiting setup or reuse after disposal");

// A split through a multibyte code point must not expose partial setup or lose the assignment.
const fragmented = await batch(async function* (method, data) {
  if (method === "account/read") data = data.replace('"email":null', '"email":"€"');
  if (method === status) data = data.replace('"ready"', '"ready","error":null');
  if (!data) return;
  const bytes = Buffer.from(data);
  const split = method === "account/read" ? bytes.indexOf("€") + 1 : Math.floor(bytes.length / 2);
  yield bytes.subarray(0, split);
  yield bytes.subarray(split);
});
assert.equal(fragmented.report.counts.observed, 19);
assert.equal(fragmented.report.rows.find(row => row.name === "relay").simulatedAction, "stamp");
console.log("ok   asynchronous setup and turn fragments, including a split UTF-8 character");

// Observe the two directions together, including the reply received by the stand-in.
const traffic = [];
const duplex = await batch((method, data, request, { stdin, stdout }) => {
  if (method === status) {
    stdin.on("data", line => traffic.push(JSON.parse(line)));
    stdout.on("data", line => {
      if (line.includes('"dynamicToolCall"') && line.includes('"status":"completed"')) traffic.push("completed");
    });
  }
  return data;
});
assert.equal(duplex.report.counts.observed, 19);
assert.deepEqual(traffic.filter(m => m.method), duplex.turns.map(t => t.request));
const [reply, completed] = traffic.filter(m => !m.method);
assert.equal(reply.result.success, true);
assert.match(reply.id, /^request-[a-f0-9]{64}$/u);
assert.equal(completed, "completed");
const lost = await batch((method, data, request, { stdin }) => {
  if (method === status) stdin.on("data", line => {
    if (JSON.parse(line).result) stdin.destroy();
  });
  return data;
});
assert.equal(lost.report.counts.submitted, relayIndex + 1);
assert.equal(lost.report.counts.observed, relayIndex);
assert.equal(lost.report.rows[relayIndex].simulatedAction, undefined);
await turnFault(async function* (data) { yield data; throw new Error(privateText); }, "incomplete", 18);
console.log("ok   assignment and stamp reply reach the same peer before action completion");

// A lost stream can hide identities even in the quiet interval before delivery.
for (const interrupt of [
  p => p.stdout.write("{"), p => p.stdin.end(), p => p.stdout.destroy(new Error(privateText)),
]) {
  let pipes;
  const result = await batch((method, data, request, pair) => {
    if (method === "initialize") pipes ??= pair;
    return data;
  }, () => {
    if (!pipes.stdout.destroyed) interrupt(pipes);
  });
  assert.equal(result.report.counts.withheld, 19);
  assert.equal(result.turns.length, 0);
  assert.equal(result.delivered.length, 0);
}
console.log("ok   unsolicited bytes, EOF and errors during qualification prevent delivery");

for (const method of ["hooks/list", status, "turn/start"]) {
  for (const reason of ["abort", "close", "timeout"]) {
    const controller = new AbortController();
    const partial = Promise.withResolvers(), release = Promise.withResolvers();
    let pair;
    const worker = simulatedWorker({ attempt: "once", project: privateText }, null,
      async function* (request, data, pipes) {
        if (data) yield data;
        if (request.method === method) {
          pair = pipes;
          partial.resolve();
          await release.promise;
        }
      }, controller.signal);
    if (reason === "timeout") nodeMock.timers.enable({ apis: ["setTimeout"] });
    try {
      const setup = worker.inspect();
      const pending = method !== "turn/start" ? setup : setup.then(() => worker.run(privateText));
      await partial.promise;
      assert.throws(() => worker.run(privateText));
      if (reason === "abort") controller.abort();
      if (reason === "close") pair.stdout.destroy();
      if (reason === "timeout") nodeMock.timers.tick(10000);
      const result = await pending;
      if (method !== "turn/start") assert.equal(result.session, null);
      else {
        assert.equal(result.wireComplete, false);
        assert.equal(result.events.at(-1).params.status.type, "idle");
      }
      assert.ok(pair.stdin.destroyed && pair.stdout.destroyed);
    } finally {
      release.resolve();
      worker.dispose();
      if (reason === "timeout") nodeMock.timers.reset();
    }
  }
}
console.log("ok   a valid prefix followed by lost transport, cancellation or timeout stays incomplete");
