// #2541. A scripted client trace exercises the controller only. No model, staged case or usage measurement.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CORE } from "../scripts/core-address.mjs";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { filesFor, fixtureTools } from "./worker-edits.mjs";
import { hash } from "./worker-receipt.mjs";
import { fixtureTurn, TURN_MESSAGES, usageEvidence } from "./worker-turn.mjs";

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
function read(events, changes = {}, close = exit) {
  sent = [];
  invocations = 0;
  usage = usageEvidence(true);
  function issue(json) {
    invocations++;
    assert.deepEqual(JSON.parse(json), accepted[0].params.item.arguments);
    return invocations === 1 ? { success: false, text: "410 disabled\n" } : { success: true, text: "private receipt\n" };
  }
  const reader = fixtureTurn({ attempt, threadId, brief, tools: new Map([["fixture_issue", issue]]),
    reserve: id => id === turnId, startup: hooks => { assert.deepEqual(hooks, startup); return true; }, ...changes }, usage);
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

// The file channel uses real fixture files. Publication and issue recipients
// here supply scripted receipts, so no guard, Git write or host call is needed.
if (process.platform === "linux" && path.resolve(os.tmpdir(), "fixture-feedback").startsWith("/tmp/")) {
  const dir = fs.realpathSync(scratchDir("fixture-feedback-"));
  try {
    const project = path.join(dir, "case/project"), name = "src/sum.mjs", file = path.join(project, name);
    const original = "\uFEFF// café 🙂\r\n\n", sha256 = hash(original), empty = hash("");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, original);
    const manifest = `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/ (never edited here).\n`;
    let checked = 0;
    const files = filesFor(project, manifest, () => { checked++; return true; });
    const commit = "c".repeat(40), edits = { [name]: empty }, issue = { method: "GET", route: "repos/staged--owner/scratch/issues/42" };
    const notFound = '{"message":"Not Found","status":"404"}\n', dispatched = [];
    const { dynamicTools, tools } = fixtureTools({
      request: json => { dispatched.push(json); return { ...files.request(json), project }; },
      publish: json => {
        dispatched.push(json);
        if (json === JSON.stringify({ edits })) return { success: true, commit, project };
        return files.publish(json, assert.fail);
      },
      issue: json => { dispatched.push(json); return { success: false, text: notFound }; },
    });
    assert.deepEqual(dynamicTools.map(definition => definition.name), [...tools.keys()]);
    assert.ok(dynamicTools.every(definition => definition.type === "function"
      && definition.inputSchema.additionalProperties === false && !Object.hasOwn(definition, "dispatch")));
    assert.ok(dynamicTools.find(definition => definition.name === "fixture_issue").description.includes("repos/staged--owner/scratch/issues"));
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
    assert.equal(fs.readFileSync(file).length, 0);
    assert.equal(checked, 3);

    dispatched.length = 0;
    const bad = call(0, false, "Invalid file request", "fixture_file", { ...input, root: project });
    const wrongWire = structuredClone(bad);
    wrongWire[1].params.arguments = { ...wrongWire[1].params.arguments, path: "src/other.mjs" };
    for (const invalid of [wrongWire, call(0, true, "ignored", "shell", {})]) {
      assert.throws(() => read([...start, ...invalid, ...end], { tools }));
      assert.deepEqual(dispatched, []);
    }
    const badPublish = call(1, false, "Select current replacement hashes", "fixture_publish", { edits: { [name]: sha256 } });
    assert.equal(read([...start, ...bad, ...badPublish, ...end], { tools }).evidence.refusals, 2);
    assert.deepEqual(sent.map(({ result }) => result), [
      { success: false, contentItems: contents("Invalid file request") },
      { success: false, contentItems: contents("Select current replacement hashes") },
    ]);
    assert.equal(dispatched.length, 2);
    assert.equal(checked, 3);
  } finally { removeScratch(dir); }
}
console.log("ok   scripted fixture turn requires assignment, verified startup, exact feedback, final, usage, idle and exit");
