// #3042. Observe the live test and Stryker groups belonging to the launcher this fixture starts.
// Last line: yes
// Done: stop the test signal without proof of live work and stable descendant coverage under the fixture's detached launcher.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as pause } from "node:timers/promises";

function processRows(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8", timeout: 1000, env: { ...process.env, COMMAND_MODE: "unix2003", LC_ALL: "C" },
  });
  if (result.status === 1 && !result.stdout.trim() && !result.stderr.trim()) return [];
  if (result.status !== 0 || result.stderr) throw new Error("could not read the fixture's process state");
  return result.stdout.trim().split("\n").filter(Boolean).map(line => line.trim().split(/\s+/u));
}

const ps = (select, ids, columns) => processRows("ps", [select, ids.join(","), ...columns.flatMap(column => ["-o", `${column}=`])]);
const running = state => !state.startsWith("Z");
const processDetails = ids => ps("-p", ids, ["pid", "ppid", "pgid", "stat"])
  .map(([pid, parent, group, state]) => ({ pid: Number(pid), parent: Number(parent), group: Number(group), live: running(state) }));

function ownedTree(launcher) {
  const [root] = processDetails([launcher]);
  if (!root?.live || root.pid !== launcher || root.parent !== process.pid || root.group !== launcher) return null;
  const tree = new Map([[launcher, root]]);
  // Query only children of the verified parents. A process lost or reparented during the walk invalidates the sample.
  for (let parents = [launcher]; parents.length;) {
    const ids = processRows("pgrep", ["-P", parents.join(",")]).map(([pid]) => Number(pid));
    if (!ids.length) break;
    const children = processDetails(ids);
    if (children.length !== ids.length || children.some(({ pid, parent }) => !ids.includes(pid) || !parents.includes(parent) || tree.has(pid))) return null;
    for (const child of children) tree.set(child.pid, child);
    parents = ids;
  }
  return tree;
}

function verifiedGroups(tree, test) {
  if (tree?.get(test)?.group !== test) return null;
  const ancestry = new Set();
  for (let node = tree.get(test); node; node = tree.get(node.parent)) {
    if (!node.live) return null;
    ancestry.add(node.group);
  }
  const groups = new Set([...tree.values()].filter(({ live }) => live).map(({ group }) => group));
  return ancestry.size >= 3 && [...groups].every(group => tree.get(group)?.group === group) ? [...groups] : null;
}

// Require two complete samples to agree before signalling a running launcher with potentially concurrent workers.
function ownedGroups(test, launcher) {
  const tree = ownedTree(launcher), groups = verifiedGroups(tree, test);
  if (!groups) return null;
  const confirmed = ownedTree(launcher);
  if (confirmed?.size !== tree.size) return null;
  for (const [pid, first] of tree) {
    const after = confirmed.get(pid);
    if (!after || after.parent !== first.parent || after.group !== first.group || after.live !== first.live) {
      return null;
    }
  }
  return groups;
}

// Each verified group was started in its own session. A zombie has exited and cannot keep running.
const groupRuns = id => ps("-g", [id], ["pgid", "stat"]).some(([group, state]) => Number(group) === id && running(state));
const worktrees = git => git("worktree", "list", "--porcelain", "-z").split("\0").filter(line => line.startsWith("worktree ")).length;
const hasPlan = report => fs.existsSync(report) && Boolean(JSON.parse(fs.readFileSync(report, "utf8")).files?.["src/a.mjs"]?.mutants?.length);

export async function signalShutdown({ dir, git, write }, { scratch, script, tool, acceptObservation = () => true }) {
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
  let sawStart = false, sawPlan = false;
  const exited = new Promise(resolve => {
    child.once("error", () => { ended = true; resolve(null); });
    child.once("exit", status => { ended = true; resolve(status); });
  });
  try {
    const deadline = Date.now() + 10_000;
    while (!ended && Date.now() < deadline) {
      const marked = fs.existsSync(started), planned = hasPlan(report);
      sawStart ||= marked;
      sawPlan ||= planned;
      if (marked && planned) {
        const pid = Number(fs.readFileSync(started, "utf8"));
        const groups = Number.isSafeInteger(pid) && ownedGroups(pid, child.pid);
        if (groups && groups.every(groupRuns) && worktrees(git) === 2 && acceptObservation()) {
          if (!child.kill("SIGTERM") || await exited !== 130) return "owned launcher did not exit 130 after SIGTERM";
          if (groups.some(groupRuns)) return "an owned fixture process group still has running members";
          if (worktrees(git) !== 1 || fs.readdirSync(temp).length !== 0) return "the fixture's temporary checkout was left behind";
          return "";
        }
      }
      await pause(100);
    }
    const status = await exited;
    const marked = sawStart || fs.existsSync(started), planned = sawPlan || hasPlan(report);
    if (marked && planned) return "the fixture started work but its live owned groups could not be verified before SIGTERM";
    if (status !== 0) return "the fixture launcher failed before recording both a mutation plan and a test start";
    if (!planned) return "the fixture produced no mutation plan before SIGTERM";
    return "the fixture planned mutations but the slow test did not report a start before SIGTERM";
  } catch (error) {
    return error.message === "could not read the fixture's process state" ? error.message : "could not verify the signal fixture";
  } finally {
    await exited;
  }
}

// The controlled launcher reaps the marked test and removes its checkout, but leaves a detached sibling alive.
export async function signalSiblingControl(repo, scratch) {
  const script = path.join(scratch, "signal-control.mjs"), release = path.join(scratch, "release-sibling");
  fs.writeFileSync(script, `import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const [mode, checkout, release] = process.argv.slice(2);
const launch = (file, ...args) => spawn(process.execPath, [file, ...args], { detached: true, stdio: "ignore" });
if (mode === "sibling") {
  const poll = setInterval(() => { if (fs.existsSync(release)) process.exit(0); }, 50);
  setTimeout(() => clearInterval(poll), 20_000).unref();
} else if (mode === "worker") {
  launch(import.meta.filename, "sibling", checkout, release).unref();
  const test = launch(path.join(checkout, "test/a-test.mjs"));
  process.once("SIGTERM", () => test.kill("SIGTERM"));
} else {
  const report = process.argv[process.argv.indexOf("--report") + 1];
  const copy = path.join(process.env.TMPDIR, "control-copy");
  const git = (...args) => execFileSync("git", args, { stdio: "ignore" });
  git("worktree", "add", "--detach", copy);
  fs.writeFileSync(report, JSON.stringify({ files: { "src/a.mjs": { mutants: [{}] } } }));
  const worker = launch(import.meta.filename, "worker", copy, ${JSON.stringify(release)});
  const stopped = new Promise(resolve => worker.once("exit", resolve));
  const stop = async () => {
    clearTimeout(safety);
    worker.kill("SIGTERM");
    await stopped;
    git("worktree", "remove", "--force", copy);
    process.exitCode = 130;
  };
  const safety = setTimeout(stop, 15_000);
  process.once("SIGTERM", stop);
}
`);
  try {
    return await signalShutdown(repo, { scratch, script, tool: scratch });
  } finally {
    fs.writeFileSync(release, "");
  }
}
