// #2541. The owner's offline batch preserves omissions, isolates Windows tests and never echoes subprocess logs.
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { RETRIED } from "../scripts/removal-retries.mjs";
import path from "node:path";
import { OWNER, root, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { entryProblem, localReport } from "../scripts/qualify-local.mjs";
import { core, windowsEvidence, windowsFixture } from "./qualify-local-fixture.mjs";

const { ok, done } = tally();
ok(entryProblem(null, 2)?.includes("tests/qualify-local-fixture.mjs") && entryProblem(core, 2) === null
  && entryProblem(core, 3) && entryProblem(null, 3), "the project command cannot stand in for a core run, and neither accepts arguments");
const secret = "/made/up/private";
const pass = () => ({ status: "passed", detail: "available" });
const missing = () => ({ status: "unavailable", detail: "missing" });
const failed = () => { throw new Error(secret); };
const windows = { platform: "win32", core: { ...core, revision: () => null }, available: () => true };
const time = "20,000 Markdown files below agents are read in seconds (11.7 s)";
const timing = { status: 0, stdout: "note the cases with links are run on Linux and macOS alone\n" + "ok   fixture\n".repeat(6) + "ok   " + time + "\nok   7 assertions on the fixture\n", stderr: "" };
const shells = { status: 0, stdout: "ok   fixture\n".repeat(7) + ["cmd", "PowerShell", "pwsh"].map(shell => ("ok   " + shell + ": fixture\n").repeat(28)).join("") + "ok   91 assertions on the Codex hooks' Windows commands\n", stderr: "" };
const result = windowsEvidence("timing", timing);
ok(result.status === "passed" && result.seconds === 11.7, "the original timing assertion and complete Windows test both passed");
ok(windowsEvidence("commands", shells).status === "passed", "all three Windows shells and a complete test passed");
for (const stdout of ["", null, 0, [], "<p>", secret, "a".repeat(1048577), timing.stdout.replace("11.7", "999999"), timing.stdout.replace("11.7", "12.1"),
  timing.stdout.replace("ok   fixture", "ok   " + time), timing.stdout.replace("ok   fixture", "FAIL partial"),
  timing.stdout.replace("ok   fixture\n", ""), timing.stdout + "FAIL incomplete\n", "ok   " + time, shells.stdout]) {
  const got = windowsEvidence("timing", { ...timing, stdout });
  ok(got.status === "failed" && !JSON.stringify(got).includes(secret), "absent, wrong, overlong or incomplete evidence cannot qualify");
}
for (const change of [{ status: 1 }, { signal: "SIGKILL" }, { error: Error(secret) }, { stdout: shells.stdout.replace("pwsh", secret) },
  { stdout: shells.stdout.replace("91 assertions", "1 assertions") }, { stdout: shells.stdout + "ok   incomplete\n" }])
  ok(windowsEvidence("commands", { ...shells, ...change }).status === "failed", "error, timeout or missing shell cannot qualify");
const rounded = windowsEvidence("timing", { ...timing, stdout: timing.stdout.replace("11.7", "12.0") });
ok(rounded.status === "passed" && rounded.seconds === 12, "a time rounded up still preserves the original strict assertion");
const slow = windowsEvidence("timing", { status: 1, stdout: "", stderr: "FAIL " + time.replace("11.7", "13.0") + "\n" + secret });
ok(slow.status === "failed" && slow.seconds === 13 && !JSON.stringify(slow).includes(secret), "a time failure keeps the measurement alone");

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
  && core.files.includes("scripts/scratch-core.mjs") && portable.packageSha256 !== checkout.packageSha256, "project and core identify the different files each runs");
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
