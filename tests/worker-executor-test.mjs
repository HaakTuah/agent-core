// #2541. A local registration alone cannot establish the executor's project or termination.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { mock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { executorEvidence, executorProtocol, listenerReady } from "./worker-executor.mjs";
import { requested, standIn } from "./worker-peer.mjs";
import { observeLauncher } from "./worker-scope.mjs";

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
console.log("ok   exact private endpoint announcement, including fragmented input");

const project = "/tmp/project", attempt = "test", environmentId = "synthetic-test";
const respond = standIn({ project, attempt }, requested);
const read = { type: "readOnly", networkAccess: false };
const disabled = { method: "remoteControl/status/changed", params: {
  installationId: "fixture", serverName: "test", environmentId: null, status: "disabled",
} };
const warning = { method: "configWarning", params: { summary: "Fixture notice", details: null } };
const messages = [];
const requests = [];
let done;
const receive = executorProtocol(attempt, message => requests.push(message), observed => { done = observed; });
for (const request of requests) {
  const { method, id } = request;
  const replies = respond(request).messages;
  switch (method) {
    case "initialize": replies[0].result = { platformOs: "linux", codexHome: "/fixturehome" }; break;
    case "environment/add": replies[0].result = {}; break;
    case "environment/info": replies[0].result = { cwd: "file:///tmp/project" }; break;
    case "config/read": {
      const { config } = replies[0].result;
      config.features.shell_tool = false;
      config.shell_environment_policy = { inherit: "none" };
      break;
    }
    case "thread/start":
      Object.assign(replies[0].result, { approvalPolicy: "on-request", activePermissionProfile: null,
        sandbox: read, instructionSources: [project + "/AGENTS.md"] });
      Object.assign(replies[0].result.thread, { gitInfo: null, source: "vscode", path: null,
        originator: "fixture_qualification", agentRole: null, agentNickname: null, threadSource: null });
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
assert.deepEqual(done, { clientVersion: "0.0.0", threadSource: "vscode", threadGit: "unreported" });
assert.deepEqual(requests.map(r => r.method), ["initialize", "initialized", "environment/add", "environment/info",
  "environment/status", "config/read", "project/create", "project/read", "thread/start", "environment/status"]);
assert.deepEqual(requests[2].params, { environmentId, execServerUrl: url, connectTimeoutMs: 2000 });
assert.deepEqual(requests[5].params, { includeLayers: false, cwd: project });
for (const i of [3, 4, 9]) assert.deepEqual(requests[i].params, { environmentId });
assert.deepEqual(requests[8].params, { projectId: messages[7].result.project.id, cwd: project,
  runtimeWorkspaceRoots: [project], environments: [{ environmentId, cwd: project, runtimeWorkspaceRoots: [project] }],
  ephemeral: true, historyMode: "legacy", sandbox: "read-only", approvalPolicy: "on-request" });
assert.throws(() => receive(messages.at(-1)));

function startReplay(finish, notice = disabled, send = () => {}) {
  const receiver = executorProtocol(attempt, send, finish);
  receiver(messages[0]);
  if (notice) receiver(notice);
  return receiver;
}

function reject(index, change) {
  let completed = false;
  const sent = [];
  const replay = startReplay(() => { completed = true; }, disabled, request => sent.push(request.method));
  messages.slice(1, index).forEach(replay);
  const input = change(structuredClone(messages[index]));
  assert.throws(() => replay(input));
  assert.ok(!completed);
  if (index === 4) assert.equal(sent.at(-1), "config/read");
}
for (const value of [undefined, null, 7, [], "<tag>", "../private", "x".repeat(MIB + 1)])
  reject(2, m => ({ ...m, result: { cwd: value } }));
for (const status of ["pending", "unknown", "disconnected", true, null])
  for (const index of [3, 10]) reject(index, m => ({ ...m, result: { status } }));
for (const index of [1, 2, 3, 4, 8, 10]) {
  reject(index, m => ({ ...m, id: 0 }));
  reject(index, m => ({ ...m, error: {} }));
  reject(index, () => ({ id: 8, method: "item/tool/call", params: {} }));
}
for (const change of [
  c => { delete c.features.rollout_budget; }, c => { c.features.rollout_budget.limit_tokens = 20001; },
  c => { c.features.rollout_budget.enforce_limit = false; }, c => { c.features.shell_tool = true; },
  c => { c.features.plugins = true; }, c => { c.web_search = "live"; }, c => { c.hooks = { extra: [] }; },
  c => { c.shell_environment_policy.set = {}; }, c => { c.shell_environment_policy.unknown = null; },
  c => { c.shell_environment_policy.inherit = "all"; }, c => { delete c.shell_environment_policy; },
]) reject(4, m => { change(m.result.config); return m; });
for (const value of [null, [], "<tag>", "../private", -1, "x".repeat(MIB + 1)])
  reject(4, m => { m.result.config.features.rollout_budget = value; return m; });
reject(1, m => ({ ...m, result: { status: "ready" } }));
reject(10, m => ({ ...m, result: { status: "ready", error: "private" } }));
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
  assert.deepEqual(result, done);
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
  assert.deepEqual(completed, done);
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
const gitInfo = { sha: "463323ddc995b527d6d1a5bdadf28979dc927f10", branch: "main", originUrl: "file:///tmp/origin.git" };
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
  assert.deepEqual(result, { ...done, threadGit: "matched" });
}
console.log("ok   no assignment, mismatched selection, status, project, thread or unrequested action");

const controller = { before: "alone", beforeExit: "alone", afterExit: "empty" };
const evidence = { ...done, controller, launched: 2, worker: 3 };
assert.deepEqual(executorEvidence(evidence), { ...done, controller, executor: "namespace teardown" });
for (const value of [null, undefined, {}, [], "<tag>", "../private", "x".repeat(MIB + 1), { ...evidence, extra: 1 },
  { ...evidence, clientVersion: "1" }, { ...evidence, threadSource: "other" }, { ...evidence, threadGit: "unknown" }])
  assert.throws(() => executorEvidence(value));
for (const worker of [null, true, -1, 1, 2, 4194305, "3", 3.1]) assert.throws(() => executorEvidence({ ...evidence, worker }));
for (const key of Object.keys(controller))
  assert.throws(() => executorEvidence({ ...evidence, controller: { ...controller, [key]: "unknown" } }));
console.log("ok   complete controller exit, distinct valid live members and no process IDs in public evidence");

// The listener is still running at the last sample. Only its two known
// members may accompany PID 1. Pin that private tree across teardown.
for (const [live, after] of [[["1", "2", "3"], []], [["1", "2", "3"], ["3"]],
  [["1", "2"], []], [["1", "2", "4"], []], [["1", "2", "3", "4"], []]]) {
  const pipe = new EventEmitter();
  const child = { pid: 100, stdio: { 3: pipe } };
  const scope = observeLauncher(child, project, () => assert.fail(), "supervisor");
  const start = { "child-pid": 101, "net-namespace": 10, "mnt-namespace": 11, "pid-namespace": 12, "ipc-namespace": 13 };
  const root = "/proc/101/root", fd = 123;
  let members = ["1"];
  const reads = {
    readFileSync: file => file === "/proc/101/status" ? "PPid:\t100\nNSpid:\t101\t1\nCapEff:\t0000000000000000" : "a\nb\nlo: 0",
    readlinkSync(file) {
      if (file === "/proc/101/cwd") return project;
      const ns = file.split("/").at(-1);
      return ns + ":[" + (file.startsWith("/proc/self/ns/") ? 0 : start[ns + "-namespace"]) + "]";
    },
    statSync: () => ({ dev: 1, ino: 9 }),
    openSync: file => { assert.equal(file, root + "/proc"); return fd; },
    statfsSync: () => ({ type: 0x9fa0 }), fstatSync: () => ({ dev: 2 }),
    readdirSync(file) {
      if (file === root) return ["client", "dev", "fixturehome", "lib", "lib64", "node", "proc", "reader", "tmp", "usr"];
      assert.equal(file, "/proc/self/fd/" + fd);
      return members;
    },
    closeSync: file => assert.equal(file, fd),
  };
  try {
    for (const [method, read] of Object.entries(reads)) mock.method(fs, method, read);
    pipe.emit("data", Buffer.from(JSON.stringify(start) + "\n"));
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
console.log("ok   exact live members before namespace teardown and empty pinned scope after exit");
