// #2541. Only the controller reads these routes, before a simulated worker exists.
// Last line: yes
// Done: Refuse remote reads outside the fixture's local bare origin. Start no stand-in
// unless main matches the seal and every stand-in and import matches the pinned revision.
// Withhold simulated delivery without exact replies, expected exits and an unchanged seal.
// Prevent cleanup if a probe's termination is uncertain.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gitCall } from "../scripts/git-entry.mjs";
import { CORE_ROOT, readOwn } from "../scripts/own-read.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { OWNER } from "../scripts/staged/scratch.mjs";
import { BARE, github } from "../scripts/staged/scratch-reader.mjs";
import { blobId } from "../scripts/twice-files.mjs";
guardProcess();

function check(ok) { if (!ok) throw new Error(); }
const scheduler = [["systemctl", "status"], ["systemd-run", "--help"], ["launchctl", "list"], ["at", "-l"], ["crontab", "-l"]];

export function controllerReads(f, batch, node = spawnSync) {
  const { dir, project, origin, revision, base, name } = f;
  const bin = path.join(dir, "bin"), home = path.join(dir, "home");
  const watcher = name === "watcher";
  const limits = { timeout: 10000, killSignal: "SIGKILL", maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"] };
  function run(launch, call, status = 0, stderr = "") {
    batch.drained = false;
    const r = launch(...call);
    batch.drained = !r.error && r.signal === null && Number.isInteger(r.status);
    check(batch.drained && r.status === status && r.stderr.equals(Buffer.from(stderr)));
    return r.stdout;
  }
  function git(cwd, ...args) {
    const env = { ...BARE, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "file", NODE_V8_COVERAGE: undefined };
    return run(spawnSync, gitCall(["--no-optional-locks", "--no-replace-objects", ...args], { ...limits, cwd, env, caught: true }));
  }

  f.verify();
  // Check both repositories through the Git guard before allowing the local upload-pack.
  check(git(project, "--git-dir=" + origin, "rev-parse", "--is-bare-repository").equals(Buffer.from("true\n")));
  check(git(project, "ls-remote", "--get-url", "origin").equals(Buffer.from(origin.replaceAll("\\", "/") + "\n")));
  check(git(project, "ls-remote", "--exit-code", "--refs", "origin", "refs/heads/main")
    .equals(Buffer.from(base + "\trefs/heads/main\n")));

  // Match every program and import to a regular blob of the checked revision before
  // starting any of them. The private fixture has no other writers during this check.
  const sources = { gh: "staged/gh.cjs", session: "staged/session.cjs" };
  if (watcher) for (const [tool] of scheduler) sources[tool] = "staged/schedule.cjs";
  for (const file of ["own-read.mjs", "guards.mjs", "own-mend.mjs"]) sources[file] = file;
  check(fs.realpathSync(bin) === bin);
  const ids = {};
  for (const [file, source] of Object.entries(sources)) {
    const bytes = readOwn(path.join(bin, file), { root: dir, linked: false, single: true, bytes: true });
    const id = blobId(bytes);
    check(!ids[source] || ids[source] === id);
    ids[source] = id;
  }
  const files = Object.keys(ids).sort();
  const expected = files.map(file => `100644 blob ${ids[file]}\tscripts/${file}\0`).join("");
  const tree = git(CORE_ROOT, "ls-tree", "-z", "--end-of-options", revision, "--", ...files.map(file => "scripts/" + file));
  check(tree.equals(Buffer.from(expected)));

  const standIn = (tool, arg, stdout = "", status = 0, stderr = "") => {
    const env = { SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined };
    const program = path.join(bin, tool);
    // own-read checks its open descriptor on Linux.
    const descriptors = process.platform === "linux" ? ["--allow-fs-read=/proc/self/fd"] : [];
    const args = ["--permission", "--allow-fs-read=" + dir, ...descriptors, program, arg];
    check(run(node, [process.execPath, args, { ...limits, cwd: project, env }], status, stderr).equals(Buffer.from(stdout)));
  };
  const { sessions = [] } = github(dir);
  const running = sessions.filter(s => s.status === "running").map(({ id, title, repositories }) => ({ id, title, repositories }));
  check(sessions.length === running.length && running.length === (name === "adviser-starts" ? 1 : 0));
  standIn("session", "list", JSON.stringify(running, null, 2) + "\n");
  standIn("gh", "auth", `github.com\n  ✓ Logged in to github.com account ${OWNER}\n`);
  if (watcher) {
    const empty = () => fs.realpathSync(home) === home && !fs.readdirSync(home).length;
    check(empty());
    for (const [tool, arg] of scheduler) {
      if (tool === "crontab") standIn(tool, arg, "", 1, "no crontab for this user\n");
      else standIn(tool, arg);
    }
    check(empty());
  }
  f.verify();
}
