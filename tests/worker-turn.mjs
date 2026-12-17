// #2541. Common app-server turn checks. Callers bind the stream to one worker and thread.
// Last line: yes
// Done: Require a matching start, unflagged activity, positive bounded usage, completion
// and return to idle. In the offline batch also require the exact assignment and synthetic answer,
// including the complete stamp exchange where requested.
import { hash } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import { validTokenCounts } from "../scripts/usage.mjs";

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

export function turnRequest(id, threadId, text) {
  return { method: "turn/start", params: { threadId, environments: [], input: [{ type: "text", text }] }, id };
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

// This fixed, in-memory exchange models the pilot's dynamic tool. Reconstruct
// each expected message from the assignment, never from a worker request.
export function stampExchange({ attempt, threadId, turnId, brief }) {
  const mark = hash("sha256", JSON.stringify([attempt, threadId, turnId, brief]));
  const callId = "stamp-" + mark, id = "request-" + mark;
  const receipt = hash("sha256", callId);
  const call = () => ({ tool: "stamp", arguments: { mark } });
  const result = () => ({ success: true, contentItems: [{ type: "inputText", text: receipt }] });
  const item = status => ({ type: "dynamicToolCall", id: callId, status, ...call() });
  const events = [
    { method: "item/started", params: { threadId, turnId, item: item("inProgress") } },
    { id, method: "item/tool/call", params: { threadId, turnId, callId, ...call() } },
    { id, result: result() },
    { method: "item/completed", params: { threadId, turnId, item: { ...item("completed"), ...result() } } },
  ];
  return { events, receipt, callId };
}

// A narrow offline trace, never a client or hook qualification. The first message
// answers the turn/start request whose ID is the controller's fresh attempt.
// Only fixture answers have a meaning here. Never classify free-form prose.
export function readTurn(events, assignment, evidence = usageEvidence(true)) {
  const { attempt, threadId, turnId, brief, stamp, wireComplete = true } = assignment;
  check(Array.isArray(events) && events.length > 0 && events.length <= TURN_MESSAGES);
  check(validId(attempt) && validId(threadId) && typeof brief === "string" && brief);
  const watch = watchTurn(evidence, brief);
  const [reply, ...messages] = events;
  const turn = reply.result.turn;
  check(turn.id === turnId);
  check(same(reply, { id: attempt, result: { turn } }) && same(turn.items, []));
  watch.start(turn);
  const action = stamp ? stampExchange(assignment) : null;
  let user, answer, rested = false, step = 0;
  for (const message of messages) {
    const expected = action?.events[step];
    if (expected && sameServerMessage(message, expected)) {
      check(user && !answer && watch.active);
      step++;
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
        else if (action) check(step === action.events.length && item.text === action.receipt);
        else check(item.text === "synthetic completion");
        answer = item.text;
      }
    }
  }
  check(wireComplete);
  watch.finish();
  evidence.state = "complete";
  return answer === "synthetic refusal" ? "refused" : "completed";
}
