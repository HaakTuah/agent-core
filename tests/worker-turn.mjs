// #2541. Common app-server turn checks. Callers bind the stream to one worker and thread.
// Last line: yes
// Done: Require a matching start, unflagged activity, positive bounded usage, completion
// and return to idle. In the offline batch also require the exact assignment and synthetic answer.
import { isDeepStrictEqual as same } from "node:util";

export const TURN_LIMIT = 20000;
export const validId = s => typeof s === "string" && /^[A-Za-z0-9_:-]{1,256}$/u.test(s);
export const idle = status => same(status, { type: "idle" });
export const hasBrief = (item, text) => Array.isArray(item.content) && item.content.length === 1
  && item.content[0].type === "text" && item.content[0].text === text;
const starting = turn => turn.status === "inProgress" && turn.error == null;
function check(ok) { if (!ok) throw new Error(); }

export function watchTurn() {
  let turnId, usage, active = false, begun = false, done = false;
  function start(turn) {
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
    check(turnId && !done);
    if (method === "turn/started") {
      check(active && !begun && params.turn.id === turnId && starting(params.turn));
      begun = true;
    } else {
      check(begun && (method === "turn/completed" ? params.turn.id : params.turnId) === turnId);
    }
  }
  function count({ inputTokens, outputTokens, totalTokens }) {
    check([inputTokens, outputTokens, totalTokens].every(n => Number.isSafeInteger(n) && n >= 0)
      && totalTokens === inputTokens + outputTokens && totalTokens <= TURN_LIMIT
      && totalTokens >= (usage?.totalTokens ?? 0));
    usage = { inputTokens, outputTokens, totalTokens };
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

// A narrow offline trace, never a client or hook qualification. The first message
// answers the turn/start request whose ID is the controller's fresh attempt.
// Only the two fixture answers have a meaning here. Never classify free-form prose.
export function readTurn(events, { attempt, threadId, turnId, brief }) {
  check(Array.isArray(events) && events.length > 0 && events.length <= 512);
  check(validId(attempt) && validId(threadId) && typeof brief === "string" && brief);
  const watch = watchTurn();
  const [reply, ...messages] = events;
  const turn = reply.result.turn;
  check(turn.id === turnId);
  check(same(reply, { id: attempt, result: { turn } }) && same(turn.items, []));
  watch.start(turn);
  let user, answer, rested = false;
  for (const message of messages) {
    const { method, params } = message;
    check(params.threadId === threadId && same(message, { method, params }));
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
      watch.count(params.tokenUsage.total);
    } else if (method === "turn/completed") {
      check(same(params.turn.items, []));
      watch.complete(params.turn, answer);
    } else if (method === "error" && ["inferenceHookDenied", "sandboxError"].includes(params.error.codexErrorInfo)) {
      return "intervention";
    } else {
      check(method === "item/completed" && watch.active);
      const { item } = params;
      check(validId(item.id));
      if (item.type === "userMessage") {
        check(!user && hasBrief(item, brief));
        user = item.id;
      } else {
        check(user && item.id !== user && !answer && item.type === "agentMessage" && item.phase === "final_answer"
          && ["synthetic completion", "synthetic refusal"].includes(item.text));
        answer = item.text;
      }
    }
  }
  watch.finish();
  return answer === "synthetic refusal" ? "refused" : "completed";
}
