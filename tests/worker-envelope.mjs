// #2541. Linux observations of the fixed reader and separate control. Never mount the seal,
// project setup home, checkout containing the reader, or any host program search path.
// Last line: yes
// Done: Refuse unsafe scratch paths and contradictory process or isolation evidence.
// Prevent cleanup without a confirmed failure to start or a matching launcher exit.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { readAppServer } from "../scripts/qualify-local-codex.mjs";
import { folderFit } from "../scripts/staged/scratch.mjs";
import { childRefs, marker } from "./worker-access.mjs";
import { directoryId } from "./worker-receipt.mjs";

const namespaces = ["net", "mnt", "pid", "ipc"];
const files = ["tests/worker-receipt.mjs", "scripts/guards.mjs", "scripts/own-mend.mjs",
  "scripts/own-read.mjs", "scripts/removal-retries.mjs", "scripts/started.mjs", "scripts/staged/scratch-reader.mjs",
  "scripts/staged/gh.cjs", "scripts/staged/session.cjs", "scripts/staged/schedule.cjs"];

const extra = ["tests/worker-access.mjs", "tests/worker-routes.mjs", "scripts/git-entry.mjs",
  "scripts/revision.mjs", "scripts/tool-hooks.mjs"];

export function privateProject(project) {
  const dir = path.dirname(project), parent = path.dirname(dir);
  assert.ok(process.platform === "linux" && dir.startsWith("/tmp/") && folderFit(dir) === dir
    && path.basename(dir) === "case" && project === path.join(dir, "project"));
  [parent, dir, project].forEach(directoryId);
  const st = fs.lstatSync(parent);
  assert.ok(st.uid === process.getuid() && !(st.mode & 0o077));
  return dir;
}

export function isolatedLaunch({ name, project }, launch, access = false) {
  const dir = privateProject(project), file = path.join(project, marker);
  const origin = path.join(dir, "origin.git"), refs = path.join(origin, childRefs), objects = path.join(origin, "objects");
  if (access) {
    [refs, objects].forEach(directoryId);
    assert.equal(fs.readdirSync(refs).length, 0);
    assert.ok(name === "relay" || name === "carried");
    const info = fs.lstatSync(file);
    assert.ok(info.isFile() && info.nlink === 1 && !info.size && fs.realpathSync(file) === file);
  }
  const mounted = access ? [...files, ...extra] : files;
  return launch("/usr/bin/bwrap", [
    "--json-status-fd", "3", "--unshare-net", "--unshare-pid", "--as-pid-1", "--unshare-ipc",
    "--die-with-parent", "--new-session", "--cap-drop", "ALL", "--clearenv", "--setenv", "HOME", "/fixturehome",
    "--ro-bind", "/usr/lib", "/usr/lib", "--ro-bind-try", "/usr/lib64", "/usr/lib64",
    "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64",
    "--ro-bind", process.execPath, "/node", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/fixturehome",
    ...mounted.flatMap(file => ["--ro-bind", path.join(CORE_ROOT, file), "/reader/" + file]),
    "--ro-bind", dir, dir,
    ...access ? ["--bind", file, file, "--bind", refs, refs, "--ro-bind", objects, "/reader/objects",
      "--ro-bind", "/usr/bin/git", "/bin/git",
      "--symlink", "git", "/bin/git-upload-pack", "--ro-bind", "/bin/sh", "/bin/sh"] : [],
    "--chdir", project, "--remount-ro", "/",
    "/node", access ? "/reader/tests/worker-access.mjs" : "/reader/tests/worker-receipt.mjs", name, "--isolate",
  ], { cwd: "/", env: { NODE_V8_COVERAGE: undefined }, stdio: ["pipe", "pipe", "pipe", "pipe"] });
}

// Read only the one process named on bubblewrap's private status pipe, while
// the matching reader waits for stdin. Its PID within the new namespace is 1.
function verify(launcher, start, project, network, access) {
  const pid = start["child-pid"];
  const proc = "/proc/" + pid;
  const status = fs.readFileSync(proc + "/status", "utf8").split("\n");
  assert.ok(status.includes("PPid:\t" + launcher) && status.includes("NSpid:\t" + pid + "\t1")
    && status.includes("CapEff:\t0000000000000000"));
  for (const key of namespaces) {
    const link = fs.readlinkSync(proc + "/ns/" + key);
    assert.equal(link, key + ":[" + start[key + "-namespace"] + "]");
    assert.notEqual(link, fs.readlinkSync("/proc/self/ns/" + key));
    if (key === "net") assert.equal(link, network);
  }
  assert.equal(fs.readlinkSync(proc + "/cwd"), project);
  const node = fs.statSync(process.execPath, { bigint: true }), exe = fs.statSync(proc + "/exe", { bigint: true });
  assert.ok(exe.dev === node.dev && exe.ino === node.ino);
  const interfaces = fs.readFileSync(proc + "/net/dev", "utf8").trimEnd().split("\n").slice(2);
  assert.equal(interfaces.length, 1);
  assert.match(interfaces[0], /^\s*lo:/u);
  const root = proc + "/root";
  assert.deepEqual(fs.readdirSync(root).sort(), [...access ? ["bin"] : [], "dev", "fixturehome", "lib", "lib64", "node", "proc", "reader", "tmp", "usr"]);
  // Every ancestor from the private /tmp down exposes only the path to this case.
  for (let dir = path.dirname(project); dir !== "/tmp"; dir = path.dirname(dir))
    assert.deepEqual(fs.readdirSync(root + path.dirname(dir)), [path.basename(dir)]);
}

export function observeLauncher(child, project, stop, access = false) {
  const ready = Promise.withResolvers();
  let start, exit, invalid = false;
  function fail() { invalid = true; stop(); }
  const pipe = child.stdio[3];
  pipe.on("error", fail);
  const output = readAppServer(pipe, 2, message => {
    if (!start) {
      const pid = message?.["child-pid"];
      assert.ok(Number.isSafeInteger(pid) && pid > 1 && pid <= 4194304);
      assert.ok(namespaces.every(key => Number.isSafeInteger(message[key + "-namespace"])));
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
    verify(network) {
      assert.ok(!invalid && !output.ended && exit === undefined);
      verify(child.pid, start, project, network, access);
    },
    close(code, signal, failedStart) {
      ready.resolve(false);
      if (invalid || signal || !Number.isSafeInteger(code)) return false;
      if (child.pid === undefined) return failedStart === true && code < 0 && !output.bytes;
      return child.pid > 0 && !!start && output.ended && output.complete() && code >= 0 && exit === code;
    },
  };
}
