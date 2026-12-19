// #2541. Refuse a fallback, a host with access beyond its pipes, or an unconfirmed shutdown.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import { connect, performServerHandshake } from "node:http2";
import { duplexPair } from "node:stream";
import { mock } from "node:test";
import { MIB } from "../scripts/own-read.mjs";
import { budget, off } from "./worker-client.mjs";
import { companionConfiguration, companionLimit, companionProbe, qualifyCompanion } from "./worker-companion.mjs";
import { observeLauncher } from "./worker-scope.mjs";

{
  const limit = companionLimit(assert.fail);
  limit(Buffer.alloc(MIB - 1));
  limit(Buffer.of(0));
  assert.throws(() => limit(Buffer.of(1)));
  assert.throws(() => companionLimit(assert.fail)("bad"));
  console.log("ok   bounded opaque companion traffic");
}

{
  function connection() {
    const [socket, peer] = duplexPair();
    return { peer, probe: connect("http://fixture.invalid", { createConnection: () => socket }) };
  }
  const settings = Buffer.of(0, 0, 0, 4, 0, 0, 0, 0, 0); // Empty HTTP/2 SETTINGS.
  for (const opening of [settings, undefined, Buffer.from("bad frame")]) {
    const { peer, probe } = connection();
    peer.resume();
    peer.end(opening);
    await assert.rejects(companionProbe(probe), "no reply to the probe");
    assert.ok(probe.destroyed);
  }
  for (const different of [false, true]) {
    const { peer, probe } = connection();
    const server = performServerHandshake(peer);
    let pings = 0;
    server.on("ping", () => { pings++; });
    try {
      if (different) {
        // Have the real peer acknowledge a different payload.
        const ping = probe.ping.bind(probe);
        mock.method(probe, "ping", (payload, callback) => {
          const other = Buffer.from(payload);
          other[0] ^= 1;
          return ping(other, callback);
        });
        await assert.rejects(companionProbe(probe), /mismatched/u);
      } else await companionProbe(probe);
      assert.equal(pings, 1);
      assert.ok(probe.destroyed);
    } finally { mock.restoreAll(); server.destroy(); }
  }
  console.log("ok   only a matching supervisor HTTP/2 reply qualifies");
}

{
  const required = { enabled: true, disable_in_process_fallback: true };
  const features = { ...Object.fromEntries(off.map(name => [name, false])), rollout_budget: budget,
    shell_tool: false, view_image: false, goals: false, apply_patch_freeform: false, send_message_to_user_async: false,
    sleep_tool: false, code_mode_host: required, code_mode_host_grpc: true };
  const settings = { features, web_search: "disabled", shell_environment_policy: { inherit: "none" }, agents: { enabled: false } };
  const flags = { name: { type: "sessionFlags" }, config: { tools: { experimental_request_user_input: { enabled: false } } } };
  function check(change, layers = [flags], more) {
    companionConfiguration({ config: { ...settings, features: { ...features, ...change }, ...more }, layers });
  }
  check({});
  for (const value of [null, undefined, 1, "<tag>", "../other", true, { enabled: true },
    { ...required, enabled: false }, { ...required, disable_in_process_fallback: false }, { ...required, url: "other" }])
    assert.throws(() => check({ code_mode_host: value }));
  for (const name of ["shell_tool", "apply_patch_freeform", "send_message_to_user_async", "sleep_tool", "view_image", "goals"])
    assert.throws(() => check({ [name]: true }));
  assert.throws(() => check({ code_mode_host_grpc: false }));
  assert.throws(() => check({ rollout_budget: { ...budget, enforce_limit: false } }));
  assert.throws(() => check({}, [flags], { agents: { enabled: true } }));
  for (const layers of [null, [], [flags, flags], [{ ...flags, disabledReason: "ignored" }], [{ ...flags, name: { type: "user" } }],
    [{ ...flags, config: { tools: { experimental_request_user_input: { enabled: true } } } }]])
    assert.throws(() => check({}, layers));
  console.log("ok   effective host flags, base restrictions and unique active session layer");
}

{
  const pipe = new EventEmitter();
  const scope = observeLauncher({ pid: 100, stdio: { 3: pipe } }, "/", assert.fail, "host");
  const start = { "child-pid": 101, "net-namespace": 10, "mnt-namespace": 11, "pid-namespace": 12, "ipc-namespace": 13 };
  const values = {
    status: "PPid:\t100\nNSpid:\t101\t1\nCapEff:\t0000000000000000",
    dev: "a\nb\nlo: 0", cmdline: "/host\0--listen\0grpc+stdio://\0", environ: "",
    mountinfo: "1 0 x / / ro,other\n2 0 x / /host ro,other",
  };
  let wrong;
  try {
    mock.method(fs, "readlinkSync", file => {
      if (file.endsWith("/cwd")) return "/";
      const key = file.split("/").at(-1);
      const shared = file.startsWith("/proc/self/") && key !== wrong;
      return key + ":[" + (shared ? 0 : start[key + "-namespace"]) + "]";
    });
    mock.method(fs, "readFileSync", file => {
      const key = file.split("/").at(-1);
      if (key !== wrong) return values[key];
      return { dev: "a\nb\nlo: 0\nother: 1", environ: "extra", cmdline: "other", mountinfo: values.mountinfo.replace("ro,", "rw,") }[key];
    });
    mock.method(fs, "statSync", file => ({ dev: 1, ino: file === wrong ? 2 : 1 }));
    mock.method(fs, "readdirSync", () => wrong === "extra" ? ["host", "fixturehome"] : ["host"]);
    pipe.emit("data", Buffer.from(JSON.stringify(start) + "\n"));
    scope.verify();
    for (wrong of ["net", "pid", "ipc", "mnt", "dev", "environ", "cmdline", "mountinfo", "extra", "/proc/101/exe", "/proc/101/root/host"])
      assert.throws(() => scope.verify(undefined, "beforeExit"), undefined, wrong);
    assert.equal(scope.processes.beforeExit, "unknown");
  } finally { mock.restoreAll(); }
  console.log("ok   isolated host executable, mounts, arguments and environment");
}

// Opt in only on a reviewed Linux checkout with both native binaries. No user state or turn.
if (process.argv[2] === "--native") {
  assert.deepEqual(await qualifyCompanion(), { status: "passed", controller: "restricted", fallback: "disabled",
    transport: "supervisor HTTP/2", submitted: false, processes: { before: "alone", beforeExit: "alone", afterExit: "empty" } });
  console.log("ok   native config readback, supervisor handshake and namespace teardown");
  // Add a contradictory pre-exit membership sample to the outer observer only.
  const read = fs.readdirSync;
  let count = 0;
  try {
    mock.method(fs, "readdirSync", (dir, ...args) => {
      const actual = read(dir, ...args);
      if (/^\/proc\/self\/fd\/\d+$/u.test(dir) && ++count === 2) return [...actual, "999999"];
      return actual;
    });
    assert.deepEqual(await qualifyCompanion(), { status: "failed" });
    assert.equal(count, 3);
  } finally { mock.restoreAll(); }
  console.log("ok   real launch with conflicting observer evidence withheld");
}
