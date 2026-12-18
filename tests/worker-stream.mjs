// #2541, #1968. One in-memory app-server stream per attempt. No launcher or model.
// Last line: yes
// Done: Pause after bounded preflight and require a fresh budget on the same
// decoder for the assigned turn. Never accept a server-supplied stamp reply.
import { randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import { finished } from "node:stream/promises";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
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
  const messages = [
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
  return { messages, expected: action?.events[2] };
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
    return { messages };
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
      return reply;
    }
  }
  return { events, receive };
}

const encode = message => JSON.stringify(message) + "\n";
function write(pipe, bytes) {
  return new Promise((resolve, reject) => pipe.write(bytes, error => error ? reject(error) : resolve()));
}

// A single stdio pair for this attempt. Both peers consume bounded NDJSON.
// Test responders can delay or fragment output. A stalled responder cannot
// prevent cancellation or make a partial transcript look complete.
export function simulateClient(context, worker, requested, wire, signal) {
  const { attempt, project: cwd } = context;
  const projectId = randomUUID();
  const respond = standIn(context, projectId, requested);
  const stdin = new PassThrough(), stdout = new PassThrough();
  const stopped = Promise.withResolvers();
  let failed = false, ending = false, sending = false, answering = false;
  function close() {
    failed = true;
    stopped.resolve();
    stdin.destroy();
    stdout.destroy();
  }
  const lost = () => failed || (!ending && (stdin.destroyed || stdout.destroyed || stdin.writableEnded || stdout.writableEnded));
  for (const pipe of [stdin, stdout]) {
    pipe.on("error", close);
    pipe.on("close", () => { if (!ending) close(); });
  }
  // Even an unfinished byte during the qualification pause invalidates the stream.
  stdin.on("data", () => { if (!sending) close(); });
  stdout.on("data", () => { if (!answering) close(); });
  async function bounded(task) {
    const timer = setTimeout(close, 10000);
    signal?.addEventListener("abort", close, { once: true });
    try {
      signal?.throwIfAborted();
      await Promise.race([task(), stopped.promise]);
      check(!lost());
    } catch { close(); }
    finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", close);
    }
  }

  let command;
  const input = readAppServer(stdin, 9, message => {
    check(!command);
    command = message;
  }, lost, close);
  async function transmit(request) {
    check(!lost());
    sending = true;
    await write(stdin, encode(request));
    sending = false;
    check(!lost() && same(command, request));
    const received = command;
    command = undefined;
    return received;
  }

  const requests = [];
  const setup = preflight(cwd, message => requests.push(message), {}, {
    prefix: attempt + "-" + worker, projectId, requested,
  });
  let ready, trace, sent, reply;
  function receive(message, line) {
    if (trace) {
      check(!reply);
      reply = trace.receive(message, line);
      return;
    }
    check(!ready && (message.id === undefined || message.id === sent));
    const body = message.result ?? message.params;
    check(body.turn === undefined && body.turnId === undefined);
    ready = setup(message);
  }
  const output = readAppServer(stdout, 9, receive, lost, close);

  async function send(request) {
    const { messages, expected } = respond(await transmit(request));
    sent = request.id;
    const data = messages.map(encode).join("");
    const response = wire ? await wire(request, data, { stdin, stdout }) : data;
    const fragmented = typeof response?.[Symbol.asyncIterator] === "function";
    const parts = fragmented ? response : [response];
    for await (const part of parts) {
      check(!lost() && (typeof part === "string" || part instanceof Uint8Array));
      const bytes = Buffer.from(part);
      check(!fragmented || bytes.length);
      for (let i = 0; i < bytes.length;) {
        // Stop at each relay line until the peer has received the controller's
        // reply. The final answer cannot supply the receipt for its own call.
        let end = Math.min(i + 16384, bytes.length);
        if (expected) {
          const lf = bytes.subarray(i, end).indexOf(10);
          if (lf >= 0) end = i + lf + 1;
        }
        answering = true;
        await write(stdout, bytes.subarray(i, end));
        answering = false;
        check(!lost());
        i = end;
        if (reply) {
          const received = await transmit(reply);
          check(same(received, expected));
          trace.events.push(received);
          reply = undefined;
        }
      }
    }
  }

  async function inspect() {
    await bounded(async () => {
      for (const request of requests) await send(request);
      check(ready);
      input.beginTurn(2);
      output.beginTurn(TURN_MESSAGES);
    });
    return lost() ? null : ready.session;
  }

  async function turn(brief) {
    const { threadId } = ready;
    const request = turnRequest(attempt, threadId, brief);
    trace = turnTrace({ attempt, threadId, brief, stamp: requested.stamp });
    await bounded(async () => {
      await send(request);
      check(!lost());
      ending = true;
      await Promise.all([finished(stdin.end()), finished(stdout.end())]);
      check(input.ended && input.complete() && output.ended && output.complete());
    });
    const { events } = trace;
    return { request, events, wireComplete: !lost() && events.length > 0 };
  }
  return { inspect, turn, close, lost };
}
