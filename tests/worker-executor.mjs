// #2541. One offline controller and executor in separate disposable roots.
// Last line: yes
// Done: Require the private executor's own cwd, one direct start at a
// pinned checkout, pilot configuration and a ready connection. No credential, turn or command.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual as same } from "node:util";
import { gitExec } from "../scripts/git-entry.mjs";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { installed, readAppServer } from "../scripts/qualify-local-codex.mjs";
import { started } from "../scripts/started.mjs";
import { ambient, budget, configuration, pilotArgs, projectBinding } from "./worker-client.mjs";
import { configuredSettings, freshThread, readyEnvironment } from "./worker-context.mjs";
import { observeLauncher } from "./worker-scope.mjs";
import { sameServerMessage, workspaceParams } from "./worker-turn.mjs";

// Only one pair can use this loopback. No URL or path supplied by a caller or a server.
const endpoint = "ws://127.0.0.1:36741";
const project = "/tmp/project";
const home = "/fixturehome";
const gitInfo = { sha: "463323ddc995b527d6d1a5bdadf28979dc927f10", branch: "main", originUrl: "file:///tmp/origin.git" };
const instructions = project + "/AGENTS.md";
const nonempty = value => typeof value === "string" && value.length > 0;
function check(ok) { if (!ok) throw new Error(); }

// Run only as the isolated supervisor, before either native process exists.
// Pin the entire one-file tree through its commit. The origin is a label only.
function checkout() {
  check(same(fs.readdirSync(project), []));
  const date = "1000000000 +0000";
  const env = { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date,
    GIT_AUTHOR_NAME: "Fixture", GIT_AUTHOR_EMAIL: "fixture@example.invalid",
    GIT_COMMITTER_NAME: "Fixture", GIT_COMMITTER_EMAIL: "fixture@example.invalid" };
  const git = (...args) => gitExec(args, { env, encoding: "utf8", maxBuffer: 4096, stdio: ["ignore", "pipe", "ignore"] });
  git("init", "--template=", "-b", gitInfo.branch);
  git("config", "remote.origin.url", gitInfo.originUrl);
  fs.writeFileSync(instructions, "# Offline fixture\n", { flag: "wx" });
  git("add", "--", "AGENTS.md");
  const tree = git("write-tree").trim();
  check(/^[0-9a-f]{40}$/u.test(tree) && git("commit-tree", tree, "-m", "Fixture") === gitInfo.sha + "\n");
  git("update-ref", "HEAD", gitInfo.sha);
  check(git("rev-parse", "--show-toplevel", "HEAD") === project + "\n" + gitInfo.sha + "\n"
    && git("branch", "--show-current") === gitInfo.branch + "\n"
    && git("remote", "get-url", "origin") === gitInfo.originUrl + "\n"
    && git("status", "--porcelain") === "" && same(fs.readdirSync(project).sort(), [".git", "AGENTS.md"]));
}

// Ignore warning text. A notice cannot carry another action or a thread.
function startupNotice(message, seen) {
  const { method, params } = message;
  check(!seen.has(method));
  if (method === "remoteControl/status/changed") {
    const { installationId, serverName } = params;
    check(typeof installationId === "string" && typeof serverName === "string"
      && sameServerMessage(message, { method, params: { installationId, serverName, status: "disabled", environmentId: null } }));
  } else {
    const { summary } = params;
    check(method === "configWarning" && typeof summary === "string"
      && sameServerMessage(message, { method, params: { summary, details: null } }));
  }
  seen.add(method);
}

// These notices follow thread/started with the pilot flags. Allow each
// once while waiting for the final readiness reply, never as a reply.
function pilotNotice(message, seen, threadId) {
  const { method, params } = message;
  check(ambient(method, params));
  let key;
  if (method === "deprecationNotice") {
    const { summary, details } = params;
    key = ["web_search_request", "memory_tool"].find(name => summary.includes(name));
    check(key && typeof details === "string" && sameServerMessage(message, { method, params: { summary, details } }));
  } else {
    key = "warning";
    check(method === key && sameServerMessage(message, { method, params: { message: params.message, threadId } }));
  }
  check(!seen.has(key));
  seen.add(key);
}

export function executorProtocol(attempt, send, finish) {
  const selection = workspaceParams(project, attempt);
  const [{ environmentId }] = selection.environments;
  const clientInfo = { name: "fixture_qualification", version: "0.1" };
  const notices = new Set();
  let waiting, bind, projectId, thread;
  function ask(id, method, params = { environmentId }) {
    waiting = id;
    send({ id, method, params });
  }
  function start(id) {
    check(id !== attempt && id !== environmentId);
    projectId = id;
    bind = null;
    ask(6, "thread/start", { ...selection, projectId, ephemeral: true, historyMode: "legacy", sandbox: "read-only", approvalPolicy: "on-request" });
  }
  ask(1, "initialize", { clientInfo, capabilities: { experimentalApi: true } });
  return message => {
    const { id, result: r } = message;
    if (bind) return bind(message);
    if (message.method && waiting >= 2 && waiting <= 4) return startupNotice(message, notices);
    if (message.method && waiting === 7) return pilotNotice(message, notices, thread.id);
    if (thread && waiting === null) {
      check(sameServerMessage(message, { method: "thread/started", params: { thread } }));
      return ask(7, "environment/status");
    }
    check(waiting && id === waiting && r && same(message, { id, result: r }));
    switch (id) {
      case 1:
        check(r.platformOs === "linux" && r.codexHome === home);
        send({ method: "initialized", params: {} });
        return ask(2, "environment/add", { environmentId, execServerUrl: endpoint, connectTimeoutMs: 2000 });
      case 2:
        check(same(r, {}));
        return ask(3, "environment/info");
      case 3:
        check(r.cwd === pathToFileURL(project, { windows: false }).href);
        return ask(4, "environment/status");
      case 4:
        check(readyEnvironment(r) && notices.has("remoteControl/status/changed"));
        return ask(5, "config/read", { includeLayers: false, cwd: project });
      case 5:
        configuration(r.config, false);
        bind = projectBinding(project, attempt, send, start);
        return;
      case 6:
        thread = r.thread;
        // This direct start reports no profile provenance. No named profile has been verified here.
        check(r.activePermissionProfile === null);
        check(nonempty(r.model) && (r.reasoningEffort === null || nonempty(r.reasoningEffort)));
        check(r.cwd === project && same(r.runtimeWorkspaceRoots, [project]) && r.approvalsReviewer === "user"
          && r.approvalPolicy === "on-request" && same(r.sandbox, { type: "readOnly", networkAccess: false })
          && same(r.instructionSources, [instructions]) && thread.projectId === projectId
          && ![attempt, environmentId, projectId].includes(thread.id)
          && freshThread(thread, project, selection.environments) && thread.historyMode === "legacy"
          && (thread.gitInfo === null || same(thread.gitInfo, gitInfo)) && thread.path === null
          && thread.originator === clientInfo.name && thread.threadSource === null && r.modelProvider === "openai"
          && thread.agentNickname === null && thread.agentRole === null
          && thread.sessionId === thread.id && thread.parentThreadId === null
          && thread.forkedFromId === null && thread.attachedToThreadId === null && thread.canAcceptDirectInput === true
          && thread.preview === "" && thread.model === r.model && thread.reasoningEffort === r.reasoningEffort
          && ["appServer", "vscode"].includes(thread.source) && configuredSettings(r).clientVersion);
        waiting = null;
        return;
      case 7:
        check(readyEnvironment(r));
        waiting = undefined;
        return finish({ clientVersion: thread.cliVersion, threadSource: thread.source,
          threadGit: thread.gitInfo === null ? "unreported" : "matched" });
      default: throw new Error();
    }
  };
}

const isolated = ["--json-status-fd", "3", "--unshare-pid", "--as-pid-1", "--unshare-ipc",
  "--die-with-parent", "--new-session", "--cap-drop", "ALL",
  "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
  "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
  "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", "--tmpfs", home];

function launch(args, role, stop) {
  const env = { PATH: "/usr/bin", GIT_ALLOW_PROTOCOL: "", HOME: home, CODEX_HOME: home, LANG: "C.UTF-8", NODE_V8_COVERAGE: undefined };
  const child = spawn("/usr/bin/bwrap", [...isolated, ...args], { cwd: "/", env, stdio: ["pipe", "pipe", "ignore", "pipe"] });
  for (const stream of [child, ...child.stdio.filter(Boolean)]) stream.on("error", stop);
  const scope = observeLauncher(child, project, stop, role);
  const closed = new Promise(resolve => child.on("close", (code, signal) =>
    resolve(scope.close(code, signal) && code === 0 && scope.processes.afterExit === "empty")));
  return { child, scope, closed };
}

function service(args) {
  // PID 1 exiting on a fault tears down the whole private scope. Never publish
  // a positive drain observation on that path.
  return launch(["--ro-bind", "/client", "/client", "--ro-bind", project, project,
    "--chdir", project, "--remount-ro", "/", "/client", "-c", "analytics.enabled=false", ...args],
  "native", fail);
}

function fail() { process.exit(1); }
const drained = { before: "alone", beforeExit: "alone", afterExit: "empty" };

// Do not connect to anything the server names. Require its complete
// listener announcement to equal the one endpoint we chose at launch.
export function listenerReady(stdout, fail) {
  const expected = Buffer.from(endpoint + "\n");
  const ready = Promise.withResolvers();
  let size = 0;
  stdout.on("data", bytes => {
    const offset = size;
    size += bytes.length;
    if (!bytes.equals(expected.subarray(offset, size))) return fail();
    if (size === expected.length) ready.resolve();
  });
  stdout.on("end", fail);
  return ready.promise;
}

// Each --tmpfs is created empty at launch. Check that both clients actually
// have their own backing filesystems, apart from the supervisor's.
function privateHome(peer) {
  const dir = "/proc/" + peer["child-pid"] + "/root" + home;
  check(fs.statfsSync(dir).type === 0x01021994);
  return fs.statSync(dir).dev;
}

async function runPair(network) {
  const executor = service(["exec-server", "--listen", endpoint]);
  await listenerReady(executor.child.stdout, fail);
  check(await executor.scope.ready);
  const worker = executor.scope.verify(network);
  const app = service(pilotArgs());
  const { stdin, stdout } = app.child;
  check(await app.scope.ready);
  function send(message) {
    // initialize proves exec has happened. Compare identities before adding the executor.
    if (message.method === "environment/add") {
      const controller = app.scope.verify(network);
      check(new Set([privateHome(worker), privateHome(controller), fs.statSync(home).dev]).size === 3);
      for (const key of ["mnt-namespace", "pid-namespace", "ipc-namespace"])
        check(worker[key] !== controller[key]);
    }
    stdin.write(JSON.stringify(message) + "\n");
  }
  let result;
  function finish(observed) {
    app.scope.verify(network, "beforeExit");
    stdin.end();
    result = observed;
  }
  const receive = executorProtocol(randomUUID(), send, finish);
  const output = readAppServer(stdout, 16, receive, () => false, fail);
  check(await app.closed && result && stdin.writableFinished && output.ended && output.complete());
  const peer = executor.scope.verify(network, "beforeExit");
  return { ...result, controller: app.scope.processes, launched: executor.child.pid, worker: peer["child-pid"] };
}

async function supervise() {
  setTimeout(fail, 22000).unref();
  check(process.pid === 1 && process.cwd() === project && process.execPath === "/node");
  process.stdin.once("end", fail);
  const network = fs.readlinkSync("/proc/self/ns/net");
  console.log(JSON.stringify({ network }));
  const [permission] = await once(process.stdin, "data");
  check(permission.equals(Buffer.from([1])));
  process.stdin.on("data", fail);
  checkout();
  check(same(fs.readdirSync("/proc").filter(name => /^\d+$/u.test(name)), ["1"]));
  const result = await runPair(network);
  process.stdin.removeListener("end", fail);
  console.log(JSON.stringify(result));
  await once(process.stdin, "end");
  // The local WebSocket listener has no stdin shutdown contract. End the
  // disposable PID namespace. Its parent checks the same pinned tree for emptiness.
  process.exit(0);
}

// Only the supervisor sees Node, Git, bubblewrap and the fixed reader modules.
// The pinned checkout is created inside its tmpfs and mounted read-only in both services.
const modules = [
  "tests/worker-executor", "tests/worker-scope", "tests/worker-client", "tests/worker-context", "tests/worker-turn",
  "scripts/own-read", "scripts/own-mend", "scripts/guards", "scripts/qualify-local-codex", "scripts/codex-hook-observations",
  "scripts/hook-source", "scripts/revision", "scripts/started", "scripts/tool-hooks", "scripts/git-entry", "scripts/json-keys",
  "scripts/json-keys-read", "scripts/usage",
];
const entry = "/reader/tests/worker-executor.mjs";

export function executorEvidence(message) {
  const { launched, worker, clientVersion, threadSource, threadGit } = message;
  check(["matched", "unreported"].includes(threadGit));
  check(configuredSettings({ thread: { cliVersion: clientVersion } }).clientVersion
    && ["appServer", "vscode"].includes(threadSource));
  check(launched !== worker && [launched, worker].every(pid => Number.isSafeInteger(pid) && pid > 1 && pid <= 4194304));
  check(same(message, { controller: drained, launched, worker, clientVersion, threadSource, threadGit }));
  return { clientVersion, threadSource, threadGit, controller: drained, executor: "namespace teardown" };
}

export async function qualifyExecutor() {
  const client = process.platform === "linux" && installed();
  if (!client) return { status: "unavailable", detail: "Requires Linux and native Codex." };
  const failure = { status: "failed", detail: "Check nested bubblewrap, procfs, Git and Codex v2. Pair or exit unconfirmed." };
  let child, stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    child?.stdin?.destroy();
  }
  const timeout = Promise.withResolvers();
  const timer = setTimeout(() => {
    stop();
    timeout.resolve(false);
    child?.unref();
    for (const stream of child?.stdio ?? []) stream?.destroy();
  }, 25000);
  try {
    const supervisor = launch(["--unshare-net", "--ro-bind", client, "/client", "--ro-bind", process.execPath, "/node",
      "--ro-bind", "/usr/bin/bwrap", "/usr/bin/bwrap", "--ro-bind", "/usr/bin/git", "/usr/bin/git",
      ...modules.flatMap(file => ["--ro-bind", path.join(CORE_ROOT, file + ".mjs"), "/reader/" + file + ".mjs"]),
      "--dir", project, "--chdir", project, "--remount-ro", "/", "/node", entry], "supervisor", stop);
    child = supervisor.child;
    const { scope, closed } = supervisor;
    if (!await Promise.race([scope.ready, timeout.promise])) return failure;
    let network, result;
    const receive = message => {
      if (!network) {
        network = message.network;
        check(typeof network === "string" && same(message, { network }) && /^net:\[\d+\]$/u.test(network));
        scope.verify(network);
        child.stdin.write(Buffer.from([1]));
      } else {
        result = executorEvidence(message);
        scope.verify(network, "beforeExit", [message.launched, message.worker]);
        child.stdin.end();
      }
    };
    const output = readAppServer(child.stdout, 2, receive, () => stopped, stop);
    if (await Promise.race([closed, timeout.promise]) && !stopped && result && output.ended && output.complete() && child.stdin.writableFinished)
      return { status: "passed", executorStatus: "ready", projectVerified: true, checkout: "pinned", instructionSource: "matched",
        pilotConfigRead: { shellTool: false, tokenLimit: budget.limit_tokens, enforceLimit: true },
        initiation: "single direct start in fresh private state", ...result, supervisor: scope.processes };
  } catch { stop(); }
  finally { clearTimeout(timer); }
  return failure;
}

if (started(import.meta.url)) {
  if (process.argv[1] !== entry || process.pid !== 1 || process.argv.length !== 2) fail();
  try { await supervise(); } catch { fail(); }
}
