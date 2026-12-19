// #3042. Observe the live test and Stryker groups belonging to the launcher this fixture starts.
// Last line: yes
// Done: stop the test signal without proof of live work under the fixture's own detached launcher.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";

function processRows(select, id, columns) {
  const result = spawnSync("ps", [select, String(id), ...columns.flatMap(column => ["-o", `${column}=`])], {
    encoding: "utf8", timeout: 1000, env: { ...process.env, COMMAND_MODE: "unix2003", LC_ALL: "C" },
  });
  if (result.status === 1 && !result.stdout.trim() && !result.stderr.trim()) return [];
  if (result.status !== 0 || result.stderr) throw new Error("could not read the fixture's process state");
  return result.stdout.trim().split("\n").filter(Boolean).map(line => line.trim().split(/\s+/u));
}

function ownedGroups(test, launcher) {
  const groups = new Map();
  for (let pid = test; pid > 1 && pid !== process.pid && !groups.has(pid);) {
    const [[parent, group, state] = []] = processRows("-p", pid, ["ppid", "pgid", "stat"]);
    if (!state || state.startsWith("Z")) return null;
    groups.set(pid, Number(group));
    if (pid === launcher) {
      const leaders = [...new Set(groups.values())];
      return Number(parent) === process.pid && Number(group) === launcher && groups.get(test) === test
        && leaders.length >= 3 && leaders.every(leader => groups.get(leader) === leader)
        ? leaders : null;
    }
    pid = Number(parent);
  }
  return null;
}

// Each verified group was started in its own session. A zombie has exited and cannot keep running.
const groupRuns = id => processRows("-g", id, ["pgid", "stat"]).some(([group, state]) => Number(group) === id && !state.startsWith("Z"));
const worktrees = git => git("worktree", "list", "--porcelain", "-z").split("\0").filter(line => line.startsWith("worktree ")).length;

export async function signalShutdown({ dir, git, write }, { scratch, script, tool }) {
  const temp = path.join(scratch, "signal-tmp"), started = path.join(scratch, "signal-started"), report = path.join(scratch, "signal-report.json");
  fs.mkdirSync(temp);
  const test = "test/a-test.mjs";
  write(test, `${fs.readFileSync(path.join(dir, test), "utf8")}
import fs from "node:fs";
if (!process.env.__STRYKER_ACTIVE_MUTANT__) {
  fs.writeFileSync(${JSON.stringify(started)}, String(process.pid));
  await new Promise(resolve => setTimeout(resolve, 4000));
}
`);
  git("add", "-A"); git("commit", "-q", "-m", "signal fixture");
  // Give a run with missing observations its own finite cleanup path without sending it the test signal.
  const child = spawn(process.execPath, [script, "--tool", tool, "--report", report, "--budget", "15", "src/a.mjs:1-2"], {
    cwd: dir, detached: true, stdio: "ignore", env: { ...process.env, TMPDIR: temp },
  });
  let ended = false;
  const exited = new Promise(resolve => {
    child.once("error", () => { ended = true; resolve(null); });
    child.once("exit", status => { ended = true; resolve(status); });
  });
  let failure = "no live fixture test under its own launcher and Stryker group before the signal";
  try {
    const deadline = Date.now() + 10_000;
    while (!ended && Date.now() < deadline) {
      if (fs.existsSync(started) && fs.existsSync(report)) {
        const pid = Number(fs.readFileSync(started, "utf8"));
        const groups = Number.isSafeInteger(pid) && ownedGroups(pid, child.pid);
        const planned = JSON.parse(fs.readFileSync(report, "utf8")).files?.["src/a.mjs"]?.mutants?.length;
        if (groups && planned && groups.every(groupRuns) && worktrees(git) === 2) {
          if (!child.kill("SIGTERM") || await exited !== 130) return "owned launcher did not exit 130 after SIGTERM";
          if (groups.some(groupRuns)) return "an owned fixture process group still has running members";
          if (worktrees(git) !== 1 || fs.readdirSync(temp).length !== 0) return "the fixture's temporary checkout was left behind";
          return "";
        }
      }
      await pause(100);
    }
  } catch (error) {
    failure = error.message === "could not read the fixture's process state" ? error.message : "could not verify the signal fixture";
  } finally {
    await exited;
  }
  return failure;
}
