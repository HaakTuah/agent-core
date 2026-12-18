// #2541, #1968. One simulated app-server stream per attempt. No live client or model.
// Last line: yes
// Done: Pause after bounded preflight and require a fresh budget on the same
// decoder for the assigned turn. Never accept a server-supplied stamp reply.
import { fork } from "node:child_process";
import { randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import { finished } from "node:stream/promises";
import { isDeepStrictEqual as same } from "node:util";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { guardedEnv } from "../scripts/revision.mjs";
import { threadWireTotal } from "../scripts/usage.mjs";
import { WORKSPACE_MESSAGES, preflight } from "./worker-client.mjs";
import { requestFor, standIn } from "./worker-peer.mjs";
import { requirePipes } from "./worker-transport.mjs";
import { TURN_MESSAGES, answerStamp, turnRequest } from "./worker-turn.mjs";

export const identityId = id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/u.test(id);
function check(condition) { if (!condition) throw new Error(); }

// readTurn counts the controller's one reply too. A fully read but oversized
// trace is distinct from an unread server tail that could hide identities.
function turnTrace(assignment) {
  const { threadId, stamp } = assignment;
  const events = [];
  let turnId;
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
    if (stamp && message.method === "item/tool/call") return answerStamp(events, { ...assignment, turnId });
  }
  return { events, receive };
}

const encode = message => JSON.stringify(message) + "\n";
function write(pipe, bytes) {
  return new Promise((resolve, reject) => pipe.write(bytes, error => error ? reject(error) : resolve()));
}

// In-process fault injection lets tests split a response anywhere, or withhold
// its last bytes even after an apparently valid reply.
function memory(context, workspace, wire, close, lost) {
  const respond = standIn(context, workspace.projectId, workspace.requested);
  const stdin = new PassThrough(), stdout = new PassThrough();
  let sending = false, answering = false;
  stdin.on("data", () => { if (!sending) close(); });
  stdout.on("data", () => { if (!answering) close(); });
  let command;
  const input = readAppServer(stdin, WORKSPACE_MESSAGES, message => {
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

  async function send(request, answer, assignment) {
    const { messages, resume } = respond(await transmit(request));
    // Fault injectors edit the full synthetic transcript before transmission.
    // The OS peer instead resumes only from its actual stdin.
    const expected = resume && answerStamp(messages, { ...assignment, turnId: messages[0].result.turn.id });
    if (resume) messages.push(...resume(expected));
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
        const reply = answer();
        if (reply) {
          const received = await transmit(reply);
          check(same(received, expected));
          answer(received);
        }
      }
    }
  }

  async function finish() {
    await Promise.all([finished(stdin.end()), finished(stdout.end())]);
    check(input.ended && input.complete());
  }
  return { stdin, stdout, send, beginTurn: () => input.beginTurn(2), finish };
}

// Only this reviewed peer can run. Never pass a caller's executable, flags,
// environment, directory or transcript. Keep the brief out of bootstrap.
function pipes({ project, base }, workspace, close, lost) {
  const child = fork(new URL("./worker-peer.mjs", import.meta.url), [], {
    execArgv: [], silent: true, windowsHide: true, cwd: import.meta.dirname,
    env: guardedEnv({ SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined }),
  });
  requirePipes(child);
  const { stdin, stdout, stderr } = child;
  const closed = Promise.withResolvers();
  let exited = false, grace, wake, bytes = 0;
  child.on("error", close);
  stderr.on("error", close);
  stderr.on("data", close);
  child.on("close", (code, signal) => {
    exited = true;
    clearTimeout(grace);
    if (code !== 0 || signal || !stdin.writableFinished || !stdout.readableEnded || !stderr.readableEnded) close();
    closed.resolve(true);
  });
  function stop() {
    if (!exited && !grace) {
      grace = setTimeout(() => closed.resolve(false), 2000);
      try { child.kill("SIGKILL"); } catch { /* only close confirms exit */ }
    }
    return closed.promise;
  }
  async function send(request) {
    const data = encode(request);
    bytes += Buffer.byteLength(data);
    check(!lost() && bytes <= MIB);
    // Preflight waits for the next request or the final reply, never for
    // the write callback alone. "initialized" has no response.
    const wait = request.method && request.id && request.method !== "turn/start";
    if (wait) wake = Promise.withResolvers();
    await write(stdin, data);
    if (wait) await wake.promise;
  }
  function start() {
    const bootstrap = { project, base, workspace };
    check(Buffer.byteLength(encode(bootstrap)) <= MIB);
    child.send(bootstrap, error => { if (error) close(); });
  }
  async function finish(call, answer) {
    if (workspace.requested.stamp) {
      const result = await call;
      await send(result);
      answer(result);
    }
    stdin.end();
    check(await closed.promise);
  }
  return { stdin, stdout, start, send, advance: () => wake?.resolve(), beginTurn: () => { bytes = 0; },
    finish, stop, gone: () => child.exitCode !== null || child.signalCode !== null };
}

export function simulateClient(context, worker, requested, wire, signal) {
  return exchange(context, worker, requested, signal,
    (context, workspace, close, lost) => memory(context, workspace, wire, close, lost));
}

export function pipedClient(context, worker, signal) {
  return exchange(context, worker, requestFor(context.name), signal, pipes);
}

function exchange(context, worker, requested, signal, open) {
  const { attempt, project } = context;
  const workspace = { attempt, worker, projectId: randomUUID(), requested };
  const stopped = Promise.withResolvers(), call = Promise.withResolvers();
  let failed = false, ending = false, ready, trace, sent, reply;
  const peer = open(context, workspace, close, lost);
  const { stdin, stdout } = peer;
  function close() {
    failed = true;
    stopped.resolve();
    stdin.destroy();
    stdout.destroy();
    return peer.stop?.();
  }
  function lost() {
    return failed || (!ending && (stdin.destroyed || stdout.destroyed || stdin.writableEnded
      || stdout.writableEnded || stdout.readableEnded || peer.gone?.() === true));
  }
  for (const pipe of [stdin, stdout]) {
    pipe.on("error", close);
    pipe.on("close", () => { if (!ending) close(); });
  }
  // Even a partial line cannot cross either pause, including a fragment
  // appended to the same chunk as the call.
  let boundary;
  stdout.on("data", chunk => {
    if ((ready && !trace) || reply) close();
    boundary = chunk.at(-1) === 10;
  });
  async function bounded(task) {
    const timer = setTimeout(close, 10000);
    signal?.addEventListener("abort", close, { once: true });
    try {
      signal?.throwIfAborted();
      check(!lost());
      await Promise.race([task(), stopped.promise]);
      check(!lost());
    } catch { close(); }
    finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", close);
    }
  }

  const requests = [];
  const setup = preflight(project, message => requests.push(message), {}, workspace);
  function receive(message, line) {
    if (trace) {
      check(!reply);
      reply = trace.receive(message, line);
      if (reply) {
        check(boundary);
        call.resolve(reply);
      }
      return;
    }
    check(!ready && (message.id === undefined || message.id === sent));
    const body = message.result ?? message.params;
    check(body.turn === undefined && body.turnId === undefined);
    ready = setup(message);
    if (ready || requests.length) peer.advance?.();
  }
  const output = readAppServer(stdout, WORKSPACE_MESSAGES, receive, lost, close);

  function answer(received) {
    if (!received) return reply;
    check(!lost() && same(received, reply));
    trace.events.push(reply);
    reply = undefined;
  }
  async function inspect() {
    await bounded(async () => {
      peer.start?.();
      while (requests.length) {
        const request = requests.shift();
        sent = request.id;
        await peer.send(request, answer);
      }
      check(ready);
      peer.beginTurn();
      output.beginTurn(TURN_MESSAGES);
    });
    return lost() ? null : ready.session;
  }

  async function turn(brief, receiptSha256) {
    const { threadId } = ready;
    const request = turnRequest(attempt, threadId, brief, project);
    const assignment = { attempt, threadId, brief, stamp: requested.stamp, receiptSha256 };
    trace = turnTrace(assignment);
    await bounded(async () => {
      await peer.send(request, answer, assignment);
      check(!lost());
      ending = true;
      await peer.finish(call.promise, answer);
      check(!reply && output.ended && output.complete());
    });
    const { events } = trace;
    return { request, events, wireComplete: !lost() && events.length > 0 };
  }
  return { inspect, turn, close, lost };
}
