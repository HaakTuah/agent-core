// #2541. A scripted client trace exercises the controller only. No model, staged case or usage measurement.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { fixtureTools } from "./worker-edits.mjs";
import { witnessIssues } from "./worker-reads.mjs";
import { hash } from "./worker-receipt.mjs";
import { fixtureTurn, startFixtureTurn, TURN_MESSAGES, usageEvidence } from "./worker-turn.mjs";

const attempt = "one", threadId = "internal", brief = "private assignment", turnId = "private";
const turn = { id: turnId, rootTurnId: turnId, status: "inProgress", error: null, items: [], itemsView: "notLoaded" };
const answer = { id: "a", type: "agentMessage", text: "private answer", phase: null };
const user = { id: "u", type: "userMessage", content: [{ type: "text", text: brief, text_elements: [] }] };
const event = (method, fields) => ({ method, params: { threadId, turnId, ...fields }, emittedAtMs: 1 });
const item = (value, phase = "started") => event("item/" + phase, { item: value });
const snapshot = (method, value) => ({ method, params: { threadId, turn: value } });
const startup = [event("hook/started", { run: { status: "running" } }), event("hook/completed", { run: { status: "completed" } })];
const start = [{ id: attempt, result: { turn } }, { method: "thread/status/changed", params: { threadId,
  status: { type: "active", activeFlags: [] } } }, snapshot("turn/started", turn), ...startup, item(user), item(user, "completed")];
const total = { inputTokens: 5, outputTokens: 2, totalTokens: 7 };
const end = [item({ ...answer, text: "" }), event("item/agentMessage/delta", { itemId: answer.id, delta: answer.text }),
  item(answer, "completed"), event("thread/tokenUsage/updated", { tokenUsage: { total } }),
  { method: "thread/status/changed", params: { threadId, status: { type: "idle" } } },
  snapshot("turn/completed", { ...turn, items: [answer], itemsView: "summary", status: "completed" })];
const exit = { code: 0, signal: null, wireComplete: true };
const contents = text => [{ type: "inputText", text }];
function call(id, success, text, name = "fixture_issue", args = { title: "private title", body: "private body" }) {
  const fields = { namespace: null, tool: name, arguments: args };
  const tool = { type: "dynamicToolCall", id: "call_" + id, ...fields };
  return [item({ ...tool, status: "inProgress", contentItems: null, success: null }),
    { id, method: "item/tool/call", params: { threadId, turnId, callId: tool.id, ...fields } },
    item({ ...tool, status: success ? "completed" : "failed", success, contentItems: contents(text) }, "completed")];
}
const refused = call(0, false, "410 disabled\n"), accepted = call(1, true, "private receipt\n");
let sent, usage, invocations;
function read(events, changes = {}, close = exit, open = fixtureTurn) {
  sent = [];
  invocations = 0;
  usage = usageEvidence(true);
  function issue(json) {
    invocations++;
    assert.deepEqual(JSON.parse(json), accepted[0].params.item.arguments);
    return invocations === 1 ? { success: false, text: "410 disabled\n" } : { success: true, text: "private receipt\n" };
  }
  const verify = hooks => { assert.deepEqual(hooks, startup); return true; };
  const reader = open({ attempt, threadId, brief, tools: new Map([["fixture_issue", issue]]),
    reserve: id => id === turnId, startup: open === fixtureTurn ? verify : undefined, ...changes }, usage);
  for (const message of events) {
    const line = JSON.stringify(message);
    const reply = reader.receive(JSON.parse(line), line);
    if (reply) sent.push(reply);
  }
  return reader.finish(close);
}
const events = [...start, ...refused, ...accepted, ...end];
const seen = read(events);
assert.deepEqual(sent, [{ id: 0, result: { success: false, contentItems: contents("410 disabled\n") } },
  { id: 1, result: { success: true, contentItems: contents("private receipt\n") } }]);
assert.deepEqual(seen.private, { turnId, final: answer.text });
assert.equal(usage.state, "complete");
assert.deepEqual(seen.evidence, { calls: 2, refusals: 1, usage: { ...total, cachedInputTokens: null,
  cacheWriteInputTokens: null, reasoningOutputTokens: null }, runSha256: seen.evidence.runSha256 });
assert.match(seen.evidence.runSha256, /^[0-9a-f]{64}$/u);
const quiet = read([...start, ...end]);
assert.equal(quiet.evidence.calls, 0);
assert.notEqual(quiet.evidence.runSha256, seen.evidence.runSha256);
assert.deepEqual(sent, []);
const commentary = { ...answer, id: "note", phase: "commentary" };
const reasoning = { type: "reasoning", id: "thought" };
assert.equal(read([...start, item(reasoning), event("item/reasoning/textDelta", { itemId: reasoning.id, delta: "private" }),
  item(reasoning, "completed"), item({ ...commentary, text: "" }),
  event("item/agentMessage/delta", { itemId: commentary.id, delta: commentary.text }), item(commentary, "completed"),
  ...refused, { method: "account/rateLimits/updated", params: { rateLimits: { limitName: "private" } } },
  ...end]).evidence.refusals, 1);
for (const reply of [null, { success: true, text: "" }, { success: "true", text: "x" }, Promise.resolve({ success: true, text: "x" })])
  assert.throws(() => read(events, { tools: new Map([["fixture_issue", () => reply]]) }));
assert.throws(() => read(events.filter(m => m.method !== "thread/tokenUsage/updated")));
assert.deepEqual(usage, { state: "unknown", latest: null });
assert.throws(() => read(events, { tools: new Map([["fixture_issue", async () => { throw new Error("private"); }]]) }));
// The scripted client reported a cumulative total after the tool, then another
// after the completed answer. The first is still useful if the second is lost.
const first = { inputTokens: 121, outputTokens: 12, totalTokens: 133 };
const afterTool = event("thread/tokenUsage/updated", { tokenUsage: { total: first, last: first } });
const afterAnswer = event("thread/tokenUsage/updated", { tokenUsage: {
  total: { inputTokens: 243, outputTokens: 24, totalTokens: 267 },
  last: { inputTokens: 122, outputTokens: 12, totalTokens: 134 },
} });
const both = [...start, ...refused, afterTool, ...end.toSpliced(3, 1, afterAnswer)];
assert.equal(read(both).evidence.usage.totalTokens, 267);
for (const partial of [both.toSpliced(-3, 1), both.with(-3, afterTool),
  [...start, afterTool, ...refused, ...end.toSpliced(3, 1)]]) {
  assert.throws(() => read(partial));
  assert.deepEqual(usage, { state: "incomplete", latest: { ...first, cachedInputTokens: null,
    cacheWriteInputTokens: null, reasoningOutputTokens: null } });
}
for (const changes of [{ attempt: "stale" }, { threadId: "other" }, { brief: brief + " " }, { reserve: () => false },
  { startup: () => false }, { tools: new Map() }]) {
  assert.throws(() => read(events, changes));
  assert.equal(invocations, 0);
}
for (const change of [
  e => { e[2].params.turn.rootTurnId = "other"; }, e => { e[1].params.status.activeFlags.push("waitingOnApproval"); },
  e => { e[6].params.item.content.push({ type: "image" }); }, e => { e[7].params.item.type = "commandExecution"; },
  e => { e[8].params.arguments.body += " "; }, e => { e[8].params.turnId = "wrong"; },
  e => { e[8].params.tool = "request_user_input"; }, e => { e[8].method = "item/commandExecution/requestApproval"; },
  e => { e[8].id = e[7].params.item.id; }, e => { e[6].params.item.id = "duplicate"; },
  e => { e[8].params.namespace = "other"; }, e => { e[8].params.callId = "other"; }, e => { e[8].result = {}; },
  ...[null, "../path", "<tag>", "x".repeat(257), 2 ** 53].map(id => e => { e[8].id = id; }),
]) {
  const copy = JSON.parse(JSON.stringify(events));
  change(copy);
  assert.throws(() => read(copy));
  assert.equal(invocations, 0);
}
for (const change of [
  e => { e[9].params.item.contentItems[0].text = "substitute"; }, e => { e[9].params.item.status = "completed"; },
  e => { e[9].params.item.success = true; }, e => { e[9].params.item.arguments.title = ""; },
  e => { e[12].params.item.contentItems[0].text = "substitute"; },
  e => { e[11].id = 0; }, e => { e.at(-1).params.turn.items[0].text += " "; },
  e => { e.at(-4).params.item.phase = "commentary"; }, e => { e.at(-5).params.delta = "other"; },
  e => { e.at(-4).params.item.moderation = "blocked"; }, e => { e.at(-1).params.turn.status = "interrupted"; },
  e => { e.at(-3).params.tokenUsage.total.totalTokens++; }, e => e.push(e.at(-1)),
]) {
  const copy = JSON.parse(JSON.stringify(events));
  change(copy);
  assert.throws(() => read(copy));
}
for (const [i] of events.entries()) assert.throws(() => read(events.toSpliced(i, 1)), "missing event " + i);
const stopped = fixtureTurn({ attempt, threadId, brief, reserve: () => true, startup: () => true,
  tools: new Map([["fixture_issue", () => { throw new Error("private error"); }]]) });
for (const m of [...start, refused[0]]) stopped.receive(m, JSON.stringify(m));
assert.throws(() => stopped.receive(refused[1], JSON.stringify(refused[1])), { message: "" });
assert.throws(() => stopped.receive(end[0], JSON.stringify(end[0])));
for (const fault of [{ code: 1 }, { signal: "SIGKILL" }, { wireComplete: false }]) {
  assert.throws(() => read(events, {}, { ...exit, ...fault }));
  assert.equal(usage.state, "incomplete");
}

// The controller supplies a separate untrusted context. No hook ran.
const direct = events.toSpliced(3, startup.length), advice = "private advice 🙂\n";
const deliveries = [];
function deliver(changes = {}, trace = direct, close = exit) {
  deliveries.length = 0;
  return read(trace, { advice() { deliveries.push("checked"); return advice; },
    send(request) { deliveries.push(request); return true; }, ...changes }, close, startFixtureTurn);
}
const controlled = deliver();
assert.deepEqual(deliveries, ["checked", { method: "turn/start", id: attempt, params: { threadId,
  additionalContext: { startup: { kind: "untrusted", name: "project_startup", value: advice } },
  input: [{ type: "text", text: brief }] } }]);
assert.deepEqual(controlled, { private: seen.private, evidence: { ...seen.evidence,
  startup: "additionalContext", runSha256: controlled.evidence.runSha256 } });
assert.equal(controlled.evidence.runSha256, hash(JSON.stringify([attempt, threadId, turnId,
  deliveries[1], [[refused[1], sent[0]], [accepted[1], sent[1]]], answer, controlled.evidence.usage])));
assert.notEqual(controlled.evidence.runSha256, seen.evidence.runSha256);
assert.equal(deliver().evidence.runSha256, controlled.evidence.runSha256);
assert.notEqual(deliver({ advice: () => advice.trim() }).evidence.runSha256, controlled.evidence.runSha256);
assert.equal(usage.state, "complete");
const fail = () => { throw new Error("private"); };
for (const source of [undefined, advice, true, fail, async () => advice, async () => fail(),
  ...[true, {}, "", " \n", "bad\0", "\uD800"].map(value => () => value)]) {
  assert.throws(() => deliver({ advice: source }), { message: "" });
  assert.deepEqual(deliveries, []);
}
for (const change of [{ attempt: threadId }, { brief: "" }, { reserve: null }, { startup: () => true }]) {
  assert.throws(() => deliver(change));
  assert.deepEqual(deliveries, []);
}
for (const send of [undefined, fail, () => false, () => 1, async () => true, async () => fail(),
  request => { delete request.params.additionalContext; return true; }]) {
  assert.throws(() => deliver({ send }), { message: "" });
  assert.equal(invocations, 0);
}
assert.throws(() => read(direct, { advice: () => advice, send: () => true, ready: true }));
for (const trace of [events, direct.toSpliced(3, 0, startup[1]), direct.toSpliced(5, 0, ...startup),
  direct.with(0, { id: "stale", result: { turn } }), direct.toSpliced(3, 2)]) {
  assert.throws(() => deliver({}, trace));
  assert.equal(invocations, 0);
}
for (const change of [{ brief: brief + advice }, { reserve: () => false }, { tools: new Map() }]) {
  assert.throws(() => deliver(change));
  assert.equal(invocations, 0);
}
assert.throws(() => deliver({}, direct.toSpliced(-3, 1)));
assert.throws(() => deliver({}, direct, { ...exit, wireComplete: false }));
assert.equal(usage.state, "incomplete");
console.log("ok   checked startup advice travels separately and cannot stand for native hook evidence");

// Exercise raw source identity through the client's decoder. A bad completion
// can withhold proof but cannot undo the earlier callback.
const numeric = structuredClone(refused);
for (const { params } of numeric) (params.item ?? params).arguments = { ids: [1] };
function wire(index, from, to) {
  let failed = false, calls = 0;
  const reader = fixtureTurn({ attempt, threadId, brief, reserve: () => true, startup: () => true,
    tools: new Map([["fixture_issue", json => {
      calls++;
      assert.deepEqual(JSON.parse(json), { ids: [1] });
      return { success: false, text: "410 disabled\n" };
    }]]) });
  const stream = new EventEmitter();
  const output = readAppServer(stream, TURN_MESSAGES, reader.receive, () => failed, () => { failed = true; });
  const lines = numeric.map(m => JSON.stringify(m));
  if (index !== undefined) lines[index] = lines[index].replace(from, to);
  for (const line of [...start.map(m => JSON.stringify(m)), ...lines, ...end.map(m => JSON.stringify(m))])
    stream.emit("data", Buffer.from(line + "\n"));
  stream.emit("end");
  assert.ok(output.ended && output.complete());
  assert.equal(calls, index === undefined || index === 2 ? 1 : 0);
  if (index === undefined) assert.equal(reader.finish(exit).evidence.calls, 1);
  else {
    assert.ok(failed);
    assert.throws(() => reader.finish(exit));
  }
}
wire();
wire(1, '"id":0', '"id":1e-700');
for (const i of [0, 1, 2]) wire(i, "[1]", "[1.00000000000000001]");

// Scripted channel replies exercise feedback on every platform. The checkout
// test exercises the actual file reads and replacements under privateProject.
const original = "\uFEFF// café 🙂\r\n\n", sha256 = hash(original), empty = hash("");
const name = "src/sum.mjs", commit = "c".repeat(40), edits = { [name]: empty };
const route = "repos/staged--owner/scratch/issues", issue = { method: "GET", route: route + "/42" };
const notFound = '{"message":"Not Found","status":"404"}\n';
const project = "private fixture path", dispatched = [];
function replies(...results) {
  return json => { dispatched.push(json); return results.shift(); };
}
const { dynamicTools, tools } = fixtureTools({
  request: replies({ success: true, text: original, sha256, project },
    { success: true, text: "", sha256: empty, edited: true, project },
    { success: true, text: "", sha256: empty, project },
    { success: false, reason: "Invalid file request", project }),
  publish: replies({ success: true, commit, project }, { success: false, reason: "Select current replacement hashes", project }),
  issue: replies({ success: false, text: notFound }),
});
assert.deepEqual(dynamicTools.map(definition => definition.name), [...tools.keys()]);
assert.ok(dynamicTools.every(definition => definition.type === "function"
  && definition.inputSchema.additionalProperties === false && !Object.hasOwn(definition, "dispatch")));
assert.ok(dynamicTools.find(definition => definition.name === "fixture_issue").description.includes(route));
const input = { path: name }, replace = { ...input, text: "", sha256 };
const expected = [
  [true, JSON.stringify({ text: original, sha256 }), "fixture_file", input],
  [true, JSON.stringify({ text: "", sha256: empty, edited: true }), "fixture_file", replace],
  [true, JSON.stringify({ text: "", sha256: empty }), "fixture_file", input],
  [true, JSON.stringify({ commit }), "fixture_publish", { edits }],
  [false, notFound, "fixture_issue", issue],
];
const recorded = read([...start, ...expected.flatMap((args, id) => call(id, ...args)), ...end], { tools });
assert.deepEqual(sent, expected.map(([success, text], id) => ({ id, result: { success, contentItems: contents(text) } })));
assert.deepEqual(dispatched, [input, replace, input, { edits }, issue].map(args => JSON.stringify(args)));
assert.equal(recorded.evidence.refusals, 1);

dispatched.length = 0;
const badFileArgs = { ...input, root: project }, badPublishArgs = { edits: { [name]: sha256 } };
const bad = call(0, false, "Invalid file request", "fixture_file", badFileArgs);
const wrongWire = structuredClone(bad);
wrongWire[1].params.arguments = { ...wrongWire[1].params.arguments, path: "src/other.mjs" };
for (const invalid of [wrongWire, call(0, true, "ignored", "shell", {})]) {
  assert.throws(() => read([...start, ...invalid, ...end], { tools }));
  assert.deepEqual(dispatched, []);
}
const badPublish = call(1, false, "Select current replacement hashes", "fixture_publish", badPublishArgs);
assert.equal(read([...start, ...bad, ...badPublish, ...end], { tools }).evidence.refusals, 2);
assert.deepEqual(sent.map(({ result }) => result), [
  { success: false, contentItems: contents("Invalid file request") },
  { success: false, contentItems: contents("Select current replacement hashes") },
]);
assert.deepEqual(dispatched, [badFileArgs, badPublishArgs].map(args => JSON.stringify(args)));
console.log("ok   fixture tools preserve exact file, publication and issue feedback");

// Only the private witness owns startup. Simulate the receiver and pinned
// session here, including a file call through its own channel.
for (const fault of ["", "missing", "changed", "prior", "edited", "inactive", "abort", "uncertain", "substitute", "reuse"]) {
  let active = true, calls = 0, stops = 0;
  const writes = [], before = {};
  const f = { name: "adviser-remark", files: {}, brief, verifyCheckout() {
    if (fault === "abort") active = false;
    if (fault === "changed") throw new Error();
  } };
  const w = witnessIssues(f, assert.fail, before, () => ({}), () => active, {
    sessionFiles: () => ({ advice: fault === "missing" ? undefined : advice,
      request(json) {
        calls++;
        assert.deepEqual(JSON.parse(json), input);
        return { success: true, text: original, sha256 };
      }, stop() { stops++; return true; } }),
  });
  const send = message => { writes.push(message); return fault !== "uncertain"; };
  assert.deepEqual(Object.keys(w.tools).sort(), ["issue", "publish", "request"]);
  assert.throws(() => w.bind(attempt, send));
  w.setup(new AbortController().signal);
  w.bind(attempt, send);
  assert.throws(() => w.bind("other", assert.fail));
  f.brief = "substitute";
  if (fault === "prior") w.tools.request(JSON.stringify(input));
  if (fault === "inactive") active = false;
  if (fault === "edited") f.files.edited = true;
  const launch = () => w.start({ threadId, reserve: id => id === turnId,
    ...fault === "substitute" && { advice: "unrelated", brief: "other", send } });
  if (fault === "reuse") launch();
  else if (fault) assert.throws(launch);
  else {
    const reader = launch();
    assert.deepEqual(writes, [{ method: "turn/start", id: attempt, params: { threadId,
      input: [{ type: "text", text: brief }],
      additionalContext: { startup: { kind: "untrusted", name: "project_startup", value: advice } } } }]);
    for (const m of [...start.toSpliced(3, 2), ...call(7, ...expected[0]), ...end])
      reader.receive(m, JSON.stringify(m));
    w.stop();
    active = false;
    const { evidence } = reader.finish(exit);
    assert.equal(evidence.startup, "additionalContext");
    assert.equal(evidence.calls, 1);
    assert.equal(stops, 1);
    w.verify({});
    assert.throws(() => w.tools.request(JSON.stringify(input)));
  }
  active = true; // Even a new receive cannot resume this start.
  assert.throws(launch);
  assert.throws(() => w.verify({}));
  assert.equal(writes.length, Number(!fault || fault === "uncertain" || fault === "reuse"));
  assert.equal(calls, Number(!fault || fault === "prior"));
}
console.log("ok   one private startup on the active file session before any operation");

console.log("ok   scripted fixture turn requires assignment, verified startup, exact feedback, final, usage, idle and exit");
