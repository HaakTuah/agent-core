// #2541. Controller protocol for one disposable, trusted local app-server.
// Last line: yes
// Done: Bind project, profile, reviewed startup and both Stops to one direct turn.
// Keep control of dispatch and require matching feedback, idle and drained exit.
import { hash } from "node:crypto";
import { isDeepStrictEqual as same } from "node:util";
import { codexTemplate, hookDefinitions, hookObservations } from "../scripts/codex-hook-observations.mjs";
import { reviewedKit } from "../scripts/qualify-local-codex.mjs";
import { configuration, confinedArgs, restrictedFeatures } from "./worker-client.mjs";
import { fixtureTools } from "./worker-edits.mjs";
import { localSession } from "./worker-transport.mjs";
import { fixtureTurn, sameServerMessage, TURN_MESSAGES, validId } from "./worker-turn.mjs";

function check(ok) { if (!ok) throw new Error(); }
const cwd = "/project";
const snapshots = ["shell_snapshot", "shell_snapshot_v2"];
const shell = { PATH: "/usr/bin", HOME: "/tmp", npm_config_offline: "true",
  npm_config_update_notifier: "false", npm_config_logs_max: "0" };
// Reviewed in #2541 (7773948397), in kit order. Apply only as arguments to
// one private process after verifying the actual files and sealed no-quick setup.
const pins = [
  ["session_start:0:0", "854f67dde66a4cc6441a27a387b30fde0fd3faa73cac1661e62faab7f0e69380"],
  ["pre_tool_use:0:0", "5e86583541f5fbbbd47a809b8296eaf901f71cacd0b49fb078b7511c5de7288a"],
  ["pre_tool_use:1:0", "6dbd55c03167a323e28cc58af0c9a33f2934a22ddd17727d2c01be12c57d50fa"],
  ["stop:0:0", "818792f95a008f58a329ccb887fa52a79c813a6dc866c146af88457ccb1b2864"],
  ["stop:0:1", "930dc0e6e1a4c213431ff8c74efe29810425aa9afd63694e7fe707e5e1e6dde2"],
].map(([slot, digest]) => [cwd + "/.codex/hooks.json:" + slot, { trusted_hash: "sha256:" + digest }]);

export function reviewed(listed) {
  const definitions = hookDefinitions(listed, cwd, "core/");
  check(definitions?.every(({ displayOrder, enabled, trustStatus }, i) => {
    const entry = listed.data[0].hooks.find(h => h.displayOrder === displayOrder);
    const [key, value] = pins[i];
    return enabled && trustStatus === "trusted" && entry.key === key && entry.currentHash === value.trusted_hash;
  }));
  return definitions;
}

const present = c => Object.fromEntries(Object.entries(c).filter(([, v]) => v !== null));
export function settings({ hooks, ...config }) {
  const { state, ...events } = hooks;
  check(same(state, Object.fromEntries(pins)) && Object.values(events).every(v => same(v, [])));
  check(config.analytics.enabled === false && config.include_environment_context === true);
  check(snapshots.every(key => config.features[key] === false));
  check(same(present(config.shell_environment_policy), { inherit: "none", set: shell }));
  configuration(config, true);
  restrictedFeatures(config);
}

export function profile(origin) {
  check(reviewedKit(codexTemplate) && typeof origin === "string" && /^\/tmp\/[a-zA-Z0-9_-]{1,128}\/case\/origin\.git$/u.test(origin));
  return Object.fromEntries([origin, "/bin", "/lib", "/lib64", "/usr"].map(root => [root, "read"]));
}

// Fixed keys and bounded literals only. No URL, auth, hook state or paths from the peer.
export function nativeArgs(origin) {
  const roots = profile(origin);
  function table(values) {
    return "{" + Object.entries(values).map(([k, v]) => JSON.stringify(k) + "="
      + (typeof v === "object" ? table(v) : JSON.stringify(v))).join(",") + "}";
  }
  return [...confinedArgs(), ...[...snapshots.map(key => "features." + key + "=false"),
    "analytics.enabled=false", "projects=" + table({ [cwd]: { trust_level: "trusted" } }),
    'default_permissions="fixture"', "permissions.fixture.filesystem=" + table({ [cwd]: "read", ...roots }),
    "shell_environment_policy.set=" + table(shell), "hooks.state=" + table(Object.fromEntries(pins))]
    .flatMap(value => ["-c", value])];
}

// The native client reports no structured hook-to-command link. Require a
// complete Bash observation immediately before each foreground command.
// This is a consistency check, never permission to execute a command.
function observations(context, advice) {
  const [startup, , bash, ...stops] = reviewed(context.listed);
  const notifications = [], commands = [];
  let pending, current, stopsSeen = 0;
  function hook(message, definition, value = []) {
    const { method, params } = message, { run } = params;
    check(sameServerMessage(message, { method, params }) && run.displayOrder === definition.displayOrder);
    check(method === "hook/started" ? same(run.entries, [])
      : method === "hook/completed" && run.status === "completed" && same(run.entries, value));
    notifications.push(message);
    const report = hookObservations({ ...context, notifications }, "core/");
    check(!report.issues.length);
    return report.hooks;
  }
  function start([first, last]) {
    hook(first, startup);
    hook(last, startup, [{ kind: "context", text: advice.slice(0, -1) }]);
    return true;
  }
  function next(message, answered) {
    const { method, params } = message;
    if (answered) {
      const stop = stops.find(h => h.displayOrder === params.run.displayOrder);
      const hooks = hook(message, stop);
      check(++stopsSeen <= 4 && hooks.slice(-2).every(h => h.runs.length <= 1));
      return;
    }
    if (!pending) {
      check(method === "hook/started");
      hook(message, bash);
      pending = "hook/completed";
    } else if (pending === "hook/completed") {
      check(method === pending);
      hook(message, bash);
      pending = "item/started";
    } else {
      const { item } = params;
      check(method === pending && sameServerMessage(message, { method, params })
        && params.threadId === context.threadId && params.turnId === context.turnId
        && item.type === "commandExecution" && validId(item.id) && item.cwd === cwd
        && item.pluginId === null && item.scriptPath === null && item.source === "unifiedExecStartup");
      if (!current) {
        check(typeof item.command === "string" && item.command.trim() && validId(item.processId)
          && item.status === "inProgress" && item.exitCode === null && item.aggregatedOutput === null);
        current = item;
        pending = "item/completed";
      } else {
        const { status, exitCode, aggregatedOutput, durationMs, completedAtMs } = item;
        // Unified exec can report the same failed exit for a test assertion
        // and a sandbox denial. Neither its event nor tool output attests why.
        check(status === "completed" && exitCode === 0 && typeof aggregatedOutput === "string"
          && same(item, { ...current, status, exitCode, aggregatedOutput, durationMs, completedAtMs }));
        commands.push(item);
        current = pending = null;
      }
    }
  }
  function finish() {
    check(!pending && stopsSeen === 4);
    const { issues, hooks } = hookObservations({ ...context, notifications }, "core/");
    const runs = hooks.map(h => h.runs.length);
    check(!issues.length && same(runs, [1, 0, commands.length, 1, 1])
      && hooks.every(h => h.runs.every(run => run.status === "completed")));
    return { runs, commands: commands.length, observationsSha256: hash("sha256", JSON.stringify([notifications, commands])) };
  }
  return { start, next, finish, get pending() { return !!pending; } };
}

// Turn reader only. The caller owns delivery and the session above it.
export function nativeTurn({ attempt, threadId, listed, brief, tools, advice, reserve }, evidence) {
  const context = { cwd, listed, threadId };
  const trace = observations(context, advice);
  const ids = new Set([attempt, threadId]);
  let delivered = false, busy = false, answered = false, idle = false;
  function remember(id) {
    check(!ids.has(id));
    ids.add(id);
  }
  const reader = fixtureTurn({ attempt, threadId, brief, tools, startup: trace.start,
    reserve(id) {
      remember(id);
      context.turnId = id;
      return reserve(id);
    } }, evidence);
  function accept(message, line) {
    const { method, params, id } = message;
    if (method === "item/started") remember(params.item.id);
    if (method === "item/tool/call") remember(id);
    if (delivered && (trace.pending || method === "hook/started" || method === "hook/completed")) {
      check(!busy && !idle);
      return trace.next(message, answered);
    }
    const reply = reader.receive(message, line);
    if (method === "item/started") busy = true;
    if (method === "item/completed") {
      busy = false;
      if (params.item.type === "userMessage") delivered = true;
      if (params.item.type === "agentMessage" && params.item.phase !== "commentary") answered = true;
    }
    if (method === "thread/status/changed" && params.status.type === "idle") {
      trace.finish();
      idle = true;
    }
    if (method === "turn/completed") check(idle);
    return reply;
  }
  let closed = false;
  function receive(message, line) {
    check(!closed);
    closed = true;
    try {
      const reply = accept(message, line);
      closed = false;
      return reply;
    } catch { throw new Error(); }
  }
  function finish(exit) {
    check(!closed);
    closed = true;
    check(exit.drained === true);
    const hooks = trace.finish();
    const result = reader.finish(exit);
    result.evidence.hooks = hooks;
    return result;
  }
  return { receive, finish };
}

// For an initialized, independently confined client only. The controller owns
// readAppServer, fresh IDs, synchronous writes, revocation and namespace teardown.
// Neither an app-server message nor a model request can supply these callbacks.
export function nativeProtocol({ attempt, send, release, reserve, live },
  { origin, tools, brief, advice, start, stop }, evidence) {
  const roots = profile(origin);
  const actions = fixtureTools(tools);
  check(validId(attempt) && typeof advice === "string" && advice.trim() && advice.endsWith("\n"));
  let listed, reader, details, closed = false, done = false, count = 0;
  function write(message) {
    const copy = structuredClone(message);
    check(live() === true && send(copy) === true && same(copy, message));
  }
  function ready(thread, settings) {
    const threadId = thread.id;
    check(reserve(thread.projectId) === true && reserve(threadId) === true);
    details = settings;
    reader = nativeTurn({ attempt, threadId, listed, brief, tools: actions.tools, advice, reserve }, evidence);
    start(() => write({ id: attempt, method: "turn/start", params: { threadId, input: [{ type: "text", text: brief }] } }));
  }
  function accept(message, line) {
    if (!reader) return session.receive(message);
    const reply = reader.receive(message, line);
    if (reply) write(reply);
    if (message.method === "turn/completed") {
      stop();
      check(live() === true && release() === true);
      done = true;
    }
  }
  function receive(message, line) {
    check(!closed && !done);
    closed = true;
    try {
      check(++count <= TURN_MESSAGES && live() === true && same(JSON.parse(line), message));
      check(accept(message, line) === undefined);
      closed = false;
    } catch { throw new Error(); }
  }
  function finish(exit) {
    check(!closed && done);
    closed = true;
    const result = reader.finish(exit);
    result.evidence.settings = details;
    return result;
  }
  const session = localSession({ cwd, attempt, send: write }, {
    roots, dynamicTools: actions.dynamicTools, configuration: settings,
    hooks(value) { reviewed(value); listed = value; }, ready,
  });
  return { receive, finish };
}
