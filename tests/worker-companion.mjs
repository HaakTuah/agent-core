// #2541. Bind a restricted offline controller to one private code-mode host.
// Last line: yes
// Done: Verify the installed pair, disabled fallback, private endpoint and bare host,
// HTTP/2 transport and complete teardown. No model, thread, assignment or tool invocation.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import { connect } from "node:http2";
import { createServer } from "node:net";
import path from "node:path";
import { CORE_ROOT, MIB, ownText } from "../scripts/own-read.mjs";
import { installed, readAppServer } from "../scripts/qualify-local-codex.mjs";
import { started } from "../scripts/started.mjs";
import { restrictedArgs, restrictedConfiguration } from "./worker-client.mjs";
import { clientName } from "./worker-context.mjs";
import { modules, startupNotice } from "./worker-executor.mjs";
import { launch } from "./worker-scope.mjs";

const entry = "/reader/tests/worker-companion.mjs";
const address = "127.0.0.1", port = 36742, endpoint = "http://" + address + ":" + port;
const disabled = ["apply_patch_freeform", "send_message_to_user_async", "sleep_tool"];
const controller = ["/client", "-c", "analytics.enabled=false", ...restrictedArgs("--code-mode-host", endpoint,
  "-c", "features.code_mode_host={enabled=true,disable_in_process_fallback=true}", "-c", "features.code_mode_host_grpc=true",
  "-c", "tools.experimental_request_user_input.enabled=false", ...disabled.flatMap(name => ["-c", "features." + name + "=false"]))];

export function companionConfiguration({ config: c, layers }) {
  restrictedConfiguration(c);
  assert.deepEqual(c.features.code_mode_host, { enabled: true, disable_in_process_fallback: true });
  assert.equal(c.features.code_mode_host_grpc, true);
  for (const name of disabled) assert.equal(c.features[name], false);
  // ToolsV2 exposes web search alone. Only attest this flag in the launch layer.
  const flags = layers.filter(layer => layer.name.type === "sessionFlags");
  assert.equal(flags.length, 1);
  assert.ok(flags[0].disabledReason == null);
  assert.equal(flags[0].config.tools.experimental_request_user_input.enabled, false);
}

function fail() { process.exit(1); }

// One budget shared by the two pipes. Stop before forwarding an excess chunk.
export function companionLimit(stop) {
  let left = MIB;
  return chunk => {
    if (!Buffer.isBuffer(chunk) || (left -= chunk.length) < 0) stop();
  };
}

export async function companionProbe(probe) {
  const closed = once(probe, "close");
  try {
    const [settings] = await Promise.race([once(probe, "remoteSettings"), closed]);
    assert.ok(settings);
    // The host sends settings at startup. Only an echoed PING answers this probe.
    const payload = randomBytes(8);
    const reply = await new Promise((resolve, reject) => {
      probe.ping(payload, (error, duration, data) => error ? reject(error) : resolve(data));
    });
    assert.ok(payload.equals(reply), "mismatched HTTP/2 PING reply");
    probe.close();
    await closed;
  } finally { probe.destroy(); }
}

function alone() {
  assert.deepEqual(fs.readdirSync("/proc").filter(name => /^\d+$/u.test(name)), ["1"]);
  for (const file of ["tcp", "tcp6"])
    assert.equal(fs.readFileSync("/proc/net/" + file, "utf8").trimEnd().split("\n").length, 1);
}

// The outer launcher verified fresh network, mount, IPC and PID namespaces and
// pinned this tree before granting permission. Only PID 1 and its controller can
// reach the one-shot listener. The companion speaks HTTP/2 over its pipes alone.
async function bind() {
  alone();
  const host = launch(["--unshare-net", "--clearenv", "--ro-bind", "/reader/host", "/host",
    "--remount-ro", "/", "/host", "--listen", "grpc+stdio://"], "host", fail);
  const { stdin, stdout } = host.child;
  const first = once(stdout, "readable");
  assert.ok(await host.scope.ready);
  await first;
  assert.ok(stdout.readableLength);
  host.scope.verify();
  let accepted = false, ended = false;
  const count = companionLimit(fail);
  const listener = createServer(socket => {
    if (accepted || socket.remoteAddress !== address) fail();
    accepted = true;
    listener.close();
    socket.on("error", fail);
    socket.on("data", count).pipe(stdin);
    stdout.on("data", count).pipe(socket);
    socket.on("end", () => { ended = true; });
  });
  listener.on("error", fail);
  listener.listen({ host: address, port, exclusive: true, backlog: 1 });
  await once(listener, "listening");
  return {
    verify() { host.scope.verify(undefined, "beforeExit"); },
    async finish() {
      // This version connects lazily. The supervisor checks the transport itself
      // after controller exit. Never claim app-server invocation from a handshake.
      assert.ok(!accepted);
      const probe = connect(endpoint);
      probe.on("error", fail);
      await companionProbe(probe);
      assert.ok(await host.closed && accepted && ended && stdin.writableFinished && stdout.readableEnded);
    },
  };
}

async function inspect(network, binding) {
  const app = launch(["--ro-bind", "/client", "/client", "--remount-ro", "/", ...controller], "controller", fail, controller);
  const { stdin, stdout } = app.child;
  assert.ok(await app.scope.ready);
  const notices = new Set();
  let waiting = 1;
  function send(message) { stdin.write(JSON.stringify(message) + "\n"); }
  function receive(message) {
    const { id, result } = message;
    if (message.method && waiting === 2) return startupNotice(message, notices);
    assert.ok(waiting && id === waiting && result);
    assert.deepEqual(message, { id, result });
    if (waiting === 1) {
      assert.ok(result.platformOs === "linux" && result.codexHome === "/fixturehome");
      app.scope.verify(network);
      waiting = 2;
      send({ method: "initialized", params: {} });
      return send({ id: 2, method: "config/read", params: { includeLayers: true, cwd: "/" } });
    }
    companionConfiguration(result);
    binding.verify();
    app.scope.verify(network, "beforeExit");
    waiting = 0;
    stdin.end();
  }
  const output = readAppServer(stdout, 4, receive, () => false, fail);
  send({ id: 1, method: "initialize", params: { clientInfo: { name: clientName, version: "0.1" },
    capabilities: { experimentalApi: true } } });
  assert.ok(await app.closed && !waiting && notices.has("remoteControl/status/changed"));
  assert.ok(output.ended && output.complete() && stdin.writableFinished);
}

const evidence = { controller: "restricted", fallback: "disabled", transport: "supervisor HTTP/2", submitted: false };
async function supervise() {
  setTimeout(fail, 15000).unref();
  assert.ok(process.pid === 1 && process.execPath === "/node" && process.argv[1] === entry && process.argv.length === 2);
  process.stdin.once("end", fail);
  const network = fs.readlinkSync("/proc/self/ns/net");
  console.log(JSON.stringify({ network }));
  const [permission] = await once(process.stdin, "data");
  assert.deepEqual(permission, Buffer.of(1));
  process.stdin.on("data", fail);
  const binding = await bind();
  await inspect(network, binding);
  await binding.finish();
  process.stdin.removeListener("end", fail);
  console.log(JSON.stringify(evidence));
  await once(process.stdin, "end");
}

function executables() {
  const client = process.platform === "linux" && installed();
  if (!client) return;
  const root = path.dirname(client), host = path.join(root, "codex-code-mode-host");
  for (const file of [client, host]) {
    if (ownText(file, { root, linked: false, head: 4 }) !== "\x7fELF") return;
    fs.accessSync(file, fs.constants.X_OK);
  }
  return { client, host };
}

// No caller-selected command, binary, endpoint or overrides. Never return
// success from configuration alone or without a final empty pinned tree.
export async function qualifyCompanion() {
  let child, stopped = false;
  function stop() {
    stopped = true;
    child?.stdin?.destroy();
  }
  const timeout = Promise.withResolvers();
  const timer = setTimeout(() => {
    stop();
    child?.unref();
    for (const stream of child?.stdio ?? []) stream?.destroy();
    timeout.resolve(false);
  }, 18000);
  try {
    const pair = executables();
    if (!pair) return { status: "unavailable" };
    const template = "setup/template/codex-hooks.json.tmpl";
    const files = [template, "tests/worker-companion.mjs", ...modules.map(file => file + ".mjs")];
    const bridge = launch(["--unshare-net", "--ro-bind", process.execPath, "/node", "--ro-bind", "/usr/bin/bwrap", "/usr/bin/bwrap",
      "--ro-bind", pair.client, "/client", "--ro-bind", pair.host, "/reader/host",
      ...files.flatMap(file => ["--ro-bind", path.join(CORE_ROOT, file), "/reader/" + file]),
      "--remount-ro", "/", "/node", entry], "bridge", stop, pair);
    child = bridge.child;
    assert.ok(await Promise.race([bridge.scope.ready, timeout.promise]));
    let network, done = false;
    function receive(message) {
      if (!network) {
        network = message.network;
        assert.ok(typeof network === "string" && /^net:\[\d+\]$/u.test(network));
        assert.deepEqual(message, { network });
        bridge.scope.verify(network);
        child.stdin.write(Buffer.of(1));
      } else {
        assert.deepEqual(message, evidence);
        bridge.scope.verify(network, "beforeExit");
        done = true;
        child.stdin.end();
      }
    }
    const output = readAppServer(child.stdout, 2, receive, () => stopped, stop);
    const ok = await Promise.race([bridge.closed, timeout.promise]);
    if (ok && done && !stopped && output.ended && output.complete() && child.stdin.writableFinished)
      return { status: "passed", ...evidence, processes: bridge.scope.processes };
  } catch { stop(); }
  finally { clearTimeout(timer); }
  return { status: "failed" };
}

if (started(import.meta.url)) {
  try { await supervise(); } catch { fail(); }
}
