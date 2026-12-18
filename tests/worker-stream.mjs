// #2541, #1968. One in-memory app-server stream per attempt. No launcher or model.
// Last line: yes
// Done: Pause after bounded preflight and require a fresh budget on the same
// decoder for the assigned turn. Never accept a server-supplied stamp reply.
import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { parseBounded } from "../scripts/guards.mjs";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { URL } from "../scripts/staged/scratch.mjs";
import { threadWireTotal } from "../scripts/usage.mjs";
import { budget, off, preflight } from "./worker-client.mjs";
import { TURN_MESSAGES, stampExchange, turnRequest } from "./worker-turn.mjs";

export const identityId = id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/u.test(id);
function check(condition) { if (!condition) throw new Error(); }

// This trace comes from the in-memory receiver. The Node child separately proves
// transport. Neither its digest nor any flag from the receiver can stand in for events.
function syntheticEvents({ id: attempt, method, params: { threadId, input } }, stamp) {
  check(method === "turn/start");
  const [{ text }] = input;
  const turn = { id: randomUUID(), status: "inProgress", error: null, items: [] };
  const action = stamp ? stampExchange({ attempt, threadId, turnId: turn.id, brief: text }) : null;
  const thread = (method, fields) => ({ method, params: { threadId, ...fields } });
  const event = (method, fields) => thread(method, { turnId: turn.id, ...fields });
  return [
    { id: attempt, result: { turn } },
    thread("thread/status/changed", { status: { type: "active", activeFlags: [] } }),
    thread("turn/started", { turn: { ...turn } }),
    event("item/completed", { item: { type: "userMessage", id: "u", content: [{ type: "text", text }] } }),
    ...(action?.events.filter(event => !event.result) ?? []),
    event("item/completed", { item: { type: "agentMessage", id: "a", phase: "final_answer",
      text: action?.receipt ?? "synthetic completion" } }),
    event("thread/tokenUsage/updated", { tokenUsage: { total: { inputTokens: 55, outputTokens: 12, totalTokens: 67 } } }),
    thread("turn/completed", { turn: { ...turn, status: "completed" } }),
    thread("thread/status/changed", { status: { type: "idle" } }),
  ];
}

function standIn({ project: cwd, base }, projectId, requested) {
  const threadId = randomUUID();
  const project = { id: projectId, roots: [{ path: cwd }], name: "fixture", metadata: {}, createdAt: 1, updatedAt: 1 };
  const model = { model: requested.model, reasoningEffort: requested.effort, modelProvider: "openai" };
  const thread = {
    id: threadId, sessionId: threadId, cwd, projectId, ...model, cliVersion: "0.0.0",
    gitInfo: { sha: base, branch: "main", originUrl: URL }, status: { type: "idle" }, turns: [], environments: [],
    ephemeral: true, historyMode: "legacy", canAcceptDirectInput: true, source: "appServer",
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
    "project/read": { project }, "thread/start": start, "thread/read": { thread },
    "mcpServerStatus/list": { data: [], nextCursor: null },
    "hooks/list": { data: [{ cwd, errors: [], warnings: [], hooks: [] }] },
  };
  return request => {
    const { id, method } = request;
    if (method === "turn/start") return syntheticEvents(request, requested.stamp);
    const result = replies[method];
    const messages = id === undefined ? [] : [{ id, result }];
    if (method === "thread/start") messages.push({ method: "thread/started", emittedAtMs: 1000, params: { thread: result.thread } });
    return messages;
  };
}

// readTurn counts the controller's one reply too. A fully read but oversized
// trace is distinct from an unread server tail that could hide identities.
function turnTrace(assignment) {
  const { threadId, stamp } = assignment;
  const events = [];
  let turnId, replied = false;
  function receive(message, line) {
    if (!events.length) {
      // A mixed reply and notification can hide a second identity from the trace.
      check(message.method === undefined && message.params === undefined
        && same(message.result, { turn: message.result?.turn }));
      turnId = message.result?.turn?.id;
      check(identityId(turnId));
    } else {
      const { params } = message;
      check(params.threadId === threadId && message.result === undefined);
      if (params.turn !== undefined) check(params.turn.id === turnId);
      if (params.turnId !== undefined || (params.turn === undefined && message.method !== "thread/status/changed"))
        check(params.turnId === turnId);
    }
    if (message.method === "thread/tokenUsage/updated" && message.params?.tokenUsage?.total)
      message.params.tokenUsage.total = threadWireTotal(line);
    events.push(message);
    if (stamp && message.method === "item/tool/call") {
      const [, call, reply] = stampExchange({ ...assignment, turnId }).events;
      check(!replied && same(message, call));
      replied = true;
      events.push(reply);
    }
  }
  return { events, receive };
}

export function simulateClient(context, worker, requested, wire) {
  const { attempt, project: cwd } = context;
  const projectId = randomUUID();
  const respond = standIn(context, projectId, requested);
  const stdout = new EventEmitter();
  const requests = [];
  const setup = preflight(cwd, message => requests.push(message), {}, {
    prefix: attempt + "-" + worker, projectId, requested,
  });
  let failed = false, ready, trace, sent;
  function receive(message, line) {
    if (trace) return trace.receive(message, line);
    check(!ready && (message.id === undefined || message.id === sent));
    const body = message.result ?? message.params;
    check(body.turn === undefined && body.turnId === undefined);
    ready = setup(message);
  }
  const output = readAppServer(stdout, 9, receive, () => failed, () => { failed = true; });
  function send(request) {
    sent = request.id;
    const messages = respond(parseBounded(JSON.stringify(request)));
    const data = messages.map(m => JSON.stringify(m) + "\n").join("");
    const bytes = Buffer.from(wire ? wire(request, data) : data);
    const chunk = 16 * 1024;
    for (let i = 0; !failed && i < bytes.length; i += chunk)
      stdout.emit("data", bytes.subarray(i, i + chunk));
  }
  function close() {
    if (!output.ended) stdout.emit("end");
  }

  // Drain every byte before exposing the setup to independent qualification.
  // Neither an empty queue nor a successful hooks/list alone is a boundary.
  try {
    for (const request of requests) {
      if (failed) break;
      send(request);
    }
    check(ready);
    output.beginTurn(TURN_MESSAGES);
  } catch { failed = true; }

  function turn(brief) {
    check(!failed && !trace && !output.ended);
    const { threadId } = ready;
    const request = turnRequest(attempt, threadId, brief);
    trace = turnTrace({ attempt, threadId, brief, stamp: requested.stamp });
    try { send(request); } catch { failed = true; }
    close();
    const { events } = trace;
    return { request, events, wireComplete: !failed && output.complete() && events.length > 0 };
  }
  return { session: failed ? null : ready.session, turn, close };
}
