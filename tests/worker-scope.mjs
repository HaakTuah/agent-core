// #2541. Match a bubblewrap launch to its private PID 1 and pin its process tree through exit.
// Last line: yes
// Done: Refuse missing, shared or contradictory namespace evidence and require an empty pinned tree.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";

const privateNamespaces = ["mnt", "pid", "ipc"];
const namespaces = ["net", ...privateNamespaces];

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
  const native = role === "native", client = role === "client";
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
  if (!client) assert.equal(fs.readlinkSync(proc + "/ns/net"), network);
  assert.equal(fs.readlinkSync(proc + "/cwd"), project);
  if (!client || !source.local) sameFile(client ? source.binary : native ? "/client" : process.execPath, proc + "/exe");
  const interfaces = fs.readFileSync(proc + "/net/dev", "utf8").trimEnd().split("\n").slice(2);
  assert.equal(interfaces.length, 1);
  assert.match(interfaces[0], /^\s*lo:/u);
  const root = proc + "/root";
  if (native || client || role === "supervisor") {
    if (client) {
      assert.equal(fs.statfsSync(root + "/fixturehome").type, 0x01021994);
      if (source.local) localMounts(proc, root, source);
      onlyPath(root, project, source.local);
      source = source.project;
      assert.equal(project, source);
    }
    const extra = native || client ? [] : ["node", "reader"];
    assert.deepEqual(fs.readdirSync(root).sort(), ["client", "dev", "fixturehome", "lib", "lib64", ...extra, "proc", "tmp", "usr"].sort());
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
      assert.ok((role === "native" ? privateNamespaces : namespaces).every(key => Number.isSafeInteger(message[key + "-namespace"])));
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
