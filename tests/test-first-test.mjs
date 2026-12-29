// Tests of the run of each test a pull request adds or changes on its base (scripts/test-first.mjs, run by
// scripts/select.mjs; tasks/tests.md, "A test is seen to fail first"; #1109): what node's errors say it could not
// import, what each run is said as, the environment a test runs with there, and runs on a merge commit in a scratch
// repository, through select.mjs as a project's job of tests runs it: a new test that fails on the base is seen to fail
// first, one that passes there is a note with its mend, one the base cannot import (a file or an export the change
// brings) is said as such and not counted against it, a package it cannot import blamed on the install only where
// nothing is installed, and none of them fails the step; --first off runs none, and a
// word it does not know is refused. Node's own modules and git.
//
//   node tests/test-first-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { run } from "../scripts/mutation-run.mjs";
import { bare, verdict } from "../scripts/bug-fails-first.mjs";
import { aPackage, shown, unimported } from "../scripts/test-first.mjs";
import { scratchDir, projectOf } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- what node's errors say it could not import ----
const dir = "/tmp/test-first-x/base";
ok(unimported(`Error [ERR_MODULE_NOT_FOUND]: Cannot find module '${dir}/src/new.mjs' imported from ${dir}/test/a.test.mjs`, dir) === "src/new.mjs, which is not there", "a module ESM cannot find is named, the copy's folder cut from its path");
const winDir = "C:\\Users\\RUNNER~1\\AppData\\Local\\Temp\\test-first-x\\base";
ok(unimported(`Error [ERR_MODULE_NOT_FOUND]: Cannot find module '${winDir}\\src\\new.mjs' imported from ${winDir}\\test\\a.test.mjs`, winDir) === "src/new.mjs, which is not there", "and one Windows' node names with \"\\\" is named with \"/\", as every line names a file");
ok(unimported("SyntaxError: The requested module '../src/sum.mjs' does not provide an export named 'product'") === "product, which ../src/sum.mjs does not export there", "an export a module does not provide is named with its module");
ok(unimported("Error: Cannot find module 'left-pad'\nRequire stack:\n  code: 'MODULE_NOT_FOUND'") === "left-pad, which is not there", "a package CommonJS cannot find is named");
ok(aPackage("Error: Cannot find module 'left-pad'") && aPackage("Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@scope/pkg' imported from /x/t.mjs") && !aPackage(`Cannot find module '${dir}/src/new.mjs'`) && !aPackage("Cannot find module './new.mjs'") && !aPackage("Cannot find module 'C:\\x\\new.mjs'"), "a package is told from a path node could not find");
ok(unimported("AssertionError: 1 !== 2") === null && unimported("") === null, "a failure that names nothing it could not import is none");

// ---- what each run is said as ----
const passes = shown({ file: "test/a.test.mjs", result: "passed", took: 0.2 }, "0123456789ab");
ok(passes.kind === "passes" && passes.line.startsWith("note ") && mended(passes.line.replace(/^note /u, "FAIL "), { from: projectOf() }) && /proves nothing of the change/u.test(passes.line), "a test that passes on the base is a note that it proves nothing of the change, with its mend", passes.line);
const fails = shown({ file: "test/a.test.mjs", result: "failed", took: 0.2, err: "AssertionError" }, "0123456789ab");
ok(fails.kind === "fails" && /fails on the base 0123456789ab/u.test(fails.line), "a test that fails on the base is seen to fail first", fails.line);
const cannot = shown({ file: "test/a.test.mjs", result: "failed", took: 0.2, err: `Cannot find module '${dir}/src/new.mjs'` }, "0123456789ab", dir);
ok(cannot.kind === "unimported" && /cannot be imported on the base .*src\/new\.mjs.*not counted against it/u.test(cannot.line), "a test the base cannot import is said as such, and not counted against it", cannot.line);
ok(shown({ file: "t.mjs", result: "timeout", took: 300 }, "x").kind === "stopped", "a test stopped at its limit is told nothing of");

// ---- the environment a test runs with on the base ----
const env = bare({ PATH: "/bin", GH_TOKEN: "t", GITHUB_TOKEN: "t", NPM_TOKEN: "t", MY_SECRET: "s", OPENAI_API_KEY: "k", DEPLOY_KEY: "k", GH_PAT: "p", NODE_PATH: "/n", GITHUB_ENV: "/f", GITHUB_OUTPUT: "/f", GITHUB_STEP_SUMMARY: "/f", GITHUB_PATH: "/f", ACTIONS_RUNTIME_TOKEN: "t", CORE_PRINTER_MARK: "0".repeat(32), GITHUB_SHA: "abc" });
ok(Object.keys(env).sort().join() === "GITHUB_SHA,NODE_PATH,PATH", "it holds no variable with a token, secret, key or the printer's mark or naming a file a step's commands write, and keeps the rest", Object.keys(env).join());

// ---- runs on a merge commit, through select.mjs, in a scratch repository ----
const select = fileURLToPath(new URL("../scripts/select.mjs", import.meta.url));
const tmp = scratchDir("test-first-test-");
const genv = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
delete genv.GITHUB_STEP_SUMMARY; delete genv.GITHUB_ENV;
delete genv.SELECT_BASE; // Only the scratch runs that name a base should have one.
const git = (...a) => execFileSync("git", a, { cwd: tmp, env: genv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true }); fs.writeFileSync(path.join(tmp, f), t); };
const runIt = (args = [], extra = {}, timeout = 0) => {
  const r = spawnSync(process.execPath, [select, ...args], { cwd: tmp, env: { ...genv, SELECT_BASE: "HEAD^1", ...extra }, encoding: "utf8", timeout, killSignal: "SIGKILL" });
  return { status: r.status, out: `${r.stdout}${r.stderr}${r.error ?? ""}` };
};
// (a pull request's branch merged into the base, as GitHub checks one out: HEAD^1 the base, HEAD^2 its head)
const merged = (branch, change) => {
  git("checkout", "-q", "main"); git("checkout", "-q", "-b", branch); change(); git("add", "-A"); git("commit", "-q", "-m", branch);
  git("checkout", "-q", "main"); git("checkout", "-q", "--detach"); git("merge", "-q", "--no-ff", "-m", `merge ${branch}`, branch);
};
const test = (from, body) => `import { sum } from "${from}";\nif (${body}) process.exit(1);\n`;
git("init", "-q", "-b", "main");
put("core-manifest.md", "# Core manifest\n\n| *shape check* | `checks/shape.json` |\n");
put("checks/shape.json", JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src/"], tests: ["test/"] }));
put("src/sum.mjs", "export const sum = xs => xs.slice(1).reduce((a, b) => a + b, 0);\n"); // (the first is dropped)
put("test/old.test.mjs", test("../src/sum.mjs", "sum([]) !== 0"));
git("add", "-A"); git("commit", "-q", "-m", "base");

merged("three-kinds", () => {
  put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\nexport const twice = x => 2 * x;\n");
  put("src/new.mjs", "export const one = 1;\n");
  put("test/first.test.mjs", test("../src/sum.mjs", "sum([1, 2]) !== 3")); // (fails on the base)
  put("test/after.test.mjs", test("../src/sum.mjs", "sum([]) !== 0")); // (passes there)
  put("test/file.test.mjs", "import { one } from \"../src/new.mjs\";\nif (one !== 1) process.exit(1);\n"); // (a new file)
  put("test/export.test.mjs", "import { twice } from \"../src/sum.mjs\";\nif (twice(2) !== 4) process.exit(1);\n"); // (a new export)
  // (one that would set a variable for the steps after it, and fails)
  put("test/env.test.mjs", "import fs from \"node:fs\";\nif (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, \"RUN=none\\n\");\nprocess.exit(1);\n");
});
const envFile = path.join(tmp, "github-env");
fs.writeFileSync(envFile, "");
let r = runIt(["--env", "RUN"], { GITHUB_ENV: envFile });
const written = fs.readFileSync(envFile, "utf8");
ok(r.status === 0, "what the base's runs show never fails the step", r.out);
ok(/test\/first\.test\.mjs fails on the base/u.test(r.out), "a new test that fails on the base is seen to fail first", r.out);
ok(/note test\/after\.test\.mjs, a test file this pull request adds or changes, passes on its base/u.test(r.out) && mended((r.out.split("\n").find(l => l.startsWith("note ")) ?? "").replace(/^note /u, "FAIL "), { from: projectOf() }), "one that passes on the base is a note that it proves nothing of the change, with its mend", r.out);
ok(/test\/file\.test\.mjs cannot be imported on the base [0-9a-f]+ \(src\/new\.mjs, which is not there\)/u.test(r.out), "one that imports a file the change brings is said as one the base cannot import", r.out);
ok(/test\/export\.test\.mjs cannot be imported on the base [0-9a-f]+ \(twice, which /u.test(r.out), "one that imports an export the change brings is said so too", r.out);
ok(/run on its base [0-9a-f]{12}: 2 fail there, 1 pass there \(proving nothing of the change\), 2 cannot be imported there, 0 told nothing of\./u.test(r.out), "the runs are counted, those the base cannot import apart from the rest", r.out);
ok(written.split("\n").filter(Boolean).length === 1 && /^RUN=/u.test(written) && !written.includes("RUN=none"), "a test on the base is given no variable naming a file a step's commands write, and the selection's line stands alone", written);
ok(git("worktree", "list", "--porcelain").split("\n").filter(l => l.startsWith("worktree ")).length === 1, "its working copy of the base is taken away");

// (run in a step of its own, as the core's job with the network cut off runs it: the same lines, on the job's summary)
const summary = path.join(tmp, "summary"), alone = (extra = {}) => spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/test-first.mjs", import.meta.url))], { cwd: tmp, env: { ...genv, GITHUB_STEP_SUMMARY: summary, ...extra }, encoding: "utf8" });
let a = alone({ SELECT_BASE: "HEAD^1" });
ok(a.status === 0 && /test\/first\.test\.mjs fails on the base/u.test(a.stdout) && /2 fail there, 1 pass there/u.test(fs.readFileSync(summary, "utf8")), "run alone, it says the same, on the job's summary too", `${a.stdout}${a.stderr}`);
a = alone();
ok(a.status === 0 && /no base is told/u.test(a.stdout), "run alone with no base told, it runs nothing and says so", a.stdout);

r = runIt(["--first", "off"]);
ok(r.status === 0 && !/ on (?:the|its) base /u.test(r.out), "--first off runs no test on the base", r.out);
r = runIt(["--first", "maybe"]);
ok(r.status === 1 && /neither on nor off/u.test(r.out), "a word --first does not know is refused", r.out);

// #2800: a launch error proves nothing, even where the same run result usually means failure.
const missing = { file: "missing.mjs", result: "failed", launchError: "EACCES", took: 0 };
const incomplete = verdict([missing], { base: "base" }), unknown = shown(missing, "base");
ok(!incomplete.failed.length && /incomplete.*EACCES/u.test(incomplete.mend) && unknown.kind === "stopped"
  && unknown.line.includes("EACCES"), "neither check counts a launch error alone as a failing test");

// Only the check loads this hook. Give one test a missing working directory so the real
// spawn fails, with and without stderr capture. Let the next test run normally.
const absent = () => {
  put("test/absent.test.mjs", test("../src/sum.mjs", "false"));
  put("missing.mjs", `
    import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const spawn = child.spawn;
    child.spawn = (command, args, options) => {
      if (command === process.execPath) {
        if (args[0].endsWith("absent.test.mjs")) options = { ...options, cwd: "./no-such-directory" };
        // On Linux a regular file as cwd throws synchronously. A failed spawn may also lack a pipe.
        if (args[0].endsWith("bad-dir.mjs")) options = { ...options, cwd: "./missing.mjs" };
        if (args[0].endsWith("no-pipe.mjs")) options = { ...options, cwd: "./no-such-directory", stdio: "ignore" };
      }
      return spawn(command, args, options);
    };
    syncBuiltinESMExports();
  `);
};
const checked = (script, ...args) => spawnSync(process.execPath, ["--import", "./missing.mjs", fileURLToPath(script), ...args],
  { cwd: tmp, env: { ...genv, SELECT_BASE: "HEAD^1" }, encoding: "utf8" });
const gate = () => checked(new URL("../scripts/bug-fails-first.mjs", import.meta.url), "--run");
merged("missing-and-pass", () => { absent(); put("test/pass.test.mjs", test("../src/sum.mjs", "sum([]) !== 0")); });
let proof = gate();
ok(proof.status === 1 && /absent\.test\.mjs .*could not start.*ENOENT/u.test(proof.stdout)
  && /pass\.test\.mjs on the base: passed/u.test(proof.stdout) && /FAIL .*incomplete.*ENOENT.*Mend:/u.test(proof.stdout)
  && mended(proof.stdout, { from: projectOf() }), "a launch error and a pass leave proof incomplete with a reason and mend", proof.stdout + proof.stderr);

merged("missing-and-fail", () => { absent(); put("test/later.test.mjs", test("../src/sum.mjs", "sum([1]) !== 1")); });
proof = gate();
ok(proof.status === 0 && /absent\.test\.mjs .*could not start.*ENOENT/u.test(proof.stdout)
  && /later\.test\.mjs, .*fails on its base/u.test(proof.stdout), "only the later failure proves the bug", proof.stdout + proof.stderr);
const report = checked(new URL("../scripts/test-first.mjs", import.meta.url));
ok(report.status === 0 && /absent\.test\.mjs .*could not start.*ENOENT/u.test(report.stdout)
  && /later\.test\.mjs fails on the base/u.test(report.stdout) && /1 fail there, 0 pass there .*0 cannot be imported there, 1 told nothing of/u.test(report.stdout),
  "the summary counts only the test that ran as failing", report.stdout + report.stderr);

merged("launch-errors", () => {
  absent();
  for (const file of ["bad-dir", "no-pipe", "pass"]) put(`test/${file}.mjs`, test("../src/sum.mjs", "sum([]) !== 0"));
  put("test/real.mjs", test("../src/sum.mjs", "sum([1]) !== 1"));
});
const launchErrors = out => /bad-dir\.mjs .*could not start.*(?:ENOTDIR|ENOENT)/u.test(out)
  && /no-pipe\.mjs .*could not start.*ENOENT/u.test(out);
proof = gate();
ok(proof.status === 0 && launchErrors(proof.stdout) && /pass\.mjs on the base: passed/u.test(proof.stdout)
  && /real\.mjs, .*fails on its base/u.test(proof.stdout), "the gate keeps running after a bad directory and a missing pipe", proof.stdout + proof.stderr);
const mixed = checked(new URL("../scripts/test-first.mjs", import.meta.url));
ok(mixed.status === 0 && launchErrors(mixed.stdout) && /real\.mjs fails on the base/u.test(mixed.stdout)
  && /1 fail there, 1 pass there .*0 cannot be imported there, 3 told nothing of/u.test(mixed.stdout),
  "the summary still sees the pass and failure after both kinds of launch error", mixed.stdout + mixed.stderr);

merged("no-test", () => put("src/sum.mjs", "export const sum = xs => xs.reduce((a, b) => a + b, 0);\n"));
r = runIt();
ok(r.status === 0 && /adds or changes no test file, so none is run on its base/u.test(r.out), "a change with no test runs none on the base", r.out);

merged("a-package", () => put("test/pad.test.mjs", "import pad from \"left-pad\";\nif (pad(\"1\", 2) !== \" 1\") process.exit(1);\n"));
r = runIt();
ok(r.status === 0 && /test\/pad\.test\.mjs cannot be imported on the base/u.test(r.out) && mended((r.out.split("\n").find(l => l.startsWith("note nothing the project installed")) ?? "").replace(/^note /u, "FAIL "), { from: projectOf() }), "where nothing installed was linked and a package could not be imported, a note says the selection runs before the install, with its mend", r.out);

// #3432: the child's clock can start before the parent exits. Observe the process itself.
// Have it hold stderr open until killed. The watch and watchdog clean up a real leak.
const control = scratchDir("test-first-child-");
const ready = path.join(control, "ready"), release = path.join(control, "release");
fs.writeFileSync(release, "");
const leftover = `
  const fs = require("node:fs");
  fs.writeSync(2, "still open");
  const release = process.env.TEST_FIRST_RELEASE;
  fs.watch(release, () => { if (!fs.existsSync(release)) process.exit(); });
  setTimeout(() => {
    fs.writeFileSync(process.env.TEST_FIRST_READY, "expired");
    process.exit(1);
  }, 15000);
  process.send(process.pid);
`;
merged("a-leftover", () => put("test/leftover.test.mjs", `
  import { spawn } from "node:child_process";
  import fs from "node:fs";
  const child = spawn(process.execPath, ["-e", ${JSON.stringify(leftover)}], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
  child.once("message", pid => {
    if (pid === child.pid) fs.writeFileSync(process.env.TEST_FIRST_READY, String(pid));
    process.exit(1);
  });
`));

// An orphan may be dead but still waiting to be reaped on Linux.
function stopped(pid) {
  try {
    process.kill(pid, 0);
    if (process.platform !== "linux") return false;
    try { return /^\d+ \(.*\) [ZX]/u.test(fs.readFileSync(`/proc/${pid}/stat`, "utf8")); }
    catch (e) {
      // If reaped between the probe and the read, confirm absence with signal zero.
      if (e.code === "ENOENT" || e.code === "ESRCH") process.kill(pid, 0);
      return false;
    }
  } catch (e) { return e.code === "ESRCH"; }
}
try {
  r = runIt([], { TEST_FIRST_READY: ready, TEST_FIRST_RELEASE: release }, 10000);
  ok(r.status === 0 && /test\/leftover\.test\.mjs fails on the base/u.test(r.out),
    "the caller finishes with the expected failure even with stderr held open", r.out);
  const pid = fs.existsSync(ready) ? Number(fs.readFileSync(ready, "utf8")) : NaN;
  const started = Number.isSafeInteger(pid) && pid > 0;
  // Allow signal delivery only while the process still runs.
  const wait = new Int32Array(new SharedArrayBuffer(4));
  let ended = started && stopped(pid);
  for (let i = 0; i < 200 && started && !ended; i++) {
    Atomics.wait(wait, 0, 0, 10);
    ended = stopped(pid);
  }
  ok(ended && fs.readFileSync(ready, "utf8") === String(pid),
    "the descendant that held stderr open was stopped before its watchdog expired", started ? "still running or expired" : "no ready child");
} finally {
  fs.unlinkSync(release);
}

const ordinary = await run(["-e", 'process.stderr.write("ordinary error"); process.exitCode = 1'], tmp, 10, genv, undefined, 100);
ok(ordinary.result === "failed" && ordinary.err === "ordinary error", "the runner preserves ordinary error output");

merged("ruby", () => put("test/sum_test.rb", "exit 0\n"));
r = runIt();
ok(r.status === 0 && /not run on the base: test\/sum_test\.rb, which node does not run by itself/u.test(r.out), "a test file node does not run by itself is named and not run", r.out);

// (a pull request that adds the project's first package.json, what it installs standing at the root: nothing is linked
// into the base's copy, since the base tracks no package.json, and the install is not what is blamed)
merged("first-package", () => {
  put("package.json", "{\"name\": \"x\", \"type\": \"module\"}\n");
  put("test/pad2.test.mjs", "import pad from \"left-pad\";\nif (pad(\"1\", 2) !== \" 1\") process.exit(1);\n");
});
put("node_modules/left-pad/index.js", "module.exports = (s, n) => String(s).padStart(n);\n");
r = runIt();
fs.rmSync(path.join(tmp, "node_modules"), { recursive: true, force: true });
ok(r.status === 0 && /test\/pad2\.test\.mjs cannot be imported on the base/u.test(r.out) && !/note nothing the project installed/u.test(r.out) && /stands beside no package\.json its base [0-9a-f]{12} tracks/u.test(r.out), "where the base tracks no package.json beside what the project installed, the package is said as what the change brings, and no note blames the install", r.out);

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
