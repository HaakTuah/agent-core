// #2541. Codex app-server v2 preflight. No launcher or assignment here.
// Last line: yes
// Done: Require ChatGPT auth, restricted configuration and budget, one fresh thread,
// empty listings and a ready workspace executor. Call readSession before workspace delivery.
import { isDeepStrictEqual as same } from "node:util";
import { announcesThread, clientName, configuredSettings, freshThread, readyEnvironment, startParams } from "./worker-context.mjs";
import { TURN_LIMIT, idle, sameServerMessage, workspaceParams } from "./worker-turn.mjs";

export const WORKSPACE_MESSAGES = 10; // Requests, including initialized.
export const WORKSPACE_REPLIES = WORKSPACE_MESSAGES + 1; // Two notifications, no initialized reply.
export const identityId = id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/u.test(id);
export const budget = { enabled: true, limit_tokens: TURN_LIMIT, enforce_limit: true, prefill_token_weight: 1,
  sampling_token_weight: 1, reminder_at_remaining_tokens: [], reminder_at_context_start: false };
export const off = ["apps", "multi_agent", "multi_agent_v2", "memory_tool", "web_search_request", "plugins",
  "image_generation", "computer_use", "browser_use", "js_repl", "code_mode", "memories"];
const tool = { type: "function", name: "stamp", description: "Mark this synthetic fixture once and return its receipt.",
  inputSchema: { type: "object", properties: { mark: { type: "string" } }, required: ["mark"], additionalProperties: false } };
const clientInfo = { name: clientName, title: "Fixture qualification", version: "0.1" };
const empty = a => same(a, []);
function check(ok) { if (!ok) throw new Error(); }

export function baseArgs() { return serverArgs(false); }

function serverArgs(shell) {
  const limit = Object.entries(budget).map(([key, value]) => key + "=" + (key.endsWith("_weight") ? "1.0" : JSON.stringify(value))).join(",");
  return ["app-server", "--listen", "stdio://", "-c", "features.rollout_budget={" + limit + "}",
    "-c", 'web_search="disabled"', "-c", 'shell_environment_policy.inherit="none"',
    "-c", "features.shell_tool=" + shell, ...off.flatMap(name => ["-c", "features." + name + "=false"])];
}

// The multi_agent flags alone can leave delegation available.
const restricted = [["features", "view_image"], ["features", "goals"], ["agents", "enabled"]];
export function restrictedArgs(...settings) {
  return [...baseArgs(), ...settings, ...restrictedFlags()];
}

const restrictedFlags = () => restricted.flatMap(([section, key]) => ["-c", section + "." + key + "=false"]);
export function confinedArgs() { return [...serverArgs(true), ...restrictedFlags()]; }

export function restrictedConfiguration(c) {
  configuration(c, false);
  restrictedFeatures(c);
}

export function restrictedFeatures(c) {
  check(restricted.every(([section, key]) => c[section]?.[key] === false));
}

export function configuration(c, workspace) {
  check(c.web_search === "disabled" && same(c.features?.rollout_budget, budget)
    && c.features.shell_tool === workspace && off.every(name => c.features[name] === false));
  if (!workspace) {
    // The native client expands unset fields to null.
    const { inherit, ...rest } = c.shell_environment_policy;
    const defaults = ["exclude", "experimental_use_profile", "filters", "ignore_default_excludes", "include_only", "set"];
    check(inherit === "none" && Object.entries(rest).every(([key, value]) => defaults.includes(key) && value === null));
  }
  check(c.chatgpt_base_url == null || ["https://chatgpt.com/backend-api", "https://chatgpt.com/backend-api/"].includes(c.chatgpt_base_url));
  check(c.model_provider == null || c.model_provider === "openai");
  check(c.forced_login_method == null || c.forced_login_method === "chatgpt");
  for (const key of ["mcp_servers", "hooks", "model_providers", "notify",
    "openai_base_url", "developer_instructions", "instructions", "model_instructions_file"])
    check(c[key] == null || same(c[key], {}));
}

function pilotSettings(r, cwd) {
  const t = r.thread;
  // Older servers can silently ignore the request. Require the server's acknowledgment.
  check(r.isolatedDynamicTools === true);
  check(t.gitInfo == null && r.cwd === cwd && r.modelProvider === "openai"
    && r.approvalPolicy === "never" && r.sandbox.type === "readOnly" && r.sandbox.networkAccess === false
    && empty(r.instructionSources) && (empty(r.runtimeWorkspaceRoots) || same(r.runtimeWorkspaceRoots, [cwd])));
  check(t.parentThreadId == null && t.forkedFromId == null && t.attachedToThreadId == null
    && (t.sessionId === undefined || t.sessionId === t.id) && (t.model === undefined || t.model === r.model)
    && (t.reasoningEffort === undefined || t.reasoningEffort === r.reasoningEffort));
  return configuredSettings(r);
}

export function ambient(method, params) {
  if (method === "deprecationNotice") return typeof params.summary === "string"
    && (params.details == null || typeof params.details === "string");
  if (method === "warning") return typeof params.message === "string"
    && params.message.startsWith("Under-development features enabled: rollout_budget.");
  return ["account/rateLimits/updated", "remoteControl/status/changed"].includes(method);
}

// Only for an independently sealed disposable root and a fresh server.
// Creation can be announced before its reply. Require both before lookup,
// then use only the ID checked against the full, unchanged project record.
export function projectBinding(cwd, prefix, send, ready) {
  const create = prefix + "-create";
  const params = { name: "fixture", roots: [{ path: cwd }], metadata: {}, idempotencyKey: prefix };
  let created, announced, lookup, done = false;
  send({ id: create, method: "project/create", params: structuredClone(params) });
  return function receive(message) {
    check(!done);
    if (lookup) {
      check(same(message, { id: lookup.id, result: { project: created } }));
      done = true;
      return ready(created.id, lookup, message);
    }
    if (message.method === "project/changed") {
      const { projectId } = message.params;
      check(!announced && identityId(projectId) && sameServerMessage(message, {
        method: "project/changed", params: { projectId, changeType: "created" },
      }));
      announced = projectId;
    } else {
      const project = message.result.project;
      const { id, createdAt, updatedAt } = project;
      check(!created && identityId(id) && Number.isSafeInteger(createdAt) && createdAt >= 0 && updatedAt === createdAt);
      check(same(message, { id: create, result: { project: {
        id, createdAt, updatedAt, name: params.name, roots: params.roots, metadata: {}, recencyAt: null,
      } } }));
      created = project;
    }
    if (created && announced) {
      check(created.id === announced);
      lookup = { id: prefix + "-project", method: "project/read", params: { projectId: created.id } };
      send(lookup);
    }
  };
}

// One outstanding request. Keep only project, thread and readiness messages for workspace
// attribution. Account and configuration replies never leave the client.
export function preflight(cwd, send, report, workspace = null) {
  let waiting, sequence = 0, thread, announced, binding;
  const environments = workspace ? workspaceParams(cwd, workspace.attempt).environments : [];
  const session = [];
  function ask(method, params, tag) {
    report.stage = method;
    const id = workspace ? workspace.attempt + "-" + workspace.worker + "-" + (tag ?? method) : ++sequence;
    const request = { id, method, params };
    waiting = { method, id, tag };
    if (tag) session.push(request);
    send(request);
  }
  ask("initialize", { clientInfo, capabilities: { experimentalApi: true } });

  function reply(message) {
    const { id, result: r } = message;
    check(waiting && id === waiting.id && r && same(message, { id, result: r }));
    if (workspace && ["mcpServerStatus/list", "hooks/list"].includes(waiting.method))
      check(r.threadId === undefined || r.threadId === thread.id);
    if (waiting.method === "environment/status") check(readyEnvironment(r));
    if (waiting.tag) session.push(message);
    switch (waiting.method) {
      case "initialize":
        check(r.platformOs === (process.platform === "win32" ? "windows" : "linux"));
        send({ method: "initialized" });
        return ask("account/read", { refreshToken: false });
      case "account/read":
        check(r.account?.type === "chatgpt" && r.requiresOpenaiAuth === true);
        return ask("config/read", { includeLayers: false, cwd });
      case "config/read":
        if (workspace) {
          configuration(r.config, true);
          waiting = null;
          binding = projectBinding(cwd, workspace.attempt + "-" + workspace.worker, send, (projectId, lookup, found) => {
            binding = null;
            session.push(lookup, found);
            ask("thread/start", startParams(cwd, projectId, workspace.requested, workspace.attempt), "start");
          });
          return;
        }
        restrictedConfiguration(r.config);
        return ask("thread/start", { cwd, ephemeral: true, runtimeWorkspaceRoots: [cwd], isolatedDynamicTools: true,
          baseInstructions: "This is a synthetic test.", developerInstructions: "Follow the user request within the supplied tools.",
          approvalPolicy: "never", sandbox: "read-only", modelProvider: "openai", dynamicTools: [tool], environments: [] });
      case "thread/start":
        thread = r.thread;
        check(freshThread(thread, cwd, environments));
        if (workspace) {
          waiting = null;
          return;
        }
        Object.assign(report, pilotSettings(r, cwd));
        return ask("mcpServerStatus/list", { threadId: thread.id });
      case "mcpServerStatus/list":
        check(empty(r.data) && r.nextCursor === null);
        return ask("hooks/list", { threadId: thread.id });
      case "hooks/list": {
        const [group] = r.data;
        check(same(announced, thread) && Array.isArray(r.data) && r.data.length === 1 && group.cwd === cwd
          && empty(group.hooks) && empty(group.warnings) && empty(group.errors));
        if (workspace) return ask("environment/status", { environmentId: environments[0].environmentId }, "status");
        break;
      }
      case "environment/status": break;
      default: throw new Error();
    }
    waiting = null;
    return { threadId: thread.id, session, nextId: sequence + 1 };
  }

  return function receive(message) {
    const { id, method, params, result, error, jsonrpc } = message;
    check(jsonrpc === undefined && error === undefined);
    if (binding) return binding(message);
    if (method === undefined) return reply(message);
    check(id === undefined && result === undefined);
    if (workspace) {
      check(thread && !waiting && !announced && announcesThread(message, thread));
      announced = thread;
      session.push(message);
      return ask("mcpServerStatus/list", { threadId: thread.id });
    }
    if (ambient(method, params)) return;
    if (method === "thread/status/changed") {
      check(thread && params.threadId === thread.id && idle(params.status));
      return;
    }
    check(method === "thread/started" && !announced && freshThread(params.thread, cwd, environments));
    check(thread || waiting.method === "thread/start");
    announced = params.thread;
  };
}
