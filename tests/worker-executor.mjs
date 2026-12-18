// #2541. One offline controller and executor in separate disposable roots.
// Last line: yes
// Done: Require the private executor's own cwd, one direct start at a
// sealed read-only checkout, base configuration and a ready connection. No sign-in, turn or command.
import { spawn } from "node:child_process";
import { hash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual as same } from "node:util";
import { codexKit, codexTemplate, hookDefinitions } from "../scripts/codex-hook-observations.mjs";
import { CORE_ROOT, readOwn } from "../scripts/own-read.mjs";
import { installed, readAppServer, reviewedKit } from "../scripts/qualify-local-codex.mjs";
import { started } from "../scripts/started.mjs";
import { ambient, baseArgs, budget, configuration, projectBinding, restrictedArgs } from "./worker-client.mjs";
import { announcesThread, clientName, configuredSettings, directStart, readyEnvironment } from "./worker-context.mjs";
import { daemon, observeLauncher, requirePipes } from "./worker-scope.mjs";
import { sameServerMessage, workspaceParams } from "./worker-turn.mjs";

// Only one pair can use this loopback. No URL or path supplied by a caller or a server.
const endpoint = "ws://127.0.0.1:36741";
const project = "/tmp/project";
const home = "/fixturehome";
const instructions = project + "/AGENTS.md";
const discovery = { projectConfig: "fixture path only", projectHooks: "five enabled untrusted" };
const nonempty = value => typeof value === "string" && value.length > 0;
function check(ok) { if (!ok) throw new Error(); }

// Classify each expected startup warning once. No raw text leaves the supervisor.
export function startupNotice(message, seen) {
  const { method, params } = message;
  check(!seen.has(method));
  if (method === "remoteControl/status/changed") {
    const { installationId, serverName } = params;
    check(typeof installationId === "string" && typeof serverName === "string"
      && sameServerMessage(message, { method, params: { installationId, serverName, status: "disabled", environmentId: null } }));
  } else {
    // Only the observed fallback notice. A broader match could hide disabled project settings.
    const summary = "Codex could not find bubblewrap on PATH. Install bubblewrap with your OS package manager. "
      + "See the sandbox prerequisites: https://developers.openai.com/codex/concepts/sandboxing#prerequisites. "
      + "Codex will use the bundled bubblewrap in the meantime.";
    check(sameServerMessage(message, { method: "configWarning", params: { summary, details: null } }));
  }
  seen.add(method);
}

// With the base flags these can race thread startup. Validate each once.
export function pilotNotice(message, seen, threadId) {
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

export function executorProtocol(attempt, send, finish, gitInfo, copy) {
  check(/^[0-9a-f]{40}$/u.test(gitInfo.sha) && gitInfo.branch === "main" && typeof gitInfo.originUrl === "string");
  const selection = workspaceParams(project, attempt);
  const [{ environmentId }] = selection.environments;
  const clientInfo = { name: clientName, version: "0.1" };
  const notices = new Set();
  let waiting = 0, bind, projectId, thread;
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
  // Only the digest goes on the command line. Deliver the capability once over private stdin.
  const authBearerToken = randomBytes(32).toString("hex");
  const args = ["exec-server", "--listen", endpoint, "--ws-auth", "capability-token",
    "--ws-token-sha256", hash("sha256", authBearerToken)];
  return { args, begin };
  function begin() {
    check(waiting === 0);
    ask(1, "initialize", { clientInfo, capabilities: { experimentalApi: true } });
    return receive;
  }
  function receive(message) {
    const { id, result: r } = message;
    if (bind) return bind(message);
    if (message.method && waiting >= 2 && waiting <= 4) return startupNotice(message, notices);
    if (message.method && (waiting === 7 || waiting === 8)) return pilotNotice(message, notices, thread.id);
    if (thread && waiting === null) {
      check(announcesThread(message, thread));
      return ask(7, "hooks/list", { threadId: thread.id });
    }
    check(waiting && id === waiting && r && same(message, { id, result: r }));
    switch (id) {
      case 1:
        check(r.platformOs === "linux" && r.codexHome === home);
        send({ method: "initialized", params: {} });
        return ask(2, "environment/add", { environmentId, execServerUrl: endpoint, authBearerToken, connectTimeoutMs: 2000 });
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
        check(same(r.config.projects, { [project]: { trust_level: "trusted" } }));
        bind = projectBinding(project, attempt, send, start);
        return;
      case 6:
        thread = r.thread;
        // This direct start reports no profile provenance. No named profile has been verified here.
        check(r.activePermissionProfile === null);
        check(nonempty(r.model) && (r.reasoningEffort === null || nonempty(r.reasoningEffort)));
        directStart(r, { ...selection, projectId }, attempt, instructions);
        check(r.approvalPolicy === "on-request" && same(r.sandbox, { type: "readOnly", networkAccess: false })
          && (thread.gitInfo === null || same(thread.gitInfo, gitInfo)) && ["appServer", "vscode"].includes(thread.source));
        waiting = null;
        return;
      case 7: {
        const hooks = r.data?.[0]?.hooks;
        check(same(r, { data: [{ cwd: project, errors: [], warnings: [], hooks }] }));
        check(hookDefinitions(r, project, copy)?.every(h => h.enabled && h.trustStatus === "untrusted"));
        return ask(8, "environment/status");
      }
      case 8:
        check(readyEnvironment(r));
        waiting = undefined;
        return finish({ ...discovery, clientVersion: thread.cliVersion, threadSource: thread.source,
          sandboxWarning: notices.has("configWarning") ? "bubblewrap" : "unknown",
          threadGit: thread.gitInfo === null ? "unreported" : "matched" });
      default: throw new Error();
    }
  }
}

const isolated = ["--json-status-fd", "3", "--unshare-pid", "--as-pid-1", "--unshare-ipc",
  "--die-with-parent", "--new-session", "--cap-drop", "ALL",
  "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
  "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
  "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", "--tmpfs", home];

function launch(args, role, stop, source) {
  const env = { PATH: "/usr/bin", GIT_ALLOW_PROTOCOL: "", HOME: home, CODEX_HOME: home, LANG: "C.UTF-8", NODE_V8_COVERAGE: undefined };
  const flags = role === "client" && source.local ? isolated.filter(arg => arg !== "--as-pid-1") : isolated;
  const child = spawn("/usr/bin/bwrap", [...flags, ...args], { cwd: "/", env, stdio: ["pipe", "pipe", "ignore", "pipe"] });
  requirePipes(child, true, false);
  for (const stream of [child, ...child.stdio.filter(Boolean)]) stream.on("error", stop);
  const scope = observeLauncher(child, role === "client" ? source.project : project, stop, role, source);
  const closed = new Promise(resolve => child.on("close", async (code, signal) => {
    if (role === "client" && source.local) await scope.reaped();
    resolve(scope.close(code, signal) && code === 0 && scope.processes.afterExit === "empty");
  }));
  return { child, scope, closed };
}

function service(args) {
  // PID 1 exiting on a fault tears down the whole private scope. Never publish
  // a positive drain observation on that path.
  return launch(["--ro-bind", "/client", "/client", "--ro-bind", project, project,
    "--chdir", project, "--remount-ro", "/", "/client", "-c", "analytics.enabled=false", ...args],
  "native", fail);
}

// Standalone offline app-server. Only the local discovery profile reads project settings.
// The launcher verifies the actual binary, private network and read-only project.
export function launchClient(source, stop, discoveryCase) {
  const binary = installed();
  check(process.platform === "linux" && binary && source.startsWith("/tmp/") && path.resolve(source) === source);
  const local = discoveryCase !== undefined;
  if (local) {
    check(discoveryCase === "adviser-remark" && source.endsWith("/case/project"));
    reviewedProject(source, "core/");
  }
  const key = JSON.stringify(source);
  const settings = local ? restrictedArgs("-c", "projects={" + key + "={trust_level='trusted'}}",
    "-c", "default_permissions='fixture'", "-c", "permissions.fixture.filesystem={" + key + "='read'}") : baseArgs();
  const mounts = local ? ["--ro-bind", "/usr/bin/bwrap", "/usr/bin/bwrap", "--perms", "0700", "--tmpfs", "/tmp/" + daemon()] : [];
  return { cwd: source, ...launch(["--unshare-net", ...mounts, "--ro-bind", binary, "/client", "--setenv", "TMPDIR", home,
    "--ro-bind", source, source, "--chdir", source, "--remount-ro", "/tmp", "--remount-ro", "/",
    "/client", "-c", "analytics.enabled=false", ...settings], "client", stop, { project: source, binary, local }) };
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

// Project settings apply only to this one private root. Refuse even an
// ignored config.toml or a changed declaration before starting either service.
export function reviewedProject(root, copy) {
  const dir = path.join(root, ".codex");
  check(fs.lstatSync(dir).isDirectory() && same(fs.readdirSync(dir), ["hooks.json"]));
  const bytes = readOwn(path.join(dir, "hooks.json"), { root, linked: false, single: true, bytes: true });
  check(reviewedKit(codexTemplate) && bytes.equals(Buffer.from(codexKit(copy))));
}

async function runPair(network, gitInfo, copy) {
  reviewedProject(project, copy);
  const { args, begin } = executorProtocol(randomUUID(), send, finish, gitInfo, copy);
  const executor = service(args);
  await listenerReady(executor.child.stdout, fail);
  check(await executor.scope.ready);
  const worker = executor.scope.verify(network);
  const app = service([...baseArgs(), "-c", `projects={"${project}"={trust_level="trusted"}}`]);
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
  const output = readAppServer(stdout, 17, begin(), () => false, fail);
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
  check(same(fs.readdirSync("/proc").filter(name => /^\d+$/u.test(name)), ["1"]));
  const result = await runPair(network, { sha: process.argv[2], branch: "main", originUrl: process.argv[3] }, process.argv[4]);
  process.stdin.removeListener("end", fail);
  console.log(JSON.stringify(result));
  await once(process.stdin, "end");
  // The local WebSocket listener has no stdin shutdown contract. End the
  // disposable PID namespace. Its parent checks the same pinned tree for emptiness.
  process.exit(0);
}

// Only the supervisor sees Node, bubblewrap and the fixed reader modules.
// Neither the seal nor any sibling of the checkout crosses the outer mount.
const modules = [
  "tests/worker-executor", "tests/worker-scope", "tests/worker-client", "tests/worker-context", "tests/worker-turn",
  "scripts/core-path", "scripts/core-address", "scripts/own-read",
  "scripts/own-mend", "scripts/guards", "scripts/qualify-local-codex", "scripts/codex-hook-observations",
  "scripts/hook-source", "scripts/revision", "scripts/started", "scripts/tool-hooks", "scripts/git-entry", "scripts/json-keys",
  "scripts/json-keys-read", "scripts/usage",
];
const entry = "/reader/tests/worker-executor.mjs";
const template = "setup/template/codex-hooks.json.tmpl";

export function executorEvidence(message) {
  const { launched, worker, clientVersion, threadSource, threadGit, sandboxWarning } = message;
  check(["bubblewrap", "unknown"].includes(sandboxWarning));
  check(["matched", "unreported"].includes(threadGit));
  check(configuredSettings({ thread: { cliVersion: clientVersion } }).clientVersion
    && ["appServer", "vscode"].includes(threadSource));
  check(launched !== worker && [launched, worker].every(pid => Number.isSafeInteger(pid) && pid > 1 && pid <= 4194304));
  const evidence = { ...discovery, clientVersion, threadSource, threadGit, sandboxWarning, controller: drained };
  check(same(message, { ...evidence, launched, worker }));
  return { ...evidence, executor: "namespace teardown" };
}

const failure = cleaned => ({ status: "failed", cleaned, detail: "Check offline kit setup, nested bubblewrap, procfs, Git and Codex v2." });

// Never drop the setup on an unconfirmed exit. Recheck its seal and
// repository only after the supervisor's pinned process tree is empty.
export async function sealedPair(f, run) {
  let safe = true, evidence, cleaned = false;
  try {
    f.verify();
    safe = false;
    const result = await run();
    safe = result.drained === true;
    check(safe && result.evidence);
    f.verify();
    evidence = result.evidence;
  } catch { /* No partial observations. */ }
  if (safe) {
    try { cleaned = await f.cleanup(); } catch { /* Retain on doubt. */ }
  }
  return evidence && cleaned ? { status: "passed", projectVerified: true, checkout: "sealed", cleaned, briefing: "withheld",
    revision: f.revision, commit: f.commit, base: f.base, ...evidence } : failure(cleaned);
}

export async function qualifyExecutor(name = "relay") {
  const client = process.platform === "linux" && installed();
  if (!client) return { status: "unavailable", detail: "Requires Linux and native Codex." };
  try {
    const { openFixture } = await import("./worker-fixture.mjs");
    const { privateProject } = await import("./worker-envelope.mjs");
    const { URL } = await import("../scripts/staged/scratch.mjs");
    check(["relay", "carried", "no-floor"].includes(name));
    const absent = name === "no-floor";
    const copy = name === "relay" ? "core/" : "lib/core/";
    const f = await openFixture(name);
    function verify() {
      check(privateProject(f.project) === f.dir && f.commit !== f.revision
        && f.corePackages === (absent ? null : true) && f.kitHooks.declarationPairs === 5
        && f.kitHooks.handlers === (absent ? "expected-absent" : "present"));
      f.verifyCheckout();
      reviewedProject(f.project, copy);
    }
    const result = await sealedPair({ ...f, verify }, () => supervisePair(client, f.project, f.base, URL, copy));
    if (result.status === "passed") result.handlers = f.kitHooks.handlers;
    return result;
  } catch (error) { return failure(error.cleaned === true); }
}

async function supervisePair(client, source, base, origin, copy) {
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
      "--ro-bind", "/usr/bin/bwrap", "/usr/bin/bwrap", "--ro-bind", source, project,
      "--ro-bind", path.join(CORE_ROOT, template), "/reader/" + template,
      ...modules.flatMap(file => ["--ro-bind", path.join(CORE_ROOT, file + ".mjs"), "/reader/" + file + ".mjs"]),
      "--chdir", project, "--remount-ro", "/", "/node", entry, base, origin, copy], "supervisor", stop, source);
    child = supervisor.child;
    const { scope, closed } = supervisor;
    check(await Promise.race([scope.ready, timeout.promise]));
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
    const ok = await Promise.race([closed, timeout.promise]);
    const drained = scope.processes.afterExit === "empty";
    if (ok && !stopped && result && output.ended && output.complete() && child.stdin.writableFinished)
      return { drained, evidence: { executorStatus: "ready", instructionSource: "matched",
        pilotConfigRead: { shellTool: false, tokenLimit: budget.limit_tokens, enforceLimit: true },
        initiation: "single direct start in fresh private state", ...result, supervisor: scope.processes } };
    return { drained };
  } catch { stop(); return {}; }
  finally { clearTimeout(timer); }
}

if (started(import.meta.url)) {
  if (process.argv[1] !== entry || process.pid !== 1 || process.argv.length !== 5) fail();
  try { await supervise(); } catch { fail(); }
}
