// #3048. Pilot notifications can beat the turn/start reply. Exercise the actual
// stdio reader with an in-process peer, through the first action and cleanup.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import { budget, off } from "./worker-client.mjs";
import { pilot } from "./worker-pilot.mjs";

let attempted = false;
const refused = await pilot({ launch() { attempted = true; }, client: "other", revision: "b".repeat(40), temp: os.tmpdir() });
assert.equal(attempted, false);
assert.equal(refused.submitted, false);
assert.equal(refused.status, "unknown");
assert.deepEqual(refused.usageEvidence, { state: "out-of-scope", latest: null });

const threadId = "fixture", turnId = "turn";
const idle = { type: "idle" };
const event = (method, fields) => ({ method, params: { threadId, ...fields } });
const status = value => event("thread/status/changed", { status: value });
const active = status({ type: "active", activeFlags: [] });
const item = (phase, value) => event("item/" + phase, { turnId, item: value });
const usage = event("thread/tokenUsage/updated", { turnId,
  tokenUsage: { total: { inputTokens: 8, outputTokens: 6, totalTokens: 14 } } });

function setup(cwd) {
  const thread = { id: threadId, cwd, modelProvider: "openai", ephemeral: true, turns: [], environments: [], status: idle };
  const features = Object.fromEntries([...off, "shell_tool", "goals", "view_image"].map(name => [name, false]));
  return [
    { id: 1, result: { platformOs: process.platform === "win32" ? "windows" : "linux" } },
    { id: 2, result: { account: { type: "chatgpt" }, requiresOpenaiAuth: true } },
    { id: 3, result: { config: { features: { ...features, rollout_budget: budget }, agents: { enabled: false },
      shell_environment_policy: { inherit: "none" }, web_search: "disabled" } } },
    { id: 4, result: { thread, cwd, modelProvider: "openai", isolatedDynamicTools: true, approvalPolicy: "never",
      sandbox: { type: "readOnly", networkAccess: false }, instructionSources: [], runtimeWorkspaceRoots: [] } },
    { method: "thread/started", params: { thread } },
    { id: 5, result: { data: [], nextCursor: null } },
    { id: 6, result: { data: [{ cwd, errors: [], warnings: [], hooks: [] }] } },
  ];
}

async function exchange(order, success = false, snapshot = null) {
  const sent = [];
  let folder, stopped = 0;
  function launch(file, _argv, { cwd, env }) {
    assert.equal(file, null);
    assert.ok(!Object.keys(env).some(key => /HOME|APPDATA|USERPROFILE/u.test(key)));
    folder = cwd;
    const child = new EventEmitter();
    child.kill = () => { stopped++; };
    child.stdin = Object.assign(new EventEmitter(), { write: line => sent.push(JSON.parse(line)), end() {} });
    child.stdout = new EventEmitter();
    const emit = (...messages) => child.stdout.emit("data", Buffer.from(messages.map(m => JSON.stringify(m) + "\n").join("")));
    queueMicrotask(() => {
      emit(...setup(cwd));
      const { id, method, params: { input } } = sent.at(-1);
      assert.equal(method, "turn/start");
      const turn = { id: turnId, status: "inProgress", error: null, items: [] };
      const reply = { id, result: { turn: structuredClone(turn) } };
      const start = event("turn/started", { turn: structuredClone(turn) });
      const user = { type: "userMessage", id: "user", content: input };
      const begin = item("started", structuredClone(user)), done = item("completed", user);
      const tool = { tool: "stamp", arguments: { mark: /[a-f0-9]{24}/u.exec(input[0].text)[0] } };
      const call = { type: "dynamicToolCall", id: "tool", ...tool };
      const request = { id: "request", ...event("item/tool/call", { turnId, callId: call.id, ...tool }) };

      const prefix = order(start, begin, reply, done, request);
      for (const msg of prefix) emit(msg);
      assert.deepEqual(fs.readdirSync(cwd), []);
      assert.equal(sent.at(-1).method, "turn/start");
      if (!prefix.includes(done)) emit(done);
      emit(item("started", { ...call, status: "inProgress" }), request);
      const response = sent.find(m => m.id === request.id);
      const stamped = success || Boolean(snapshot);
      assert.deepEqual(fs.readdirSync(cwd), stamped ? ["stamp"] : []);
      assert.equal(Boolean(response), stamped);
      if (response) {
        const { contentItems } = response.result;
        const stamp = { ...call, status: "completed", success: true, contentItems };
        const answer = { id: "answer", type: "agentMessage", phase: "final_answer", text: contentItems[0].text };
        const completed = { ...turn, status: "completed" };
        if (snapshot) {
          completed.items = structuredClone([user, stamp, answer]);
          snapshot(completed);
        }
        emit(item("completed", stamp), item("completed", answer), usage, status(idle),
          event("turn/completed", { turn: completed }));
      }
      child.stdout.emit("end");
      child.emit("close", 0);
    });
    return child;
  }
  const report = await pilot({ launch, temp: os.tmpdir(), revision: "b".repeat(40), client: "synthetic" });
  assert.equal(fs.existsSync(folder), false);
  assert.equal(stopped, success ? 0 : 1);
  assert.equal(report.status, success ? "observed" : "unknown");
  if (success) assert.equal(report.usage.totalTokens, 14);
  else {
    assert.equal(report.usage, undefined);
    assert.deepEqual(report.usageEvidence, { state: "unknown", latest: null });
  }
}

await exchange((s, u, r) => [r, active, s, u], true);
console.log("ok   pilot reply before active turn and user start");
await exchange((s, u, r) => [active, s, u, r], true);
await exchange((s, u, r) => [active, s, r, u], true);
await exchange((s, u, r) => {
  s.params.turn.items = r.result.turn.items = [u.params.item];
  return [active, s, u, r];
}, true);
for (const order of [
  (s, u) => [active, s, u],
  (s, u, r) => [active, u, s, r],
  (s, u, r) => [active, u, r],
  (s, u, r) => [s, active, u, r],
  (s, u, r) => [active, s, s, r],
  (s, u, r) => [active, s, u, u, r],
  (s, u, r) => [active, s, u, r, u],
  (s, u, r) => [active, s, u, r, r],
  (s, u, r) => [active, s, u, r, s],
  (s, u, r) => [active, s, u, { ...r, id: 8 }],
  (s, u, r) => [active, s, u, { ...r, id: "7" }],
  (s, u, r) => [active, s, u, usage, r],
  (s, u, r, done) => [active, s, u, done, r],
  (s, u, r, done, call) => [active, s, u, call, r],
  (s, u, r) => [active, s, u, status({ type: "active", activeFlags: ["waitingOnApproval"] }), r],
  (s, u, r) => [active, s, item("started", { type: "reasoning", id: "other" }), r],
  (s, u, r) => [active, s, item("started", { type: "dynamicToolCall", id: "tool" }), r],
]) await exchange(order);
for (const change of [
  s => { s.params.threadId = "other"; },
  s => { s.params.turn.id = "other"; },
  s => { s.params.turn.status = "failed"; },
  (s, u) => { u.params.turnId = "other"; },
  (s, u) => { u.params.threadId = "other"; },
  (s, u) => { u.params.item.id = "other"; },
  (s, u) => { u.params.item.content[0].text = "different challenge"; },
  (s, u, r) => { r.result.turn.items = [{ ...u.params.item, id: "other" }]; },
  (s, u) => { s.params.turn.items = [{ ...u.params.item, id: "other" }]; },
  s => { s.params.turn.items = [{ type: "dynamicToolCall", id: "unexpected" }]; },
  (s, u, r) => { r.result.turn.items = [{ type: "commandExecution", id: "unexpected" }]; },
]) await exchange((s, u, r) => { change(s, u, r); return [active, s, u, r]; });
for (const id of [null, "", 7, "<tag>", "/path", "a".repeat(257)])
  await exchange((s, u, r) => { u.params.item.id = id; return [active, s, u, r]; });
console.log("ok   only matching passive pilot starts can precede the turn reply");

// Check the same wire contract in each supported position of the reply.
const early = (s, u, r) => [active, s, u, r];
for (const order of [early, (s, u, r) => [active, s, r, u], (s, u, r) => [r, active, s, u]]) {
  // Exercise each v2 view independently on both starts and on completion.
  for (const view of ["notLoaded", "summary", "full", "unknown", null, {}, 1]) {
    const loaded = view === "summary" || view === "full";
    for (const which of ["reply", "notification"]) {
      for (const populated of [false, true]) await exchange((s, u, r) => {
        const turn = which === "reply" ? r.result.turn : s.params.turn;
        turn.itemsView = view;
        if (populated) turn.items = [u.params.item];
        return order(s, u, r);
      }, loaded || (view === "notLoaded" && !populated));
    }
    await exchange(order, view === "full", t => { t.itemsView = view; });
  }
  await exchange(order, true, t => { t.itemsView = "notLoaded"; t.items = []; });
  await exchange(order, true, t => { t.itemsView = "summary"; t.items = [t.items[2]]; });
  await exchange(order, false, t => { t.itemsView = "full"; t.items.pop(); });
  await exchange((s, u, r) => {
    for (const t of [s.params.turn, r.result.turn]) Object.assign(t, { rootTurnId: turnId, clientTurnId: null });
    return order(s, u, r);
  }, true);
  for (const change of [
    (s, u, r) => { r.id = JSON.rawJSON(String(r.id) + ".0"); },
    (s, u, r) => { r.result.turn.rootTurnId = "other"; },
    s => { s.params.turn.rootTurnId = "other"; },
    s => { s.params.turn.rootTurnId = null; },
    (s, u, r) => { r.result.turn.clientTurnId = "other"; },
    s => { s.params.turn.clientTurnId = "other"; },
    (s, u) => { u.params.item.clientId = "other"; },
    (s, u, r) => { r.result.turn.items = [{ type: "dynamicToolCall", id: "tool" }]; },
    s => { s.params.turn.items = [{ type: "commandExecution", id: "cmd" }]; },
  ]) await exchange((s, u, r) => { change(s, u, r); return order(s, u, r); });
}
await exchange(early, true, t => { t.itemsView = "summary"; t.items = [t.items[2]]; });
await exchange(early, true, t => { t.itemsView = "full"; });
for (const dispute of [
  t => { t.rootTurnId = "other"; },
  t => { t.clientTurnId = "other"; },
  t => { t.items[0].clientId = "other"; },
  t => { t.items[1].success = false; },
  t => { t.items[2].text = "different"; },
  t => { t.itemsView = "summary"; t.items = [t.items[0]]; },
  t => { t.items.push(t.items[1]); },
  t => { t.items.push({ type: "commandExecution", id: "cmd" }); },
]) await exchange(early, false, dispute);
console.log("ok   pilot reply and snapshots agree with one fresh assignment");
