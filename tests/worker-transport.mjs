// #2541. One trusted Node child, one bounded exchange, no inherited options or client.
// Last line: yes
// Done: Withhold the brief without matching reader, fixture and requested isolation.
// Refuse incomplete exchanges and prevent cleanup when termination is uncertain.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual as same } from "node:util";
import { MIB } from "../scripts/own-read.mjs";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { isolatedLaunch, observeLauncher } from "./worker-envelope.mjs";
import { hash, receipt, uuid } from "./worker-receipt.mjs";

const file = fileURLToPath(new URL("./worker-receipt.mjs", import.meta.url));
function check(ok) { if (!ok) throw new Error(); }

// Node can return a child without pipes before emitting the launch error.
// Reject before arming callbacks that need a complete exchange. The caller
// keeps the fixture because a thrown launch cannot confirm termination.
export function requirePipes(child, isolate = false) {
  const pipes = [child.stdin, child.stdout, child.stderr];
  if (isolate) pipes.push(child.stdio?.[3]);
  if (pipes.every(Boolean)) return;
  child.on("error", () => {});
  for (const pipe of pipes) {
    pipe?.on("error", () => {});
    pipe?.destroy();
  }
  if (child.pid > 0) {
    try { child.kill("SIGKILL"); } catch { /* still unconfirmed */ }
  }
  throw new Error();
}

// Controller-only. Bind the final read before delivery to this inspected
// transport. A copy of its public observations cannot authorize a read.
const inspected = new WeakMap();
export function bindEffects(child, project, verify, collect, control) {
  const scope = inspected.get(child);
  check(scope && scope.project === project && !scope.effects);
  let evidence;
  scope.effects = { verify, control, read() { evidence = collect(); } };
  function read() {
    check(evidence);
    const result = evidence;
    evidence = undefined;
    return result;
  }
  return { read, active: scope.active, terminated: () => scope.terminated === true && !scope.pending };
}

export function transport(context, project, signal, launch = spawn, timeout = setTimeout, isolate = false) {
  const { attempt } = context;
  let controller;
  const scope = { project, pending: false, active: () => controller?.drained === false && connected() };
  const access = isolate === "access";
  const child = isolate ? isolatedLaunch(context, launch, access) : launch(process.execPath, [file, context.name], {
    cwd: context.project, windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    env: { SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined },
  });
  requirePipes(child, isolate);
  const ready = Promise.withResolvers(), closed = Promise.withResolvers();
  let submitted = false, drained = false;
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
  const launcher = isolate ? observeLauncher(child, context.project, stop, access) : null;
  function connected() {
    return !ended && !stopped && !signal.aborted && child.exitCode === null && child.signalCode === null
      && !output.ended && child.stdin.writable;
  }
  // PID 1 waits for EOF after its matching receipt. Keep the original deadline
  // running through the bound controller and sample before permitting exit.
  async function finish() {
    const effects = scope.effects;
    if (effects?.control) {
      effects.verify();
      check(connected());
      scope.pending = true;
      controller = { drained: false };
      try { await effects.control(controller); }
      finally {
        scope.pending = controller.drained !== true;
        controller = undefined;
      }
      check(!scope.pending && connected());
    }
    launcher.verify(hello.network, "beforeExit");
    child.stdin.end();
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
      if (launcher) finish().catch(stop);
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
      try { scope.effects.verify(); }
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
    check(await closed.promise && result && child.stdin.writableFinished);
    submitted = true;
    if (scope.effects) {
      check(!signal.aborted && same(launcher.processes, { before: "alone", beforeExit: "alone", afterExit: "empty" }));
      scope.effects.read();
    }
    return result;
  }
  async function dispose() {
    stop();
    await closed.promise;
    return drained && !scope.pending;
  }
  const handle = { inspect, run, dispose, processes: launcher?.processes, get submitted() { return submitted; } };
  return handle;
}
