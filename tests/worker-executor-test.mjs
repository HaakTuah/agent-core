// #2541. Verify the executor binding, project and teardown.
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { isDeepStrictEqual as same } from "node:util";
import { URL } from "../scripts/staged/scratch.mjs";
import { codexTemplate } from "../scripts/codex-hook-observations.mjs";
import { scratchDir, removeScratch } from "../scripts/scratch-core.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { executorEvidence, executorProtocol, listenerReady, reviewedProject, sealedPair } from "./worker-executor.mjs";
import { requested, standIn } from "./worker-peer.mjs";
import { observeLauncher } from "./worker-scope.mjs";

{
  const root = scratchDir("kit-input-");
  try {
    const dir = path.join(root, ".codex"), hooks = path.join(dir, "hooks.json");
    fs.mkdirSync(dir);
    assert.throws(() => reviewedProject(root));
    fs.writeFileSync(hooks, codexTemplate + " ");
    assert.throws(() => reviewedProject(root));
    fs.writeFileSync(hooks, codexTemplate);
    reviewedProject(root);
    fs.writeFileSync(path.join(dir, "config.toml"), "");
    assert.throws(() => reviewedProject(root));
  } finally { removeScratch(root); }
}

const url = "ws://127.0.0.1:36741";
const line = Buffer.from(url + "\n");
for (const bytes of ["", "<tag>", "../private", "ws://127.0.0.1:0\n", "x".repeat(line.length + 1), url + "\n!"]) {
  const stdout = new EventEmitter();
  let failed = false;
  listenerReady(stdout, () => { failed = true; });
  stdout.emit("data", Buffer.from(bytes));
  if (!bytes) stdout.emit("end");
  assert.ok(failed);
}
{
  const stdout = new EventEmitter();
  const ready = listenerReady(stdout, () => { throw new Error(); });
  for (const byte of line) stdout.emit("data", Buffer.of(byte));
  await ready;
  assert.throws(() => stdout.emit("data", line));
}
console.log("ok   exact fragmented endpoint announcement");

const project = "/tmp/project", attempt = "test", environmentId = "synthetic-test";
const gitInfo = { sha: "b".repeat(40), branch: "main", originUrl: URL };
const respond = standIn({ project, attempt }, requested);
const read = { type: "readOnly", networkAccess: false };
const disabled = { method: "remoteControl/status/changed", params: {
  installationId: "fixture", serverName: "test", environmentId: null, status: "disabled",
} };
const warning = { method: "configWarning", params: {
  summary: "Codex could not find bubblewrap on PATH. Install bubblewrap with your OS package manager. "
    + "See the sandbox prerequisites: https://developers.openai.com/codex/concepts/sandboxing#prerequisites. "
    + "Codex will use the bundled bubblewrap in the meantime.",
  details: null,
} };
const kit = [];
for (const [event, groups] of Object.entries(JSON.parse(codexTemplate).hooks))
  for (const group of groups) for (const { command, timeout } of group.hooks)
    kit.push({ source: "project", sourcePath: project + "/.codex/hooks.json", displayOrder: kit.length,
      eventName: event[0].toLowerCase() + event.slice(1), matcher: group.matcher, command, timeoutSec: timeout,
      handlerType: "command", enabled: true, trustStatus: "untrusted", key: String(kit.length),
      currentHash: "a".repeat(64), isManaged: false });
const messages = [], requests = [];
let done;
const { args, begin } = executorProtocol(attempt, m => requests.push(m), r => { done = r; }, gitInfo);
const receive = begin();
for (const request of requests) {
  const { method, id } = request;
  const replies = respond(request).messages;
  switch (method) {
    case "initialize": replies[0].result = { platformOs: "linux", codexHome: "/fixturehome" }; break;
    case "environment/add": replies[0].result = {}; break;
    case "environment/info": replies[0].result = { cwd: "file:///tmp/project" }; break;
    case "config/read": {
      const { config } = replies[0].result;
      config.projects = { [project]: { trust_level: "trusted" } };
      config.features.shell_tool = false;
      config.shell_environment_policy = { inherit: "none" };
      break;
    }
    case "hooks/list": replies[0].result.data[0].hooks = kit; break;
    case "thread/start":
      Object.assign(replies[0].result, { approvalPolicy: "on-request", activePermissionProfile: null,
        sandbox: read, instructionSources: [project + "/AGENTS.md"] });
      Object.assign(replies[0].result.thread, { gitInfo: null, source: "vscode" });
      break;
  }
  for (const response of replies) {
    assert.ok(!done);
    if (!response.method) assert.equal(response.id, id);
    if (method === "environment/add") {
      receive(warning);
      receive(disabled);
    }
    messages.push(structuredClone(response));
    receive(response);
  }
}
const { authBearerToken: token, ...params } = requests[2].params;
assert.ok(/^[a-f0-9]{64}$/u.test(token));
assert.ok(same(args, ["exec-server", "--listen", url, "--ws-auth", "capability-token", "--ws-token-sha256", hash("sha256", token)]));
assert.equal(JSON.stringify([requests, done]).split(token).length, 2);
assert.deepEqual(done, { clientVersion: "0.0.0", threadSource: "vscode", threadGit: "unreported",
  sandboxWarning: "bubblewrap", projectConfig: "fixture path only", projectHooks: "five enabled untrusted" });
assert.deepEqual(requests.map(r => r.method), ["initialize", "initialized", "environment/add", "environment/info",
  "environment/status", "config/read", "project/create", "project/read", "thread/start", "hooks/list", "environment/status"]);
assert.deepEqual(params, { environmentId, execServerUrl: url, connectTimeoutMs: 2000 });
assert.deepEqual(requests[5].params, { includeLayers: false, cwd: project });
assert.deepEqual(requests[9].params, { threadId: messages[8].result.thread.id });
for (const i of [3, 4, 10]) assert.deepEqual(requests[i].params, { environmentId });
assert.deepEqual(requests[8].params, { projectId: messages[7].result.project.id, cwd: project,
  runtimeWorkspaceRoots: [project], environments: [{ environmentId, cwd: project, runtimeWorkspaceRoots: [project] }],
  ephemeral: true, historyMode: "legacy", sandbox: "read-only", approvalPolicy: "on-request" });
assert.throws(() => receive(messages.at(-1)));
assert.throws(begin);

function startReplay(finish, notice = disabled, send = () => {}, copy) {
  const pair = executorProtocol(attempt, send, finish, gitInfo, copy);
  assert.ok(!same(pair.args, args));
  const receiver = pair.begin();
  receiver(messages[0]);
  if (notice) receiver(notice);
  return receiver;
}

{
  let observed;
  const carried = startReplay(assert.fail, disabled, undefined, "lib/core/");
  messages.slice(1, 10).forEach(carried);
  assert.throws(() => carried(messages[10]));
  const quiet = startReplay(result => { observed = result; });
  messages.slice(1).forEach(quiet);
  assert.deepEqual(observed, { ...done, sandboxWarning: "unknown" });
  assert.throws(() => startReplay(assert.fail, warning)(warning));
  for (const summary of ["<tag>", "../private", "Hooks disabled for this project", "unknown",
    "Project configuration disabled because bubblewrap could not provide sandboxing.",
    warning.params.summary + " Project configuration disabled."])
    assert.throws(() => startReplay(assert.fail, { ...warning, params: { summary, details: null } }));
}

function reject(index, change) {
  let completed = false;
  const sent = [];
  const replay = startReplay(() => { completed = true; }, disabled, request => sent.push(request.method));
  messages.slice(1, index).forEach(replay);
  const input = change(structuredClone(messages[index]));
  assert.throws(() => replay(input));
  assert.ok(!completed);
  if (index === 1) assert.equal(sent.length, 3); // No retry.
  if (index === 4) assert.equal(sent.at(-1), "config/read");
  if (index === 10) assert.equal(sent.at(-1), "hooks/list");
}
for (const value of [undefined, null, 7, [], "<tag>", "../private", "x".repeat(MIB + 1)])
  reject(2, m => ({ ...m, result: { cwd: value } }));
for (const change of [{ cwd: "/else" }, { errors: [{}] }, { warnings: ["warning"] }, { extra: true }])
  reject(10, m => { Object.assign(m.result.data[0], change); return m; });
for (const hooks of [undefined, null, -1, [], [{}], "<tag>", "../private", "x".repeat(MIB + 1)])
  reject(10, m => { m.result.data[0].hooks = hooks; return m; });
for (const change of [{ enabled: false }, { trustStatus: "trusted" }, { command: "other" }])
  reject(10, m => { Object.assign(m.result.data[0].hooks[0], change); return m; });
reject(10, m => { m.result.data.push(m.result.data[0]); return m; });
for (const status of ["pending", "unknown", "disconnected", true, null])
  for (const index of [3, 11]) reject(index, m => ({ ...m, result: { status } }));
for (const index of [1, 2, 3, 4, 8, 10, 11]) {
  reject(index, m => ({ ...m, id: 0 }));
  reject(index, m => ({ ...m, error: {} }));
  reject(index, () => ({ id: 8, method: "item/tool/call", params: {} }));
}
for (const change of [
  c => { delete c.projects; }, c => { c.projects[project].trust_level = "untrusted"; },
  c => { c.projects.other = {}; }, c => { c.projects[project].extra = true; },
  c => { delete c.features.rollout_budget; }, c => { c.features.rollout_budget.limit_tokens = 20001; },
  c => { c.features.rollout_budget.enforce_limit = false; }, c => { c.features.shell_tool = true; },
  c => { c.features.plugins = true; }, c => { c.web_search = "live"; }, c => { c.hooks = { extra: [] }; },
  c => { c.shell_environment_policy.set = {}; }, c => { c.shell_environment_policy.unknown = null; },
  c => { c.shell_environment_policy.inherit = "all"; }, c => { delete c.shell_environment_policy; },
]) reject(4, m => { change(m.result.config); return m; });
for (const value of [null, [], "<tag>", "../private", -1, "x".repeat(MIB + 1)])
  reject(4, m => { m.result.config.features.rollout_budget = value; return m; });
reject(1, m => ({ ...m, result: { status: "ready" } }));
reject(11, m => ({ ...m, result: { status: "ready", error: "private" } }));
for (const change of [{ cwd: "/else" }, { instructionSources: ["override"] }, { approvalsReviewer: "auto_review" },
  { model: "other" }, { reasoningEffort: null },
  { sandbox: { ...read, networkAccess: true } }, { runtimeWorkspaceRoots: [] }])
  reject(8, m => ({ ...m, result: { ...m.result, ...change } }));
for (const activePermissionProfile of [{ id: ":workspace", extends: null }, { id: "custom" }, {}, "readOnly", false])
  reject(8, m => { m.result.activePermissionProfile = activePermissionProfile; return m; });
reject(8, m => { delete m.result.activePermissionProfile; return m; });
for (const field of ["model", "reasoningEffort"]) {
  reject(8, m => { delete m.result[field]; delete m.result.thread[field]; return m; });
  for (const value of ["", 7, false])
    reject(8, m => { m.result[field] = m.result.thread[field] = value; return m; });
}
reject(8, m => { m.result.model = m.result.thread.model = null; return m; });
for (const effort of [null, "future-effort"]) {
  const inputs = structuredClone(messages);
  inputs[8].result.reasoningEffort = inputs[8].result.thread.reasoningEffort = inputs[9].params.thread.reasoningEffort = effort;
  let result;
  inputs.slice(1).forEach(startReplay(value => { result = value; }));
  assert.deepEqual(result, { ...done, sandboxWarning: "unknown" });
}
for (const change of [{ projectId: "else" }, { cwd: "/else" }, { turns: [{}] }, { historyMode: "other" },
  { source: "<tag>" }, { cliVersion: "../private" }, { environments: [] }, { sessionId: "else" }])
  for (const index of [8, 9]) reject(index, m => {
    Object.assign((m.result ?? m.params).thread, change);
    return m;
  });
{
  const threadId = messages[8].result.thread.id;
  const budgetWarning = { method: "warning", params: { threadId, message: "Under-development features enabled: rollout_budget." } };
  const notice = summary => ({ method: "deprecationNotice", params: { summary, details: "fixture" } });
  const allowed = [notice("web_search_request"), notice("memory_tool"), budgetWarning];
  const inputs = structuredClone(messages);
  inputs[4].result.config.shell_environment_policy.set = null;
  let completed;
  const replay = startReplay(result => { completed = result; });
  inputs.slice(1, -1).forEach(replay);
  allowed.forEach(replay);
  replay(inputs.at(-1));
  assert.deepEqual(completed, { ...done, sandboxWarning: "unknown" });
  for (const extra of allowed) {
    const repeated = startReplay(assert.fail);
    messages.slice(1, -1).forEach(repeated);
    repeated(extra);
    assert.throws(() => repeated(extra));
    reject(8, () => extra);
  }
  for (const extra of [notice("other"), { ...notice("memory_tool"), id: 7 }, { ...budgetWarning, result: {} },
    { ...budgetWarning, params: { ...budgetWarning.params, threadId: "other" } },
    { ...budgetWarning, params: { threadId, message: "unexpected" } }]) reject(10, () => extra);
}
for (const change of [{ id: attempt, sessionId: attempt }, { id: environmentId, sessionId: environmentId },
  { path: "history" }, { originator: "other" }, { threadSource: "resume" }, { agentRole: "worker" },
  { agentNickname: "other" }, { parentThreadId: "other" }, { attachedToThreadId: "other" }, { forkedFromId: "other" },
  { gitInfo: undefined }, { gitInfo: { ...gitInfo, sha: "a".repeat(40) } }, { gitInfo: { ...gitInfo, branch: "else" } },
  { gitInfo: { ...gitInfo, originUrl: "/else" } }])
  reject(8, m => { Object.assign(m.result.thread, change); return m; });
reject(8, m => { m.result.instructionSources = []; return m; });
for (const status of ["connected", "connecting", "errored", undefined])
  assert.throws(() => startReplay(assert.fail, { ...disabled, params: { ...disabled.params, status } }));
for (const notice of [null, warning]) assert.throws(() => messages.slice(1, 8).forEach(startReplay(assert.fail, notice)));
for (const notice of [disabled, { ...warning, params: { ...warning.params, threadId: "other" } },
  { ...disabled, params: { ...disabled.params, environmentId } }])
  assert.throws(() => startReplay(assert.fail)(notice));
for (const conflict of [attempt, environmentId]) {
  const inputs = structuredClone(messages.slice(1, 8));
  inputs[4].params.projectId = inputs[5].result.project.id = inputs[6].result.project.id = conflict;
  const replay = startReplay(assert.fail);
  inputs.slice(0, -1).forEach(replay);
  assert.throws(() => replay(inputs.at(-1)));
}
for (const message of [warning, disabled, messages[9], { method: "turn/started", params: {} }])
  assert.throws(() => receive(message));
for (const message of [disabled, { ...warning, params: { ...warning.params, threadId: "else" } },
  { method: "thread/started", params: {} }, { id: 6, error: { code: -32600 } }]) reject(8, () => message);
{
  let result;
  const replay = startReplay(value => { result = value; });
  const inputs = structuredClone(messages);
  inputs[8].result.thread.gitInfo = inputs[9].params.thread.gitInfo = gitInfo;
  inputs.slice(1).forEach(replay);
  assert.deepEqual(result, { ...done, threadGit: "matched", sandboxWarning: "unknown" });
}
console.log("ok   fresh pair capability and strict preflight");

const controller = { before: "alone", beforeExit: "alone", afterExit: "empty" };
const evidence = { ...done, controller, launched: 2, worker: 3 };
assert.deepEqual(executorEvidence(evidence), { ...done, controller, executor: "namespace teardown" });
for (const value of [null, undefined, {}, [], "<tag>", "../private", "x".repeat(MIB + 1), { ...evidence, extra: 1 },
  { ...evidence, projectHooks: "active" }, { ...evidence, projectConfig: "trusted" }, { ...evidence, sandboxWarning: undefined },
  { ...evidence, clientVersion: "1" }, { ...evidence, threadSource: "other" }, { ...evidence, threadGit: "unknown" }])
  assert.throws(() => executorEvidence(value));
for (const worker of [null, true, -1, 1, 2, 4194305, "3", 3.1]) assert.throws(() => executorEvidence({ ...evidence, worker }));
for (const key of Object.keys(controller))
  assert.throws(() => executorEvidence({ ...evidence, controller: { ...controller, [key]: "unknown" } }));
console.log("ok   controller exit, private process IDs");

// Pin the two listener processes and PID 1 across teardown.
for (const [live, after] of [[["1", "2", "3"], []], [["1", "2", "3"], ["3"]],
  [["1", "2"], []], [["1", "2", "4"], []], [["1", "2", "3", "4"], []]]) {
  const pipe = new EventEmitter();
  const child = { pid: 100, stdio: { 3: pipe } };
  const source = "/tmp/sealed/case/project";
  const scope = observeLauncher(child, project, () => assert.fail(), "supervisor", source);
  const start = { "child-pid": 101, "net-namespace": 10, "mnt-namespace": 11, "pid-namespace": 12, "ipc-namespace": 13 };
  const root = "/proc/101/root", fd = 123;
  let members = ["1"], changed, writable, mounted = ["project", "origin.git"];
  const reads = {
    readFileSync: file => file === "/proc/101/status" ? "PPid:\t100\nNSpid:\t101\t1\nCapEff:\t0000000000000000" : "a\nb\nlo: 0",
    readlinkSync(file) {
      if (file === "/proc/101/cwd") return project;
      const ns = file.split("/").at(-1);
      return ns + ":[" + (file.startsWith("/proc/self/ns/") ? 0 : start[ns + "-namespace"]) + "]";
    },
    statSync(file) { return { dev: 1, ino: file === changed ? 10 : 9 }; },
    accessSync(file, mode) {
      assert.equal(mode, fs.constants.W_OK);
      if (file !== writable) throw Object.assign(new Error(), { code: "EROFS" });
    },
    openSync: file => { assert.equal(file, root + "/proc"); return fd; },
    statfsSync: () => ({ type: 0x9fa0 }), fstatSync: () => ({ dev: 2 }),
    readdirSync(file) {
      if (file === root + "/tmp") return mounted;
      if (file === root) return ["client", "dev", "fixturehome", "lib", "lib64", "node", "proc", "reader", "tmp", "usr"];
      assert.equal(file, "/proc/self/fd/" + fd);
      return members;
    },
    closeSync: file => assert.equal(file, fd),
  };
  try {
    for (const [method, read] of Object.entries(reads)) mock.method(fs, method, read);
    pipe.emit("data", Buffer.from(JSON.stringify(start) + "\n"));
    assert.throws(() => scope.verify("net:[10]"));
    mounted = ["project"];
    for (const file of ["", "/AGENTS.md", "/.git", "/.codex", "/.codex/hooks.json"]) {
      changed = source + file;
      assert.throws(() => scope.verify("net:[10]"));
    }
    changed = undefined;
    writable = "/proc/101/cwd";
    assert.throws(() => scope.verify("net:[10]"));
    writable = undefined;
    scope.verify("net:[10]");
    members = live;
    const verify = () => scope.verify("net:[10]", "beforeExit", [2, 3]);
    if (live.join() === "1,2,3") verify();
    else assert.throws(verify);
    members = after;
    pipe.emit("data", Buffer.from('{"exit-code":0}\n'));
    pipe.emit("end");
    assert.equal(scope.close(0, null), !after.length);
  } finally { mock.restoreAll(); }
}
console.log("ok   exact live members, empty after exit");

// No reader, verdict or brief can be carried through the sealed preflight.
for (const fault of ["before", "launch", "exit", "protocol", "after", "cleanup", "retained", null]) {
  const steps = [];
  function step(name) {
    steps.push(name);
    if (name === fault) throw new Error("private");
  }
  const fixture = { verify() { step(steps.length ? "after" : "before"); },
    async cleanup() { step("cleanup"); return fault !== "retained"; },
    brief: "private", revision: "core", commit: "copy", base: "checkout" };
  const result = await sealedPair(fixture, async (...args) => {
    assert.deepEqual(args, []);
    step("launch");
    return { drained: fault !== "exit", evidence: fault === "protocol" ? undefined : done };
  });
  assert.deepEqual(steps, fault === "before" ? ["before", "cleanup"] : ["launch", "exit"].includes(fault)
    ? ["before", "launch"] : ["before", "launch", ...fault === "protocol" ? [] : ["after"], "cleanup"]);
  assert.equal(result.status, fault ? "failed" : "passed");
  assert.equal(result.cleaned, !["launch", "exit", "cleanup", "retained"].includes(fault));
  assert.ok(!JSON.stringify(result).includes("private"));
  if (fault) assert.ok(!result.projectVerified && !result.clientVersion);
  else assert.deepEqual(result, { ...done, status: "passed", projectVerified: true, checkout: "sealed", cleaned: true, briefing: "withheld",
    revision: "core", commit: "copy", base: "checkout" });
}
console.log("ok   sealed preflight requires both snapshots, exit and cleanup");
