// #2541, #1968. Fixed offline peer for the simulated app-server v2 exchange.
// Last line: yes
// Done: Accept the controller's preflight and one assignment on stdin. For stamp,
// require a successful reply with the matching ID and 64 lowercase hex digits.
// Echo the receipt for the controller to verify. No fixture reads or tools.
import { randomUUID } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { URL } from "../scripts/staged/scratch.mjs";
import { started } from "../scripts/started.mjs";
import { WORKSPACE_MESSAGES, budget, off, preflight } from "./worker-client.mjs";
import { stampCall, turnRequest, workspaceParams } from "./worker-turn.mjs";

function check(condition) { if (!condition) throw new Error(); }

export const requested = Object.freeze({ model: "gpt-synthetic", effort: "high" });
export const requestFor = name => ({ ...requested, stamp: name === "relay" });

function syntheticEvents({ id: attempt, method, params: { threadId, input } }, stamp) {
  check(method === "turn/start");
  const [{ text }] = input;
  const turn = { id: randomUUID(), status: "inProgress", error: null, items: [] };
  const thread = (method, fields) => ({ method, params: { threadId, ...fields } });
  const event = (method, fields) => thread(method, { turnId: turn.id, ...fields });
  const messages = [
    { id: attempt, result: { turn } },
    thread("thread/status/changed", { status: { type: "active", activeFlags: [] } }),
    thread("turn/started", { turn: { ...turn } }),
    event("item/completed", { item: { type: "userMessage", id: "u", content: [{ type: "text", text }] } }),
  ];
  const tail = answer => [
    event("item/completed", { item: { type: "agentMessage", id: "a", phase: "final_answer", text: answer } }),
    event("thread/tokenUsage/updated", { tokenUsage: { total: { inputTokens: 55, outputTokens: 12, totalTokens: 67 } } }),
    thread("turn/completed", { turn: { ...turn, status: "completed" } }),
    thread("thread/status/changed", { status: { type: "idle" } }),
  ];
  if (!stamp) return { messages: messages.concat(tail("synthetic completion")) };
  const action = stampCall({ attempt, threadId, turnId: turn.id, brief: text });
  function resume(reply) {
    const { message, receipt } = action.finish(reply);
    return [message, ...tail(receipt)];
  }
  return { messages: messages.concat(action.events), resume };
}

export function standIn({ project: cwd, base, attempt }, requested) {
  const projectId = randomUUID(), threadId = randomUUID();
  const project = { id: projectId, roots: [{ path: cwd }], name: "fixture", metadata: {}, recencyAt: null, createdAt: 1, updatedAt: 1 };
  const model = { model: requested.model, reasoningEffort: requested.effort, modelProvider: "openai" };
  const thread = {
    id: threadId, sessionId: threadId, cwd, projectId, ...model, cliVersion: "0.0.0",
    gitInfo: { sha: base, branch: "main", originUrl: URL }, status: { type: "idle" }, turns: [],
    environments: workspaceParams(cwd, attempt).environments,
    ephemeral: true, historyMode: "legacy", canAcceptDirectInput: true, source: "appServer",
    path: null, originator: "fixture_qualification", threadSource: null, agentNickname: null, agentRole: null,
    forkedFromId: null, parentThreadId: null, attachedToThreadId: null, preview: "", createdAt: 1, updatedAt: 1,
  };
  const start = {
    thread, cwd, ...model, runtimeWorkspaceRoots: [cwd], instructionSources: [path.join(cwd, "AGENTS.md")],
    approvalPolicy: "never", approvalsReviewer: "user", activePermissionProfile: { id: ":workspace", extends: null },
    sandbox: { type: "workspaceWrite", writableRoots: [], networkAccess: false, excludeSlashTmp: true, excludeTmpdirEnvVar: true },
  };
  const features = Object.fromEntries(off.map(name => [name, false]));
  const windows = process.platform === "win32";
  const replies = {
    initialize: { platformOs: windows ? "windows" : "linux", platformFamily: windows ? "windows" : "unix",
      userAgent: "fixture_qualification/0.0.0", codexHome: path.join(cwd, ".synthetic") },
    "account/read": { account: { type: "chatgpt", email: null, planType: "unknown" }, requiresOpenaiAuth: true },
    "config/read": { origins: {}, config: { web_search: "disabled", features: { ...features, shell_tool: true, rollout_budget: budget } } },
    "project/create": { project }, "project/read": { project }, "thread/start": start,
    "mcpServerStatus/list": { data: [], nextCursor: null },
    "hooks/list": { data: [{ cwd, errors: [], warnings: [], hooks: [] }] },
    "environment/status": { status: "ready" },
  };
  return request => {
    const { id, method } = request;
    if (method === "turn/start") return syntheticEvents(request, requested.stamp);
    const result = replies[method];
    const messages = id === undefined ? [] : [{ id, result }];
    if (method === "project/create") messages.unshift({ method: "project/changed", emittedAtMs: 1000,
      params: { projectId, changeType: "created" } });
    if (method === "thread/start") messages.push({ method: "thread/started", emittedAtMs: 1000, params: { thread: result.thread } });
    return { messages };
  };
}

// Bootstrap only from the controller's private fork channel. Replay the same
// preflight to check the exact requests independently of OS write boundaries.
function serve({ project, base, workspace }) {
  const { attempt, requested } = workspace;
  const respond = standIn({ project, base, attempt }, requested);
  const requests = [];
  const setup = preflight(project, request => requests.push(request), {}, workspace);
  const send = message => process.stdout.write(JSON.stringify(message) + "\n");
  let ready, resume, done = false;

  function receive(request) {
    check(!done);
    if (!ready) {
      check(same(request, requests.shift()));
      for (const message of respond(request).messages) {
        ready = setup(message);
        if (ready) input.beginTurn(2);
        send(message);
      }
      return;
    }
    if (resume) {
      resume(request).forEach(send);
      done = true;
      return;
    }
    const brief = request.params.input[0].text;
    check(typeof brief === "string" && brief && same(request, turnRequest(attempt, ready.threadId, brief, project)));
    const turn = respond(request);
    resume = turn.resume;
    done = !resume;
    turn.messages.forEach(send);
  }

  const input = readAppServer(process.stdin, WORKSPACE_MESSAGES, receive, () => false, fail);
  process.stdin.on("end", () => {
    if (!done || !input.ended || !input.complete()) fail();
  });
}

function fail() { process.exit(1); }
if (started(import.meta.url)) {
  if (!process.send || process.argv.length !== 2) fail();
  process.stdin.on("error", fail);
  process.stdout.on("error", fail);
  process.once("message", data => {
    try {
      process.disconnect();
      serve(data);
    } catch { fail(); }
  });
}
