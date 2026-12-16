// #2541. The owner's offline batch preserves omissions, isolates Windows tests and never echoes subprocess logs.
import fs from "node:fs";
import path from "node:path";
import { tally } from "../scripts/scratch-core.mjs";
import { localReport, windowsEvidence, windowsFixture } from "../scripts/qualify-local.mjs";

const { ok, done } = tally();
const secret = "/made/up/private";
const pass = () => ({ status: "passed", detail: "available" });
const missing = () => ({ status: "unavailable", detail: "missing" });
const failed = () => { throw new Error(secret); };
const windows = { platform: "win32", checkout: true, available: () => true };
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
function launch(program, [test], { cwd, env, timeout, maxBuffer }) {
  launched++;
  temp.push(cwd);
  fs.writeFileSync(path.join(cwd, "fixture"), "fake");
  ok(env.TEMP === cwd && env.HOME === cwd && env.USERPROFILE === cwd && env.GIT_ALLOW_PROTOCOL === "file" && !env.NODE_OPTIONS && !env.CODEX_HOME,
    "each test gets a private home and temp and local-only Git");
  ok(program === process.execPath && timeout === 300000 && maxBuffer === 1048576, "the running Node starts the bounded test");
  if (test.endsWith("codex-windows-test.mjs")) return shells;
  if (test.endsWith("agent-tools-large-test.mjs")) return timing;
  throw new Error(secret);
}
const run = (options = {}) => localReport({ ...windows, launch, kit: pass, discover: missing, revision: () => null, ...options });
for (const options of [{ checkout: false }, { platform: "darwin" }]) {
  const r = await run(options);
  ok(r.status === "passed" && r.kit.status === "passed" && r.timing.status === "not-applicable" && r.commands.status === "not-applicable" && launched === 0, "the kit alone is applicable outside the supported systems or a Windows core checkout");
}
const linux = await run({ platform: "linux", discover: pass, checkout: false });
ok(linux.status === "passed" && linux.discovery.status === "passed" && !launched, "a Linux project copy can pass without the core tests");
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
const noKit = await run({ kit: missing, checkout: false });
ok(noKit.status === "deferred", "no completed evidence is never a pass");
try { windowsFixture("commands", (...args) => { launch(...args); throw new Error(secret); }); } catch { /* reported by localReport */ }
ok(temp.length === 5 && temp.every(dir => !fs.existsSync(dir)), "temporary projects were removed on success and failure");
done("owner-initiated local qualification");
