// Codex discovery only (#2541). No turn, approval response, trust configuration or fallback outside the sandbox.
// Last line: yes
// Done: Refuse a second offline message budget after incomplete, failed, ended or already advanced setup.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { codexTemplate, hookDefinitions } from "./codex-hook-observations.mjs";
import { parseBounded } from "./guards.mjs";
import { fetchedBy } from "./hook-source.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { MIB } from "./own-read.mjs";
import { guardProcess, guardedEnv } from "./revision.mjs";
guardProcess();

const cwd = "/tmp/project", home = "/fixturehome";
// Isolated native discovery is limited to these reviewed declarations (#2541).
const reviewed = "bfc1c7cb96235ee00ca46ef7c2d110d04f89ce203ea45967e06095d5bc27512b";
const unavailable = detail => ({ status: "unavailable", detail, version: null });
const failed = detail => ({ status: "failed", detail, version: null });

export function reviewedKit(bytes) {
  return !!bytes && createHash("sha256").update(bytes).digest("hex") === reviewed;
}

function matches(hook, script) {
  return hook.type === "command" && typeof hook.command === "string" && typeof hook.commandWindows === "string"
    && !hook.command.startsWith("C:") && hook.commandWindows.startsWith("C:")
    && fetchedBy(hook.command) === script && fetchedBy(hook.commandWindows) === script;
}

// One relative handler path per declaration, only when both launchers fetch it
// from the expected copy. Callers parse the source and reject duplicate keys.
export function kitDeclarations(hooks, copy) {
  const saved = "scripts/work-saved.sh", tools = "scripts/tool-hooks.mjs";
  const expected = { SessionStart: [saved], PreToolUse: [tools, tools], Stop: [saved, tools] };
  if (Object.keys(hooks).length !== Object.keys(expected).length) return null;
  for (const [event, scripts] of Object.entries(expected)) {
    const pairs = hooks[event].flatMap(group => group.hooks);
    if (pairs.length !== scripts.length || !pairs.every((hook, i) => matches(hook, copy + scripts[i]))) return null;
  }
  return Object.values(expected).flat();
}

export function qualifyKit(text = codexTemplate) {
  const mismatch = { status: "failed", detail: "Check the five kit declarations and both sets of launcher commands." };
  try {
    const { hooks } = parseBounded(text);
    if (duplicateKeys(text).length || !kitDeclarations(hooks, "core/")) return mismatch;
    return { status: "passed", detail: "Five Unix and Windows command pairs match the kit forms and expected main script paths. Static check only." };
  } catch { return mismatch; }
}

// Only known system installation directories. A wrapper gets no interpreter inside the sandbox.
export function installed() {
  for (const dir of (process.env.PATH ?? "").split(":")) {
    if (!["/usr/bin", "/usr/local/bin", "/opt/codex/bin"].includes(dir)) continue;
    const file = dir + "/codex";
    try {
      fs.accessSync(file, fs.constants.X_OK);
      if (fs.lstatSync(file).isFile()) return file;
    } catch { /* No native executable here. */ }
  }
  return null;
}

// Private PID and network namespaces, no host home or writable bind. The unborn Git repository,
// declaration and user state disappear with the namespace, including on timeout or parent exit.
function sandbox(client, launch) {
  const args = [
    "--unshare-net", "--unshare-pid", "--unshare-ipc", "--die-with-parent", "--new-session", "--cap-drop", "ALL",
    "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
    "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
    "--ro-bind", "/usr/bin/git", "/usr/bin/git", "--ro-bind", client, "/client",
    "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", "--dir", home,
    "--dir", cwd + "/.git/objects", "--dir", cwd + "/.git/refs/heads", "--file", "4", cwd + "/.git/HEAD",
    "--dir", cwd + "/.codex", "--ro-bind-data", "3", cwd + "/.codex/hooks.json", "--chdir", cwd,
    "/client", "-c", "analytics.enabled=false", "app-server", "--listen", "stdio://",
  ];
  const env = guardedEnv({ NODE_V8_COVERAGE: undefined, PATH: "/usr/bin", HOME: home, CODEX_HOME: home, LANG: "C.UTF-8", GIT_ALLOW_PROTOCOL: "file" });
  return launch("/usr/bin/bwrap", args, { cwd: "/", env, stdio: ["pipe", "pipe", "ignore", "pipe", "pipe"] });
}

const clientInfo = { name: "kit-check", version: "1.0.0" };
const approvalPolicy = "on-request";
const emptyThread = t => t?.cwd === cwd && t.ephemeral === true && Array.isArray(t.turns) && t.turns.length === 0
  && typeof t.id === "string" && /^[a-zA-Z0-9_:-]{1,256}$/u.test(t.id);

function threadId({ thread, sandbox, cwd: root, approvalPolicy: policy }) {
  if (!emptyThread(thread) || root !== cwd || policy !== approvalPolicy
    || sandbox?.type !== "workspaceWrite" || sandbox.networkAccess !== false) throw new Error();
  return thread.id;
}

function clientVersion({ codexHome, platformOs, userAgent }) {
  if (codexHome !== home || platformOs !== "linux" || typeof userAgent !== "string") throw new Error();
  return /^kit-check\/(\d{1,4}\.\d{1,4}\.\d{1,4}(?:-(?:alpha|beta|rc)\.\d{1,4})?) /u.exec(userAgent)?.[1] ?? null;
}

function discovery(send, end) {
  let waiting = 1, version = null, listed = false, started, requested, unsupported = false;
  send("initialize", { clientInfo, capabilities: { experimentalApi: false } }, waiting);
  function notification(method, params) {
    // Hook trust is deliberately absent. Ambient status and configuration warnings
    // can arrive independently. Errors or warnings in hooks/list still fail discovery.
    if (["configWarning", "remoteControl/status/changed"].includes(method)) return;
    if (method !== "thread/started" || started || !emptyThread(params?.thread)) throw new Error();
    started = params.thread.id;
  }
  function receive({ id, result, method, params, error, jsonrpc }) {
    if (jsonrpc !== undefined || unsupported) throw new Error();
    if (id === undefined && result === undefined && error === undefined) return notification(method, params);
    if (method !== undefined || id !== waiting) throw new Error();
    if (id <= 3 && error?.code === -32601 && result === undefined) {
      unsupported = true;
      return end();
    }
    if (error !== undefined || !result) throw new Error();
    reply(id, result);
  }
  function reply(id, result) {
    waiting++;
    if (id === 1) {
      version = clientVersion(result);
      send("initialized", {});
      send("thread/start", { ephemeral: true, cwd, sandbox: "workspace-write", approvalPolicy }, waiting);
    } else if (id === 2) {
      requested = threadId(result);
      send("hooks/list", { threadId: requested }, waiting);
    } else if (id === 3) {
      const hooks = hookDefinitions(result, cwd);
      if (!hooks?.every(h => h.enabled && h.trustStatus === "untrusted")) throw new Error();
      listed = true;
      end();
    } else throw new Error();
  }
  function outcome() {
    if (unsupported) return unavailable("The native Codex client lacks a required app-server method.");
    if (!listed || (started && started !== requested)) return failed("Check the Codex thread and hook listing against the kit.");
    return { status: "passed", version, detail: "Codex listed the five Unix project hooks as enabled and untrusted. No turn or execution tested." };
  }
  return { receive, outcome };
}

// Both v2 clients consume complete newline-delimited JSON messages. Leave process
// lifetime and the distinction between absent and invalid evidence to each caller.
export function readAppServer(stdout, limit, receive, stopped, invalid) {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let pending = "", count = 0;
  let setupBytes = 0, atNewline = false;
  const output = { bytes: 0, ended: false, complete, beginTurn };
  // Only the offline batch has two budgets. Require the exact setup count and
  // a raw LF: a decoder can hold an unfinished UTF-8 character with no pending text.
  function beginTurn(messages) {
    if (setupBytes || stopped() || output.ended || count !== limit || !atNewline || pending) throw new Error();
    setupBytes = output.bytes;
    count = 0;
    limit = messages;
  }
  function complete() {
    if (!output.ended) {
      pending += decoder.decode();
      output.ended = true;
    }
    return !pending;
  }
  stdout.on("data", chunk => {
    if (stopped()) return;
    if (output.ended) return invalid();
    try {
      output.bytes += chunk.length;
      if (output.bytes - setupBytes > MIB) throw new Error();
      if (chunk.length) atNewline = chunk.at(-1) === 10;
      const lines = (pending + decoder.decode(chunk, { stream: true })).split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (stopped()) return;
        if (++count > limit) throw new Error();
        const message = parseBounded(line);
        if (duplicateKeys(line).length) throw new Error();
        receive(message, line);
      }
    } catch { invalid(); }
  });
  stdout.on("end", () => {
    try { complete(); } catch { invalid(); }
  });
  return output;
}

function monitor(child) {
  return new Promise(resolve => {
    let output, failure;
    function stop(reason) {
      if (failure) return;
      failure = reason;
      child.kill("SIGKILL");
    }
    const timeout = setTimeout(() => stop(failed("Codex discovery exceeded 15 seconds.")), 15000);
    const invalid = failed("Check Codex app-server v2 responses and the untrusted kit definitions.");
    const absent = unavailable("Check Linux bubblewrap isolation, Git and native Codex availability.");
    child.on("error", () => stop(output?.bytes ? invalid : absent));
    child.on("close", code => {
      clearTimeout(timeout);
      if (!output.bytes && code !== 0) failure ??= absent;
      try { resolve(failure ?? (code === 0 && output.complete() ? session.outcome() : invalid)); }
      catch { resolve(invalid); }
    });
    for (const stream of child.stdio.filter(Boolean)) stream.on("error", () => stop(output?.bytes ? invalid : absent));
    child.stdio[3].end(codexTemplate);
    child.stdio[4].end("ref: refs/heads/main\n");
    const send = (method, params, id = undefined) => child.stdin.write(JSON.stringify({ method, params, id }) + "\n");
    const session = discovery(send, () => child.stdin.end());
    output = readAppServer(child.stdout, 128, session.receive, () => failure, () => stop(invalid));
  });
}

export async function qualifyLocalCodex({ platform = process.platform, locate = installed, launch = spawn } = {}) {
  if (platform !== "linux") return unavailable("Isolated native discovery requires Linux and bubblewrap.");
  if (!reviewedKit(codexTemplate))
    return unavailable("Native discovery requires the reviewed kit declarations.");
  const client = locate();
  if (!client) return unavailable("No supported native Codex executable found.");
  try { return await monitor(sandbox(client, launch)); }
  catch { return unavailable("Could not start isolated Codex discovery."); }
}
