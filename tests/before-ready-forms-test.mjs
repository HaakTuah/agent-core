// Tests of the script that runs the checks a builder runs before ready (before-ready.mjs; #1413, point 6), in a project's
// form (#1785) and with no --created given (#1855). Git and Node's own modules.
//
//   node tests/before-ready-forms-test.mjs
import { fork, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { ok, done, tmp, script, fake, asked, standIn, env, git, write, repo, description, run, trees } from "../scripts/before-ready-scratch.mjs";

// Replace the parent fixture's Git arguments in the environment so they cannot mask a missing guard.
const fixture = new URL("../scripts/before-ready-scratch.mjs", import.meta.url);
const caller = { ...env, GIT_CONFIG_COUNT: "0", GIT_CONFIG_PARAMETERS: "'maintenance.autoDetach=true' 'gc.autoDetach=true'" };
const direct = spawnSync(process.execPath, ["--input-type=module", "-e", `
  import { execFileSync } from "node:child_process";
  import { env, git, repo } from ${JSON.stringify(fixture.href)};
  if (env.GIT_MARK || env.GH_MARK || env.GITHUB_MARK || env.Git_Mixed) process.exit(1);
  if (env.KEEP_MARK !== "1" || env.GIT_ALLOW_PROTOCOL !== "file") process.exit(1);
  const cwd = repo("local");
  console.log(git(cwd, "config", "--get", "core.fsmonitor").trim());
  // The merge in before-ready inherits the environment alone, without the fixture's Git arguments.
  for (const key of ["maintenance.autoDetach", "gc.autoDetach"]) {
    if (execFileSync("git", ["config", "--get", key], { cwd, env, encoding: "utf8" }).trim() !== "false") process.exit(1);
  }
`], { encoding: "utf8", env: { ...caller, KEEP_MARK: "1", GIT_MARK: "1", GH_MARK: "1", GITHUB_MARK: "1", Git_Mixed: "1" } });
ok(direct.status === 0 && direct.stdout.trim() === "false",
  "standalone fixtures keep ordinary settings and guard Git with foreground maintenance even in child commands", direct.error?.message ?? direct.stderr);

let r;
// a project: its copy's checks.mjs, naming no part, so that the project's calls give the parts and their inputs (#1785)
const project = repo("project");
write(project, "core-manifest.md", "# Core manifest\n");
write(project, "core/scripts/checks.mjs", `import fs from "node:fs";\nconst a = process.argv.slice(2);\nconsole.log("args", JSON.stringify(a.map(x => x.endsWith("description.md") ? "<file>" : x)), "body", JSON.stringify(fs.readFileSync(a[a.indexOf("--description") + 1], "utf8")));\n`);
git(project, "add", "-A"); git(project, "commit", "-q", "-m", "base");
git(project, "checkout", "-q", "-b", "change"); write(project, "x.md", "x\n"); git(project, "add", "-A"); git(project, "commit", "-q", "-m", "change");
r = run(project, description("the project's description\n"), "--base", "main");
ok(r.status === 0 && r.out.includes(`args ["copies","description","--from-calls","--description","<file>","--base","HEAD^1"] body "the project's description\\n"`) && trees(project) === 1,
  "in a project it runs its copy's checks.mjs on the copies and description parts alone, each with the inputs the project's own calls give (#1785), never the package checks, on the description given, against the merge's base", r.out);

// #1480: compare synthetic inputs at each child. Replace gh on all systems, including Windows.
{
  const dir = repo("inputs"), created = "2026-12-01T00:00:00Z";
  const sign = ["fixture", "only"].join("-");
  const supplied = { ...env, EXTRA_INPUT: "unused", NODE_V8_COVERAGE: path.join(tmp, "coverage"), GH_TOKEN: sign, GITHUB_REPOSITORY: "example-owner/example-repo",
    PR_HARDENING: "true", GITHUB_REF: "refs/pull/11/merge", CORE_PRINTER_MARK: "a".repeat(32), GIT_CONFIG_PARAMETERS: "'core.autocrlf=false'" };
  const setup = `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const spawn = cp.spawn;
cp.spawn = (cmd, args, options) => {
  if (cmd !== "gh") return spawn(cmd, args, options);
  console.log("checking probe");
  return spawn(process.execPath, ["inputs.mjs", "probe"], options);
};
syncBuiltinESMExports();`;
  write(dir, "inputs.mjs", `const e = process.env, mode = process.argv[2];
if (e.EXTRA_INPUT || "NODE_V8_COVERAGE" in e || e.CORE_PRINTER_MARK || !e.PATH || e.GIT_ALLOW_PROTOCOL !== "file" ||
    !e.GIT_CONFIG_PARAMETERS?.includes("core.hooksPath=/dev/null") || e.GIT_CONFIG_PARAMETERS.includes("core.autocrlf")) process.exit(1);
if (mode === "ordinary") {
  if (["GH_TOKEN", "PR_BODY", "PR_CREATED", "BASE_SHA", "BASE_REF", "PR_HARDENING", "GITHUB_REPOSITORY", "GITHUB_REF", "INPUT"].some(k => k in e)) process.exit(1);
} else {
  if (e.GH_TOKEN !== ${JSON.stringify(sign)} || e.GITHUB_REPOSITORY !== "example-owner/example-repo" || e.GH_HOST !== "gh.invalid") process.exit(1);
  if (mode === "probe") {
    if (e.PR_BODY || e.PR_CREATED || e.BASE_SHA || e.PR_HARDENING || e.GITHUB_REF) process.exit(1);
  } else if (e.PR_CREATED !== "${created}" || e.PR_HARDENING !== "true" || e.GITHUB_REF !== "refs/pull/11/merge" || !/^[a-f0-9]{40}$/.test(e.BASE_SHA) ||
      (mode === "named" ? e.PR_BODY !== "input" || e.INPUT !== "chosen" : "PR_BODY" in e)) process.exit(1);
}
console.log("checked", mode);`);
  write(dir, ".github/workflows/own-description.yml", `jobs:
  own-description:
    steps:
      - env:
          INPUT: chosen
          GH_TOKEN: \${{ github.token }}
          PR_BODY: \${{ github.event.pull_request.body }}
          PR_CREATED: \${{ github.event.pull_request.created_at }}
          PR_HARDENING: \${{ contains(github.event.pull_request.labels.*.name, 'hardening') }}
          BASE_SHA: \${{ github.event.pull_request.base.sha }}
        run: node inputs.mjs named
      - run: node inputs.mjs ordinary
`);
  write(dir, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
  const check = name => {
    git(dir, "add", "-A"); git(dir, "commit", "-qm", name);
    return spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(setup)}`, script,
      description("input"), "--base", "HEAD", "--created", created], { cwd: dir, env: supplied, encoding: "utf8" });
  };
  const result = check("core");
  ok(result.status === 0 && result.stdout.includes("checked named") && result.stdout.includes("checked ordinary") &&
    result.stdout.includes("checking probe") && !result.stdout.includes("gh could not read"), "the probe and named core step get their own inputs, the next step only its runtime");
  write(dir, "core-manifest.md", "# Core manifest\n");
  write(dir, "core/scripts/checks.mjs", 'await import("../../inputs.mjs");\n');
  const copy = check("project");
  ok(copy.status === 0 && copy.stdout.includes("checked copies"), "checks.mjs gets the project description inputs with the body by file alone");
}

// #1480: a child that ignores TERM keeps the step waiting. Its final line reaches us through the
// inherited pipe even if only the step dies. Advance just the preflight clock, once the child is live.
const blocked = repo("blocked");
write(blocked, "core-manifest.md", "# Core manifest\n");
write(blocked, "wait.mjs", `process.on("SIGTERM", () => {});
console.log("child waiting");
setTimeout(() => console.log("child escaped"), 3000);
`);
write(blocked, "core/scripts/checks.mjs", `import { spawnSync } from "node:child_process";
import fs from "node:fs";
const mode = fs.readFileSync(process.argv[process.argv.indexOf("--description") + 1], "utf8");
if (mode === "timeout") spawnSync(process.execPath, ["wait.mjs"], { stdio: "inherit" });
else {
  if (mode === "SIGHUP") fs.writeFileSync("../other-work", "keep");
  await import("../../wait.mjs");
}
`);
git(blocked, "add", "-A"); git(blocked, "commit", "-qm", "blocked");
const clock = `import { mock } from "node:test";
mock.timers.enable({ apis: ["setTimeout"] });
process.once("message", stop => {
  if (stop === "timeout") mock.timers.tick(300_000);
  else process.emit(stop, stop);
});
process.channel.unref();`;
for (const stop of ["timeout", "SIGINT", "SIGTERM", "SIGHUP"]) {
  const scratch = path.join(tmp, stop);
  fs.mkdirSync(scratch);
  const child = fork(script, [description(stop), "--base", "HEAD"], {
    cwd: blocked, env: { ...env, TMPDIR: scratch, TEMP: scratch, TMP: scratch }, silent: true,
    execArgv: ["--import", `data:text/javascript,${encodeURIComponent(clock)}`], timeout: 20000, killSignal: "SIGKILL",
  });
  let out = "", sent = false;
  child.stderr.on("data", chunk => { out += chunk; });
  child.stdout.on("data", chunk => {
    out += chunk;
    if (!sent && out.includes("child waiting")) {
      sent = true;
      // Windows emulates kill by terminating the process, so deliver the event to Node there.
      if (stop === "timeout" || process.platform === "win32") child.send(stop); else child.kill(stop);
    }
  });
  const status = await new Promise(resolve => child.once("close", resolve));
  ok(sent && status === 1 && out.includes(stop === "timeout" ? "timed out" : stop) && out.includes("checks.mjs") &&
    !out.includes("child escaped") && mended(out) && !out.includes("checks pass on the merge"),
    `${stop} fails the project step with its mend and stops its child`, out);
  const left = fs.readdirSync(scratch);
  if (stop === "SIGHUP") {
    ok(trees(blocked) === 1 && left.length === 1 && out.includes("other-work") &&
      fs.readFileSync(path.join(scratch, left[0], "other-work"), "utf8") === "keep",
      "an interruption reports and preserves other work beside the checkout", out);
  } else ok(trees(blocked) === 1 && !left.length, `${stop} removes the scratch folder and registration`, out);
}

// #3107: keep ordinary failures through an interruption. Model a synchronous OS start error and
// a group whose leader has exited but which still answers after a stop request.
function steps(mode) {
  const dir = repo(mode), scratch = path.join(tmp, mode + "-scratch");
  fs.mkdirSync(scratch);
  write(dir, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
  write(dir, ".github/workflows/own-description.yml", `jobs:
  own-description:
    steps:
      - name: first
        env: { STEP: first }
        run: ${mode === "interrupt" ? "exit 7" : "echo first-ran"}
      - name: second
        env: { STEP: second }
        run: ${mode === "interrupt" ? "node -e 'setTimeout(() => {}, 3000)'" : "echo second-ran"}
      - name: last
        run: echo last-ran
`);
  git(dir, "add", "-A"); git(dir, "commit", "-qm", mode);
  const setup = `import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
const mode = ${JSON.stringify(mode)}, spawn = cp.spawn;
cp.spawn = (cmd, args, opts) => {
  const step = opts?.env?.STEP;
  if (cmd === "gh" || step === "first" && mode === "launch")
    throw Object.assign(new Error("fixture"), { code: "E2BIG" });
  const child = spawn(cmd, args, opts);
  if (step === "second" && mode === "interrupt") child.once("spawn", () => process.emit("SIGINT", "SIGINT"));
  if (step === "first" && ["pending", "drained"].includes(mode)) {
    const kill = process.kill;
    process.kill = (pid, signal) => {
      if (pid !== -child.pid) return kill(pid, signal);
      if (signal === "SIGKILL") console.log("worker stop requested");
      else if (mode === "drained") throw Object.assign(new Error("collected"), { code: "ESRCH" });
      return true;
    };
  }
  return child;
};
syncBuiltinESMExports();`;
  const result = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(setup)}`, script,
    description("body"), "--base", "HEAD"], { cwd: dir, env: { ...env, TMPDIR: scratch, TEMP: scratch, TMP: scratch,
      ...(mode === "probe" && { GITHUB_REPOSITORY: "example-owner/example-repo",
        PATH: fake("gh-launch", "exit 1") + path.delimiter + env.PATH }) }, encoding: "utf8", timeout: 20000, killSignal: "SIGKILL" });
  return { status: result.status, out: result.stdout + result.stderr, count: trees(dir), left: fs.readdirSync(scratch) };
}
const probe = steps("probe");
ok(probe.status === 0 && probe.out.includes("gh could not read") && probe.out.includes("last-ran"),
  "a synchronous probe launch error leaves the probe unavailable", probe.out);
const launch = steps("launch");
ok(launch.status === 1 && launch.count === 1 && !launch.left.length &&
  /FAIL .*first.*E2BIG.*Mend:/u.test(launch.out) && mended(launch.out) && !launch.out.includes("first-ran") &&
  launch.out.includes("second-ran") && launch.out.includes("last-ran"),
  "a failed step launch names the error and lets later checks run", launch.out);
const interrupted = steps("interrupt");
ok(interrupted.status === 1 && interrupted.count === 1 && !interrupted.left.length && !interrupted.out.includes("last-ran") &&
  /FAIL 2 of .*failed: own-description\.yml: first; own-description\.yml: second\./u.test(interrupted.out) && mended(interrupted.out),
  "an interrupted step and every earlier failure stay in the summary", interrupted.out);
if (process.platform !== "win32") {
  const drained = steps("drained");
  ok(drained.status === 1 && drained.out.includes("worker stop requested") && drained.out.includes("unfinished work") &&
    !drained.out.includes("second-ran") && drained.count === 1 && !drained.left.length && mended(drained.out),
    "stopping unfinished work fails the step even when its group is then empty", drained.out);
  const pending = steps("pending");
  ok(pending.status === 1 && pending.out.includes("worker stop requested") && !pending.out.includes("checks pass on the merge") &&
    !pending.out.includes("second-ran") && pending.count === 2 && pending.left.length === 1 && pending.out.includes("worktree cleanup") && mended(pending.out),
    "a successful shell with work left to stop fails and preserves the checkout if the group still answers", pending.out);
}

// no --created: the time now is given in the form the host's is, without milliseconds, so the lines the description check
// asks only of a pull request opened since a day are asked, never skipped in silence (#1855)
if (process.platform !== "win32") {
  const lines = repo("lines");
  const checkScript = fileURLToPath(new URL("../scripts/pr-description.mjs", import.meta.url));
  write(lines, ".github/workflows/own-description.yml", `name: own-description
jobs:
  own-description:
    steps:
      - name: The description has its parts
        env:
          PR_BODY: \${{ github.event.pull_request.body }}
          PR_CREATED: \${{ github.event.pull_request.created_at }}
          BASE_SHA: \${{ github.event.pull_request.base.sha }}
        run: node "${checkScript}" ""
`);
  write(lines, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
  write(lines, "base.md", "the base\n");
  git(lines, "add", "-A"); git(lines, "commit", "-q", "-m", "base"); git(lines, "remote", "add", "origin", "https://github.com/example-owner/example-repo.git");
  git(lines, "checkout", "-q", "-b", "change"); write(lines, "head.md", "the change\n"); git(lines, "add", "-A"); git(lines, "commit", "-q", "-m", "change");
  // (the host's copy of the check on the base, as it was when the pull request opened: it holds the line "Waits on:")
  const held = Buffer.from("export const WAITS_SINCE = 1;\n").toString("base64");
  const gh = fake("gh-lines", `case "$*" in\n*commits*) echo '[{"sha":"${"a".repeat(40)}","commit":{"committer":{"date":"2026-11-01T00:00:00Z"}}}]' ;;\n*contents*) echo '{"content":"${held}"}' ;;\n*) echo '{}' ;;\nesac`);
  const at = (...a) => { const x = spawnSync(process.execPath, [script, ...a], { cwd: lines, env: { ...env, PATH: `${gh}${path.delimiter}${env.PATH}` }, encoding: "utf8" }); return { status: x.status, out: x.stdout + x.stderr }; };
  const text = "## What the owner can try\nNone.\n\n## Readings taken\nNone.\n";
  const quiet = at(description(text), "--base", "main");
  ok(quiet.status === 1 && /FAIL the description has no line "Waits on:"/u.test(quiet.out), "run with no --created, a description that lacks a line the host asks fails on it, as the host's check does", quiet.out);
  const given = at(description(text), "--base", "main", "--created", "2026-11-30T20:00:00.123Z");
  ok(given.status === 1 && /FAIL the description has no line "Waits on:"/u.test(given.out), "  and so does one given a --created time that holds milliseconds, taken in the host's form", given.out);
  const lined = at(description(`${text}\nWaits on: nothing\n`), "--base", "main");
  // (the last line the asking block prints; the silent skip of before #1876, a time with milliseconds read as none, printed none of the block)
  ok(lined.status === 0 && /ok {3}each line ".*" links a comment and takes no yes/u.test(lined.out), "  and one with the line passes, the lines asked of a recent pull request being asked", lined.out);
}

// no case needed the default stand-in: each asked gh only through a stand-in of its own, or not at all
if (standIn) ok(!fs.existsSync(asked), "no case asked gh outside the stand-ins it set up", fs.existsSync(asked) ? fs.readFileSync(asked, "utf8") : "");
done("the checks before ready in a project's form");
