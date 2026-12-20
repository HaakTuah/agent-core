// #2541. Fixed inspector, then optional independent offline client.
// Last line: yes
// Done: Withhold the brief without matching reader, fixture and requested isolation.
// Refuse incomplete exchanges and prevent cleanup when termination is uncertain.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual as same } from "node:util";
import { hookDefinitions } from "../scripts/codex-hook-observations.mjs";
import { MIB } from "../scripts/own-read.mjs";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { isolatedLaunch, observeLauncher } from "./worker-envelope.mjs";
import { projectBinding, restrictedConfiguration } from "./worker-client.mjs";
import { announcesThread, clientName, directStart } from "./worker-context.mjs";
import { launchClient, pilotNotice, reviewedProject, startupNotice } from "./worker-executor.mjs";
import { requirePipes } from "./worker-scope.mjs";
import { TURN_MESSAGES } from "./worker-turn.mjs";
import { hash, receipt, uuid } from "./worker-receipt.mjs";

const file = fileURLToPath(new URL("./worker-receipt.mjs", import.meta.url));
function check(ok) { if (!ok) throw new Error(); }

export { requirePipes };

// A plan contains no process claims. Only this module can consume it and
// supply a protocol with a live connection, once, after the inspector exits.
const plans = new WeakMap();
export function isolatedClient(protocol) {
  check(typeof protocol === "function");
  const plan = Object.freeze({});
  plans.set(plan, protocol);
  return plan;
}

// tools/codex.md assigns routine implementation to Sol at high. Use the
// listed default only, never another generation or a provider fallback.
export function routineModel({ data, nextCursor }) {
  check(Array.isArray(data) && data.length <= 100 && nextCursor === null);
  const defaults = data.filter(entry => entry.isDefault === true);
  check(defaults.length === 1);
  const { id, model, hidden, supportedReasoningEfforts } = defaults[0];
  check(typeof model === "string" && /^gpt-\d+(?:\.\d+)*-sol$/u.test(model) && id === model && hidden === false
    && data.filter(entry => entry.model === model || entry.id === id).length === 1
    && Array.isArray(supportedReasoningEfforts) && supportedReasoningEfforts.some(e => e.reasoningEffort === "high"));
  return model;
}

// Compare against the full directStart record. The native client can
// return null for the project on read, even after a matched start.
export function projectOnRead(thread, current) {
  const unreported = current.projectId === null;
  check(same(thread, unreported ? { ...current, projectId: thread.projectId } : current));
  return unreported ? "unreported" : "matched";
}

// The only plan with project settings owns its complete request sequence.
// No caller supplies commands, hook trust, an account or a turn.
export function localDiscovery() { return isolatedClient(discover); }

export function discover(options) { return localSession(options); }

// The trusted controller can register the fixture tools and verify all five
// hook hashes. The discovery launcher never enables this path.
export function localSession({ send, release, cwd, attempt }, native) {
  const environments = [{ environmentId: "local", cwd, runtimeWorkspaceRoots: [cwd] }];
  const notices = new Set(), early = [];
  let waiting, binding, projectId, thread, settings, model;
  function ask(id, method, params = { threadId: thread.id }) {
    waiting = id;
    send({ id, method, params });
  }
  function start(id) {
    binding = null;
    projectId = id;
    ask(2, "thread/start", { model, modelProvider: "openai", config: { model_reasoning_effort: "high" },
      ...native && { dynamicTools: native.dynamicTools },
      cwd, projectId, ephemeral: true, runtimeWorkspaceRoots: [cwd], historyMode: "legacy",
      selectedCapabilityRoots: [], allowProviderModelFallback: false, permissions: "fixture", approvalPolicy: "on-request" });
  }
  if (native) ask(-1, "account/read", { refreshToken: false });
  else ask(0, "model/list", { modelProvider: "openai", includeHidden: false, limit: 100 });
  function receive(message) {
    const { id, method, result: r } = message;
    if (method === "remoteControl/status/changed") return startupNotice(message, notices);
    if (method === "deprecationNotice" || method === "warning") {
      if (thread) return pilotNotice(message, notices, thread.id);
      check(waiting === 2 && early.length < 3);
      early.push(message);
      return;
    }
    if (binding) return binding(message);
    if (waiting === null) {
      check(announcesThread(message, thread));
      return ask(3, "hooks/list");
    }
    check(id === waiting && r && same(message, { id, result: r }));
    if (waiting >= 3 && r.threadId !== undefined) check(r.threadId === thread.id);
    switch (id) {
      case -1:
        check(native && r.account?.type === "chatgpt" && r.requiresOpenaiAuth === true);
        return ask(0, "model/list", { modelProvider: "openai", includeHidden: false, limit: 100 });
      case 0:
        model = routineModel(r);
        return ask(1, "config/read", { cwd, includeLayers: false });
      case 1:
        if (native) native.configuration(r.config);
        else restrictedConfiguration(r.config);
        check(r.config.model == null || r.config.model === model);
        // thread/start reports the profile name and sandbox, but not its read roots.
        check(r.config.default_permissions === "fixture" && same(r.config.permissions, { fixture: {
          description: null, extends: null, workspace_roots: null, network: null, credentials: null,
          filesystem: { glob_scan_max_depth: null, [cwd]: "read", ...native?.roots },
        } }));
        check(same(r.config.projects, { [cwd]: { trust_level: "trusted" } }));
        binding = projectBinding(cwd, attempt, send, start);
        return;
      case 2:
        thread = r.thread;
        settings = directStart(r, { cwd, environments, projectId }, attempt);
        check(settings.configuredModel === model && settings.configuredEffort === "high");
        check(r.approvalPolicy === "on-request" && same(r.activePermissionProfile, { id: "fixture", extends: null })
          && same(r.sandbox, { type: "readOnly", networkAccess: false }) && thread.gitInfo === null
          && ["appServer", "vscode"].includes(thread.source));
        for (const notice of early) pilotNotice(notice, notices, thread.id);
        waiting = null;
        return;
      case 3:
        if (native) native.hooks(r);
        else check(hookDefinitions(r, cwd, "core/")?.every(h => h.enabled && h.trustStatus === "untrusted"));
        return ask(4, "mcpServerStatus/list");
      case 4:
        check(same(r.data, []) && r.nextCursor === null);
        return ask(5, "thread/read", { threadId: thread.id, includeTurns: false });
      case 5:
        settings.projectOnRead = projectOnRead(thread, r.thread);
        if (native) return native.ready(thread, settings);
        return release();
      default: throw new Error();
    }
  }
  return { receive, finish: () => ({ requestedModel: model, requestedEffort: "high", ...settings,
    threadSource: thread.source, projectAtStart: "matched",
    instructionSource: "matched", git: "unreported", hooks: "five enabled untrusted", mcp: "empty", profile: "fixture" }) };
}

async function exchange(source, attempt, binding, signal, timeout) {
  const { effects } = binding;
  const local = effects.protocol === discover;
  let settling = false, retry;
  const expired = Promise.withResolvers();
  let stopped = false, released = false, receiving = false, session, grace;
  function stop() {
    if (stopped) return;
    stopped = true;
    child.stdin?.destroy();
    grace = timeout(() => {
      try { child.kill("SIGKILL"); } catch { /* retain on doubt */ }
      expired.resolve(false);
    }, 2000);
  }
  const { child, scope, closed, cwd } = launchClient(source, stop, local ? binding.name : undefined);
  const timer = timeout(stop, 90000);
  binding.cancel = stop;
  signal.addEventListener("abort", stop, { once: true });
  function connected() {
    return !stopped && !settling && !released && !signal.aborted && !output.ended
      && child.exitCode === null && child.signalCode === null && child.stdin.writable;
  }
  function write(message) {
    check(connected());
    return child.stdin.write(JSON.stringify(message) + "\n");
  }
  function send(message) { write(message); }
  function verify(phase) {
    try { scope.verify(undefined, phase); }
    catch (error) { stop(); throw error; }
  }
  binding.active = () => {
    if (local || !receiving || !connected()) return false;
    verify();
    return true;
  };
  function end() {
    verify("beforeExit");
    released = true;
    child.stdin.end();
  }
  // The idle reply can precede helper exit. Revoke access immediately.
  // Only a positive sample followed by full verification permits EOF.
  function settle(remaining) {
    try {
      check(!stopped && !signal.aborted && !output.ended && child.stdin.writable);
      if (scope.alone()) return end();
      check(remaining > 0);
      retry = timeout(() => settle(remaining - 1), 50);
    } catch { stop(); }
  }
  function release() {
    check(receiving && connected());
    effects.witnessed?.stop?.();
    if (!local) return end();
    settling = true;
    settle(60);
  }
  function receive(message, line) {
    check(connected());
    if (!session) {
      const { result } = message;
      check(same(message, { id: attempt, result }) && result.platformOs === "linux" && result.codexHome === "/fixturehome");
      scope.verify();
      effects.verify();
      send({ method: "initialized", params: {} });
      // An ordinary factory must not receive the private collector as its receiver.
      const { protocol, witnessed } = effects;
      if (!local) witnessed?.bind?.(attempt, write);
      session = protocol({ ...witnessed?.tools, release, send, cwd, attempt, initialized: result });
      check(typeof session.receive === "function" && typeof session.finish === "function");
      return;
    }
    receiving = true;
    try { check(session.receive(message, line) === undefined); }
    finally { receiving = false; }
  }
  const output = readAppServer(child.stdout, TURN_MESSAGES, receive, () => stopped, stop);
  try {
    try {
      check(await Promise.race([scope.ready, expired.promise]));
      send({ id: attempt, method: "initialize", params: {
        clientInfo: { name: clientName, version: "0.1" }, capabilities: { experimentalApi: true },
      } });
    } catch { stop(); }
    const ok = await Promise.race([closed, expired.promise]);
    check(ok && !stopped && released && !signal.aborted && child.stdin.writableFinished && output.ended && output.complete());
    const result = session.finish({ code: child.exitCode, signal: child.signalCode, wireComplete: true });
    check(typeof result?.then !== "function");
    if (local) effects.discovery = result;
  } finally {
    clearTimeout(timer);
    clearTimeout(grace);
    clearTimeout(retry);
    signal.removeEventListener("abort", stop);
    binding.cancel = binding.active = undefined;
    binding.pending = scope.processes.afterExit !== "empty";
  }
}

// Controller-only. Bind the final read before delivery to this inspected
// transport. A copy of its public observations cannot authorize a read.
const inspected = new WeakMap();
export function bindEffects(child, source, proof, verify, collect, plan, witnessed) {
  const scope = inspected.get(child);
  check(scope && scope.source === source && scope.proof === proof && !scope.effects);
  const protocol = plans.get(plan);
  if (plan !== undefined) check(protocol && plans.delete(plan));
  if (protocol === discover) {
    check(scope.name === "adviser-remark");
    reviewedProject(source, "core/");
  }
  let evidence;
  scope.effects = { verify, protocol, witnessed, read() {
    // Discovery has no case outcome. Require the entire setup to be unchanged.
    if (protocol === discover) {
      verify();
      evidence = { discovery: this.discovery };
    } else evidence = collect();
  } };
  function read() {
    check(evidence);
    const result = evidence;
    evidence = undefined;
    return result;
  }
  return { read, active: () => scope.active?.(), terminated: () => scope.terminated === true && !scope.pending };
}

export function transport(context, project, signal, launch = spawn, timeout = setTimeout, isolate = false) {
  const { attempt, name, project: source } = context;
  const scope = { source, name, proof: project, pending: false };
  const access = isolate === "access";
  const child = isolate ? isolatedLaunch({ name, project: source }, launch, access) : launch(process.execPath, [file, name], {
    cwd: source, windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    env: { SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined },
  });
  requirePipes(child, isolate);
  const ready = Promise.withResolvers(), closed = Promise.withResolvers();
  let submitted = false, drained = false, disposed = false;
  let stopped = false, ended = false, hello, expected, result, grace;
  function stop() {
    if (ended || stopped) return;
    stopped = true;
    ready.resolve(null);
    // A failed kill is not proof of termination. Retain the fixture on missing close.
    grace = timeout(() => {
      if (isolate) kill();
      closed.resolve(false);
    }, 2000);
    child.stdin.destroy();
    // Give the isolated reader EOF so its launcher can attest to its exit.
    if (!isolate) kill();
  }
  function kill() {
    try { child.kill("SIGKILL"); } catch { /* still wait for close */ }
  }
  const timer = timeout(stop, 10000);
  signal.addEventListener("abort", stop, { once: true });
  for (const stream of [child, child.stdin, child.stdout, child.stderr]) stream.on("error", stop);
  child.stderr.on("data", stop);

  // A reader can emit bytes after a stop, when the parser no longer counts
  // them. Even a partial reply contradicts an apparent failure to spawn.
  let spawnError = false, readerOutput = false;
  if (isolate) {
    child.once("error", () => { spawnError = true; });
    child.stdout.once("data", () => { readerOutput = true; });
  }
  const launcher = isolate ? observeLauncher(child, source, stop, access) : null;
  function connected() {
    return !ended && !stopped && !signal.aborted && child.exitCode === null && child.signalCode === null
      && !output.ended && child.stdin.writable;
  }
  function receive(message) {
    if (!hello) {
      const { worker } = message;
      check(child.pid > 0 && uuid(worker));
      hello = isolate ? { version: 4, pid: 1, worker, project, network: message.network }
        : { version: 2, pid: child.pid, worker, project };
      check(same(message, hello));
      ready.resolve(worker);
    } else {
      check(expected && !result && same(message, expected));
      result = message;
      if (launcher) {
        launcher.verify(hello.network, "beforeExit");
        child.stdin.end();
      }
    }
  }
  const output = readAppServer(child.stdout, 2, receive, () => stopped, stop);
  child.on("close", (code, reason) => {
    ended = true;
    clearTimeout(timer);
    clearTimeout(grace);
    signal.removeEventListener("abort", stop);
    ready.resolve(null);
    drained = !launcher || launcher.close(code, reason, spawnError && !readerOutput);
    scope.terminated = drained && launcher?.processes.afterExit === "empty";
    closed.resolve(drained && !stopped && code === 0 && !reason && output.ended && output.complete() && child.stderr.readableEnded);
  });

  async function inspect() {
    const worker = await ready.promise;
    if (worker && launcher) check(await Promise.race([launcher.ready, closed.promise]));
    check(worker && !ended && !stopped);
    launcher?.verify(hello.network);
    if (isolate === true && !expected) inspected.set(handle, scope);
    return worker;
  }
  async function run(brief) {
    check(hello && !expected && connected());
    check(uuid(attempt) && typeof brief === "string" && brief && Buffer.byteLength(brief) + 36 <= MIB);
    inspected.delete(handle);
    if (scope.effects) {
      try { scope.effects.verify(signal); }
      catch (error) { stop(); throw error; }
    }
    launcher?.verify(hello.network);
    const delivered = hash(brief);
    expected = { delivered, turn: receipt(hello, attempt, delivered) };
    // An attempted write can fail after sending some or all of the bytes.
    submitted = null;
    if (launcher) {
      const frame = Buffer.alloc(4 + Buffer.byteLength(attempt + brief));
      frame.writeUInt32BE(frame.length - 4);
      frame.write(attempt + brief, 4);
      child.stdin.write(frame);
    } else child.stdin.end(attempt + brief);
    scope.pending = !!scope.effects?.protocol;
    const complete = await closed.promise;
    scope.pending = false;
    check(complete && result && child.stdin.writableFinished);
    submitted = true;
    if (scope.effects) {
      check(!signal.aborted && same(launcher.processes, { before: "alone", beforeExit: "alone", afterExit: "empty" }));
      if (scope.effects.protocol) {
        check(!disposed);
        scope.effects.verify();
        check(!disposed && !signal.aborted);
        scope.pending = true;
        await exchange(source, attempt, scope, signal, timeout);
        check(!scope.pending && !disposed && !signal.aborted);
      }
      scope.effects.read();
    }
    return result;
  }
  async function dispose() {
    disposed = true;
    scope.cancel?.();
    stop();
    await closed.promise;
    return drained && !scope.pending;
  }
  const handle = { inspect, run, dispose, processes: launcher?.processes, get submitted() { return submitted; } };
  return handle;
}
