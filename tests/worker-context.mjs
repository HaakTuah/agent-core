// #2541. Pre-brief checks shared with the synthetic model pilot.
// Last line: yes
// Done: Require one matching app-server project, new thread and empty history
// at the sealed checkout before simulated delivery. Never infer execution settings.
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { idle, validId } from "./worker-turn.mjs";

function check(ok) { if (!ok) throw new Error(); }

export function freshThread(t, cwd) {
  return validId(t.id) && idle(t.status) && t.cwd === cwd && t.ephemeral === true && same(t.turns, [])
    && same(t.environments, []) && t.modelProvider === "openai";
}

export function configuredSettings(r) {
  const configuredModel = typeof r.model === "string" && /^gpt-[a-z0-9.-]{1,60}$/u.test(r.model) ? r.model : null;
  const clientVersion = typeof r.thread.cliVersion === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:alpha|beta|rc)\.\d{1,4})?$/u.test(r.thread.cliVersion)
    ? r.thread.cliVersion : null;
  const configuredEffort = ["none", "minimal", "low", "medium", "high", "xhigh", "ultra"].includes(r.reasoningEffort) ? r.reasoningEffort : null;
  return { clientVersion, configuredModel, configuredEffort, effectiveModel: null, effectiveEffort: null };
}

// Keep the outgoing parameters in the trace. A response alone cannot tell us
// which overrides were sent or whether an empty history was requested.
export function startParams(cwd, projectId, { model, effort, stamp }) {
  return {
    projectId, cwd, ephemeral: true, historyMode: "legacy", runtimeWorkspaceRoots: [cwd],
    environments: [], selectedCapabilityRoots: [], modelProvider: "openai", model, allowProviderModelFallback: false,
    ...(stamp ? { dynamicTools: [{ type: "function", name: "stamp", description: "Return a synthetic receipt.",
      inputSchema: { type: "object", properties: { mark: { type: "string" } }, required: ["mark"], additionalProperties: false } }] } : {}),
    approvalPolicy: "never", sandbox: "workspace-write", config: {
      model_reasoning_effort: effort,
      sandbox_workspace_write: { network_access: false, exclude_slash_tmp: true, exclude_tmpdir_env_var: true },
    },
  };
}

function checkThread(thread, cwd, gitInfo, projectId, settings) {
  check(freshThread(thread, cwd) && thread.projectId === projectId && same(thread.gitInfo, gitInfo));
  check(thread.sessionId === thread.id && thread.source === "appServer" && thread.canAcceptDirectInput === true
    && thread.forkedFromId === null && thread.parentThreadId === null && thread.attachedToThreadId === null
    && thread.historyMode === "legacy" && thread.preview === "");
  check(thread.model === settings.configuredModel && thread.reasoningEffort === settings.configuredEffort);
}

function checkStart(r, cwd, requested) {
  const settings = configuredSettings(r);
  check(settings.clientVersion && settings.configuredModel && settings.configuredEffort
    && settings.configuredModel === requested.model && settings.configuredEffort === requested.effort);
  check(r.cwd === cwd && same(r.runtimeWorkspaceRoots, [cwd]) && same(r.instructionSources, [path.join(cwd, "AGENTS.md")]));
  check(r.modelProvider === "openai" && r.approvalPolicy === "never" && r.approvalsReviewer === "user"
    && same(r.activePermissionProfile, { id: ":workspace", extends: null })
    && same(r.sandbox, { type: "workspaceWrite", writableRoots: [], networkAccess: false,
      excludeSlashTmp: true, excludeTmpdirEnvVar: true }));
  return { requestedModel: requested.model, requestedEffort: requested.effort, ...settings };
}

export const SETUP_LIMIT = 7;

// A rejected exchange can still advertise valid IDs. Collect each role
// across the stream before checking shape or order. Repetition within a role
// is expected. A collision across roles or with a prior attempt is not.
function reserveSession(messages, worker, reserve) {
  let fresh = reserve(worker);
  check(Array.isArray(messages) && messages.length <= SETUP_LIMIT);
  const projects = new Set(), threads = new Set();
  for (const message of messages) {
    for (const body of [message?.params, message?.result]) {
      const thread = body?.thread;
      for (const id of [body?.projectId, body?.project?.id, thread?.projectId])
        if (id != null) projects.add(id);
      for (const id of [body?.threadId, thread?.id, thread?.sessionId, thread?.parentThreadId,
        thread?.attachedToThreadId, thread?.forkedFromId])
        if (id != null) threads.add(id);
    }
  }
  for (const id of [...projects, ...threads]) if (!reserve(id)) fresh = false;
  check(fresh && projects.size === 1 && threads.size === 1 && messages.length === SETUP_LIMIT);
}

// Narrow experimental app-server v2 exchange on one worker stream. The project
// response must resolve the assignment to the exact independently sealed root.
// Start/announcement always have empty turns, so also read legacy history.
export function readSession(messages, { attempt, worker, cwd, gitInfo, requested, reserve }) {
  reserveSession(messages, worker, reserve);
  const [lookup, found, start, reply, announcement, read, history] = messages;
  const project = found.result.project;
  const r = reply.result, thread = r.thread;
  const prefix = attempt + "-" + worker;
  check(typeof project.id === "string" && same(project.roots, [{ path: cwd }]));
  check(same(lookup, { id: prefix + "-project", method: "project/read", params: { projectId: project.id } }));
  check(same(found, { id: lookup.id, result: { project } }));
  check(same(start, { id: prefix + "-start", method: "thread/start", params: startParams(cwd, project.id, requested) }));
  check(same(reply, { id: start.id, result: r }));
  const settings = checkStart(r, cwd, requested);
  checkThread(thread, cwd, gitInfo, project.id, settings);
  const { emittedAtMs, ...notification } = announcement;
  check(emittedAtMs === undefined || (Number.isSafeInteger(emittedAtMs) && emittedAtMs >= 0));
  check(same(notification, { method: "thread/started", params: { thread } }));
  check(same(read, { id: prefix + "-history", method: "thread/read", params: { threadId: thread.id, includeTurns: true } }));
  check(same(history, { id: read.id, result: { thread } }));
  return { threadId: thread.id, settings };
}
