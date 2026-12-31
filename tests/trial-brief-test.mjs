// A release brief uses only core results. Retain the independent protections for old trial clones.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, carryWhy, run } from "../scripts/trial-brief.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SHA = "0123456789abcdef0123456789abcdef01234567";

// Stop before any child process can run, including gh (#1462).
const launchAttempt = 88;
const noLaunch = `import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  const stop = () => process.exit(${launchAttempt});
  for (const method of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) child[method] = stop;
  child.ChildProcess.prototype.spawn = stop;
  syncBuiltinESMExports();`;
const cli = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(noLaunch)}`, "scripts/trial-brief.mjs", SHA, "--loose"], {
  cwd: ROOT, env: { PATH: "", SystemRoot: process.env.SystemRoot }, encoding: "utf8", timeout: 10_000,
});
ok(!cli.error && cli.status !== null && cli.status !== launchAttempt, "the trial brief command refuses before any child launch", String(cli.error ?? cli.status));
ok(!cli.error && cli.status === 1, "the trial brief command exits 1 on an unsupported option", String(cli.error ?? cli.status));
ok(/^FAIL: [^\r\n]+\r?\n$/u.test(cli.stderr ?? ""), "the command writes one FAIL line to stderr", cli.stderr);
ok(cli.stderr?.trimEnd().endsWith("Mend: run `node scripts/trial-brief.mjs <the full SHA>`"),
  "the command tells the caller to rerun with only the full SHA", cli.stderr);
ok(cli.stdout === "", "the refused command prints no brief to stdout", cli.stdout);

const text = brief(SHA, { run: 312, attempt: 2 });
const mark = `git push origin ${SHA}:refs/heads/release-trial`;
const record = `release.mjs --trial ${SHA} --adoption`;
const beforeMark = text.slice(0, text.indexOf(mark));
ok(/Release 12.*do not submit or merge the trial record or publish/.test(beforeMark)
  && beforeMark.includes("Never mark a trial to test") && !text.includes("explicit final acceptance")
  && /Only after activation.*submit reports\/release-trial\.json alone/.test(text),
  "the builder learns both holds before the marker and cannot treat a trial as authority to submit", text);
ok(text.includes("agents-stop") && text.includes(mark) && text.includes("Never force")
  && text.includes("run 312, attempt 2") && text.includes(`adoption.mjs --at ${SHA}`) && text.includes(record)
  && !/--draft|--sync|--repo|--other|--run|workflow run|trial-commit|core-trial|--force/u.test(text),
  "the core mark, the fixture attempt and the adoption and record commands use one candidate without a downstream operation", text);

const stopRead = text.indexOf(`\`git ls-remote https://github.com/${CORE} refs/heads/agents-stop\``);
ok(stopRead >= 0 && text.indexOf(`\`${mark}\``) > stopRead,
  "the core's stop switch is read before the fixture trial is marked", text);
const steps = text.split("\n");
ok(steps.some(step => step.includes(mark) && step.includes("fresh full clone of the core")),
  "the trial is marked from a fresh full clone of the core", text);
ok(steps.some(step => step.includes(record) && step.includes("up-to-date main in the core") && step.includes("on a branch of its own")),
  "the trial record is written on its own branch from up-to-date core main", text);

// A previously kept scratch clone still has the commit protections of #2368.
{
  const tmp = scratchDir("trial-brief-");
  const config = path.join(tmp, "config");
  fs.mkdirSync(config);
  // (the hooks' marks, the trial's clones kept among them, the home and the user's settings file of who commits, where
  // the commit script reads it, in folders of the test's own, never the session's that runs it; the temp folder by each
  // name a system reads it by, TEMP and TMP on Windows; #2394)
  const marksAt = path.join(tmp, "marks");
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "XDG_RUNTIME_DIR")), HOME: tmp, XDG_CONFIG_HOME: config, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(config, "git", "config"), TMPDIR: marksAt, TEMP: marksAt, TMP: marksAt };
  fs.mkdirSync(env.TMPDIR);
  fs.mkdirSync(path.dirname(env.GIT_CONFIG_GLOBAL));
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, "[user]\n\tname = example-builder\n\temail = builder@example.com\n[init]\n\tdefaultBranch = main\n");
  const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", env });
  const session = path.join(tmp, "session"), scratch = path.join(tmp, "scratch"), remote = path.join(tmp, "remote.git");
  fs.mkdirSync(scratch);
  git(tmp, "init", "-q", session);
  git(session, "commit", "-q", "--allow-empty", "-m", "start");
  git(tmp, "init", "-q", "--bare", remote);
  const n = path.join(scratch, "example-owner--game-one");
  git(tmp, "clone", "-q", remote, n);
  fs.writeFileSync(path.join(n, "README.md"), "a project\n");
  git(n, "add", "-A");
  git(n, "commit", "-q", "-m", "start");
  git(n, "push", "-q", "origin", "HEAD:main");
  git(n, "fetch", "-q", "origin");
  git(n, "switch", "-q", "-c", "core-trial");
  // (fill in paths for historical scratch commands)
  // (each path as the disk holds it, links followed and a short name of Windows's made long, with forward slashes, which
  // bash keeps as they stand where it drops a backslash; #2394)
  const shell = p => fs.realpathSync.native(p).replaceAll("\\", "/");
  const filled = span => span.replaceAll("<scratch>/core", shell(ROOT)).replaceAll("<n>", shell(n));
  const writes = [[4, ['node <scratch>/core/scripts/trial-commit.mjs <n> "Sync"']],
    [6, ["git -C <n> push origin HEAD:refs/heads/core-trial"]],
    [7, ['node <scratch>/core/scripts/trial-commit.mjs <n> "Steps"']]];
  const hook = (command, cwd) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "tool-hooks.mjs"), "commit"], { cwd: session, input: JSON.stringify({ session_id: "brief", cwd, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: session } });
  // (the hook's plain form takes a clone by a whole path that starts at /, never by one that starts at a drive, as
  // Windows's do, so there it refuses a run of trial-commit.mjs, as it does any form it cannot read: it fails closed;
  // #2394, the form's widening #2399)
  const drive = /^[A-Za-z]:\//.test(shell(n));
  if (drive) console.log("not run: steps 4, 6 and 7, the plain form and a clone through a link, let through by the commit hook: it keeps a trial's clone named by a whole path from / alone, and a clone's path here starts at a drive, so each is asserted refused instead (#2399), step 6's push as one from a folder the hook does not keep");
  for (const [s, commands] of writes) for (const c of commands) {
    const command = filled(c), as = hook(command, session), from = hook(`cd ${n} && ${command}`, session);
    if (drive && /trial-commit\.mjs/.test(c)) ok([as, from].every(r => r.status === 2 && /not the whole path of a work tree's top/.test(r.stderr)), `step ${s}'s \`${c.slice(0, 60)}\`, its clone named from a drive, is refused by the commit hook, run from the session's repository and from the clone's folder`, `${as.stderr}${from.stderr}`);
    else if (drive && s === 6) ok([as, from].every(r => r.status === 2 && /pushes from a folder outside/.test(r.stderr)), `step ${s}'s \`${c.slice(0, 60)}\`, its clone named from a drive and so not kept, is refused by the commit hook, run from the session's repository and from the clone's folder`, `${as.stderr}${from.stderr}`);
    else ok(as.status === 0 && from.status === 0, `step ${s}'s \`${c.slice(0, 60)}\` is let through by the commit hook, run from the session's repository and from the clone's folder`, `${as.stderr}${from.stderr}`);
  }
  for (const [s, commands] of writes.filter(([s]) => s !== 6)) for (const c of commands) {
    fs.writeFileSync(path.join(n, `step-${s}.txt`), "what the step wrote\n");
    const before = git(n, "rev-parse", "HEAD").stdout;
    const r = spawnSync("bash", ["-c", filled(c)], { cwd: session, encoding: "utf8", env });
    ok(r.status === 0 && git(n, "rev-parse", "HEAD").stdout !== before && git(n, "status", "--porcelain").stdout === "", `step ${s}'s commit, run, is made in the clone`, `${r.status} ${r.stderr}`);
  }
  // (the clone the hook kept from step 4: a commit made there by any route is read before the next command, in the
  // hook's own setting, as the session's own repository's are)
  const list = path.join(env.TMPDIR, `core-hooks-${process.getuid?.() ?? "user"}`, "core-trial-clones");
  const kept = fs.readFileSync(list, "utf8");
  ok(kept.split("\n").includes(fs.realpathSync.native(n)), "a command that runs trial-commit.mjs leaves its clone kept for the hook to read", kept);
  fs.writeFileSync(path.join(n, "late.txt"), `${["gh", "p_", "Z9y8X7w6V5u4T3s2R1q0".repeat(2)].join("")}\n`);
  git(n, "add", "-A");
  git(n, "commit", "-q", "-m", "made by another route");
  const late = git(n, "rev-parse", "HEAD").stdout.trim(), next = hook("ls", session);
  ok(next.status === 2 && next.stderr.includes(late.slice(0, 12)) && /late\.txt:1 holds a GitHub token/.test(next.stderr), "a commit in a kept clone, made by a route the hook does not follow, is named before the next command runs", next.stderr);
  const loose = hook(`node ${ROOT}/scripts/trial-commit.mjs scratch/example-owner--game-one "x"`, session);
  ok(loose.status === 2 && /not the whole path of a work tree's top/.test(loose.stderr) && / Mend: run the script alone in its command, in this form/.test(loose.stderr), "a run of trial-commit.mjs the hook reads as naming its clone by no whole path is refused", loose.stderr);
  const script = `${ROOT}/scripts/trial-commit.mjs`;
  for (const form of [`/usr/bin/env node -r ./x.cjs ${script} ${n} "x"`, `node -e "import('${script}')" ${n} "x"`, `nodejs ${script} ${tmp}/no-such-folder "x"`,
    `node ${script} <n> "x"`, `node ${script} </dev/null ${n} "x"`, `TMPDIR=${tmp} node ${script} ${n} "x"`, `XDG_CONFIG_HOME=${tmp} node ${script} ${n} "x"`,
    `ls && node ${script} ${n} "x"`, `node ${script} ${n} "$(echo x)"`, `node ${script} ${n}{,} "x"`, `node ${script} ${n}* "x"`,
    `node ${script} ${n}\n'x'`, `node ${script}\n${n} "x"`, `cd ${n} && node trial-commit.mjs ${n} "x"`, `echo 'node <scratch>/core/scripts/trial-commit.mjs <n> "x"'`]) {
    const r = hook(form, session);
    ok(r.status === 2 && /in a form other than the supported form/.test(r.stderr), `\`${form.replaceAll(tmp, "<tmp>").replaceAll(ROOT, "<core>")}\` is refused: only the supported plain form, alone in its command, runs the script`, r.stderr);
  }
  const plain = hook(`/usr/bin/node ${script} ${n} 'a message'`, session);
  if (drive) ok(plain.status === 2 && /not the whole path of a work tree's top/.test(plain.stderr), "the plain form with node by its whole path and a message in single quotes, its clone named from a drive, is refused", plain.stderr);
  else ok(plain.status !== 2, "the plain form with node by its whole path and a message in single quotes is let through", plain.stderr);
  for (const form of ["git add scripts/trial-commit.mjs", `grep -n trial-commit.mjs scripts/trial-brief.mjs`, `cat ${script}`]) {
    const r = hook(form, session);
    ok(r.status !== 2 || !/in a form other than the supported form/.test(r.stderr), `\`${form.replace(ROOT, "<core>")}\` names the script but runs it not, and is not refused for it`, r.stderr);
  }
  fs.writeFileSync(list, "");
  fs.symlinkSync(n, path.join(tmp, "linked"), "junction");
  const linked = hook(`node ${script} ${path.join(tmp, "linked")} "x"`, session);
  if (drive) ok(linked.status === 2 && /not the whole path of a work tree's top/.test(linked.stderr) && fs.readFileSync(list, "utf8") === "", "a clone named through a link from a drive is refused, and kept by the hook not at all", `${linked.status} ${linked.stderr}`);
  else ok(fs.readFileSync(list, "utf8").split("\n").includes(fs.realpathSync.native(n)), "a clone named by a path through a link is kept as the disk holds it", `${linked.status} ${linked.stderr}`);
  // (the script keeps its own clone as it runs, whatever form the command that started it took)
  fs.writeFileSync(list, "");
  const self = spawnSync(process.execPath, [path.join(ROOT, "scripts", "trial-commit.mjs"), n, "x"], { cwd: tmp, encoding: "utf8", env });
  ok(self.status !== 0 && /late\.txt:1 holds a GitHub token/.test(self.stderr) && fs.readFileSync(list, "utf8").split("\n").includes(fs.realpathSync.native(n)), "a run of trial-commit.mjs keeps its own clone for the hook, with no command for the hook to read, before it reads what is committed there", `${self.status} ${self.stderr}`);
}

// the host's answers on the core's runs, as stand-ins: the commit's push checks and the tests' runs on it, main's tip
const push = (...conclusions) => ({ total_count: conclusions.length, workflow_runs: conclusions.map(c => ({ name: "tests", path: ".github/workflows/tests.yml", status: c ? "completed" : "in_progress", conclusion: c })) });
const hourly = (conclusion = "success") => ({ workflow_runs: [{ path: ".github/workflows/tests.yml", event: "schedule", status: "completed", conclusion, run_started_at: "2026-11-29T10:00:00Z", id: 1 }] });
const asked = [];
const host = ({ tip = SHA, pushed = push("success"), full = hourly() } = {}) => (...a) => {
  asked.push(a.join(" "));
  if (a[0] === `repos/${CORE}/commits/main`) return `${tip}\n`;
  if (a[0] === "--paginate") return full.workflow_runs.map(r => JSON.stringify(r)).join("\n");
  if (a[0].startsWith(`repos/${CORE}/actions/runs?`)) return JSON.stringify(pushed);
  throw new Error("gh: Not Found (HTTP 404)");
};
ok(carryWhy(SHA, host()) === null, "a commit whose push checks passed and whose tests in full passed can carry the cut");
// (the routes the cut's step builds: the push's runs of the commit on main, and the tests' runs on it, paged)
ok(asked.includes(`repos/${CORE}/actions/runs?head_sha=${SHA}&branch=main&event=push&per_page=100`) && asked.some(c => c.startsWith("--paginate") && c.includes(`/workflows/tests.yml/runs -f head_sha=${SHA} -f branch=main`)), "the check reads the routes the release workflow builds, the tests' runs paged", asked.join("\n"));
const going = { workflow_runs: [{ path: ".github/workflows/tests.yml", event: "workflow_dispatch", display_title: "tests", status: "in_progress", conclusion: null, run_started_at: "2026-11-29T11:00:00Z", id: 2 }] };
ok(carryWhy(SHA, host({ full: going })) === null, "a run of the tests in full started by hand and still going lets the trial start, the cut waiting for it");
const narrowed = { workflow_runs: [{ ...going.workflow_runs[0], display_title: "tests, only windows" }] };
const nar = carryWhy(SHA, host({ full: narrowed }));
ok(/no run of the tests in full stands on it/.test(nar ?? ""), "a hand-started run that named its parts, still going, is no run in full, so the brief is refused (#954)", nar ?? "");
const fixed = carryWhy(SHA, host({ pushed: push("failure") }));
ok(/Mend: fix what failed on main, then try main's newest commit/.test(fixed ?? ""), "a failed push check of main's tip is mended by a fix and the newest commit, never by a run of the tests", fixed ?? "");
const unread = carryWhy(SHA, host({ pushed: { total_count: 0, workflow_runs: [] } }));
ok(/no check has passed on it yet/.test(unread ?? "") && !/fix what failed/.test(unread ?? ""), "a push with no check run on it yet is not mended as a failure", unread ?? "");
const failedFull = carryWhy("e".repeat(40), host({ full: hourly("failure"), pushed: push("success") }));
ok(/Mend: main has moved on from it/.test(failedFull ?? "") && !/wait for/.test(failedFull ?? ""), "a failed run in full on a commit main has moved on from is mended by a trial on main's newest commit", failedFull ?? "");
const hourlyGoing = { workflow_runs: [{ ...going.workflow_runs[0], event: "schedule" }] };
const wait = carryWhy(SHA, host({ full: hourlyGoing }));
ok(/in_progress/.test(wait ?? "") && /Mend: wait for them to finish/.test(wait ?? ""), "an hourly run still going refuses, the mend being to wait for it", wait ?? "");
const none = carryWhy(SHA, host({ full: { workflow_runs: [] } }));
ok(/cannot carry the cut/.test(none ?? "") && /no run of the tests in full stands on it/.test(none ?? "") && /Mend: start the tests workflow by hand on main's newest commit/.test(none ?? ""), "with no run of the tests in full on main's newest commit, no brief, and the mend is to start it by hand", none ?? "");
const behind = carryWhy(SHA, host({ tip: "f".repeat(40), full: { workflow_runs: [] } }));
ok(/Mend: main has moved on from it, so try main's newest commit/.test(behind ?? "") && !/start the release again/.test(behind ?? ""), "with none on a commit main has moved on from, the mend is a trial on main's newest commit", behind ?? "");
ok(/cancelled/.test(carryWhy(SHA, host({ pushed: push("cancelled") })) ?? ""), "a push run cancelled by the next push holds the trial");
ok(/in_progress/.test(carryWhy(SHA, host({ pushed: push("success", null) })) ?? ""), "a push run still going holds the trial");
ok(/failure/.test(carryWhy(SHA, host({ full: hourly("failure") })) ?? ""), "a failed run of the tests in full holds the trial");
const unreadable = carryWhy(SHA, () => { throw new Error("gh: connection refused"); });
ok(/could not be read/.test(unreadable ?? "") && /Mend: run it again where gh answers/.test(unreadable ?? ""), "where the runs cannot be read, the trial is refused, never taken as passed");
const refused = run([SHA], host({ pushed: push("cancelled") }));
ok(!refused.text && /cannot carry the cut/.test(refused.why ?? "") && mended(`FAIL: ${refused.why}`), "no brief for a commit that cannot carry the cut, and the failure says the mend", refused.why ?? "");

// the command line: each refusal says its mend, and gives no brief
let invalidHostReads = 0;
const never = () => { invalidHostReads++; throw new Error("gh is not asked for a command line it refuses"); };
for (const [args, what] of [[["abc"], "a commit that is no full SHA"], [[SHA, "--other"], "an --other with no name"], [[SHA, "--other", "no-slash"], "an --other that is no repository"], [[SHA, "--repo", "--other", "a/b"], "a --repo with no name"], [[SHA, "--loose"], "an option it does not take"]]) {
  const r = run(args, never);
  ok(!r.text && mended(`FAIL: ${r.why}`), `${what} is refused, its failure saying the mend, and no brief given`, r.why ?? r.text);
}
ok(invalidHostReads === 0, "argument refusals read no host evidence", String(invalidHostReads));

console.log(`${count} assertions on the trial's brief${failed ? `, ${failed} failed` : ""}`);
if (failed) process.exit(1);
