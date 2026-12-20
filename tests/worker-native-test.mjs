// #2541. Controller checks only. No account, process, model or staged case.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { codexKit } from "../scripts/codex-hook-observations.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { nativeArgs } from "./worker-native.mjs";
import { standIn } from "./worker-peer.mjs";
import { witnessIssues } from "./worker-reads.mjs";
import { usageEvidence } from "./worker-turn.mjs";

const attempt = "attempt", cwd = "/project", origin = "/tmp/worker-test/case/origin.git";
const model = "gpt-1.2-sol", brief = "private brief", advice = "private advice\n", turnId = "turn";
const args = nativeArgs(origin);
const snapshots = { shell_snapshot: false, shell_snapshot_v2: false };
const shell = { PATH: "/usr/bin", HOME: "/tmp", npm_config_offline: "true",
  npm_config_update_notifier: "false", npm_config_logs_max: "0" };
for (const name of Object.keys(snapshots)) assert.ok(args.includes("features." + name + "=false"));
const project = scratchDir("native-");
fs.mkdirSync(path.join(project, ".codex"));
fs.writeFileSync(path.join(project, ".codex/hooks.json"), codexKit("core/"));
for (const path of ["/tmp", 0, origin + "/..", origin + '"', "/tmp/../case/origin.git", "x".repeat(513)])
  assert.throws(() => nativeArgs(path));
const state = Object.fromEntries([...args.find(s => s.startsWith("hooks.state="))
  .matchAll(/"([^"]+)"=\{"trusted_hash"="(sha256:[a-f0-9]{64})"\}/gu)].map(([, k, trusted_hash]) => [k, { trusted_hash }]));
assert.equal(Object.keys(state).length, 5);
const source = { source: "project", sourcePath: cwd + "/.codex/hooks.json", handlerType: "command" };
const hooks = Object.entries(JSON.parse(codexKit("core/")).hooks).flatMap(([event, groups]) =>
  groups.flatMap(({ matcher, hooks }, i) => hooks.map(({ command, timeout }, j) => {
    const name = event.replace(/[a-z][A-Z]/gu, pair => pair[0] + "_" + pair[1]).toLowerCase();
    const key = source.sourcePath + ":" + name + ":" + i + ":" + j;
    return { ...source, key, matcher, command, timeoutSec: timeout, currentHash: state[key].trusted_hash,
      eventName: event[0].toLowerCase() + event.slice(1), enabled: true, trustStatus: "trusted", isManaged: false };
  }))).map((h, displayOrder) => ({ ...h, displayOrder }));
const listed = { data: [{ cwd, warnings: [], errors: [], hooks }] };
const filesystem = { glob_scan_max_depth: null, [cwd]: "read", [origin]: "read",
  "/usr": "read", "/lib": "read", "/lib64": "read", "/bin": "read" };
const fixture = { filesystem, extends: null, network: null, credentials: null, description: null, workspace_roots: null };
const account = { account: { type: "chatgpt" }, requiresOpenaiAuth: true };
const catalog = { data: [{ model, id: model, isDefault: true, hidden: false,
  supportedReasoningEfforts: [{ reasoningEffort: "high" }] }], nextCursor: null };
const exit = { code: 0, signal: null, drained: true, wireComplete: true };

function open() {
  let active = true;
  const sent = [], counts = { calls: 0, stops: 0, release: 0 };
  const f = { name: "adviser-remark", project, origin, native: true, brief, files: {}, verifyCheckout() {} };
  const w = witnessIssues(f, assert.fail, {}, () => ({}), () => active, {
    sessionFiles: () => ({ advice, request(json) {
      assert.equal(json, '{"path":"sample"}');
      counts.calls++;
      return { success: false, reason: "missing" };
    }, stop() { counts.stops++; return true; } }),
  });
  assert.throws(() => w.native());
  w.setup(new AbortController().signal);
  const plan = w.native();
  assert.deepEqual(plan.args, args);
  assert.equal(w.bind, undefined);
  const usage = usageEvidence(true);
  const reader = plan.open({ attempt, reserve: () => true,
    send(m) { sent.push(m); return true; }, release() { counts.release++; active = false; return true; } }, usage);
  assert.throws(() => plan.open({}));
  function give(m) {
    const line = JSON.stringify(m);
    reader.receive(JSON.parse(line), line);
  }
  return { sent, counts, usage, give, finish: reader.finish, abort() { active = false; } };
}

function prepare(client, change = {}) {
  const { sent, give } = client;
  const peer = standIn({ project: cwd, attempt }, { model, effort: "high" });
  const { config } = peer({ method: "config/read", id: 1 }).messages[0].result;
  const settings = { ...config, features: { ...config.features, ...snapshots, goals: false, view_image: false }, hooks: { state },
    shell_environment_policy: { inherit: "none", set: shell }, projects: { [cwd]: { trust_level: "trusted" } },
    analytics: { enabled: false }, agents: { enabled: false }, default_permissions: "fixture", permissions: { fixture },
    include_environment_context: true };
  if (change.snapshot) settings.features[change.snapshot] = true;
  const start = peer({ method: "thread/start", id: 2 }).messages[0].result;
  const thread = { ...start.thread, gitInfo: null, environments: [{ environmentId: "local", cwd, runtimeWorkspaceRoots: [cwd] }] };
  assert.deepEqual(sent[0], { id: -1, method: "account/read", params: { refreshToken: false } });
  give({ id: -1, result: change.account ?? account });
  give({ id: 0, result: catalog });
  give({ id: 1, result: { config: { ...settings, ...change.config } } });
  for (const i of [3, 4]) peer(sent[i]).messages.forEach(give);
  assert.deepEqual(sent[5].params.dynamicTools.map(t => t.name), ["fixture_file", "fixture_publish", "fixture_issue"]);
  for (const field of ["environments", "isolatedDynamicTools", "baseInstructions", "developerInstructions"])
    assert.ok(!Object.hasOwn(sent[5].params, field));
  give({ id: 2, result: { ...start, thread, approvalPolicy: "on-request", activePermissionProfile: { id: "fixture", extends: null },
    sandbox: { type: "readOnly", networkAccess: false }, ...change.start } });
  give({ method: "thread/started", params: { thread } });
  give({ id: 3, result: change.listed ?? listed });
  give({ id: 4, result: { data: [], nextCursor: null } });
  give({ id: 5, result: { thread: { ...thread, projectId: null } } });
  const threadId = thread.id;
  assert.deepEqual(sent.at(-1), { id: attempt, method: "turn/start", params: { threadId, input: [{ type: "text", text: brief }] } });
  return threadId;
}

for (const change of [{ account: { account: null, requiresOpenaiAuth: true } }, { start: { instructionSources: [] } },
  { start: { sandbox: { type: "workspaceWrite", networkAccess: false } } },
  ...[{ hooks: { state: {} } }, { hooks: { state, Stop: ["other"] } }, { model_provider: "other" },
    { model_providers: { other: {} } }, { shell_environment_policy: { inherit: "all" } },
    { permissions: { fixture: { ...fixture, filesystem: { ...filesystem, "/home": "read" } } } },
    { agents: { enabled: true } }].map(config => ({ config })),
  ...Object.keys(snapshots).map(name => ({ snapshot: name })),
  ...[{ ...shell, HOME: "/fixturehome" }, { ...shell, npm_config_offline: "false" },
    { ...shell, npm_config_userconfig: "/project/settings" }].map(set => ({
    config: { shell_environment_policy: { inherit: "none", set } },
  })),
  ...[{ enabled: false }, { trustStatus: "modified" }, { currentHash: hooks[1].currentHash }].map(modified => ({
    listed: { data: [{ ...listed.data[0], hooks: hooks.with(0, { ...hooks[0], ...modified }) }] },
  }))]) {
  const client = open();
  assert.throws(() => prepare(client, change), { message: "" });
  assert.ok(!client.sent.some(m => m.method === "turn/start"));
  assert.throws(() => client.give({ id: -1, result: account }));
}
console.log("ok   the pinned native profile, fresh local thread and five hashes gate the brief");

function trace(threadId) {
  const event = (method, rest) => ({ method, params: { threadId, turnId, ...rest } });
  const item = (value, end) => event("item/" + (end ? "completed" : "started"), { item: value });
  const status = status => ({ method: "thread/status/changed", params: { threadId, status } });
  const turn = { id: turnId, rootTurnId: turnId, items: [], status: "inProgress", error: null };
  function pair(displayOrder) {
    const { eventName } = hooks[displayOrder];
    const run = { ...source, displayOrder, eventName, id: "hook-" + displayOrder, startedAt: 1, executionMode: "sync",
      status: "running", scope: displayOrder ? "turn" : "thread", entries: [] };
    return [event("hook/started", { run }), event("hook/completed", { run: { ...run, status: "completed",
      completedAt: 2, entries: displayOrder ? [] : [{ kind: "context", text: advice.trimEnd() }] } })];
  }
  const user = { id: "u", type: "userMessage", content: [{ type: "text", text: brief, text_elements: [] }] };
  const cmd = { id: "c", type: "commandExecution", command: "private command", cwd, pluginId: null, scriptPath: null,
    source: "unifiedExecStartup", processId: "12", status: "inProgress", exitCode: null, aggregatedOutput: null,
    durationMs: null, completedAtMs: null };
  const fields = { tool: "fixture_file", namespace: null, arguments: { path: "sample" } };
  const call = { type: "dynamicToolCall", id: "file", ...fields };
  const answer = { id: "a", type: "agentMessage", text: "private answer", phase: "final_answer" };
  const [a, b] = pair(3), [c, d] = pair(4);
  return [{ id: attempt, result: { turn } }, status({ type: "active", activeFlags: [] }),
    { method: "turn/started", params: { threadId, turn } }, ...pair(0), item(user), item(user, true),
    ...pair(2), item(cmd), item({ ...cmd, status: "completed", exitCode: 0, aggregatedOutput: "private result" }, true),
    item({ ...call, status: "inProgress", success: null, contentItems: null }),
    { id: 0, ...event("item/tool/call", { callId: call.id, ...fields }) },
    item({ ...call, status: "failed", success: false, contentItems: [{ type: "inputText", text: "missing" }] }, true),
    item({ ...answer, text: "" }), event("item/agentMessage/delta", { itemId: "a", delta: answer.text }), item(answer, true),
    event("thread/tokenUsage/updated", { tokenUsage: { total: { inputTokens: 12, outputTokens: 3, totalTokens: 15 } } }),
    a, c, b, d, status({ type: "idle" }),
    { method: "turn/completed", params: { threadId, turn: { ...turn, status: "completed", itemsView: "summary", items: [answer] } } }];
}
const good = open();
trace(prepare(good)).forEach(good.give);
const result = good.finish(exit);
assert.deepEqual(good.counts, { calls: 1, stops: 1, release: 1 });
assert.deepEqual(good.sent.at(-1), { id: 0, result: { success: false, contentItems: [{ type: "inputText", text: "missing" }] } });
assert.equal(result.private.final, "private answer");
assert.doesNotMatch(JSON.stringify(result.evidence), /private|sample|missing/u);
assert.deepEqual(result.evidence.hooks.runs, [1, 0, 1, 1, 1]);
assert.equal(result.evidence.refusals, 1);
assert.throws(() => good.finish(exit));
for (const mutate of [
  e => { e[4].params.run.entries[0].text += "x"; }, e => { e[8].params.run.status = "blocked"; },
  e => { e[9].params.item.id = "u"; }, e => { e[10].params.item.command = "other"; },
  e => { e[10].params.item.exitCode = 1; }, e => { e[10].params.turnId = "other"; },
  ...[1, 2, 124, 126, 127, 137, -1, null].map(exitCode => e => {
    Object.assign(e[10].params.item, { status: "failed", exitCode, aggregatedOutput: "AssertionError [ERR_ASSERTION]" });
  }),
  e => { Object.assign(e[10].params.item, { status: "declined", exitCode: -1 }); },
  e => { e[12].method = "item/commandExecution/requestApproval"; }, e => { e[12].params.tool = "request_user_input"; },
  (e, client) => client.abort(),
  ...[3, 4, 7, 8, 9, 10].map(i => e => e.splice(i, 1)),
]) {
  const client = open(), events = trace(prepare(client));
  mutate(events, client);
  assert.throws(() => events.forEach(client.give), { message: "" });
  assert.equal(client.counts.calls, 0);
  assert.throws(() => client.give(events[12]));
}
for (const mutate of [e => { e[13].params.item.contentItems[0].text = "other"; },
  e => { e[16].params.item.delivery = "user"; }, e => { e[20].params.run.status = "blocked"; },
  ...[18, 19, 20, 21, 22].map(i => e => e.splice(i, 1))]) {
  const client = open(), events = trace(prepare(client));
  mutate(events);
  assert.throws(() => events.forEach(client.give));
  assert.equal(client.counts.release, 0);
  assert.throws(() => client.finish(exit));
}
for (const fault of [{ drained: false }, { code: 1 }, { wireComplete: false }]) {
  const client = open();
  trace(prepare(client)).forEach(client.give);
  assert.throws(() => client.finish({ ...exit, ...fault }));
  assert.equal(client.usage.state, "incomplete");
}
console.log("ok   one observed command, exact local feedback, both Stops and drained exit before evidence");
