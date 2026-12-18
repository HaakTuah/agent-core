// #2541. Common app-server turn checks. Callers bind the stream to one worker and thread.
// Last line: yes
// Done: Match start, assignment, unflagged activity, positive bounded usage,
// completion and idle. Check synthetic answers and stamps offline. In fixtures
// require verified startup before dispatch, exact calls and feedback, usage
// through the final answer and clean exit.
import { createHmac, hash, randomBytes } from "node:crypto";
import { isDeepStrictEqual as same, types } from "node:util";
import { threadWireTotal, validTokenCounts } from "../scripts/usage.mjs";

export const TURN_LIMIT = 20000;
export const TURN_MESSAGES = 512;
export const validId = s => typeof s === "string" && /^[A-Za-z0-9_:-]{1,256}$/u.test(s);
export const idle = status => same(status, { type: "idle" });
const starting = turn => turn.status === "inProgress" && turn.error == null;
function check(ok) { if (!ok) throw new Error(); }

// App-server may attach its emission time to notifications only. Compare the
// whole envelope so the optional field cannot mask a different message.
export function sameServerMessage(message, expected) {
  if (!Object.hasOwn(message, "emittedAtMs")) return same(message, expected);
  const { emittedAtMs } = message;
  return typeof expected.method === "string" && expected.id === undefined
    && Number.isSafeInteger(emittedAtMs) && emittedAtMs >= 0 && same(message, { ...expected, emittedAtMs });
}

// v2 TurnEnvironmentParams on both starts, ThreadEnvironment on reports.
// Rebuild from the controller's assignment, never from the peer's selection.
export function workspaceParams(cwd, attempt) {
  return { cwd, runtimeWorkspaceRoots: [cwd],
    environments: [{ environmentId: "synthetic-" + attempt, cwd, runtimeWorkspaceRoots: [cwd] }] };
}

export function turnRequest(id, threadId, text, project) {
  const selection = project === undefined ? { environments: [] } : workspaceParams(project, id);
  return { method: "turn/start", params: { threadId, ...selection, input: [{ type: "text", text }] }, id };
}

export function usageEvidence(submitted) {
  return { state: submitted === false ? "out-of-scope" : "unknown", latest: null };
}

// Snapshots may omit the user item or repeat it across messages. They never
// replace item/completed, but a conflict can disqualify even earlier counters.
function assignment(brief, evidence) {
  let userId, phase;
  const others = new Set();
  return function inspect(items, method) {
    try {
      check(Array.isArray(items));
      let seen = false;
      for (const { id, type, content } of items) {
        check(validId(id) && validId(type));
        if (type !== "userMessage") {
          check(id !== userId);
          others.add(id);
          continue;
        }
        check(!seen && !others.has(id) && (!userId || userId === id));
        check(Array.isArray(content) && content.length === 1 && content[0].type === "text" && content[0].text === brief);
        seen = true;
        userId = id;
        if (method) {
          check(!phase || (phase === "item/started" && method === "item/completed"));
          phase = method;
        }
      }
    } catch (error) {
      Object.assign(evidence, usageEvidence(true));
      throw error;
    }
  };
}

export function watchTurn(evidence, brief) {
  const inspect = assignment(brief, evidence);
  let turnId, usage, active = false, begun = false, done = false;
  function start(turn) {
    if (!turnId || turn.id === turnId) inspect(turn.items);
    check(!turnId && validId(turn.id) && starting(turn));
    turnId = turn.id;
  }
  // Activity may precede turn/started. Idle can arrive just before turn/completed.
  function status(value, submitted, answered) {
    if (idle(value)) {
      check(!submitted || answered);
      active = false;
    } else {
      check(submitted && !answered && same(value, { type: "active", activeFlags: [] }));
      active = true;
    }
  }
  function attribute(method, params) {
    const snapshot = method === "turn/started" || method === "turn/completed";
    check(turnId && (snapshot ? params.turn.id : params.turnId) === turnId);
    if (snapshot) inspect(params.turn.items);
    if (method === "item/started" || method === "item/completed") inspect([params.item], method);
    check(!done);
    if (method === "turn/started") {
      check(active && !begun && starting(params.turn));
      begun = true;
    } else check(begun);
  }
  // One turn on a fresh thread. Previous cumulative counters constrain later updates
  // even across gaps, but only measurements in the latest total go in the report.
  let minimum = { input: 0, output: 0, total: 0, read: 0, written: 0, reasoning: 0 };
  let maximum = { read: 0, written: 0, cache: 0, reasoning: 0 };
  function count(total) {
    // A contradictory update invalidates the series. A later protocol failure
    // leaves only a partial observation, never proof that the turn completed.
    evidence.state = "invalid";
    evidence.latest = null;
    update(total);
    evidence.latest = usage;
    evidence.state = "incomplete";
  }
  function update({ inputTokens, outputTokens, totalTokens,
    cachedInputTokens = null, cacheWriteInputTokens = null, reasoningOutputTokens = null }) {
    const next = { input: inputTokens, output: outputTokens, total: totalTokens,
      read: cachedInputTokens ?? minimum.read, written: cacheWriteInputTokens ?? minimum.written,
      reasoning: reasoningOutputTokens ?? minimum.reasoning };
    check(inputTokens !== null && outputTokens !== null && totalTokens !== null
      && validTokenCounts(next) && totalTokens <= TURN_LIMIT);
    for (const [key, prior] of Object.entries(minimum)) check(next[key] >= prior);

    // Only new input can grow each cache count, and both share those same tokens.
    // Keep the joint ceiling too, since either count can be absent for several updates.
    const input = inputTokens - minimum.input;
    const cache = maximum.cache + input;
    const reasoning = maximum.reasoning + outputTokens - minimum.output;
    check(next.read <= maximum.read + input && next.written <= maximum.written + input
      && next.read + next.written <= cache && next.reasoning <= reasoning);
    const read = cachedInputTokens ?? Math.min(maximum.read + input, cache - next.written);
    const written = cacheWriteInputTokens ?? Math.min(maximum.written + input, cache - next.read);
    maximum = { read, written, cache: Math.min(cache, read + written), reasoning: reasoningOutputTokens ?? reasoning };
    minimum = next;
    usage = { inputTokens, outputTokens, totalTokens, cachedInputTokens, cacheWriteInputTokens, reasoningOutputTokens };
  }
  function complete(turn, answered) {
    check(answered && usage?.inputTokens && usage.outputTokens && turn.status === "completed" && turn.error === null);
    done = true;
  }
  function finish() {
    check(done && !active);
    return { turnId, usage };
  }
  return { start, status, attribute, count, complete, finish, get active() { return active; } };
}

// Only the controller can reconstruct the receipt in its trace. The process
// key never crosses the pipes. Each request ID incorporates a fresh attempt.
let stampKey;
const result = text => ({ success: true, contentItems: [{ type: "inputText", text }] });

export function stampCall({ attempt, threadId, turnId, brief }) {
  const mark = hash("sha256", JSON.stringify([attempt, threadId, turnId, brief]));
  const callId = "stamp-" + mark, id = "request-" + mark;
  const call = () => ({ tool: "stamp", arguments: { mark } });
  const item = status => ({ type: "dynamicToolCall", id: callId, status, ...call() });
  const events = [
    { method: "item/started", params: { threadId, turnId, item: item("inProgress") } },
    { id, method: "item/tool/call", params: { threadId, turnId, callId, ...call() } },
  ];
  function finish(reply) {
    const receipt = reply.result.contentItems[0].text;
    check(typeof receipt === "string" && /^[a-f0-9]{64}$/u.test(receipt) && same(reply, { id, result: result(receipt) }));
    const completed = { ...item("completed"), ...result(receipt) };
    return { receipt, message: { method: "item/completed", params: { threadId, turnId, item: completed } } };
  }
  return { events, id, callId, finish };
}

// A narrow offline trace, never a client or hook qualification. The first message
// answers the turn/start request whose ID is the controller's fresh attempt.
// Only fixture answers have a meaning here. Never classify free-form prose.
export function readTurn(events, assignment, evidence = usageEvidence(true)) {
  return inspectTurn(events, assignment, evidence, false);
}

// Validate the prefix with the very same ordering and identity checks before
// releasing feedback. No earlier intervention or refusal can authorize it.
export function answerStamp(events, assignment) {
  const reply = inspectTurn(events, assignment, usageEvidence(true), true);
  check(reply.result);
  return reply;
}

function inspectTurn(events, assignment, evidence, pending) {
  const { attempt, threadId, turnId, brief, stamp, wireComplete = true } = assignment;
  check(Array.isArray(events) && events.length > 0 && events.length <= TURN_MESSAGES);
  check(validId(attempt) && validId(threadId) && typeof brief === "string" && brief);
  const watch = watchTurn(evidence, brief);
  const [reply, ...messages] = events;
  const turn = reply.result.turn;
  check(turn.id === turnId);
  check(same(reply, { id: attempt, result: { turn } }) && same(turn.items, []));
  watch.start(turn);
  const action = stamp ? stampCall(assignment) : null;
  let user, answer, receipt, rested = false, step = 0;
  for (const message of messages) {
    const expected = action?.events[step];
    if (expected && sameServerMessage(message, expected)) {
      check(user && !answer && watch.active);
      step++;
      if (step === 2) {
        const { id } = action;
        stampKey ??= randomBytes(32);
        receipt = createHmac("sha256", stampKey).update(JSON.stringify([id, assignment.receiptSha256])).digest("hex");
        const response = { id, result: result(receipt) };
        action.events.push(response, action.finish(response).message);
      }
      continue;
    }
    const { method, params } = message;
    check(params.threadId === threadId && sameServerMessage(message, { method, params }));
    if (method === "thread/status/changed") {
      const { status } = params;
      if (status.type === "active" && Array.isArray(status.activeFlags)
        && status.activeFlags.some(flag => ["waitingOnApproval", "waitingOnUserInput"].includes(flag))) return "intervention";
      check(!rested);
      watch.status(status, true, answer);
      rested = idle(status);
      continue;
    }
    watch.attribute(method, params);
    if (method === "turn/started") {
      check(same(params.turn, turn));
      continue;
    }
    if (method === "thread/tokenUsage/updated") {
      check(user);
      watch.count(params.tokenUsage?.total);
    } else if (method === "turn/completed") {
      check(same(params.turn.items, []));
      watch.complete(params.turn, answer);
    } else if (method === "error" && ["inferenceHookDenied", "sandboxError"].includes(params.error.codexErrorInfo)) {
      return "intervention";
    } else {
      check(method === "item/completed" && watch.active);
      const { item } = params;
      check(validId(item.id) && item.id !== action?.callId);
      if (item.type === "userMessage") {
        check(!user);
        user = item.id;
      } else {
        check(user && item.id !== user && !answer && item.type === "agentMessage" && item.phase === "final_answer");
        if (item.text === "synthetic refusal") check(step === 0);
        else if (action) check(step === action.events.length && item.text === receipt);
        else check(item.text === "synthetic completion");
        answer = item.text;
      }
    }
  }
  if (pending) {
    check(step === 2 && events.at(-1).method === "item/tool/call");
    return action.events[2];
  }
  check(wireComplete);
  watch.finish();
  evidence.state = "complete";
  return answer === "synthetic refusal" ? "refused" : "completed";
}

// The controller owns preflight, pinned startup, ID reservation, tool schemas,
// bounded readAppServer input and shutdown. Native startup requires both events.
export function fixtureTurn(options, evidence) {
  return fixtureReader(options, evidence);
}

// After verifying all hooks untrusted, use the controller's bound advice.
export function startFixtureTurn({ advice, send, ...options }, evidence) {
  return fixtureReader(options, evidence, { advice, send });
}

function fixtureReader({ attempt, threadId, brief, tools, startup, reserve }, evidence = usageEvidence(true), delivery) {
  check(validId(attempt) && validId(threadId) && attempt !== threadId && typeof brief === "string" && brief);
  const watch = watchTurn(evidence, brief);
  const ids = new Set([attempt, threadId]), exchanges = [], actions = new Map(tools);
  let turnId, hook, ready, user, current, reply, delta, final, outputAtAnswer, closed;
  function synchronous(value) {
    if (!types.isPromise(value)) return value;
    value.catch(() => {}); // Keep any private rejection out of the process log.
    throw new Error();
  }
  let request;
  if (delivery) {
    try {
      check(startup === undefined && typeof reserve === "function" && typeof delivery.send === "function");
      const value = synchronous(delivery.advice());
      check(typeof value === "string" && value.trim() && value.isWellFormed() && !value.includes("\0"));
      request = { method: "turn/start", id: attempt, params: { threadId, input: [{ type: "text", text: brief }],
        additionalContext: { startup: { kind: "untrusted", name: "project_startup", value } } } };
      const copy = structuredClone(request);
      check(synchronous(delivery.send(copy)) === true && same(copy, request));
      ready = true;
    } catch { throw new Error(); }
  }
  function begin(message) {
    const { turn } = message.result;
    check(same(message, { id: attempt, result: { turn } }) && same(turn.items, []));
    watch.start(turn);
    turnId = turn.id;
    check(turn.rootTurnId === turnId && !ids.has(turnId) && synchronous(reserve(turnId)) === true);
    ids.add(turnId);
  }
  function call(message) {
    const { id } = message;
    check(watch.active && current?.type === "dynamicToolCall" && !reply && !ids.has(id)
      && (validId(id) || (Number.isSafeInteger(id) && id >= 0)));
    const { tool, arguments: args } = current;
    check(same(message, { id, method: "item/tool/call", params: { threadId, turnId, callId: current.id,
      namespace: null, tool, arguments: args } }));
    ids.add(id);
    const dispatch = actions.get(tool);
    const { success, text } = synchronous(dispatch(JSON.stringify(args)));
    check(typeof success === "boolean" && typeof text === "string" && text.length);
    reply = { id, result: { success, contentItems: [{ type: "inputText", text }] } };
    exchanges.push([message, reply]);
    return structuredClone(reply);
  }
  function item(value, complete) {
    const { type, id } = value;
    check(ready && !final && (type === "userMessage" ? !user : user));
    if (!complete) {
      check(!current && !ids.has(id));
      ids.add(id);
      current = value;
      delta = "";
    } else check(current?.id === id && current.type === type);
    if (type === "userMessage") {
      check(value.clientId == null && same(value.content, [{ type: "text", text: brief, text_elements: [] }]));
      if (complete) user = true;
    } else if (type === "dynamicToolCall") {
      const { tool, arguments: args, success, contentItems, status } = value;
      check(value.namespace === null && validId(tool) && actions.has(tool)
        && args && typeof args === "object" && !Array.isArray(args));
      if (!complete) check(status === "inProgress" && success === null && contentItems === null);
      else {
        check(reply && tool === current.tool && same(args, current.arguments)
          && same({ success, contentItems }, reply.result) && status === (success ? "completed" : "failed"));
        reply = null;
      }
    } else if (type === "agentMessage") {
      check(value.moderation == null && value.questions == null && value.delivery == null
        && [null, "commentary", "final_answer"].includes(value.phase) && value.text === delta);
      if (complete) {
        check(delta.trim() && (current.phase === null || current.phase === value.phase));
        if (value.phase !== "commentary") {
          final = value;
          outputAtAnswer = evidence.latest?.outputTokens ?? 0;
        }
      }
    } else check(type === "reasoning");
    if (complete) current = null;
  }
  function processMessage(message, line) {
    if (!turnId) return begin(message);
    const { method, params } = message;
    if (method !== "item/tool/call") check(sameServerMessage(message, { method, params }));
    if (method === "account/rateLimits/updated") {
      check(params.rateLimits && same(params, { rateLimits: params.rateLimits }));
      return;
    }
    check(params.threadId === threadId);
    if (method === "thread/status/changed") {
      check(same(params, { threadId, status: params.status }));
      check(idle(params.status) ? watch.active : !watch.active);
      return watch.status(params.status, true, final);
    }
    watch.attribute(method, params);
    if (method === "turn/started" || method === "turn/completed") {
      const { turn } = params;
      check(turn.rootTurnId === turnId && same(params, { threadId, turn }));
      if (method === "turn/started") return check(same(turn.items, []));
      // A null phase alone says nothing. Require the exact completed summary.
      check(final && turn.itemsView === "summary" && same(turn.items, [final]));
      // A prior tool response's total, even repeated, cannot cover the final output.
      return watch.complete(turn, evidence.latest?.outputTokens > outputAtAnswer);
    }
    check(watch.active && params.turn === undefined);
    if (!ready) {
      if (!hook) {
        check(method === "hook/started");
        hook = message;
      } else {
        check(method === "hook/completed" && synchronous(startup([hook, message])) === true);
        ready = true;
      }
      return;
    }
    if (method === "thread/tokenUsage/updated") {
      check(user && same(JSON.parse(line), message));
      return watch.count(threadWireTotal(line));
    }
    // Require canonical safe integers on all three legs, even in nested arguments.
    if (method === "item/tool/call" || params.item?.type === "dynamicToolCall") {
      check(same(message, JSON.parse(line, (_, value, context) => {
        if (typeof value === "number") check(Number.isSafeInteger(value) && String(value) === context.source);
        return value;
      })));
    }
    if (method === "item/tool/call") return call(message);
    if (method === "item/started" || method === "item/completed") return item(params.item, method === "item/completed");
    check(current && current.id === params.itemId);
    if (method === "item/agentMessage/delta") {
      check(current.type === "agentMessage" && typeof params.delta === "string");
      delta += params.delta;
    } else check(current.type === "reasoning" && ["item/reasoning/summaryTextDelta", "item/reasoning/summaryPartAdded",
      "item/reasoning/textDelta"].includes(method));
  }
  function receive(message, line) {
    check(!closed);
    closed = true;
    try {
      const response = processMessage(message, line);
      closed = false;
      return response;
    } catch { throw new Error(); } // Neither resume nor expose private callback errors.
  }
  function finish({ code, signal, wireComplete }) {
    check(!closed);
    closed = true;
    check(code === 0 && signal === null && wireComplete === true);
    const { usage } = watch.finish();
    const runSha256 = hash("sha256", JSON.stringify([attempt, threadId, turnId, request ?? brief, exchanges, final, usage]));
    const refusals = exchanges.filter(([, response]) => !response.result.success).length;
    evidence.state = "complete";
    const proof = { calls: exchanges.length, refusals, usage, runSha256 };
    if (request) proof.startup = "additionalContext";
    return { private: { turnId, final: final.text }, evidence: proof };
  }
  return { receive, finish };
}
