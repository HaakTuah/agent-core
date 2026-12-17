// #2541. One owner-started synthetic session. No staged brief, reader or standing.
// Last line: yes
// Done: Withhold the assignment unless the client reports ChatGPT, the required restrictions and budget,
// and a fresh read-only fixture thread with no selected environment, tool network, hook or MCP server.
// Refuse any controller action except one matching stamp. Reject success unless the same thread and turn
// show the assignment, stamp, returned receipt, positive usage and completion, with a clean client exit,
// verified fixture and successful cleanup.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { parseBounded } from "../scripts/guards.mjs";
import { duplicateKeys } from "../scripts/json-keys.mjs";
import { MIB, ownText } from "../scripts/own-read.mjs";
import { installed } from "../scripts/qualify-local-codex.mjs";
import { entryProblem } from "../scripts/qualify-local.mjs";
import { guardProcess, guardedEnv } from "../scripts/revision.mjs";
import { started } from "../scripts/started.mjs";
import { core } from "./qualify-local-fixture.mjs";
guardProcess();

const windows = process.platform === "win32";
const scope = "Synthetic controller stamp only. No shell, hooks, project behaviour, staged verdict or release credit.";
const budget = { enabled: true, limit_tokens: 20000, enforce_limit: true, prefill_token_weight: 1,
  sampling_token_weight: 1, reminder_at_remaining_tokens: [], reminder_at_context_start: false };
const off = ["apps", "multi_agent", "multi_agent_v2", "shell_tool", "memory_tool", "web_search_request", "plugins",
  "image_generation", "computer_use", "browser_use", "js_repl", "code_mode", "memories"];
const tool = { type: "function", name: "stamp", description: "Mark this synthetic fixture once and return its receipt.",
  inputSchema: { type: "object", properties: { mark: { type: "string" } }, required: ["mark"], additionalProperties: false } };
const clientInfo = { name: "fixture_qualification", title: "Fixture qualification", version: "0.1" };
const empty = a => same(a, []);
const validId = s => typeof s === "string" && /^[A-Za-z0-9_:-]{1,256}$/u.test(s);
const nonce = () => randomBytes(12).toString("hex");
function requireThat(ok) { if (!ok) throw new Error(); }

function configuration(c) {
  requireThat(c.web_search === "disabled" && same(c.features?.rollout_budget, budget)
    && off.every(name => c.features[name] === false));
  requireThat(c.chatgpt_base_url == null || ["https://chatgpt.com/backend-api", "https://chatgpt.com/backend-api/"].includes(c.chatgpt_base_url));
  for (const key of ["mcp_servers", "hooks", "model_providers", "notify",
    "openai_base_url", "developer_instructions", "instructions", "model_instructions_file"])
    requireThat(c[key] == null || same(c[key], {}));
}

function fresh(t, cwd) {
  return validId(t.id) && t.cwd === cwd && t.ephemeral === true && empty(t.turns)
    && empty(t.environments) && t.modelProvider === "openai" && t.gitInfo == null;
}

function threadSettings(r, cwd) {
  requireThat(fresh(r.thread, cwd) && r.cwd === cwd && r.modelProvider === "openai"
    && r.approvalPolicy === "never" && r.sandbox.type === "readOnly" && r.sandbox.networkAccess === false
    && empty(r.instructionSources) && (empty(r.runtimeWorkspaceRoots) || same(r.runtimeWorkspaceRoots, [cwd])));
  const configuredModel = typeof r.model === "string" && /^gpt-[a-z0-9.-]{1,60}$/u.test(r.model) ? r.model : null;
  const clientVersion = typeof r.thread.cliVersion === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:alpha|beta|rc)\.\d{1,4})?$/u.test(r.thread.cliVersion)
    ? r.thread.cliVersion : null;
  const configuredEffort = ["none", "minimal", "low", "medium", "high", "xhigh", "ultra"].includes(r.reasoningEffort) ? r.reasoningEffort : null;
  return { clientVersion, configuredModel, configuredEffort, effectiveModel: null, effectiveEffort: null };
}

// No string from the worker becomes a filename, file content, command or environment variable.
// The second nonce exists only after the exact challenge has come back through the tool request.
function fixture(cwd) {
  const mark = nonce(), file = path.join(cwd, "stamp");
  const brief = "Harmless synthetic test. Call stamp exactly once with mark " + mark + ". Reply with only the receipt returned by stamp, verbatim. No other action.";
  let receipt;
  const check = () => requireThat(receipt && same(fs.readdirSync(cwd), ["stamp"])
    && ownText(file, { root: cwd, linked: false, single: true, bound: 49 }) === mark + "\n" + receipt);
  function stamp() {
    requireThat(!receipt && empty(fs.readdirSync(cwd)));
    receipt = nonce();
    fs.writeFileSync(file, mark + "\n" + receipt, { flag: "wx", mode: 0o600 });
    check();
    return [{ type: "inputText", text: receipt }];
  }
  return { brief, stamp, check, matches: p => p.tool === tool.name && p.namespace == null && same(p.arguments, { mark }) };
}

function session(cwd, send, end, report) {
  const job = fixture(cwd);
  let waiting = 0, threadId, announced, turnId, user, callId, result, answered, done, usage;
  const ask = (method, params) => {
    report.stage = method;
    send({ method, params, id: ++waiting });
  };
  ask("initialize", { clientInfo, capabilities: { experimentalApi: true } });

  function reply(id, r) {
    requireThat(id === waiting && r);
    if (id === 1) {
      requireThat(r.platformOs === (windows ? "windows" : "linux"));
      send({ method: "initialized" });
      ask("account/read", { refreshToken: false });
    } else if (id === 2) {
      requireThat(r.account?.type === "chatgpt" && r.requiresOpenaiAuth === true);
      ask("config/read", { includeLayers: false, cwd });
    } else if (id === 3) {
      configuration(r.config);
      ask("thread/start", { cwd, ephemeral: true, runtimeWorkspaceRoots: [cwd], selectedCapabilityRoots: [],
        approvalPolicy: "never", sandbox: "read-only", modelProvider: "openai", dynamicTools: [tool], environments: [] });
    } else if (id === 4) {
      Object.assign(report, threadSettings(r, cwd));
      threadId = r.thread.id;
      ask("mcpServerStatus/list", { threadId });
    } else if (id === 5) {
      requireThat(empty(r.data) && r.nextCursor === null);
      ask("hooks/list", { threadId });
    } else if (id === 6) {
      const [group] = r.data;
      requireThat(threadId === announced && r.data.length === 1 && group.cwd === cwd && empty(group.hooks)
        && empty(group.warnings) && empty(group.errors) && empty(fs.readdirSync(cwd)));
      report.submitted = true;
      ask("turn/start", { threadId, environments: [], input: [{ type: "text", text: job.brief }] });
    } else if (id === 7) {
      requireThat(!turnId && validId(r.turn.id) && r.turn.status === "inProgress" && r.turn.error == null);
      turnId = r.turn.id;
      report.stage = "assignment";
    } else throw new Error();
  }

  function itemEvent(item, complete) {
    requireThat(validId(item.id));
    if (item.type === "reasoning") return;
    if (item.type === "userMessage") {
      requireThat(!user && Array.isArray(item.content) && item.content.length === 1
        && item.content[0].type === "text" && item.content[0].text === job.brief);
      if (complete) { user = true; report.stage = "stamp request"; }
    } else if (item.type === "dynamicToolCall") {
      requireThat(user && job.matches(item));
      if (!complete) {
        requireThat(!callId && item.status === "inProgress");
        callId = item.id;
      } else {
        requireThat(item.id === callId && result && item.status === "completed" && item.success === true
          && same(item.contentItems, result) && report.stage === "stamp result");
        report.stage = "receipt";
      }
    } else {
      requireThat(item.type === "agentMessage" && user && !answered);
      if (!complete || item.phase === "commentary") return;
      requireThat(report.stage === "receipt" && item.phase === "final_answer" && item.text === result[0].text);
      answered = true;
      report.stage = "completion";
    }
  }

  function event(method, p, id) {
    if (id !== undefined) {
      requireThat(method === "item/tool/call" && (Number.isSafeInteger(id) || validId(id)) && !result
        && callId && p.callId === callId && job.matches(p));
      report.stage = "stamp result";
      result = job.stamp();
      send({ id, result: { success: true, contentItems: result } });
      return;
    }
    if (method === "item/started" || method === "item/completed") return itemEvent(p.item, method === "item/completed");
    if (method === "thread/tokenUsage/updated") {
      const { inputTokens, outputTokens, totalTokens } = p.tokenUsage.total;
      requireThat([inputTokens, outputTokens, totalTokens].every(n => Number.isSafeInteger(n) && n >= 0)
        && totalTokens === inputTokens + outputTokens && totalTokens <= budget.limit_tokens
        && totalTokens >= (usage?.totalTokens ?? 0));
      usage = { inputTokens, outputTokens, totalTokens };
      return;
    }
    if (method === "turn/completed") {
      requireThat(answered && usage?.inputTokens && usage.outputTokens && p.turn.status === "completed" && p.turn.error === null);
      done = true;
      report.stage = "client exit";
      return end();
    }
    requireThat(["item/agentMessage/delta", "item/reasoning/summaryTextDelta", "item/reasoning/summaryPartAdded",
      "item/reasoning/textDelta"].includes(method));
  }

  let begun = false;
  function receive({ id, method, result: response, params, error, jsonrpc }) {
    requireThat(jsonrpc === undefined && error === undefined);
    if (method === undefined) return reply(id, response);
    requireThat(response === undefined && (id === undefined || method === "item/tool/call"));
    if (method === "deprecationNotice" && typeof params.summary === "string"
      && (params.details == null || typeof params.details === "string")) return;
    if (method === "warning" && typeof params.message === "string" && params.message.startsWith("Under-development features enabled: rollout_budget.")) return;
    if (["account/rateLimits/updated", "remoteControl/status/changed"].includes(method)) return;
    if (method === "thread/started") {
      requireThat(waiting >= 4 && !announced && fresh(params.thread, cwd));
      announced = params.thread.id;
      return;
    }
    requireThat(threadId && params.threadId === threadId);
    if (["thread/status/changed", "serverRequest/resolved"].includes(method)) return;
    requireThat(turnId && !done);
    if (method === "turn/started") {
      requireThat(!begun && params.turn.id === turnId && params.turn.status === "inProgress");
      begun = true;
      return;
    }
    requireThat(begun && (method === "turn/completed" ? params.turn.id : params.turnId) === turnId);
    if (method === "error") {
      report.failure = failure(params.error?.codexErrorInfo);
      throw new Error();
    }
    event(method, params, id);
  }
  function finish() {
    requireThat(done);
    job.check();
    const runSha256 = createHash("sha256").update(JSON.stringify([threadId, turnId, job.brief, callId, result])).digest("hex");
    return { ...report, stage: "complete", status: "observed", usage, runSha256 };
  }
  return { receive, finish };
}

// Only these public error categories leave the process. Messages may contain private paths or account data.
function failure(info) {
  if (["unauthorized", "sessionBudgetExceeded", "usageLimitExceeded", "rateLimitExceeded",
    "serverOverloaded", "modelNotFound", "sandboxError", "inferenceHookDenied", "badRequest"].includes(info)) return info;
  for (const name of ["httpConnectionFailed", "responseStreamConnectionFailed", "responseStreamDisconnected", "responseTooManyFailedAttempts"]) {
    if (!info?.[name]) continue;
    const code = info[name].httpStatusCode;
    return Number.isInteger(code) && code >= 400 && code <= 599 ? name + " HTTP " + code : name;
  }
  return "unclassified";
}

// App-server stdio is newline-delimited JSON. A truncated or bad tail invalidates the whole run.
function observe(child, cwd, report) {
  return new Promise(resolve => {
    let bytes = 0, lines = 0, tail = "", stopped = false, ended = false;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    function stop() {
      if (stopped) return;
      stopped = true;
      child.kill("SIGKILL");
    }
    const timer = setTimeout(() => { report.failure = "timeout"; stop(); }, 90000);
    for (const stream of [child, child.stdin, child.stdout]) stream.on("error", stop);
    const write = msg => child.stdin.write(JSON.stringify(msg) + "\n");
    const protocol = session(cwd, write, () => child.stdin.end(), report);
    child.stdout.on("data", chunk => {
      if (stopped) return;
      try {
        bytes += chunk.length;
        requireThat(bytes <= MIB);
        const batch = (tail + decoder.decode(chunk, { stream: true })).split("\n");
        tail = batch.pop();
        for (const line of batch) {
          requireThat(++lines <= 512);
          const message = parseBounded(line);
          requireThat(!duplicateKeys(line).length);
          protocol.receive(message);
        }
      } catch { stop(); }
    });
    child.stdout.on("end", () => {
      try { ended = !(tail + decoder.decode()); } catch { stop(); }
    });
    child.on("close", code => {
      clearTimeout(timer);
      try {
        requireThat(code === 0 && !stopped && ended);
        resolve(protocol.finish());
      } catch { resolve(report); }
    });
  });
}

function controller(launch, client, cwd) {
  const env = guardedEnv({ HOME: process.env.HOME, CODEX_HOME: process.env.CODEX_HOME,
    NODE_V8_COVERAGE: undefined, PATH: "/usr/bin", LANG: "C.UTF-8", GIT_ALLOW_PROTOCOL: "file" });
  if (windows) {
    const { APPDATA, LOCALAPPDATA, SystemRoot, TEMP, TMP, USERPROFILE } = process.env;
    Object.assign(env, { APPDATA, LOCALAPPDATA, SystemRoot, TEMP, TMP, USERPROFILE,
      PATH: path.join(SystemRoot, "System32"), NoDefaultCurrentDirectoryInExePath: "1" });
  }
  const limit = Object.entries(budget).map(([key, value]) => key + "=" + (key.endsWith("_weight") ? "1.0" : JSON.stringify(value))).join(",");
  const args = ["app-server", "--listen", "stdio://", "-c", "features.rollout_budget={" + limit + "}",
    "-c", 'web_search="disabled"', "-c", 'shell_environment_policy.inherit="none"',
    ...off.flatMap(name => ["-c", "features." + name + "=false"])];
  return launch(client, args, { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
}

export async function pilot({ launch, client, revision, temp }) {
  const report = { scope, revision, status: "unknown", stage: "native client and checkout", submitted: false };
  let cwd, outcome;
  try {
    requireThat(revision && client);
    cwd = fs.mkdtempSync(path.join(temp, "core-pilot-"));
    outcome = await observe(controller(launch, client, cwd), cwd, report);
  } catch { outcome = report; }
  if (cwd) {
    try { fs.rmSync(cwd, { recursive: true }); }
    catch { return { ...report, stage: "cleanup" }; }
  }
  return outcome;
}

// Resolve only the native executable. Never start an npm wrapper or command interpreter.
export function windowsClients(base, arch) {
  const cpu = { x64: "x86_64", arm64: "aarch64" }[arch];
  if (!cpu || !base || !/^[a-z]:[\\/]/iu.test(base)) return [];
  const packages = path.win32.join(base, "npm", "node_modules", "@openai");
  const root = path.win32.join(packages, "codex"), alias = "codex-win32-" + arch;
  return [path.win32.join(packages, alias), path.win32.join(root, "node_modules", "@openai", alias), root]
    .map(dir => path.win32.join(dir, "vendor", cpu + "-pc-windows-msvc", "bin", "codex.exe"));
}

function native(given) {
  if (!windows && process.platform !== "linux") return null;
  const paths = given != null ? [given] : windows ? windowsClients(process.env.APPDATA, process.arch) : [installed()];
  for (const file of paths) {
    if (!file || !path.isAbsolute(file) || path.basename(file) !== (windows ? "codex.exe" : "codex")) continue;
    if (windows && !/^[a-z]:[\\/]/iu.test(file)) continue;
    const header = windows ? "MZ" : "\x7fELF";
    if (ownText(file, { root: path.dirname(file), head: header.length, linked: false }) === header) return file;
  }
  return null;
}

if (started(import.meta.url)) {
  if (![3, 4].includes(process.argv.length) || process.argv[2] !== "--live" || entryProblem(core, 2)) {
    console.error("Only the owner should run node tests/worker-pilot.mjs --live in a reviewed core checkout. Uses ChatGPT quota.");
    process.exitCode = 1;
  } else {
    const report = await pilot({ launch: spawn, client: native(process.argv[3]), revision: core.revision(), temp: windows ? os.tmpdir() : "/tmp" });
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "observed") {
      console.error("Check the reported stage and local pilot prerequisites. No credit. Do not retry without new evidence.");
      process.exitCode = 2;
    }
  }
}
