// Codex app-server v2, synchronous Unix kit hooks (#2541). For one disposable thread and turn,
// supply the fixture cwd, IDs from thread/start and turn/start, the result of hooks/list for that
// thread and all hook/* notifications in arrival order, including those before the first reply.
// The caller must bind the lookup to its request and independently check reviewed hashes, files,
// isolation and effects. A run reports neither a definition hash nor a tool call ID. Even a
// completed pair only describes what Codex reported. There is no qualification verdict here.
import path from "node:path";
import { atCopy, DEFAULT } from "./core-path.mjs";
import { parseBounded } from "./guards.mjs";
import { fetchedBy } from "./hook-source.mjs";
import { CORE_ROOT, ownText } from "./own-read.mjs";

export const codexTemplate = ownText(path.join(CORE_ROOT, "setup/template/codex-hooks.json.tmpl"),
  { root: CORE_ROOT, linked: false });

// Only the two fixed offline layouts. Never take a template or path from a listing.
export function codexKit(copy = DEFAULT) {
  if (copy !== DEFAULT && copy !== "lib/core/") throw new Error();
  return atCopy(codexTemplate, copy);
}

function commands(copy) {
  const kit = parseBounded(codexKit(copy)).hooks;
  return Object.entries(kit).flatMap(([event, groups]) => groups.flatMap(group =>
    group.hooks.map(({ command, timeout }) => ({
      eventName: event[0].toLowerCase() + event.slice(1), matcher: group.matcher ?? null,
      command, timeout, script: fetchedBy(command),
    }))));
}

const id = value => typeof value === "string" && /^[a-zA-Z0-9_:-]{1,256}$/u.test(value);
// Run IDs can contain paths. Treat them as opaque keys, never names to open or normalize.
const runId = value => typeof value === "string" && value.length <= 256 && value.trim().length > 0;
const empty = list => Array.isArray(list) && list.length === 0;
const natural = n => Number.isSafeInteger(n) && n >= 0;
const local = (hook, file) => hook?.source === "project" && hook.sourcePath === file && hook.handlerType === "command";

function metadata(hook, file) {
  return local(hook, file) && natural(hook.displayOrder) && hook.isManaged === false
    && hook.environmentId == null && hook.pluginId == null
    && (hook.async === undefined || hook.async === false) && typeof hook.enabled === "boolean"
    && ["trusted", "untrusted", "modified"].includes(hook.trustStatus)
    && typeof hook.key === "string" && hook.key.length > 0 && hook.key.length <= 4096
    && typeof hook.currentHash === "string" && /^(?:sha256:)?[a-f0-9]{64}$/u.test(hook.currentHash);
}

const validRoot = cwd => typeof cwd === "string" && cwd.length <= 4096 && path.posix.isAbsolute(cwd);

function projectHooks(listed, cwd) {
  if (!validRoot(cwd)) return null;
  if (!Array.isArray(listed?.data) || listed.data.length !== 1) return null;
  const row = listed.data[0], hooks = row?.hooks;
  if (row?.cwd !== cwd || !empty(row.errors) || !empty(row.warnings)
    || !Array.isArray(hooks) || hooks.length !== 5) return null;
  const file = path.posix.join(cwd, ".codex/hooks.json");
  if (!hooks.every(h => metadata(h, file)) || new Set(hooks.map(h => h.key)).size !== hooks.length) return null;
  return hooks;
}

// displayOrder joins a run to a command only within this exact, unambiguous listing.
export function hookDefinitions(listed, cwd, copy) {
  const hooks = projectHooks(listed, cwd);
  let expected;
  try { expected = commands(copy); } catch { return null; }
  if (!hooks || hooks.length !== expected.length) return null;
  const matches = expected.map(e => hooks.find(h => h.eventName === e.eventName && h.command === e.command
    && (h.matcher ?? null) === e.matcher && h.timeoutSec === e.timeout));
  if (matches.includes(undefined) || new Set(matches.map(h => h.displayOrder)).size !== hooks.length) return null;
  return matches.map(({ displayOrder, enabled, trustStatus }, i) => {
    const { eventName, matcher, script } = expected[i];
    return { eventName, matcher, script, displayOrder, enabled, trustStatus, runs: [] };
  });
}

function inScope(params, threadId, turnId) {
  if (params.threadId !== threadId) return false;
  const { scope, eventName } = params.run;
  if (eventName === "sessionStart" && scope === "thread") return params.turnId == null || params.turnId === turnId;
  return scope === "turn" && params.turnId === turnId;
}

function summary(run, file) {
  return local(run, file) && runId(run.id) && natural(run.startedAt) && run.executionMode === "sync"
    && Array.isArray(run.entries) && run.entries.length <= 64
    && run.entries.every(e => ["warning", "stop", "feedback", "context", "error"].includes(e?.kind)
      && typeof e.text === "string");
}

function observe(message, index, context, hooks, seen, file) {
  const params = message?.params, run = params?.run;
  if (!summary(run, file) || message.id !== undefined) return "invalid notification";
  if (!inScope(params, context.threadId, context.turnId)) return "wrong thread, turn or scope";
  const hook = hooks.find(h => h.displayOrder === run.displayOrder && h.eventName === run.eventName);
  if (!hook || !hook.enabled || hook.trustStatus !== "trusted") return "unexpected hook";
  const prior = seen.get(run.id);
  if (message.method === "hook/started") {
    if (prior || run.status !== "running" || run.completedAt != null) return "invalid or repeated start";
    const record = { start: index, completion: null, scope: run.scope, turnBound: params.turnId != null,
      status: "unfinished", startEntries: run.entries.map(e => e.kind), entries: [] };
    hook.runs.push(record);
    seen.set(run.id, { hook, params, record });
    return null;
  }
  return finish(message, index, prior, hook);
}

function finish({ method, params }, index, prior, hook) {
  const { run } = params;
  if (method !== "hook/completed" || !["completed", "failed", "blocked", "stopped"].includes(run.status))
    return "unknown outcome";
  if (run.completedAt != null && (!natural(run.completedAt) || run.completedAt < run.startedAt)) return "invalid completion time";
  if (!prior || prior.hook !== hook || prior.record.completion !== null
    || prior.params.run.startedAt !== run.startedAt || prior.params.run.scope !== run.scope
    || (prior.params.turnId ?? null) !== (params.turnId ?? null)) return "unmatched or repeated completion";
  Object.assign(prior.record, { completion: index, status: run.status, entries: run.entries.map(e => e.kind) });
  return null;
}

// Positions are zero-based in the hook stream. An empty runs list gives no execution evidence.
// startEntries and entries retain the kinds at start and completion respectively.
// Keep earlier attempts, failures and gaps. Never print a command, path, ID or hook output.
// Select the expected copy separately from the event record, as for discovery.
export function hookObservations(context, copy) {
  const { cwd, threadId, turnId, listed, notifications } = context ?? {};
  if (!id(threadId) || !id(turnId) || !validRoot(cwd))
    return { issues: ["invalid thread, turn or fixture directory"], hooks: [] };
  const file = path.posix.join(cwd, ".codex/hooks.json");
  const hooks = hookDefinitions(listed, cwd, copy);
  if (!hooks) return { issues: ["invalid or ambiguous hook listing"], hooks: [] };
  if (!Array.isArray(notifications) || notifications.length > 1024) return { issues: ["invalid hook stream"], hooks };
  const issues = [], seen = new Map();
  for (const [index, message] of notifications.entries()) {
    const issue = observe(message, index, context, hooks, seen, file);
    if (issue) issues.push(`${index}: ${issue}`);
  }
  return { issues, hooks };
}
