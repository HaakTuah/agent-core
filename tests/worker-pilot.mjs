// #2541. One owner-started synthetic session. No staged brief, reader or standing.
// Last line: yes
// Done: Withhold the assignment unless the client reports ChatGPT, the required restrictions and budget,
// and an idle, fresh read-only fixture thread with no selected environment, tool network, hook or MCP server.
// Bind every reply and turn snapshot to the fresh assignment. Refuse any controller action except one
// matching stamp. Reject success unless the same thread and turn show unflagged activity, assignment,
// stamp, returned receipt, positive usage, completion and return to idle, with a clean client exit,
// verified fixture and successful cleanup.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDeepStrictEqual as same } from "node:util";
import { ownText } from "../scripts/own-read.mjs";
import { installed, readAppServer } from "../scripts/qualify-local-codex.mjs";
import { entryProblem } from "../scripts/qualify-local.mjs";
import { guardProcess, guardedEnv } from "../scripts/revision.mjs";
import { started } from "../scripts/started.mjs";
import { threadWireTotal } from "../scripts/usage.mjs";
import { core } from "./qualify-local-fixture.mjs";
import { ambient, preflight, restrictedArgs } from "./worker-client.mjs";
import { TURN_MESSAGES, turnRequest, usageEvidence, validId, watchTurn } from "./worker-turn.mjs";
guardProcess();

const windows = process.platform === "win32";
const scope = "Synthetic controller stamp only. No shell, hooks, project behaviour, staged verdict or release credit.";
const empty = a => same(a, []);
const nonce = () => randomBytes(12).toString("hex");
function requireThat(ok) { if (!ok) throw new Error(); }

// RequestId is a string or integer. Check only the envelope's number, before
// dispatch, without changing any payload (including separately read usage).
function checkWireId(id, line) {
  if (typeof id !== "number") return;
  const wire = JSON.parse(line, (key, value, context) => key === "id" ? context.source : value);
  requireThat(Number.isSafeInteger(id) && wire.id === String(id));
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
  return { brief, stamp, check, matches: p => p.tool === "stamp" && p.namespace == null && same(p.arguments, { mark }) };
}

function session(cwd, send, end, report) {
  const job = fixture(cwd);
  const turn = watchTurn(report.usageEvidence, job.brief);
  const pending = [];
  const completed = new Map();
  let threadId, requestId, user, callId, result, answered;
  const setup = preflight(cwd, send, report);
  function prepare(message) {
    const ready = setup(message);
    if (!ready) return;
    threadId = ready.threadId;
    requestId = ready.nextId;
    requireThat(empty(fs.readdirSync(cwd)));
    report.submitted = true;
    report.usageEvidence.state = "unknown";
    report.stage = "turn/start";
    send(turnRequest(requestId, threadId, job.brief));
  }

  // This direct request supplies no client IDs or parent. Check v2 TurnItemsView
  // on every snapshot. Older messages can omit the view and echo only some items.
  function snapshot(value, atEnd) {
    try {
      requireThat(Array.isArray(value.items) && value.clientTurnId == null
        && (value.rootTurnId === undefined || value.rootTurnId === value.id));
      switch (value.itemsView) {
        case undefined: break;
        case "notLoaded": return requireThat(empty(value.items));
        case "summary":
          if (atEnd) return requireThat(same(value.items, [answered]));
          break;
        case "full":
          if (atEnd) requireThat(value.items.length === completed.size);
          break;
        default: throw new Error();
      }
      const seen = new Set();
      for (const item of value.items) {
        requireThat(!seen.has(item.id));
        if (item.type === "userMessage") requireThat(item.clientId == null);
        else requireThat(atEnd && same(completed.get(item.id), item));
        seen.add(item.id);
      }
    } catch (error) {
      Object.assign(report.usageEvidence, usageEvidence(true));
      throw error;
    }
  }

  function itemEvent(item, complete) {
    requireThat(validId(item.id) && !completed.has(item.id));
    if (complete) completed.set(item.id, item);
    if (item.type === "reasoning") return;
    if (item.type === "userMessage") {
      requireThat(!user && item.clientId == null);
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
      answered = item;
      report.stage = "completion";
    }
  }

  function event(method, p, id) {
    if (id !== undefined) {
      requireThat(turn.active && method === "item/tool/call" && (Number.isSafeInteger(id) || validId(id)) && !result
        && callId && p.callId === callId && job.matches(p));
      report.stage = "stamp result";
      result = job.stamp();
      send({ id, result: { success: true, contentItems: result } });
      return;
    }
    if (method === "item/started" || method === "item/completed") return itemEvent(p.item, method === "item/completed");
    if (method === "turn/completed") {
      turn.complete(p.turn, answered);
      report.stage = "client exit";
      return end();
    }
    requireThat(["item/agentMessage/delta", "item/reasoning/summaryTextDelta", "item/reasoning/summaryPartAdded",
      "item/reasoning/textDelta"].includes(method));
  }

  function receive(message, line) {
    checkWireId(message.id, line);
    if (!report.submitted) return prepare(message);
    const { id, method, result: response, params, error, jsonrpc } = message;
    requireThat(jsonrpc === undefined && error === undefined);
    if (method === undefined) {
      requireThat(id === requestId && report.stage === "turn/start"
        && same(message, { id, result: { turn: response.turn } }));
      snapshot(response.turn, false);
      turn.start(response.turn);
      report.stage = "assignment";
      for (const notification of pending) receive(notification);
      pending.length = 0;
      return;
    }
    requireThat(response === undefined && (id === undefined || method === "item/tool/call"));
    if (ambient(method, params)) return;
    requireThat(threadId && params.threadId === threadId);
    if (method === "thread/status/changed") return turn.status(params.status, report.submitted, answered);
    if (method === "serverRequest/resolved") return;
    if (method === "turn/started" || method === "turn/completed") {
      requireThat(same(params, { threadId, turn: params.turn }));
      snapshot(params.turn, method === "turn/completed");
    }
    // #3048. Only these two starts can race the reply. Require activity at
    // arrival, then apply the normal checks against the actual turn in order.
    if (report.stage === "turn/start") {
      requireThat(turn.active);
      if (!pending.length) requireThat(method === "turn/started");
      else requireThat(pending.length === 1 && method === "item/started" && params.item.type === "userMessage");
      pending.push(message);
      return;
    }
    turn.attribute(method, params);
    if (method === "turn/started") return;
    if (method === "thread/tokenUsage/updated") {
      requireThat(user);
      return turn.count(threadWireTotal(line));
    }
    if (method === "error") {
      report.failure = failure(params.error?.codexErrorInfo);
      throw new Error();
    }
    event(method, params, id);
  }
  function finish() {
    const { turnId, usage } = turn.finish();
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

function observe(child, cwd, report) {
  return new Promise(resolve => {
    let stopped = false;
    function stop() {
      if (stopped) return;
      stopped = true;
      child.kill("SIGKILL");
    }
    const timer = setTimeout(() => { report.failure = "timeout"; stop(); }, 90000);
    for (const stream of [child, child.stdin, child.stdout]) stream.on("error", stop);
    const write = msg => child.stdin.write(JSON.stringify(msg) + "\n");
    const protocol = session(cwd, write, () => child.stdin.end(), report);
    const output = readAppServer(child.stdout, TURN_MESSAGES, protocol.receive, () => stopped, stop);
    child.on("close", code => {
      clearTimeout(timer);
      try {
        requireThat(code === 0 && !stopped && output.ended && output.complete());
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
  return launch(client, restrictedArgs(), { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
}

export async function pilot({ launch, client, revision, temp }) {
  const report = { scope, revision, status: "unknown", stage: "native client and checkout",
    submitted: false, usageEvidence: usageEvidence(false) };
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
  if (outcome.status === "observed") delete outcome.usageEvidence;
  return outcome;
}

// Resolve only the native executable. Never start an npm wrapper or command interpreter.
export function windowsClients(base, arch) {
  const cpu = { x64: "x86_64", arm64: "aarch64" }[arch];
  if (!cpu || !base || !/^[a-z]:[\\/]/iu.test(base)) return [];
  const packages = path.win32.join(base, "npm/node_modules/@openai");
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
