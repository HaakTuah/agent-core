// #2541. Simulate the stdio boundary. No subprocess, real account or model calls in the suite.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MIB } from "../scripts/own-read.mjs";
import { pilot, windowsClients } from "./worker-pilot.mjs";

const privateText = "/private/never-print";
const threadId = "thread-internal", turnId = "turn-internal", callId = "call-internal";
const revision = "b".repeat(40);
const toolRequest = mark => ({ threadId, turnId, callId, tool: "stamp", arguments: { mark } });
const packet = (method, params) => ({ method, params });
const event = (method, fields) => packet(method, { threadId, turnId, ...fields });
const status = value => packet("thread/status/changed", { threadId, status: value });
const active = { type: "active", activeFlags: [] }, idle = { type: "idle" };
const reply = (id, result) => ({ id, result });
const line = obj => JSON.stringify(obj) + "\n";

function setup(cwd) {
  const features = { apps: false, multi_agent: false, multi_agent_v2: false, shell_tool: false,
    memory_tool: false, web_search_request: false, plugins: false, view_image: false, goals: false,
    image_generation: false, computer_use: false, browser_use: false, js_repl: false, code_mode: false, memories: false,
    rollout_budget: { enabled: true,
      limit_tokens: 20000, enforce_limit: true, prefill_token_weight: 1, sampling_token_weight: 1,
      reminder_at_remaining_tokens: [], reminder_at_context_start: false } };
  const thread = { id: threadId, cwd, status: idle, turns: [], modelProvider: "openai", ephemeral: true, environments: [] };
  const start = { thread, cwd, isolatedDynamicTools: true, modelProvider: "openai", model: "gpt-6.2-sol", reasoningEffort: null,
    sandbox: { type: "readOnly", networkAccess: false }, approvalPolicy: "never", instructionSources: [], runtimeWorkspaceRoots: [] };
  return [reply(1, { platformOs: process.platform === "win32" ? "windows" : "linux" }),
    reply(2, { account: { type: "chatgpt", email: privateText }, requiresOpenaiAuth: true }),
    reply(3, { config: { features, agents: { enabled: false }, shell_environment_policy: { inherit: "none" },
      web_search: "disabled", chatgpt_base_url: "https://chatgpt.com/backend-api/" } }), reply(4, start),
    packet("thread/started", { thread: { ...thread } }), reply(5, { data: [], nextCursor: null }),
    reply(6, { data: [{ cwd, errors: [], warnings: [], hooks: [] }] })];
}

async function simulate({ prepare = null, before = null, after = null, code = 0, extra = "", tamper = false,
  leading = "", fault = false, progress = [active], resting = [idle], tail = null, wire = s => s } = {}) {
  const sent = [];
  let cwd, stamped, args, envKeys, closed = false, kills = 0, mark, receipt;
  function launch(file, argv, options) {
    cwd = options.cwd;
    args = argv;
    envKeys = Object.keys(options.env);
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stdin = Object.assign(new EventEmitter(), {
      write(data) { sent.push(JSON.parse(data)); }, end() { closed = true; },
    });
    child.kill = signal => { assert.equal(signal, "SIGKILL"); kills++; };
    const push = text => child.stdout.emit("data", Buffer.from(text));
    queueMicrotask(() => {
      const start = setup(cwd);
      prepare?.(start);
      if (fault) child.stdin.emit("error", new Error(privateText));
      const data = Buffer.from(leading + start.map(line).join(""));
      push(data.slice(0, 19));
      push(data.slice(19));
      const input = sent.find(m => m.method === "turn/start")?.params.input;
      if (input) {
        mark = /[0-9a-f]{24}/u.exec(input[0].text)[0];
        const turn = { id: turnId, items: [], status: "inProgress", error: null };
        const call = toolRequest(mark);
        const item = { type: "dynamicToolCall", id: callId, tool: call.tool, arguments: call.arguments };
        const events = [reply(7, { turn }), packet("turn/started", { threadId, turn: { ...turn } }),
          event("item/completed", { item: { type: "userMessage", id: "u", content: input } }),
          event("item/started", { item: { ...item, status: "inProgress" } }),
          { id: 0, ...packet("item/tool/call", call) }];
        before?.(events);
        events.splice(1, 0, ...progress.map(status));
        push(events.map(line).join(""));
        const response = sent.find(m => m.id === 0)?.result;
        if (response) {
          const { contentItems } = response;
          receipt = contentItems[0].text;
          const file = path.join(cwd, "stamp");
          assert.equal(fs.readFileSync(file, "utf8"), mark + "\n" + receipt);
          if (tamper) fs.writeFileSync(file, "changed");
          const final = [event("item/completed", { item: { ...item, status: "completed", success: true, contentItems } }),
            event("item/completed", { item: { type: "agentMessage", id: "a", phase: "final_answer", text: receipt } }),
            event("thread/tokenUsage/updated", { tokenUsage: { total: { inputTokens: 55, outputTokens: 12, totalTokens: 67 } } }),
            packet("turn/completed", { threadId, turn: { ...turn, status: "completed" } })];
          after?.(final);
          final.splice(3, 0, ...resting.map(status));
          push(wire(final.map(line).join("")) + extra);
          if (tail) push(tail);
        }
      }
      stamped = fs.existsSync(path.join(cwd, "stamp"));
      child.stdout.emit("end");
      child.emit("close", code);
    });
    return child;
  }
  const report = await pilot({ launch, revision, client: "synthetic", temp: os.tmpdir() });
  assert.ok(!fs.existsSync(cwd) && kills <= 1);
  for (const secret of [privateText, threadId, turnId, callId, cwd, mark, receipt].filter(Boolean))
    assert.ok(!JSON.stringify(report).includes(secret));
  return { sent, report, args, envKeys, closed, mark, receipt, stamped };
}

// Older servers can ignore the request. Require acknowledgment in the thread/start result.
for (const value of [undefined, false, null, 1, "true", [true], {}]) {
  const refused = await simulate({ prepare: s => {
    s[3].result.isolatedDynamicTools = value;
    if (value === false) s[3].result.thread.isolatedDynamicTools = s[4].params.thread.isolatedDynamicTools = true;
  } });
  assert.equal(refused.report.submitted, false);
  assert.equal(refused.report.status, "unknown");
  assert.equal(refused.sent.at(-1).method, "thread/start");
  assert.equal(refused.stamped, false);
}

const ok = await simulate({ prepare: s => {
  s.push(packet("deprecationNotice", { summary: privateText, details: null }));
  s.push(packet("warning", { message: "Under-development features enabled: rollout_budget. Extra detail." }));
  s.splice(6, 0, status(idle));
} });
const candidates = windowsClients("C:\\Local", "x64");
assert.equal(candidates.length, 3);
assert.ok(candidates.every(f => f.endsWith("\\vendor\\x86_64-pc-windows-msvc\\bin\\codex.exe")));
assert.ok(windowsClients("C:\\Local", "arm64")[0].includes("aarch64-pc-windows-msvc"));
assert.deepEqual(windowsClients("relative", "x64"), []);
assert.deepEqual(windowsClients("C:\\Local", "ia32"), []);
assert.deepEqual(windowsClients("\\\\remote\\clients", "arm64"), []);
for (const [info, category] of [["unauthorized", "unauthorized"], [privateText, "unclassified"],
  [{ httpConnectionFailed: { httpStatusCode: 403 } }, "httpConnectionFailed HTTP 403"],
  [{ httpConnectionFailed: { httpStatusCode: 777 } }, "httpConnectionFailed"]]) {
  const denied = await simulate({ before: s => s.splice(3, 2, event("error", {
    error: { message: privateText, codexErrorInfo: info }, willRetry: false })) });
  assert.equal(denied.report.failure, category);
  assert.equal(denied.report.status, "unknown");
  assert.equal(denied.receipt, undefined);
}

assert.equal(ok.report.status, "observed");
assert.equal(ok.report.usage.totalTokens, 67);
assert.equal(ok.report.usageEvidence, undefined);
assert.equal(ok.report.effectiveModel, null);
assert.equal(ok.report.effectiveEffort, null);
assert.match(ok.report.scope, /No shell/u);
assert.ok(ok.closed);
assert.notEqual(ok.mark, (await simulate()).mark);
assert.notEqual(ok.receipt, ok.mark);
assert.deepEqual(ok.sent.map(m => m.method), ["initialize", "initialized", "account/read", "config/read", "thread/start",
  "mcpServerStatus/list", "hooks/list", "turn/start", undefined]);
assert.deepEqual(ok.sent[2].params, { refreshToken: false });
assert.deepEqual(ok.sent[4].params.environments, []);
assert.equal(ok.sent[4].params.approvalPolicy, "never");
assert.equal(ok.sent[4].params.sandbox, "read-only");
assert.deepEqual(ok.sent[4].params.dynamicTools.map(t => t.name), ["stamp"]);
const cwd = ok.sent[3].params.cwd;
assert.deepEqual(ok.sent[4].params, {
  cwd, ephemeral: true, runtimeWorkspaceRoots: [cwd], isolatedDynamicTools: true,
  baseInstructions: "This is a synthetic test.", developerInstructions: "Follow the user request within the supplied tools.",
  approvalPolicy: "never", sandbox: "read-only", modelProvider: "openai", environments: [],
  dynamicTools: [{ type: "function", name: "stamp", description: "Mark this synthetic fixture once and return its receipt.",
    inputSchema: { type: "object", properties: { mark: { type: "string" } }, required: ["mark"], additionalProperties: false } }],
});
assert.deepEqual(ok.sent[7].params.input, [{ type: "text", text:
  "Harmless synthetic test. Call stamp exactly once with mark " + ok.mark + ". Reply with only the receipt returned by stamp, verbatim. No other action." }]);
assert.deepEqual(ok.sent[7].params.environments, []);
assert.ok(!ok.envKeys.some(k => /KEY|TOKEN|AUTH/u.test(k)));
assert.ok(ok.args.includes("stdio://") && ok.args.includes("features.shell_tool=false"));
assert.ok(ok.args.includes('shell_environment_policy.inherit="none"') && ok.args.includes('web_search="disabled"'));
assert.ok(ok.args.some(a => a.includes("limit_tokens=20000") && a.includes("enforce_limit=true")));
for (const setting of ["agents.enabled", "features.view_image", "features.goals"]) {
  const [section, key] = setting.split(".");
  for (const value of [undefined, true, 0]) {
    const refused = await simulate({ prepare: s => { s[2].result.config[section][key] = value; } });
    assert.equal(refused.report.status, "unknown", setting);
    assert.equal(refused.report.submitted, false);
    assert.deepEqual(refused.sent.map(m => m.method), ["initialize", "initialized", "account/read", "config/read"]);
  }
  assert.deepEqual(ok.args.filter(arg => arg.startsWith(setting + "=")), [setting + "=false"]);
  assert.equal(ok.args[ok.args.indexOf(setting + "=false") - 1], "-c");
}

// One fresh thread. A repeated cumulative update, its last sample and its subtotals all overlap.
const basic = { inputTokens: 55, outputTokens: 12, totalTokens: 67 };
const details = { cachedInputTokens: 32, cacheWriteInputTokens: 23, reasoningOutputTokens: 12 };
const unknown = { cachedInputTokens: null, cacheWriteInputTokens: null, reasoningOutputTokens: null };
assert.deepEqual(ok.report.usage, { ...basic, ...unknown });
const first = { inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 10, reasoningOutputTokens: 8 };
async function snapshots(...totals) {
  const result = await simulate({ before: events => {
    for (const total of totals.slice(0, -1)) events.push(event("thread/tokenUsage/updated", { tokenUsage: { total } }));
  }, after: events => {
    events[2].params.tokenUsage = { total: totals.at(-1), last: first, modelContextWindow: 200000 };
  } });
  return result.report;
}
const measured = await snapshots(first, first, { ...basic, ...details, message: privateText, estimatedUsageCreditsMicros: 42 });
assert.deepEqual(measured.usage, { ...basic, ...details });
assert.equal(measured.configuredModel, "gpt-6.2-sol");
assert.equal(measured.effectiveModel, null);
assert.equal(measured.effectiveEffort, null);
assert.deepEqual((await snapshots(first, basic)).usage, { ...basic, ...unknown });
assert.deepEqual((await snapshots({ ...basic, cachedInputTokens: 0, reasoningOutputTokens: null })).usage,
  { ...basic, ...unknown, cachedInputTokens: 0 });
for (const bad of [{ cachedInputTokens: 56 }, { ...details, cacheWriteInputTokens: 24 }, { reasoningOutputTokens: 13 },
  { cachedInputTokens: privateText }, { reasoningOutputTokens: -1 }, { cacheWriteInputTokens: 1.5 }]) {
  const report = await snapshots(first, { ...basic, ...bad });
  assert.equal(report.status, "unknown");
  assert.equal(report.usage, undefined);
}

// #2921. Previously counted tokens cannot switch categories. Missing detail may arrive later.
const reason = (reasoningOutputTokens, more = 0) => ({ ...basic, outputTokens: 12 + more,
  totalTokens: 67 + more, reasoningOutputTokens });
const cache = (cachedInputTokens, cacheWriteInputTokens, more = 0) => ({ ...basic, inputTokens: 55 + more,
  totalTokens: 67 + more, cachedInputTokens, cacheWriteInputTokens });
for (const series of [
  [reason(1), basic, reason(7)], [reason(1), reason(null, 3), reason(7, 5)],
  [cache(1, null), basic, cache(7, null)], [cache(null, 1), basic, cache(null, 7)],
  [cache(1, 1), cache(3, 3, 3)], // each fits alone, together they cost four new tokens
  [cache(1, 1), cache(3, null, 3), cache(null, 3, 3)],
  [cache(1, 1), cache(null, 3, 3), cache(3, null, 3)],
  [cache(1, 1), cache(3, null, 3), cache(3, 4, 4)],
]) {
  const report = await snapshots(...series);
  assert.equal(report.status, "unknown");
  assert.equal(report.usage, undefined);
}
for (const series of [
  [basic, reason(7)], [reason(1), reason(null, 3), reason(7, 6)],
  [cache(1, null), cache(1, 54)], [cache(null, 1), cache(54, 1)],
  [cache(1, 1), cache(3, null, 3), cache(null, 3, 4)],
  [cache(1, 1), cache(null, 3, 3), cache(3, null, 4)],
  [cache(1, 1), cache(null, null, 3), cache(3, 3, 4)],
]) assert.deepEqual((await snapshots(...series)).usage, { ...unknown, ...series.at(-1) });

// Fail even if the client continues with valid messages in the same chunk or a later one.
const fault = { type: "systemError" };
for (const value of [fault, { type: "notLoaded" }, undefined, null, "idle", { type: "unknown" }, active]) {
  for (const prepare of [
    s => { s[3].result.thread.status = value; },
    s => { s[4].params.thread.status = value; },
    s => s.splice(6, 0, status(value), status(idle)),
  ]) {
    const result = await simulate({ prepare });
    assert.equal(result.report.status, "unknown");
    assert.equal(result.sent.some(m => m.method === "turn/start"), false);
    assert.equal(result.stamped, false);
  }
}
for (const options of [
  { before: s => { s[0].result.turn.error = { message: privateText }; } },
  { before: s => { s[1].params.turn.error = { message: privateText }; } },
  { before: s => s.splice(4, 0, status(fault), status(active)) },
  { progress: [] }, { progress: [], before: s => s.splice(4, 0, status(active)) },
  ...[idle, undefined, { type: "notLoaded" }, { type: "active" }, { type: "active", activeFlags: ["waitingOnApproval"] },
    { type: "active", activeFlags: ["waitingOnUserInput"] }].map(value => ({ progress: [value] })),
]) {
  const result = await simulate(options);
  assert.equal(result.report.status, "unknown");
  assert.equal(result.report.submitted, true);
  assert.equal(result.stamped, false);
  assert.equal(result.receipt, undefined);
}
for (const options of [{ after: s => s.splice(1, 0, status(fault)) }, { resting: [] },
  { resting: [fault, idle] }, { resting: [active] }, { tail: line(status(fault)) }, { tail: line(status(undefined)) }]) {
  const result = await simulate(options);
  assert.equal(result.stamped, true);
  assert.equal(result.report.status, "unknown");
}
assert.equal((await simulate({ tail: line(status(idle)), resting: [] })).report.status, "observed");

for (const prepare of [
  s => { s[1].result.account = null; }, s => { s[1].result.account.type = "apiKey"; },
  s => { s[1].result.requiresOpenaiAuth = false; }, s => { s[2].result.config.forced_login_method = "api"; },
  s => { s[2].result.config.features.shell_tool = true; }, s => { s[2].result.config.model_provider = "other"; },
  s => { s[2].result.config.features.rollout_budget.limit_tokens++; },
  s => { s[2].result.config.chatgpt_base_url = "https://other.invalid"; },
  s => { s[2].result.config.features.plugins = true; }, s => { s[2].result.config.features.js_repl = true; }, s => { s[2].result.config.notify = [privateText]; },
  s => { s[3].result.sandbox.networkAccess = true; }, s => { s[3].result.cwd = privateText; },
  s => { s[3].result.thread.environments = null; }, s => { s[3].result.thread.turns = [{}]; },
  s => {
    const { cwd } = s[3].result;
    s[3].result.thread.environments = s[4].params.thread.environments =
      [{ environmentId: "synthetic-other", cwd, runtimeWorkspaceRoots: [cwd] }];
  },
  s => { s[3].result.approvalPolicy = "on-request"; }, s => { s[3].result.modelProvider = "other"; },
  s => { s[3].result.runtimeWorkspaceRoots = [privateText]; }, s => { s[3].result.instructionSources = ["other"]; },
  ...[{ sessionId: "other" }, { parentThreadId: "other" }, { forkedFromId: "other" }, { attachedToThreadId: "other" },
    { model: "gpt-other" }, { reasoningEffort: "high" }].map(fields => s => {
    Object.assign(s[3].result.thread, fields);
    Object.assign(s[4].params.thread, fields);
  }),
  s => { s[4].params.thread.projectId = "other"; }, s => { s[4].params.thread.id = "other"; },
  s => { s[5].result.data = [{}]; },
  s => { s[5].result.nextCursor = "next"; }, s => { s[6].result.data[0].hooks.push({}); },
  s => { s[6].result.data[0].errors = [{}]; }, s => { s[6].result.data[0].warnings = [privateText]; },
  s => { s.unshift(packet("deprecationNotice", { summary: privateText, details: 1 })); },
  s => { s[0].jsonrpc = "3.0"; }, s => { s.length = 0; },
  ...[null, 5, "", "<tag>", privateText, "x".repeat(257)].map(value => s => { s[3].result.thread.id = value; }),
]) {
  const result = await simulate({ prepare });
  assert.equal(result.report.status, "unknown");
  assert.equal(result.sent.some(m => m.method === "turn/start"), false);
}
for (const before of [
  s => { s[2].params.item.content[0].text = "replay"; }, s => { s[1].params.threadId = "other"; },
  s => { s[4].params.turnId = "other"; }, s => { s[4].params.callId = "other"; },
  s => { s[4].params.arguments = { mark: privateText }; }, s => { s[4].params.arguments.extra = true; },
  s => { s[4].method = "item/permissions/requestApproval"; }, s => { s[4].params.tool = "other"; },
  s => { s[3].params.item.type = "commandExecution"; }, s => { s[1].method = "hook/started"; },
  s => { s.splice(2, 1); }, s => { s.splice(3, 1); },
]) {
  const result = await simulate({ before });
  assert.equal(result.report.status, "unknown");
  assert.equal(result.receipt, undefined);
}
for (const after of [
  s => { s[0].params.item.success = false; }, s => { s[1].params.item.text = "other"; },
  s => { s[1].params.item.phase = "commentary"; }, s => { s[2].params.tokenUsage.total.outputTokens = 0; },
  s => { s[2].params.tokenUsage.total = { inputTokens: 20000, outputTokens: 1, totalTokens: 20001 }; },
  s => { s[3].params.turn.status = "failed"; }, s => { s[3].params.turn.id = "other"; },
  s => { s[3].params.turn.error = {}; }, s => { s.splice(0, 1); }, s => { s.splice(1, 1); },
  s => { s.splice(2, 1); }, s => { s.pop(); }, s => { s.push(s[3]); },
]) assert.equal((await simulate({ after })).report.status, "unknown");
// 7 setup, 5 turn and call, 4 result and completion, 2 status messages.
const ambient = line(packet("remoteControl/status/changed", {}));
assert.equal((await simulate({ leading: ambient.repeat(512 - 18) })).report.status, "observed");
const utf = line({ padding: "      à", ...packet("remoteControl/status/changed", {}) });
assert.equal(Buffer.from(utf)[18], 0xc3);
assert.equal((await simulate({ leading: utf })).report.status, "observed");
for (const options of [{ leading: ambient.repeat(512 - 18 + 1) },
  { tail: Buffer.from(utf).fill(0xff, 18, 20) }, { tail: Buffer.of(0xc3) }, { tail: Buffer.of(0xff) }, { tail: ambient.trimEnd() },
  { tail: '{"method":"error","method":"remoteControl/status/changed","params":{}}\n' },
  { code: 1 }, { fault: true }, { tamper: true }, { extra: "x" },
  { leading: "x".repeat(MIB + 1) }, { leading: line(packet("remoteControl/status/changed", {})).repeat(513) },
  { leading: '{"id":1,"id":1}\n' }, { leading: "[".repeat(201) + "]".repeat(201) + "\n" },
  { extra: line({ id: 0, ...packet("item/tool/call", toolRequest("other")) }) }])
  assert.equal((await simulate(options)).report.status, "unknown");
console.log("ok   synthetic pilot protocol, fixed action, refusal, attribution and cleanup");

// #534. A failed attempt can still have attributable usage. Never promote it to success.
for (const options of [{ code: 1 }, { tamper: true }, { resting: [] },
  { after: s => { s[3].params.turn.status = "failed"; } },
  { after: s => s.splice(3, 0, event("error", { error: { message: privateText }, willRetry: true })) }]) {
  const { report } = await simulate(options);
  assert.equal(report.status, "unknown");
  assert.equal(report.usage, undefined);
  assert.deepEqual(report.usageEvidence, { state: "incomplete", latest: { ...basic, ...unknown } });
}
assert.deepEqual((await snapshots(first, { ...basic, totalTokens: 42 })).usageEvidence,
  { state: "invalid", latest: null });
assert.deepEqual((await simulate({ fault: true })).report.usageEvidence, { state: "out-of-scope", latest: null });
for (const before of [
  s => s.splice(2, 0, event("thread/tokenUsage/updated", { tokenUsage: { total: basic } })),
  s => s.push(event("thread/tokenUsage/updated", { turnId: "other", tokenUsage: { total: basic } })),
]) {
  const { report } = await simulate({ before });
  assert.equal(report.status, "unknown");
  assert.deepEqual(report.usageEvidence, { state: "unknown", latest: null });
}
console.log("ok   only assigned pilot counters on failure");

// JSON.parse can round fractions to whole tokens or underflow to zero.
for (const [key, raw] of Object.entries({
  inputTokens: "55.000000000000001", outputTokens: "12.0000000000000001", totalTokens: "67.000000000000001",
  cachedInputTokens: "-0", cacheWriteInputTokens: "1e-700", reasoningOutputTokens: "-1e-700",
})) {
  for (const code of [0, 1]) {
    const { report } = await simulate({
      code, before: s => s.push(event("thread/tokenUsage/updated", { tokenUsage: { total: basic } })),
      after: s => { s[2].params.tokenUsage.total[key] = "raw"; },
      wire: s => s.replace('"raw"', raw),
    });
    assert.equal(report.status, "unknown", key);
    assert.equal(report.usage, undefined);
    assert.deepEqual(report.usageEvidence, { state: "invalid", latest: null });
  }
}
const ignored = await simulate({ after: s => {
  s[2].params.tokenUsage = { total: { ...basic, netNewInputTokens: 1.5 }, last: { inputTokens: 1.5 } };
} });
assert.deepEqual(ignored.report.usage, { ...basic, ...unknown });
console.log("ok   only integer literals for reported thread totals");

// A turn can echo the assignment before or after the corresponding item events.
async function disputed(options) {
  const { report, stamped } = await simulate(options);
  if (options.before) assert.equal(stamped, false);
  assert.equal(report.status, "unknown");
  assert.equal(report.usage, undefined);
  assert.deepEqual(report.usageEvidence, { state: "unknown", latest: null });
}
const conflict = { type: "userMessage", id: "u", content: [{ type: "text", text: privateText }] };
for (const code of [0, 1]) {
  await disputed({ code, before: s => { s[0].result.turn = { ...s[0].result.turn, items: [conflict] }; } });
  await disputed({ code, before: s => { s[1].params.turn.items = [conflict]; } });
  await disputed({ code, after: s => { s[3].params.turn.items = [conflict]; } });
}
for (const status of ["failed", "interrupted"]) {
  await disputed({ after: s => { Object.assign(s[3].params.turn, { status, items: [conflict] }); } });
}
for (const before of [
  s => { s[0].result.turn.items = [{ ...s[2].params.item, id: "other" }]; },
  s => { s[1].params.turn.items = [s[2].params.item, s[2].params.item]; },
  s => s.splice(2, 0, event("item/started", { item: { ...s[2].params.item, id: "other" } })),
]) await disputed({ before });
for (const items of [undefined, null, {}, [null], [{ type: "reasoning", id: "u" }]])
  await disputed({ after: s => { s[3].params.turn.items = items; } });
await disputed({ after: s => s.splice(3, 0, event("item/completed", { item: conflict })) });
await disputed({ before: s => {
  s[1].params.turn.items = [s[2].params.item];
  s.splice(2, 1);
} });
let echo;
const consistent = await simulate({
  before(s) {
    echo = structuredClone(s[2].params.item);
    echo.content[0].text_elements = [];
    s[0].result.turn.items = [echo];
    s[1].params.turn.items = [echo];
    s.splice(2, 0, event("item/started", { item: echo }));
  },
  after(s) { s[3].params.turn.items = [echo, s[0].params.item, s[1].params.item]; },
});
assert.equal(consistent.report.status, "observed");
assert.deepEqual(consistent.report.usage, ok.report.usage);
console.log("ok   one assignment across pilot snapshots and item events, including interrupted turns");
