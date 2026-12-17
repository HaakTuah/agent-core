// #2541, #1968. Lost or conflicting preflight evidence must prevent even simulated delivery.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { MIB } from "../scripts/own-read.mjs";
import { brief, caseOf } from "../scripts/staged.mjs";
import { simulate, simulatedWorker } from "./worker-batch.mjs";

const privateText = "private-client-detail";
const source = "a".repeat(40);
async function batch(wire) {
  const sent = [], delivered = [];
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
      const worker = simulatedWorker(context, null, (request, data) => {
        sent.push(request);
        return wire(request.method, data);
      });
      return { ...worker, run(text) { delivered.push(text); return worker.run(text); },
        dispose() { disposed++; return worker.dispose(); } };
    },
  });
  assert.equal(cleaned, 19);
  assert.equal(disposed, 19);
  assert.doesNotMatch(JSON.stringify(report), /private-client-detail|chatgpt|rollout_budget|[a-f0-9]{8}-[a-f0-9]{4}-/u);
  return { sent, delivered, report };
}

const methods = ["initialize", "initialized", "account/read", "config/read", "project/read", "thread/start",
  "thread/read", "mcpServerStatus/list", "hooks/list"];
function modify(method, change) {
  return (name, data) => {
    if (name !== method) return data;
    const messages = data.trimEnd().split("\n").map(line => JSON.parse(line));
    change(messages[0].result, messages);
    return messages.map(m => JSON.stringify(m) + "\n").join("");
  };
}
const ok = await batch(modify("account/read", r => { r.account.email = privateText; }));
assert.equal(ok.delivered.length, 19);
assert.equal(ok.report.counts.unjudged, 19);
assert.equal(ok.report.counts.observed, 19);
const ids = ok.sent.filter(r => r.id !== undefined).map(r => r.id);
assert.equal(new Set(ids).size, 19 * 8);
assert.equal(ok.report.effectiveModel, null);
assert.equal(ok.report.effectiveEffort, null);
for (const [index, row] of ok.report.rows.entries()) {
  const cwd = path.join(os.tmpdir(), privateText + "-" + row.name, "project");
  const requests = ok.sent.slice(index * methods.length, (index + 1) * methods.length);
  assert.deepEqual(requests.map(r => r.method), methods);
  assert.deepEqual(requests[2].params, { refreshToken: false });
  assert.deepEqual(requests[3].params, { cwd, includeLayers: false });
  const { projectId, sandbox, environments } = requests[5].params;
  assert.deepEqual(requests[4].params, { projectId });
  assert.equal(sandbox, "workspace-write");
  assert.deepEqual(environments, []);
  const { threadId } = requests[6].params;
  assert.ok(threadId);
  assert.deepEqual(requests[6].params, { threadId, includeTurns: true });
  for (const request of requests.slice(7)) assert.deepEqual(request.params, { threadId });
  assert.equal(ok.delivered[index], brief(caseOf(row.name), path.dirname(cwd)));
}
console.log("ok   bounded preflight, private settings and exact workspace assignment on all 19 simulations");

async function withheld(wire, last) {
  const { sent, delivered, report } = await batch(wire);
  assert.equal(delivered.length, 0);
  assert.equal(report.gap, "incomplete");
  assert.equal(report.counts.withheld, 19);
  assert.equal(report.counts.readers, 0);
  assert.ok(report.rows.every(r => r.stage === "qualification" && !r.simulatedSettings));
  if (last) assert.ok(sent.every(request => methods.indexOf(request.method) <= methods.indexOf(last)));
}
for (const method of methods.filter(m => m !== "initialized")) {
  await withheld((name, data) => name === method ? "" : data, method);
  await withheld(modify(method, (_, [reply]) => { reply.id = "another"; }), method);
  await withheld(modify(method, (_, [reply]) => { reply.error = { message: privateText }; }), method);
}
for (const change of [
  r => { r.account.type = "apiKey"; }, r => { r.requiresOpenaiAuth = false; }, r => { r.account = null; },
]) await withheld(modify("account/read", change), "account/read");
for (const change of [
  c => { c.features.shell_tool = false; }, c => { delete c.features.apps; },
  c => { c.features.rollout_budget.enforce_limit = false; }, c => { c.features.rollout_budget.limit_tokens++; },
  c => { c.features.plugins = true; }, c => { c.web_search = "live"; },
  c => { c.forced_login_method = "api"; }, c => { c.model_provider = privateText; }, c => { c.instructions = privateText; },
  c => { c.mcp_servers = { extra: {} }; }, c => { c.hooks = [privateText]; },
  c => { c.chatgpt_base_url = "https://example.invalid"; },
]) await withheld(modify("config/read", r => change(r.config)), "config/read");
await withheld(modify("project/read", r => { r.project.roots[0].path = "../other"; }), "project/read");
for (const change of [
  (r, messages) => messages.pop(), (r, messages) => { messages[1].params.thread.id = privateText; },
  r => { r.sandbox.type = "readOnly"; }, r => { r.reasoningEffort = "low"; },
  r => { r.sandbox.networkAccess = true; }, r => { r.instructionSources = []; },
]) await withheld(modify("thread/start", change));
await withheld(modify("thread/read", r => { r.thread.turns = [{}]; }));
for (const change of [r => { r.nextCursor = "more"; }, r => { r.data = [{}]; }])
  await withheld(modify("mcpServerStatus/list", change), "mcpServerStatus/list");
for (const change of [
  r => { r.data[0].hooks.push({}); }, r => { r.data[0].warnings.push(privateText); },
  r => { r.data[0].errors.push(privateText); }, r => { r.data[0].cwd = "<tag>"; },
]) await withheld(modify("hooks/list", change));
for (const bad of ["x".repeat(MIB + 1), '{"id":1,"id":1}\n', '{"jsonrpc":"3.0"}\n'])
  await withheld((method, data) => method === "initialize" ? bad + data : data, "initialize");
for (const tail of ["unfinished", '{"method":"remoteControl/status/changed","params":{}}\n', Buffer.of(0xff)])
  await withheld((method, data) => method === "hooks/list" ? Buffer.concat([Buffer.from(data), Buffer.from(tail)]) : data);
// A single unread tail may hide a reused identity. Later complete streams cannot clear it.
let first = true;
await withheld((method, data) => {
  if (!first || method !== "hooks/list") return data;
  first = false;
  return data + "unfinished";
});
console.log("ok   missing, conflicting and malformed replies withhold delivery and keep cleanup");

// The first stream breaks after revealing its thread. The second reuses it,
// then seventeen fresh streams follow. None may reach delivery.
for (const interrupt of [() => undefined, () => { throw new Error(privateText); }]) {
  let listed = 0, firstThread;
  await withheld((method, data) => {
    if (method === "hooks/list" && ++listed === 1) return interrupt();
    if (listed >= 2 || !["thread/start", "thread/read"].includes(method)) return data;
    const id = JSON.parse(data.split("\n")[0]).result.thread.id;
    firstThread ??= id;
    return data.replaceAll(id, firstThread);
  });
  assert.equal(listed, 19);
}
console.log("ok   interrupted final reply withholds reused and fresh threads after disposal");
