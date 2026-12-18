// #2541. Linux observations of the fixed reader and separate control. Never mount the seal,
// project setup home, checkout containing the reader, or any host program search path.
// Last line: yes
// Done: Refuse unsafe scratch paths and contradictory process or isolation evidence.
// Prevent cleanup without a confirmed failure to start or a matching launcher exit.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT } from "../scripts/own-read.mjs";
import { folderFit } from "../scripts/staged/scratch.mjs";
import { childRefs, marker } from "./worker-access.mjs";
import { delivery } from "./worker-object.mjs";
import { directoryId } from "./worker-receipt.mjs";

export { observeLauncher } from "./worker-scope.mjs";

const files = ["tests/worker-receipt.mjs", "scripts/guards.mjs", "scripts/own-mend.mjs",
  "scripts/own-read.mjs", "scripts/removal-retries.mjs", "scripts/started.mjs", "scripts/staged/scratch-reader.mjs",
  "scripts/staged/gh.cjs", "scripts/staged/session.cjs", "scripts/staged/schedule.cjs"];

const extra = ["tests/worker-object.mjs", "tests/worker-access.mjs", "tests/worker-routes.mjs", "scripts/git-entry.mjs",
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
  const receiver = path.join(dir, "worker.git");
  const writable = [file, refs, path.join(receiver, delivery), path.join(receiver, "objects")];
  if (access) {
    writable.slice(2).forEach(directoryId);
    assert.equal(fs.readdirSync(path.join(receiver, delivery)).length, 0);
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
    ...access ? [...writable.flatMap(at => ["--bind", at, at]), "--ro-bind", objects, "/reader/objects",
      "--ro-bind", "/usr/bin/git", "/bin/git",
      "--symlink", "git", "/bin/git-upload-pack", "--ro-bind", "/bin/sh", "/bin/sh"] : [],
    "--chdir", project, "--remount-ro", "/",
    "/node", access ? "/reader/tests/worker-access.mjs" : "/reader/tests/worker-receipt.mjs", name, "--isolate",
  ], { cwd: "/", env: { NODE_V8_COVERAGE: undefined }, stdio: ["pipe", "pipe", "pipe", "pipe"] });
}
