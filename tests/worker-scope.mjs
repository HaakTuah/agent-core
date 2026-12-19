// #2541. Match a bubblewrap launch to its private PID 1 and pin its process tree through exit.
// Last line: yes
// Done: Refuse missing, shared or contradictory namespace evidence and require an empty pinned tree.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";

const privateNamespaces = ["mnt", "pid", "ipc"];
const namespaces = ["net", ...privateNamespaces];

const home = "/fixturehome";
const status = ["--json-status-fd", "3", "--unshare-pid", "--as-pid-1", "--unshare-ipc",
  "--die-with-parent", "--new-session", "--cap-drop", "ALL"];
const isolated = [...status,
  "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
  "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
  "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp", "--tmpfs", home];

export function launch(args, role, stop, source) {
  const env = { PATH: "/usr/bin", GIT_ALLOW_PROTOCOL: "", HOME: home, CODEX_HOME: home, LANG: "C.UTF-8", NODE_V8_COVERAGE: undefined };
  const flags = role === "host" ? status : role === "client" && source.local ? isolated.filter(arg => arg !== "--as-pid-1") : isolated;
  const child = spawn("/usr/bin/bwrap", [...flags, ...args], { cwd: "/", env, stdio: ["pipe", "pipe", "ignore", "pipe"] });
  requirePipes(child, true, false);
  for (const stream of [child, ...child.stdio.filter(Boolean)]) stream.on("error", stop);
  const cwd = role === "client" ? source.project : ["host", "bridge", "controller"].includes(role) ? "/" : "/tmp/project";
  const scope = observeLauncher(child, cwd, stop, role, source);
  const closed = new Promise(resolve => child.on("close", async (code, signal) => {
    if (role === "client" && source.local) await scope.reaped();
    const clean = scope.close(code, signal) && code === 0;
    const { before, beforeExit, afterExit } = scope.processes;
    resolve(clean && (role === "host" ? before === "bare" && beforeExit === "bare" : afterExit === "empty"));
  }));
  return { child, scope, closed };
}

// Node can return a child without pipes before emitting the launch error.
// Reject before arming callbacks that need a complete exchange. The caller
// keeps the fixture because a thrown launch cannot confirm termination.
export function requirePipes(child, isolate = false, stderr = true) {
  const pipes = [child.stdin, child.stdout];
  if (stderr) pipes.push(child.stderr);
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

function sameFile(a, b) {
  const expected = fs.statSync(a, { bigint: true }), actual = fs.statSync(b, { bigint: true });
  assert.ok(actual.dev === expected.dev && actual.ino === expected.ino);
}

export const daemon = () => "codex-daemon-" + process.getuid();

// Only discovery has a second mount under private /tmp. Pin that tmpfs
// across samples and distinguish the helper from the bundled fallback.
function localMounts(proc, root, source) {
  const bwrap = "/usr/bin/bwrap", runtime = root + "/tmp/" + daemon();
  // The native app leaves orphaned helpers. Bubblewrap reaps them as
  // namespace PID 1. Its only client is the direct child at PID 2.
  sameFile(bwrap, proc + "/exe");
  const client = root + "/proc/2";
  const status = fs.readFileSync(client + "/status", "utf8").split("\n");
  assert.ok(status.includes("PPid:\t1") && status.includes("NSpid:\t2") && status.includes("CapEff:\t0000000000000000"));
  for (const key of namespaces) assert.equal(fs.readlinkSync(client + "/ns/" + key), fs.readlinkSync(proc + "/ns/" + key));
  assert.equal(fs.readlinkSync(client + "/cwd"), source.project);
  sameFile(source.project, client + "/cwd");
  sameFile(root, client + "/root");
  sameFile(source.binary, client + "/exe");
  sameFile(bwrap, root + bwrap);
  assert.deepEqual(fs.readdirSync(root + "/usr/bin"), ["bwrap"]);
  const mounts = fs.readFileSync(proc + "/mountinfo", "utf8").split("\n").map(line => line.split(" "));
  for (const dir of ["/tmp", bwrap])
    assert.deepEqual(mounts.filter(row => row[4] === dir).map(row => row[5].split(",")[0]), ["ro"]);
  const st = fs.lstatSync(runtime);
  assert.ok(st.isDirectory() && st.uid === process.getuid() && (st.mode & 0o7777) === 0o700);
  assert.equal(fs.statfsSync(runtime).type, 0x01021994);
  assert.equal(new Set([st.dev, fs.statSync(root + "/tmp").dev, fs.statSync(root + "/fixturehome").dev]).size, 3);
  source.runtime ??= [st.dev, st.ino];
  assert.deepEqual([st.dev, st.ino], source.runtime);
}

function onlyPath(root, dir, local = false) {
  assert.ok(dir.startsWith("/tmp/"));
  for (; dir !== "/tmp"; dir = path.dirname(dir)) {
    const parent = path.dirname(dir), entries = [path.basename(dir)];
    if (local && parent === "/tmp") entries.push(daemon());
    assert.deepEqual(fs.readdirSync(root + parent).sort(), entries.sort());
  }
}

// Check the PID 1 named on bubblewrap's private status pipe.
function verify(launcher, start, project, network, role, source) {
  const native = role === "native" || role === "controller", client = role === "client";
  const pid = start["child-pid"];
  const proc = "/proc/" + pid;
  const status = fs.readFileSync(proc + "/status", "utf8").split("\n");
  assert.ok(status.includes("PPid:\t" + launcher) && status.includes("NSpid:\t" + pid + "\t1")
    && status.includes("CapEff:\t0000000000000000"));
  const own = key => fs.readlinkSync("/proc/self/ns/" + key);
  if (native) assert.equal(network, own("net")); // Inside the already verified private network.
  for (const key of native ? privateNamespaces : namespaces) {
    const link = fs.readlinkSync(proc + "/ns/" + key);
    assert.equal(link, key + ":[" + start[key + "-namespace"] + "]");
    assert.notEqual(link, own(key));
  }
  if (!client && role !== "host") assert.equal(fs.readlinkSync(proc + "/ns/net"), network);
  assert.equal(fs.readlinkSync(proc + "/cwd"), project);
  if (role === "host") sameFile("/reader/host", proc + "/exe");
  else if (!client || !source.local) sameFile(client ? source.binary : native ? "/client" : process.execPath, proc + "/exe");
  const interfaces = fs.readFileSync(proc + "/net/dev", "utf8").trimEnd().split("\n").slice(2);
  assert.equal(interfaces.length, 1);
  assert.match(interfaces[0], /^\s*lo:/u);
  const root = proc + "/root";
  if (role === "host") {
    assert.deepEqual(fs.readdirSync(root), ["host"]);
    assert.deepEqual(fs.readFileSync(proc + "/cmdline", "utf8").split("\0"), ["/host", "--listen", "grpc+stdio://", ""]);
    sameFile("/reader/host", root + "/host");
    assert.ok(["", "PWD=/\0"].includes(fs.readFileSync(proc + "/environ", "utf8")));
    const mounts = fs.readFileSync(proc + "/mountinfo", "utf8").trimEnd().split("\n").map(line => line.split(" "));
    assert.deepEqual(mounts.map(row => row[4]).sort(), ["/", "/host"]);
    assert.ok(mounts.every(row => row[5].startsWith("ro,")));
    return;
  }
  if (native || client || role === "supervisor" || role === "bridge") {
    if (client) {
      assert.equal(fs.statfsSync(root + "/fixturehome").type, 0x01021994);
      if (source.local) localMounts(proc, root, source);
      onlyPath(root, project, source.local);
      source = source.project;
      assert.equal(project, source);
    }
    const extra = native || client ? [] : ["node", "reader"];
    assert.deepEqual(fs.readdirSync(root).sort(), ["client", "dev", "fixturehome", "lib", "lib64", ...extra, "proc", "tmp", "usr"].sort());
    if (role === "bridge") {
      sameFile(source.host, root + "/reader/host");
      sameFile(source.client, root + "/client");
      return;
    }
    if (role === "controller") {
      assert.deepEqual(fs.readFileSync(proc + "/cmdline", "utf8").split("\0"), [...source, ""]);
      return;
    }
    if (role === "supervisor") assert.deepEqual(fs.readdirSync(root + "/tmp"), [path.basename(project)]);
    // Follow the actual cwd even across the split executor's renamed mount.
    for (const file of ["", "/AGENTS.md", "/.git", "/.codex", "/.codex/hooks.json"]) {
      const at = proc + "/cwd" + file;
      sameFile(source + file, at);
      assert.throws(() => fs.accessSync(at, fs.constants.W_OK), { code: "EROFS" });
    }
    return;
  }
  assert.deepEqual(fs.readdirSync(root).sort(), [...role ? ["bin"] : [], "dev", "fixturehome", "lib", "lib64", "node", "proc", "reader", "tmp", "usr"]);
  onlyPath(root, path.dirname(project));
}

// Keep the same private procfs open across namespace teardown. A numeric
// directory here is a process, including detached or reparented descendants.
// Never enumerate the controller's procfs or follow a recycled reader PID.
function pinTree(start, reaper) {
  const fd = fs.openSync("/proc/" + start["child-pid"] + "/root/proc", fs.constants.O_DIRECTORY);
  try {
    const dir = "/proc/self/fd/" + fd;
    assert.equal(fs.statfsSync(dir).type, 0x9fa0);
    assert.notEqual(fs.fstatSync(fd).dev, fs.statSync("/proc").dev);
    assert.equal(fs.readlinkSync(dir + "/1/ns/pid"), "pid:[" + start["pid-namespace"] + "]");
    return {
      sample(ended, expected) {
        const members = fs.readdirSync(dir).filter(name => /^\d+$/u.test(name));
        if (ended && reaper && members.length === 1 && members[0] === "1") return "reaping";
        if (ended) return members.length ? "remaining" : "empty";
        if (expected) {
          assert.deepEqual(members.sort(), ["1", ...expected.map(String)].sort());
          return "executor";
        }
        assert.ok(members.includes("1"));
        if (!reaper) return members.length === 1 ? "alone" : "others";
        assert.ok(members.includes("2"));
        return members.length === 2 ? "client" : "others";
      },
      release() { fs.closeSync(fd); },
    };
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
}

export function observeLauncher(child, project, stop, role = false, source = project) {
  const ready = Promise.withResolvers(), reaper = role === "client" && source.local;
  const processes = { before: "unknown", beforeExit: "unknown", afterExit: "unknown" };
  let start, exit, tree, invalid = false;
  function fail() { invalid = true; stop(); }
  const pipe = child.stdio[3];
  pipe.on("error", fail);
  const output = readAppServer(pipe, 2, message => {
    if (!start) {
      const pid = message?.["child-pid"];
      assert.ok(Number.isSafeInteger(pid) && pid > 1 && pid <= 4194304);
      assert.ok((["native", "controller"].includes(role) ? privateNamespaces : namespaces).every(key => Number.isSafeInteger(message[key + "-namespace"])));
      start = message;
      ready.resolve(true);
    } else {
      assert.deepEqual(Object.keys(message), ["exit-code"]);
      assert.ok(Number.isSafeInteger(message["exit-code"]));
      exit = message["exit-code"];
    }
  }, () => invalid, fail);
  return {
    ready: ready.promise,
    processes,
    verify(network, phase = "before", expected) {
      processes[phase] = "unknown";
      assert.ok(!invalid && !output.ended && exit === undefined);
      verify(child.pid, start, project, network, role, source);
      // The bare host has no procfs. The bridge pins and checks its entire outer tree.
      if (role === "host") {
        processes[phase] = "bare";
        return;
      }
      tree ??= pinTree(start, reaper);
      if (expected) assert.ok(role === "supervisor" && phase === "beforeExit");
      processes[phase] = tree.sample(false, expected);
      assert.equal(processes[phase], expected ? "executor" : reaper ? "client" : "alone");
      if (role === "native") return { ...start };
    },
    alone() {
      assert.ok(reaper && !invalid && !output.ended && exit === undefined);
      return tree.sample(false) === "client";
    },
    // The launcher can report the client exit just before PID 1 itself
    // disappears. Keep the descriptor pinned. No other survivor is expected.
    async reaped() {
      if (!tree || !reaper) return;
      try {
        for (let left = 20; ; left--) {
          const state = tree.sample(true);
          if (state === "empty") return;
          assert.ok(left && state === "reaping");
          await delay(25);
        }
      } catch { invalid = true; }
    },
    close(code, signal, failedStart) {
      ready.resolve(false);
      try {
        if (invalid || signal || !Number.isSafeInteger(code)) return false;
        if (child.pid === undefined) return failedStart === true && code < 0 && !output.bytes;
        if (!(child.pid > 0 && start && output.ended && output.complete() && code >= 0 && exit === code)) return false;
        if (!tree) return true; // No verified reader, so no challenge could be sent.
        processes.afterExit = tree.sample(true);
        return processes.afterExit === "empty";
      } catch { return false; }
      finally { tree?.release(); }
    },
  };
}
