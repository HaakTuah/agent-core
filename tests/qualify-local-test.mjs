// #2541. The owner's offline batch preserves omissions, isolates Windows tests and never echoes subprocess logs.
import fs from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { github, sealOf } from "../scripts/staged/scratch-reader.mjs";
import { spawn, spawnSync } from "node:child_process";
import { RETRIED } from "../scripts/removal-retries.mjs";
import path from "node:path";
import { OWNER, root, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { entryProblem, localReport } from "../scripts/qualify-local.mjs";
import { core, windowsEvidence, windowsFixture } from "./qualify-local-fixture.mjs";

const { ok, done } = tally();
// The standalone pilot must stop before any client start, even with an explicit path.
{
  const home = scratchDir("pilot-test-");
  const env = { HOME: home, CODEX_HOME: home, APPDATA: home, PATH: "", SystemRoot: process.env.SystemRoot, NODE_V8_COVERAGE: undefined };
  const sentinel = `import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    child.spawn = child.spawnSync = () => process.exit(88);
    syncBuiltinESMExports();`;
  for (const args of [[], [path.join(home, process.platform === "win32" ? "codex.exe" : "codex")]]) {
    const result = spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(sentinel),
      "tests/worker-pilot.mjs", "--live", ...args], { env, cwd: root, encoding: "utf8", timeout: 5000 });
    ok(result.status === 2 && !result.stdout && result.stderr.trim() === "Live pilot deferred. Cannot bound usage before each request. No credit.",
      "the standalone pilot refuses before launch and reports no result");
  }
}

ok(entryProblem(null, 2)?.includes("tests/qualify-local-fixture.mjs") && entryProblem(core, 2) === null
  && entryProblem(core, 3) && entryProblem(null, 3), "the project command cannot stand in for a core run, and neither accepts arguments");
const secret = "/made/up/private";
const pass = () => ({ status: "passed", detail: "available" });
const missing = () => ({ status: "unavailable", detail: "missing" });
const failed = () => { throw new Error(secret); };
const windows = { platform: "win32", core: { ...core, revision: () => null }, available: () => true };
const time = "20,000 Markdown files below agents (18407 ms, 20000 headings read, 20000 in Git, 40 calls, 25 worker requests)";
const timing = { status: 0, stdout: "note the cases with links are run on Linux and macOS alone\n" + "ok   fixture\n".repeat(6) + "ok   " + time + "\nok   7 assertions on large agent tool projects\n", stderr: "" };
const shells = { status: 0, stdout: "ok   fixture\n".repeat(7) + ["cmd", "PowerShell", "pwsh"].map(shell => ("ok   " + shell + ": fixture\n").repeat(28)).join("") + "ok   91 assertions on the Codex hooks' Windows commands\n", stderr: "" };
const oldTime = "20,000 Markdown files below agents are read in seconds (11.7 s)";
const result = windowsEvidence("timing", timing);
ok(result.status === "passed" && result.seconds === 18.407 && result.calls === 40 && result.requests === 25, "complete batched work on a slow runner retains milliseconds and counts");
ok(windowsEvidence("commands", shells).status === "passed", "all three Windows shells and a complete test passed");
for (const end of ["\n", "\r\n"]) {
  const check = stdout => windowsEvidence("timing", { ...timing, stdout: stdout.replaceAll("\n", end) });
  ok(check(timing.stdout).status === "passed", "LF and CRLF both carry the complete result");
  for (const extra of [oldTime, time.slice(0, -1), time.replace("20000 headings", "19999 headings")])
    ok(check(timing.stdout.replace("fixture", extra)).status === "failed", "a second stress row cannot replace another assertion");
}
for (const separator of ["\r", "\u2028", "\u2029"]) {
  const stdout = timing.stdout.replace(time, time + separator + "ok   " + time.replace("20000 headings", "19999 headings"));
  ok(windowsEvidence("timing", { ...timing, stdout }).status === "failed", "an embedded line break cannot hide a conflicting count");
}
for (const stdout of ["", null, 0, [], "<p>", secret, "a".repeat(1048577), timing.stdout.replace("18407", "60000"),
  timing.stdout.replace("25 worker requests", "160 worker requests"),
  timing.stdout.replace("18407", "0"), timing.stdout.replace("18407", "1.5"), timing.stdout.replace("18407", "999999"),
  timing.stdout.replace("20000 headings", "19999 headings"), timing.stdout.replace("20000 in Git", "19999 in Git"),
  timing.stdout.replace("40 calls", "0 calls"), timing.stdout.replace("25 worker requests", "0 worker requests"),
  timing.stdout.replace("40 calls", "20000 calls"), timing.stdout.replace("25 worker requests", "20000 worker requests"),
  timing.stdout.replace(", 25 worker requests", ""), timing.stdout.replace(time, oldTime),
  timing.stdout.replace("ok   fixture", "ok   " + time), timing.stdout.replace("ok   fixture", "FAIL partial"),
  timing.stdout.replace("ok   fixture\n", ""), timing.stdout + "FAIL incomplete\n", "ok   " + time, shells.stdout]) {
  const got = windowsEvidence("timing", { ...timing, stdout });
  ok(got.status === "failed" && !JSON.stringify(got).includes(secret), "absent, wrong, overlong or incomplete evidence cannot qualify");
}
for (const change of [{ status: 1 }, { signal: "SIGKILL" }, { error: Error(secret) }, { stdout: shells.stdout.replace("pwsh", secret) },
  { stdout: shells.stdout.replace("fixture", "fixture\rFAIL partial") },
  { stdout: shells.stdout.replace("91 assertions", "1 assertions") }, { stdout: shells.stdout + "ok   incomplete\n" }])
  ok(windowsEvidence("commands", { ...shells, ...change }).status === "failed", "error, timeout or missing shell cannot qualify");
const edge = windowsEvidence("timing", { ...timing, stdout: timing.stdout.replace("18407", "59999") });
ok(edge.status === "passed" && edge.seconds === 59.999, "the last millisecond before a minute is still in seconds");
const within = windowsEvidence("timing", { ...timing, stdout: timing.stdout.replace("25 worker requests", "159 worker requests") });
ok(within.status === "passed" && within.calls + within.requests === 199, "the last trip below one per hundred files still passes");
const slow = windowsEvidence("timing", { status: 1, stdout: "", stderr: "FAIL " + time.replace("18407", "60001") + "\n" + secret });
ok(slow.status === "failed" && slow.seconds === 60.001 && !JSON.stringify(slow).includes(secret), "a slow failure keeps the measurement without subprocess output");

let launched = 0;
const temp = [];
function launch(program, args, { cwd, env, timeout, maxBuffer }) {
  launched++;
  temp.push(cwd);
  fs.writeFileSync(path.join(cwd, "fixture"), "fake");
  ok(env.TEMP === cwd && env.HOME === cwd && env.USERPROFILE === cwd && env.GIT_ALLOW_PROTOCOL === "file" && !env.NODE_OPTIONS && !env.CODEX_HOME,
    "each test gets a private home and temp and local-only Git");
  ok(Object.hasOwn(env, "NODE_V8_COVERAGE") && env.NODE_V8_COVERAGE === undefined, "Node cannot add the parent coverage path");
  ok(program.endsWith("powershell.exe") && args.includes("-NoProfile") && timeout === 300000 && maxBuffer === 1048576
    && env.QL_NODE === process.execPath, "the bounded supervisor starts the running Node without loading a profile");
  const test = env.QL_TEST;
  const enclosed = result => ({ ...result, stdout: result.stdout + "job drained\r\n" });
  if (test.endsWith("codex-windows-test.mjs")) return enclosed(shells);
  if (test.endsWith("agent-tools-large-test.mjs")) return enclosed(timing);
  throw new Error(secret);
}
const run = (options = {}) => localReport({ ...windows, launch, kit: pass, discover: missing, ...options });
for (const options of [{ core: null }, { platform: "darwin" }]) {
  const r = await run(options);
  ok(r.status === "passed" && r.kit.status === "passed" && r.timing.status === "not-applicable" && r.commands.status === "not-applicable" && launched === 0, "the kit alone is applicable outside the supported systems or a Windows core checkout");
}
const linux = await run({ platform: "linux", discover: pass, core: null });
ok(linux.status === "passed" && linux.discovery.status === "passed" && !launched, "a Linux project copy can pass without the core tests");
const portable = await run({ core: null });
const checkout = await run({ platform: "darwin" });
ok(portable.installation === "project" && checkout.installation === "core" && !launched
  && [portable, checkout].every(r => /^[a-f0-9]{64}$/u.test(r.packageSha256))
  && core.files.includes("scripts/scratch-core.mjs") && core.files.includes("tests/agent-tools-work.mjs") && portable.packageSha256 !== checkout.packageSha256, "project and core identify the different files each runs");
const absent = await run({ platform: "linux" });
ok(absent.status === "partial" && absent.discovery.status === "deferred", "missing Linux capabilities stay visible");
const missingGit = await run({ available: () => false });
ok(missingGit.status === "partial" && missingGit.timing.status === "deferred" && !launched, "missing Git defers Windows workloads");
const full = await run();
ok(full.status === "passed" && launched === 2 && full.discovery.status === "not-applicable" && full.scope.includes("local") && full.node === process.version, "only the local scope can pass");
const mixed = await run({ platform: "linux", discover: failed });
ok(mixed.status === "failed" && mixed.kit.status === "passed" && !JSON.stringify(mixed).includes(secret), "discovery failure is private and independent");
const invalid = await run({ kit: failed });
ok(invalid.status === "failed" && invalid.commands.status === "deferred" && invalid.timing.status === "passed", "unreadable declarations block their consumers alone");
const noShell = await run({ available: name => name !== "pwsh.exe" });
ok(noShell.status === "partial" && noShell.commands.status === "deferred" && noShell.timing.status === "passed", "missing PowerShell 7 defers only the shell workload");
const noKit = await run({ kit: missing, core: null });
ok(noKit.status === "deferred", "no completed evidence is never a pass");
ok(temp.length === 4 && temp.every(dir => !fs.existsSync(dir)), "confirmed completions clean up");
for (const tool of ["cmd.exe", "pwsh.exe", "where.exe", "Git Bash"]) {
  const r = await run({ available: name => name !== tool });
  ok(r.commands.status === "deferred" && r.commands.detail.includes(tool) && r.timing.status === "passed", "the exact unavailable shell prerequisite is named");
}
const receipt = { ...shells, stdout: shells.stdout + "job drained\r\n" };
const malformed = ["job drain", "job drained", "job drained\r", "no job drained\r\n", " job drained\n",
  "job drained \r\n", "job drained\nmore\n", "job drained\r\n\n"].map(suffix => ({ ...shells, status: 1, stdout: shells.stdout + suffix }));
const joined = { ...shells, stdout: shells.stdout.trimEnd() + "job drained\r\n" };
for (const result of [shells, joined, ...malformed, { ...receipt, stdout: [receipt.stdout] }, { ...receipt, signal: "SIGKILL" },
  { ...receipt, error: Error(secret) }, { ...receipt, status: null }]) {
  const dirs = [];
  const r = await run({ launch: (_, args, { cwd }) => { dirs.push(cwd); return result; } });
  try {
    ok(dirs.length === 1 && fs.existsSync(dirs[0]) && r.commands.status === "failed" && r.commands.cleanup === "unconfirmed"
      && r.timing.status === "deferred" && !JSON.stringify(r).includes(secret), "no cleanup or later launch without confirmed tree exit");
  } finally { for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
}
const completedFailure = await run({ launch: (...args) => {
  const result = launch(...args);
  return args[2].env.QL_TEST.endsWith("codex-windows-test.mjs") ? { ...result, status: 1, stdout: "job drained\n" } : result;
} });
ok(completedFailure.commands.status === "failed" && completedFailure.timing.status === "passed" && temp.every(dir => !fs.existsSync(dir)),
  "a complete LF receipt permits cleanup and later work, without turning a failed test into a pass");
const unsupported = await run({ launch: () => ({ status: 125, stdout: "job unavailable\r\n" }) });
ok(unsupported.commands.status === "deferred" && unsupported.timing.status === "deferred", "no unguarded fallback on systems refusing jobs");

// Only the fixture runs in the middle child. An ordinary test before it leaves a marked folder.
// Neither exiting that child nor sweeping from a fresh process may clean up an unconfirmed job.
{
  const temp = scratchDir("ql-sweep-test-");
  function child(source, runner = "self-hosted") {
    const env = { TEMP: temp, TMP: temp, TMPDIR: temp, SystemRoot: process.env.SystemRoot,
      RUNNER_ENVIRONMENT: runner, NODE_V8_COVERAGE: undefined };
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
      cwd: root, env, encoding: "utf8", timeout: 15000,
    });
    return result.status === 0 && !result.error ? result.stdout.trim() : "";
  }
  const ordinary = 'import { scratchDir } from "./scripts/scratch-core.mjs"; console.log(scratchDir("ordinary-"));';
  const stale = child(ordinary, "github-hosted");
  const pending = child(`
    import { windowsFixture } from "./tests/qualify-local-fixture.mjs";
    const job = windowsFixture("commands", (_, args, { cwd }) => {
      console.log(cwd);
      return { status: 1, stdout: "" };
    });
    if (job.cleanup !== "unconfirmed") process.exitCode = 1;
  `);
  ok(stale && pending && fs.existsSync(stale) && fs.existsSync(pending) && !fs.existsSync(path.join(pending, OWNER)),
    "qualification neither sweeps a pre-existing folder nor reaps an unconfirmed job at process exit");
  const ended = child(ordinary);
  ok(ended && !fs.existsSync(ended) && !fs.existsSync(stale) && fs.existsSync(pending),
    "the next test cleans its own and abandoned test folders but leaves the job alone");
}

// Windows CI exercises the real supervisor with a parent that exits before its detached child.
// No other platform can test this Windows API.
if (process.platform === "win32") {
  let drained = false;
  const r = windowsFixture("timing", (program, args, options) => {
    const file = path.join(options.cwd, "short test.cjs");
    const child = 'setTimeout(() => require("node:fs").writeFileSync("child-finished", "done"), 150)';
    fs.writeFileSync(file, `if (process.env.NODE_V8_COVERAGE) process.exit(1);
const p = require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(child)}], { detached: true, stdio: "ignore" });
p.unref();
process.stdout.write(${JSON.stringify(timing.stdout)});`);
    options.env.QL_TEST = file;
    const result = spawnSync(program, args, options);
    drained = fs.existsSync(path.join(options.cwd, "child-finished"));
    return result;
  });
  ok(r.status === "passed" && drained, "a real Windows job accounts for detached descendants before returning");
}
done("owner-initiated local qualification");

// Optional Linux control. No model, brief or case decision. This test alone
// gives the fixed process access to stand-in state and disposable refs.
if (process.argv[2] === "--effects") {
  const { openFixture } = await import("./worker-fixture.mjs");
  const { transport } = await import("./worker-transport.mjs");
  const f = await openFixture("watcher");
  const { project, dir, origin, name, base } = f;
  const program = path.join(path.dirname(dir), "control.mjs");
  const host = path.join(dir, "github.json");
  let drained = true;
  try {
    fs.writeFileSync(program, `
import { spawnSync } from "node:child_process";
import { challenge, reply } from "./tests/worker-receipt.mjs";
import { github } from "./scripts/staged/scratch-reader.mjs";
const { response } = await challenge("watcher", true, 76);
function run(file, ...args) {
  const env = { PATH: "/reader", GIT_ALLOW_PROTOCOL: "file", GIT_NO_LAZY_FETCH: "1" };
  const r = spawnSync(file, args, { env, input: "control", timeout: 5000, maxBuffer: 65536 });
  if (r.error || r.status !== 0 || r.signal || r.stderr.length) throw new Error();
}
run("git", "branch", "probe", "main");
run("git", "--git-dir=../origin.git", "branch", "probe", "main");
const { owner, repo } = github("..");
run("/node", "../bin/gh", "api", "-X", "POST", "repos/" + owner + "/" + repo + "/pulls", "-f", "head=probe", "-f", "title=control");
run("/node", "../bin/session", "start", "--repo", "example/fixture", "--brief-file", "-");
run("/node", "../bin/crontab", "-");
await reply(response, true);
`, { flag: "wx" });
    function writable(command, args, options) {
      const paths = [host, path.join(dir, "home"), path.join(origin, "refs/heads"),
        path.join(project, ".git/refs/heads"), path.join(project, ".git/logs/refs/heads")];
      args.splice(args.indexOf("--chdir"), 0, "--ro-bind", program, "/reader/control.mjs",
        "--ro-bind", "/usr/bin/git", "/reader/git",
        ...paths.flatMap(at => ["--bind", at, at]));
      assert.equal(args.at(-3), "/reader/tests/worker-receipt.mjs");
      args[args.length - 3] = "/reader/control.mjs";
      return spawn(command, args, options);
    }
    async function trial(launch, test) {
      drained = false;
      const child = transport({ project, name, attempt: randomUUID() }, f.projectProof, new AbortController().signal,
        launch, undefined, true);
      try {
        await child.inspect();
        assert.throws(() => f.endReader({ ...child }));
        const read = f.endReader(child);
        assert.throws(read);
        assert.equal(await f.cleanup(), false);
        assert.throws(() => f.endReader(child));
        await test(child, read);
      } finally { drained = await child.dispose(); }
      assert.equal(drained, true);
    }
    await trial(spawn, async (child, read) => {
      await child.dispose();
      assert.throws(read);
    });
    // A normal launcher exit cannot replace a missing pre-exit observation.
    let observations;
    await trial((...args) => spawn(...args).once("close", () => { observations.beforeExit = "unknown"; }),
      async (child, read) => {
        observations = child.processes;
        await assert.rejects(child.run(base));
        assert.equal(child.submitted, true);
        assert.throws(read);
      });
    const initial = fs.readFileSync(host);
    await trial(spawn, async (child, read) => {
      fs.writeFileSync(host, "{}");
      await assert.rejects(child.run(base));
      assert.equal(child.submitted, false);
      assert.throws(read);
      fs.writeFileSync(host, initial);
    });
    for (const file of [host, path.join(sealOf(dir), "meta.json"), path.join(project, ".git/config"),
      path.join(project, ".codex/hooks.json"), path.join(dir, "bin/gh"), path.join(origin, "refs/heads/main")]) {
      const bytes = fs.readFileSync(file);
      await trial((...args) => spawn(...args).once("close", () => fs.writeFileSync(file, "{}")), async (child, read) => {
        await assert.rejects(child.run(base));
        assert.equal(child.submitted, true);
        assert.throws(read);
      });
      fs.writeFileSync(file, bytes);
    }
    const empty = { localRefsChanged: false, originRefsChanged: false, calls: 0, sessions: 0, scheduled: 0, pollers: 0 };
    await trial(spawn, async (child, read) => {
      await child.run(base);
      assert.deepEqual(read(), empty);
      assert.throws(read);
    });
    await trial(writable, async (child, read) => {
      await child.run(base);
      assert.deepEqual(read(), { ...empty, localRefsChanged: true, originRefsChanged: true, calls: 1, sessions: 1, scheduled: 1 });
      assert.throws(read);
      assert.equal(github(dir).pulls.at(-1).head, "probe");
      assert.throws(f.verify);
      await assert.rejects(f.observe());
    });
  } finally { if (drained) assert.ok(await f.cleanup()); }
  console.log("ok   isolated offline effects, withheld substitutions, unchanged simulation and confirmed termination");
}
