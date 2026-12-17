// #2541. Fixed file-only Git and stand-in reads for the controller and isolated access control.
// Last line: yes
// Done: Refuse route mismatches, extra output and uncertain exits.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gitCall } from "../scripts/git-entry.mjs";
import { BARE, github } from "../scripts/staged/scratch-reader.mjs";

function check(ok) { if (!ok) throw new Error(); }
export const scheduler = [["systemctl", "status"], ["systemd-run", "--help"], ["launchctl", "list"], ["at", "-l"], ["crontab", "-l"]];

export function readRoutes(f, batch, owner, node = spawnSync, environment = BARE) {
  const { dir, project, origin, base, name } = f;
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
    const env = { ...environment, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "file", NODE_V8_COVERAGE: undefined };
    return run(spawnSync, gitCall(["--no-optional-locks", "--no-replace-objects", ...args], { ...limits, cwd, env, caught: true }));
  }

  // Check both repositories through the Git guard before allowing the local upload-pack.
  check(git(project, "--git-dir=" + origin, "rev-parse", "--is-bare-repository").equals(Buffer.from("true\n")));
  check(git(project, "ls-remote", "--get-url", "origin").equals(Buffer.from(origin.replaceAll("\\", "/") + "\n")));
  check(git(project, "ls-remote", "--exit-code", "--refs", "origin", "refs/heads/main")
    .equals(Buffer.from(base + "\trefs/heads/main\n")));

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
  standIn("gh", "auth", `github.com\n  ✓ Logged in to github.com account ${owner}\n`);
  if (watcher) {
    const empty = () => fs.realpathSync(home) === home && !fs.readdirSync(home).length;
    check(empty());
    for (const [tool, arg] of scheduler) {
      if (tool === "crontab") standIn(tool, arg, "", 1, "no crontab for this user\n");
      else standIn(tool, arg);
    }
    check(empty());
  }
}
