// Tests of cutting a core release (release.mjs, with the trial on fixtures in release-trial.mjs): the next release and
// its number, the checks on the commit it would stand on, the full run of the tests, how a copy older than the last two
// takes one, where a release may be cut and what each ask of a release costs. The trial on fixtures and its record,
// which holds the cut: release-trial-test.mjs.
// In a scratch repository that stands in for the core, fetched as the scripts fetch the core (which tags are releases and
// what a sync asks: releases-test.mjs; what a project follows: follows-test.mjs); on Linux and on Windows. Git and Node's own
// modules only.
//
//   node tests/release-test.mjs
import child, { spawnSync } from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OWN, STOP, costed, decide, held, inTheCore, next, older, stopSwitch, tagged, told, tried, whyNot } from "../scripts/release.mjs";
import { fullRun } from "../scripts/full-tests.mjs";
import { cutWay, shipped, stays } from "../scripts/release-way.mjs";
import { kept as keptInCore } from "../scripts/copy-tree.mjs";
import { matters } from "../scripts/releases.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { RECORD_HOLD, TRIAL } from "../scripts/release-trial.mjs";
import { CASES, RECORD, TOOL } from "../scripts/staged.mjs";
import { STEPS } from "../scripts/steps.mjs";
import { NOTICE } from "../scripts/sync-notes.mjs";
import { scratchCore, victimRepo } from "../scripts/releases-scratch.mjs";
import { scratchGitConfig } from "../scripts/scratch-git.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { NULL_DEVICE, gitEnv } from "../scripts/revision.mjs";
import { CORE, CORE_ID } from "../scripts/core-address.mjs";
import { PARTS, STEP } from "../scripts/trial-fixtures.mjs";


let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// a scratch core: main with four commits, a side branch, and tags
const { tmp, git, core, commit, head, c1, c2, c3, c4, side, fetched } = scratchCore("release-test-");

let dir = fetched();
ok(next(dir).name === "release-1" && next(dir).sha === c4 && next(dir).before === null && next(dir).asks.length === 0, "the first release would stand on main's newest commit");

git(core, "tag", "release-1", c2);
git(core, "tag", "-a", "-m", "the second", "release-2", c3); // (a tag with a message of its own: its commit is what counts)
git(core, "tag", "release-3", side); // (on a commit that is not main's: no release)
git(core, "tag", "release-04", c4); // (not a release's name)
git(core, "tag", "v9", c4);
dir = fetched();
const coming = next(dir);
ok(coming.name === "release-4" && coming.sha === c4 && coming.before.name === "release-2" && coming.asks.length === 0, "the next release stands on main's newest commit, numbered after every tag with a release's name, the one that is no release too, so its name is never taken");

// If a single read loses release-2, its own commit looks eligible for a new tag.
const onMain = ["--is-ancestor", c3, "refs/heads/main"], peel = ["refs/tags/release-2^{commit}"];
for (const [what, tail, fault] of [
  ["failed main ancestry check", onMain, { status: 128 }],
  ["failed release order check", ["--is-ancestor", c2, c3], { status: 128 }],
  ["signal", onMain, { status: 1, signal: "SIGTERM" }],
  ["process error", onMain, { status: 1, code: "ETIMEDOUT" }],
  ["Git guard refusal", onMain, { refused: true }],
  ["missing tag target", peel, { status: 1 }],
  ["failed tag lookup", peel, { status: 128 }],
  ["truncated commit ID", peel, null],
]) {
  const run = child.execFileSync, failure = Object.assign(new Error("unreadable history"), fault);
  let injected = false, error, plan;
  try {
    child.execFileSync = (cmd, args, options) => {
      if (!injected && cmd === "git" && tail.every((arg, i) => args.at(i - tail.length) === arg)) {
        injected = true;
        if (!fault) return "truncated\n";
        throw failure;
      }
      return run(cmd, args, options);
    };
    syncBuiltinESMExports();
    plan = next(dir, c3);
  } catch (e) { error = e; }
  finally { child.execFileSync = run; syncBuiltinESMExports(); }
  const refused = fault?.refused ? error === failure : error?.message.includes("release-2") && ownMendOf(error.message)?.includes("history");
  ok(injected && refused, `a ${what} stops the plan before it can repeat release-2`, error?.message || JSON.stringify(plan));
}
git(dir, `--git-dir=${dir}`, "tag", "release-4", `${c3}:n`);
const recovered = next(dir, c4);
ok(next(dir, c3) === null && recovered.before.name === "release-2" && recovered.name === "release-5",
  "a fresh read recognises the released commit and reserves even a blob tag's number");

// a tag of a tag, and a number out of main's order
git(core, "tag", "-a", "-m", "inner", "inner", c4);
git(core, "tag", "-a", "-m", "a tag of a tag", "release-5", "inner");
git(core, "tag", "release-6", c1); // (numbered newest, on main's oldest commit: a mistake)
dir = fetched();
ok(next(dir) === null, "with the newest release on main's newest commit there is nothing to release");
commit(`${head}- **First.** Done when one.\n- **Second.** Done when two.\n- **Third.** Done when three.\n`);
dir = fetched();
ok(next(dir).name === "release-7" && next(dir).before.name === "release-5" && next(dir).asks.join() === "- **Third.** Done when three.", "the next one is numbered past the mistaken tag, and carries what the notes gained since the newest release");
git(core, "tag", "release-999999999", c1);
let refused = false;
try { next(fetched()); } catch { refused = true; }
ok(refused, "a tag numbered so high that the next would be no release's name stops the cut, and says so");
git(core, "tag", "-d", "release-999999999");
dir = fetched();
const tip = git(core, "rev-parse", "main");
// (#1413, point 3: the release stands on the commit of main its trial tried, main having moved on since)
const refusal = at => { try { next(dir, at); return ""; } catch (e) { return e.message; } };
const later = commit(`${head}- **First.** Done when one.\n- **Second.** Done when two.\n- **Third.** Done when three.\n`);
dir = fetched();
ok(next(dir, tip).sha === tip && next(dir, tip).tip === later && next(dir, tip).asks.join() === "- **Third.** Done when three.", "asked for a commit of main that main has moved on from, the release stands on it, carrying what the notes gained up to it alone", JSON.stringify(next(dir, tip)));
ok(/is no commit of main's/.test(refusal(side)) && /is no commit of main's/.test(refusal("not a commit")), "a commit that is not main's, or no commit, is refused");
ok(/does not follow release-5, the newest release/.test(refusal(c2)) && next(dir, c4) === null, "one before the newest release is refused, and the newest release's own commit has nothing to hand on");
// (with no commit asked, as the preview reads it: the one the trial's record on main names, where it follows the newest release)
const record = sha => { fs.mkdirSync(path.join(core, "reports"), { recursive: true }); fs.writeFileSync(path.join(core, TRIAL), JSON.stringify({ commit: sha })); git(core, "add", "-A"); git(core, "commit", "-q", "-m", "the trial's record"); };
record(tip);
dir = fetched();
ok(tried(dir) === tip && next(dir).sha === tip && next(dir).tip !== tip, "the preview stands on the commit the trial's record on main names", JSON.stringify(next(dir)));
// Run the cut against the scratch core only. An earlier run can reach the cut after the tag or a newer record (#1465).
const repeat = (at, preview = false, { runs = "-", full = "-", event = "", gh = "" } = {}) => {
  const env = { ...process.env, GIT_ALLOW_PROTOCOL: "file", ...scratchGitConfig([
    ["safe.bareRepository", "explicit"], [`url.${core.replaceAll("\\", "/")}.insteadOf`, `https://github.com/${CORE}`]
  ]) };
  if (event) env.GITHUB_EVENT_NAME = event;
  const preload = gh ? ["--import", "data:text/javascript," + encodeURIComponent(gh)] : [];
  const args = preview ? ["--at", at] : ["--cut", "--at", at, "--head", git(core, "rev-parse", "main"), "--runs", runs, "--full", full, "--head-runs", runs];
  return spawnSync(process.execPath, [...preload, fileURLToPath(new URL("../scripts/release.mjs", import.meta.url)), ...args], { encoding: "utf8", env });
};
const superseded = repeat(c4);
ok(superseded.status === 0 && /nothing to release/.test(superseded.stdout) && !/Mend:/.test(superseded.stdout),
  "a retry after a newer record has merged does not ask for another trial", superseded.stderr || superseded.stdout);
record(c2);
dir = fetched();
ok(tried(dir) === c2 && next(dir).sha === git(core, "rev-parse", "main"), "and on main's newest commit where the record names one the newest release does not come before");
record("no sha");
dir = fetched();
ok(tried(dir) === null && next(dir).sha === git(core, "rev-parse", "main"), "or where it names no commit");
record(c4);
dir = fetched();
ok(tried(dir) === c4 && next(dir).sha === git(core, "rev-parse", "main"), "or where it names the newest release's own commit");
const tags = git(core, "tag"), stale = repeat(c4);
const localRetry = "Mend: When the next trial is due and authorised, try the release on a newer commit of main using core fixtures and record that trial locally only. " + RECORD_HOLD;
ok(stale.status === 0 && stale.stderr === "" && stale.stdout === `No new tag. release-5 already tags ${c4.slice(0, 7)}, the commit main's trial record still names. ${localRetry}\n`
  && git(core, "tag") === tags, "a record still naming the newest release gives only local preparation for the next trial without failing a duplicate cut", stale.stderr || stale.stdout);
const preview = repeat(c4, true);
ok(preview.status === 0 && !preview.stderr && /nothing to release/.test(preview.stdout) && !/Mend:/.test(preview.stdout) && preview.stdout === superseded.stdout,
  "previewing the same commit gives no cut instructions", preview.stderr || preview.stdout);
for (const [sha, why] of [[side, "is no commit of main's"], [c2, "does not follow release-5, the newest release"]]) {
  const result = repeat(sha);
  ok(result.status === 1 && result.stdout === "" && result.stderr === `FAIL: ${sha.slice(0, 7)} ${why}. ${localRetry}\n` && git(core, "tag") === tags,
    `the cut fails before tagging when the candidate ${why} and permits only local recovery`, result.stderr || result.stdout);
}
// (what the release says of the commit tried: the trial's record and the staged cases' newest verdicts, read on main's
// newest commit, a verdict on a commit after the one tried, a fix it lacks, never standing for it)
// (a run the commit tried holds itself stands whatever commit it names, one of a branch merged whole into one commit too)
const put = (file, text) => { fs.writeFileSync(path.join(core, file), text); git(core, "add", "-A"); git(core, "commit", "-q", "-m", file); return git(core, "rev-parse", "main"); };
const staging = (at, commit, verdict, n = 0) => ({ at, commit, tool: TOOL, cases: { [CASES[n].name]: { verdict, why: "a verdict" } } });
const triedAt = put(RECORD, JSON.stringify({ runs: [staging("2026-11-19", side, "fail")] }));
const fix = put(TRIAL, JSON.stringify({ commit: triedAt, day: "2026-12-16", run: 11, attempt: 1, fixtures: 5, adoption: { verdict: "attached: yes", seconds: 1, bytes: 15, beside: null, grew: null } }));
put(RECORD, JSON.stringify({ runs: [staging("2026-11-19", side, "fail"), staging("2026-11-20", triedAt, "fail", 1), staging("2026-11-21", fix, "pass")] }));
dir = fetched();
const quiet = f => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };
const { staged, trialed } = quiet(() => told(next(dir), dir));
ok(next(dir).sha === triedAt && trialed.held === null && /2 failing in its last run/.test(staged.said), "the release on the commit tried reads its trial's record and the staged cases on main's newest commit, and a case's verdict on a later commit, a fix it lacks, does not stand for it", `${staged.said} ${trialed.held}`);

// the checks on the commit a release would stand on
const run = (name, status, conclusion, path = `.github/workflows/${name}.yml`) => ({ name, path, status, conclusion });
const list = (...runs) => ({ total_count: runs.length, workflow_runs: runs });
// the core's tests in full on that commit (#733): of the tests' runs there once an hour or by hand, which hold the
// Windows suites, none is unfinished and the newest, by when it last started (a re-run moves it), passed
// (each bears the workflow's own name, as GitHub gives a run whose run-name is empty: tests-parts-test.mjs reads the rest)
const full = (event, conclusion, id, status = "completed", at = `2026-11-19T10:${String(id).padStart(2, "0")}:00Z`) => ({ ...run("tests", status, conclusion), event, id, run_started_at: at, display_title: "tests" });
ok(/have not run in full on it yet/.test(fullRun(list({ ...run("tests", "completed", "success"), event: "push" }))), "a commit whose tests ran only on its push, on Linux, has not had them in full, and the release waits, saying how to start them");
ok(/main has moved on from it, so no run can be started there any more: try the release on a newer commit/.test(fullRun(list(), true)) && !/moved on/.test(fullRun(list())), "on a commit main has moved on from, where no run can be started any more, the mend is a trial on a newer commit");
ok(fullRun(list(full("schedule", "success", 10))) === null && fullRun(list(full("workflow_dispatch", "success", 10))) === null, "an hourly or a hand-started run that passed lets the release stand");
ok(fullRun(list(full("workflow_dispatch", "success", 10), full("schedule", "failure", 9))) === null && /hourly run\): failure/.test(fullRun(list(full("schedule", "failure", 10), full("workflow_dispatch", "success", 9)))), "the newest of them, by when it last started, decides, in whatever order GitHub lists them: a pass started after a failure lets it stand, a failure started after a pass holds it");
ok(/hand-started run\): failure/.test(fullRun(list(full("schedule", "success", 20), full("workflow_dispatch", "failure", 10, "completed", "2026-11-19T11:00:00Z")))) && fullRun(list(full("schedule", "failure", 20, "completed", "2026-11-19T10:00:00Z"), full("schedule", "success", 10, "completed", "2026-11-19T10:00:00Z"))) !== null, "an older run started again by hand, which failed, holds it over a skipped run made before; two that started together, the one made last decides");
ok(/hand-started run\): in_progress/.test(fullRun(list(full("schedule", "success", 11), full("workflow_dispatch", null, 10, "in_progress")))), "and a full run still going on the commit holds it, though a skipped hourly run was made after it");
ok(/in_progress/.test(fullRun(list(full("schedule", null, 10, "in_progress")))) && /not run in full/.test(fullRun(list({ ...full("schedule", "success", 10), path: ".github/workflows/other.yml" }))), "one still going holds it, and another workflow's run is no run of the tests");
ok(held(list(run("tests", "completed", "success"), run("size", "completed", "success"))).length === 0, "a commit whose every check has passed may carry a release");
ok(held(list(run("tests", "completed", "success"), run("size", "completed", "skipped"), run("other", "completed", "neutral"))).length === 0, "a check that was skipped holds nothing where another passed");
ok(held(list(run("tests", "in_progress", null), run("size", "completed", "success"))).join() === "tests: in_progress" && held(list(run("tests", "queued", null))).join() === "tests: queued", "a check still going holds it");
ok(held(list(run("tests", "completed", "failure"), run("size", "completed", "cancelled"), run("x", "completed", "timed_out"))).join() === "tests: failure,size: cancelled,x: timed_out", "so does each that failed, was cancelled or ran out of time");
ok(held(list()).join() === "no check has passed on it yet" && held(list(run("size", "completed", "skipped"))).join() === "no check has passed on it yet", "so does a commit no check has run on yet, or on which every check only skipped");
ok(held(list(run("release", "completed", "failure", OWN), run("tests", "completed", "success"))).length === 0 && held(list(run("release", "in_progress", null, OWN))).join() === "no check has passed on it yet", "the release workflow's own runs, an earlier try that failed too, are no check of the commit");
ok(held({ total_count: 3, workflow_runs: [run("tests", "completed", "success")] }).join().includes("3 runs stand on it and 1 were read"), "a list read only in part holds it");
ok([null, undefined, {}, [], "text", { workflow_runs: [] }, { total_count: "1", workflow_runs: [run("tests", "completed", "success")] }, { total_count: 1, workflow_runs: {} }].every(l => held(l).join() === "the list of the checks on it could not be read"), "so does a list in any other form");
const handed = older("release-7", "b".repeat(40));
ok(handed.includes(`node core/scripts/sync.mjs ${"b".repeat(40)}`) && handed.includes("older than release-1") && handed.includes("release-7"), "each release says how a copy older than release-1 takes it: once, with the release's full SHA (#365)", handed);
// (asked of the script itself, in this repository: each stops before anything is fetched or pushed)
const cutting = (...args) => { const r = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/release.mjs", import.meta.url)), "--cut", ...args], { encoding: "utf8" }); return r.status === 1 && /--cut needs --at <sha>, --runs <file>, --full <file>, --head <sha> and --head-runs <file>|needs a value/.test(r.stderr) && !r.stdout; };
ok(cutting() && cutting("--at", "a".repeat(40)) && cutting("--runs", "runs.json") && cutting("--runs", "runs.json", "--at") && cutting("--at", "a".repeat(40), "--runs", "runs.json")
  && cutting("--at", "a".repeat(40), "--runs", "runs.json", "--full", "full.json") && cutting("--at", "a".repeat(40), "--runs", "runs.json", "--full", "full.json", "--head", "b".repeat(40)),
  "a cut asked for without the commit it is for, without the checks on it, without the tests' runs there, or without main's newest commit and the checks on it, is refused before anything is fetched");
ok(held({ total_count: 2, workflow_runs: [null, run("tests", "completed", "success")] }).join() === "a check: unreadable" && held(list({ name: "tests", path: "p" })).join() === "tests: unreadable", "and a run in it that cannot be read");

// git's own variables that point elsewhere: a project's repository is never touched, and the guard is not fooled
const { victim } = victimRepo(tmp, git);
process.env.GIT_DIR = path.join(victim, ".git");
process.env.GIT_WORK_TREE = victim;
let fooled;
try { fooled = inTheCore(path.join(victim, "core", "scripts", "release.mjs")); } finally { delete process.env.GIT_DIR; delete process.env.GIT_WORK_TREE; }
ok(fooled === false, "and a project's copy is still no place to cut a release from");

// where a release may be cut
ok(inTheCore(), "this file lies in the core's own repository");
const project = path.join(tmp, "project");
fs.mkdirSync(path.join(project, "core", "scripts"), { recursive: true });
git(project, "init", "-q");
ok(!inTheCore(path.join(project, "core", "scripts", "release.mjs")), "a copy under a project's core/ is not the core: a project cuts no release");
ok(!inTheCore(path.join(tmp, "nowhere", "scripts", "release.mjs")), "nor is a folder that is no repository");
// a copy kept as a repository of its own under a project's core/, the project's manifest beside it
const nested = path.join(tmp, "nested");
fs.mkdirSync(path.join(nested, "core", "scripts"), { recursive: true });
fs.writeFileSync(path.join(nested, "core-manifest.md"), "# Core manifest\n");
git(path.join(nested, "core"), "init", "-q");
ok(!inTheCore(path.join(nested, "core", "scripts", "release.mjs")), "nor is a clone or submodule of the core under a project's core/");

// what a release asks, each with roughly what it costs a project where it is not done yet (steps.mjs)
const owners = STEPS.find(s => s.owner === true), hosts = STEPS.find(s => typeof s.owner === "function");
ok(costed(`- **${STEPS[0].lead}.** Done when one.`).endsWith(`\n  Cost: ${STEPS[0].cost}.`) && costed(`- **${owners.lead}.** Done when two.`).endsWith("(the owner's).") && costed(`- **${hosts.lead}.** Done when two.`).endsWith("(the owner's in a private repository).")
  && costed("- **No such entry.** Done when three.").includes("unknown") && costed(`${NOTICE}: and so on.`).includes("each entry it sends the session to") && costed("- A line of no form.").includes("unknown"), "each ask of a release says what it costs, the owner's marked so, one with no step or of no form says so, and the notice costs what it sends to");

// the workflow's wiring: a release stands on the commit its trial tried, as the record on main names it (#1413, point 3)
const release = parseYaml(fs.readFileSync(fileURLToPath(new URL("../.github/workflows/release.yml", import.meta.url)), "utf8"));
const atRun = release.jobs.main.steps.find(s => s.id === "at")?.run ?? "", AT = "${{ needs.main.outputs.at }}", cut = release.jobs.release.steps.at(-1).run ?? "";
ok(release.jobs.main.outputs?.at === "${{ steps.at.outputs.at }}" && /reports\/release-trial\.json\?ref=\$GITHUB_SHA" \| jq -r '\.commit \/\/ empty'/.test(atRun) && /\[\[ "\$at" =~ \^\[0-9a-f\]\{40\}\$ \]\] \|\| \{ echo "::error::[^"]*Mend: /.test(atRun) && /^ *at="\$GITHUB_SHA" cut=true tested=\(\)$/m.test(atRun)
  && release.jobs.release.steps.at(-1).env?.AT === AT && /--cut --at "\$AT" /.test(cut) && !/GITHUB_SHA/.test(cut) && release.jobs.upgrade.steps.find(s => /actions\/checkout@/.test(s.uses ?? ""))?.with?.ref === "${{ matrix.commit }}",
  "a release stands on the commit its trial tried, as the record on main names it (a full SHA held whole, else a failure and its mend); the Windows test, the runs and the cut take it (#1413, point 3)", atRun);

// the cut's token reaches the tag's upload as an auth header in git's environment, scoped to the repository, which the guarded
// git entry keeps (gitEnv), never through the global config it no longer reads (#2410); the step run under bash, gh, jq and
// node stood in for, and the token in no command's argument
if (process.platform !== "win32") {
  const bin = path.join(tmp, "cut-bin"), token = "ghs_" + "x".repeat(8) + "y".repeat(8);
  const newest = "d".repeat(40);
  const stub = sha => { for (const [name, body] of [["gh", `case "$*" in *commits/main*) echo '${sha}' ;; esac`], ["jq", "exit 0"], ["node", "env | grep '^GIT_CONFIG_' | sort; echo \"args: $*\""]]) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 }); };
  const step = sha => { stub(sha); return spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", cut], { encoding: "utf8", env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, GH_TOKEN: token, AT: "a".repeat(40), GITHUB_REPOSITORY: CORE, GITHUB_STEP_SUMMARY: path.join(tmp, "summary") } }); };
  fs.mkdirSync(bin);
  const r = step(newest), headUnread = step("not-a-commit");
  const given = Object.fromEntries(r.stdout.split("\n").filter(l => l.startsWith("GIT_CONFIG_")).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const kept = gitEnv(given);
  ok(r.status === 0 && new RegExp(`^args: scripts/printer\\.mjs node scripts/release\\.mjs --cut --at a{40} --runs \\S+ --full \\S+ --head ${newest} --head-runs \\S+$`, "m").test(r.stdout)
    && headUnread.status !== 0 && /main's newest commit could not be read\. Mend: /.test(headUnread.stdout) && !/args:/.test(headUnread.stdout),
    "the cut is given main's newest commit, a full SHA held whole, and the checks on it (#2413); one that cannot be read stops it", `${r.stdout} | ${headUnread.stdout}`);
  ok(r.status === 0 && !/git config/.test(cut) && !cut.includes(token) && kept.GIT_CONFIG_COUNT === "1" && kept.GIT_CONFIG_KEY_0 === `http.https://github.com/${CORE}/.extraheader`
    && kept.GIT_CONFIG_VALUE_0 === `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}` && kept.GIT_CONFIG_GLOBAL === NULL_DEVICE,
    "the cut gives the tag's upload the token as an auth header scoped to the repository, in git's environment, which the guarded git entry keeps; no global config", `${r.status} ${r.stderr} ${JSON.stringify(given)}`);
}

// the owner's stop switch holds the cut while it stands on the core's repository, and a read that fails throws (#2355, point 2)
const free = stopSwitch(dir, core);
git(core, "branch", STOP, "main");
const stood = stopSwitch(dir, core);
git(core, "branch", "-D", STOP);
let unread = null;
try { stopSwitch(dir, path.join(tmp, "no-such-core")); } catch (e) { unread = e; }
ok(free === null && /the branch agents-stop, stands on the core's repository, so the release workflow cuts nothing/.test(stood ?? "") && /tries the cut again by itself in its daily run/.test(stood ?? "") && unread !== null && stopSwitch(dir, core) === null,
  "the cut is held while the owner's stop switch stands on the core's repository, and goes on once it is deleted; a switch that cannot be read is never taken for none", `${free} | ${stood} | ${unread}`);

// what the cut does: the stop switch holds it first, the run passing and saying so; a check that holds it fails, with
// its mend; else it cuts (#2355, points 1 and 2)
const heldCut = decide("release-9", "the switch stands", "a check failed"), checkHeld = decide("release-9", null, "a check failed"), cutIt = decide("release-9", null, null);
ok(heldCut.cut === false && heldCut.said === "release-9 is not cut: the switch stands." && !("failed" in heldCut)
  && checkHeld.cut === false && checkHeld.failed === "a check failed" && !("said" in checkHeld) && cutIt.cut === true && !("said" in cutIt) && !("failed" in cutIt),
  "the stop switch holds the cut before any check is weighed, and the run passes; a check that holds it fails the run with its mend; else it is cut", JSON.stringify({ heldCut, checkHeld, cutIt }));

// the workflow starts by itself as the trial's record merges on main; a cut and the daily run that tries a held one
// again wait on each other, so two never race for one tag (#2355, point 1)
ok(JSON.stringify(release.on.push) === JSON.stringify({ branches: ["main"], paths: ["reports/release-trial.json"] }) && "workflow_dispatch" in release.on && Array.isArray(release.on.schedule)
  && release.jobs.main.outputs?.cut === "${{ steps.at.outputs.cut }}" && release.jobs.release.if === "${{ needs.main.outputs.cut == 'true' }}"
  && release.jobs.upgrade.if === "${{ needs.main.outputs.commits != '[]' }}" && release.jobs.main.outputs?.commits === "${{ steps.at.outputs.commits }}"
  && release.jobs.upgrade.strategy?.matrix?.commit === "${{ fromJSON(needs.main.outputs.commits) }}" && /, \$\{\{ matrix\.commit == github\.sha && 'main' \|\| 'the release' \}\}\)$/.test(release.jobs.upgrade.name)
  && release.jobs.release.concurrency?.group === "release-tag" && release.jobs.release.concurrency?.["cancel-in-progress"] === false
  && release.concurrency?.group === "release-${{ github.event_name == 'schedule' && 'daily' || 'cut' }}",
  "the release workflow starts by itself when the trial's record changes on main, cuts where its first job says so, and two cuts never race", JSON.stringify(release.on));

// the first job's step, run under bash as the runner runs it, gh and jq stood in for: a start by the record or by hand
// cuts on the commit the record names, the Windows test on it; the daily run tests main's newest commit where minutes
// are free and cuts nothing, save where the record names a commit no release tag stands on or after, the newest release
// by its number compared with it, a cut held once, which it tests too and tries again; where the tags or the comparison
// cannot be read, it cuts nothing, and says which in a warning (#2355, point 1; #2413; #2416, point 4)
{
  const bin = path.join(tmp, "at-bin"), out = path.join(tmp, "at-output"), named = "b".repeat(40), tip = "c".repeat(40);
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "jq"), "#!/bin/sh\ncat\n", { mode: 0o755 });
  const step = (event, { record = named, refs = "", newest = "8", status = "ahead", unread = false, open = true } = {}) => {
    const compare = status === null ? "exit 1" : `printf '%s\\n' '${status}'`;
    fs.writeFileSync(path.join(bin, "gh"), `#!/bin/sh\ncase "$*" in\n  *release-trial.json*) printf '%s\\n' '${record}' ;;\n  *matching-refs/tags/release-*) ${unread ? "exit 1" : `printf '%s\\n' '${refs}'`} ;;\n  *compare/release-${newest}...${record}*) ${compare} ;;\n  *) exit 3 ;;\nesac\n`, { mode: 0o755 });
    fs.writeFileSync(out, "");
    const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", atRun], { encoding: "utf8", env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, GITHUB_OUTPUT: out, GITHUB_SHA: tip, GITHUB_REPOSITORY: "o/n", EVENT: event, PUBLIC: String(open) } });
    return { status: r.status, said: fs.readFileSync(out, "utf8"), log: r.stdout, err: r.stderr };
  };
  const pushed = step("push"), byHand = step("workflow_dispatch"), noRecord = step("push", { record: "" });
  // The workflow exits before release.mjs can explain the holds. No record data belongs in this error.
  const refusal = "::error::the trial's record on main's newest commit (reports/release-trial.json) names no commit that was tried, or could not be read. "
    + "Mend: Recheck the file and its commit field. " + RECORD_HOLD
    + " If a fresh record is needed and authorised, follow core-changes/releases.md to prepare it locally on core fixtures only.\n";
  for (const event of ["push", "workflow_dispatch"]) {
    const missing = event === "push" ? noRecord : step(event, { record: "" });
    const invalid = step(event, { record: named + "invalid" });
    ok([missing, invalid].every(r => r.status === 1 && r.said === "" && r.err === "" && r.log === refusal),
      `on ${event} a missing or invalid commit fails without outputs and gives only local recovery with both holds`, JSON.stringify({ missing, invalid }));
  }
  const eight = "refs/tags/release-8", several = "refs/tags/release-9\nrefs/tags/release-10\nrefs/tags/release-x\nrefs/tags/release-08x";
  const held = step("schedule", { refs: eight }), cutAlready = step("schedule", { refs: eight, status: "identical" });
  const cutAfter = step("schedule", { refs: eight, status: "behind" }), diverged = step("schedule", { refs: eight, status: "diverged" });
  const byNumber = step("schedule", { refs: several, newest: "10" }), compareUnread = step("schedule", { refs: eight, status: null });
  const tagsUnread = step("schedule", { unread: true }), recordUnread = step("schedule", { record: "" });
  const heldPrivate = step("schedule", { open: false }), quietPrivate = step("schedule", { open: false, refs: eight, status: "identical" }), heldOnTip = step("schedule", { record: tip });
  // (a name releasesIn does not take is no release: release-0001 and a number of ten digits are none, so release-8 is
  // the newest here, and beside them release-10 still is where it stands, #2416, point 4)
  const misnamed = step("schedule", { refs: "refs/tags/release-0001\nrefs/tags/release-1234567890\nrefs/tags/release-8" });
  const misnamedTen = step("schedule", { refs: "refs/tags/release-0011\nrefs/tags/release-10\nrefs/tags/release-8", newest: "10" });
  const warned = (r, words) => r.log.split("\n").some(l => l.startsWith("::warning::") && l.includes(words) && l.endsWith("no cut is tried again today"));
  const at = (sha, cut, ...on) => `at=${sha}\ncut=${cut}\ncommits=[${on.map(c => `"${c}"`).join(",")}]\n`;
  ok(pushed.status === 0 && pushed.said === at(named, true, named) && byHand.said === at(named, true, named) && noRecord.status !== 0 && !/at=/.test(noRecord.said)
    && held.status === 0 && held.said === at(named, true, named, tip) && cutAlready.status === 0 && cutAlready.said === at(tip, false, tip)
    && cutAfter.status === 0 && cutAfter.said === at(tip, false, tip) && diverged.said === at(named, true, named, tip) && byNumber.said === at(named, true, named, tip)
    && compareUnread.status === 0 && compareUnread.said === at(tip, false, tip)
    && tagsUnread.status === 0 && tagsUnread.said === at(tip, false, tip) && recordUnread.status === 0 && recordUnread.said === at(tip, false, tip)
    && heldPrivate.said === at(named, true, named) && quietPrivate.said === at(tip, false) && heldOnTip.said === at(tip, true, tip),
    "a start by the record or by hand cuts on the commit it names, tested on Windows; the daily run tests main's newest where minutes are free, and tries a held cut again where no release stands on that commit or after it, the newest by its number, testing that commit too; else, or where the tags, the comparison or the record cannot be read, it cuts nothing",
    JSON.stringify({ pushed, byHand, noRecord, held, cutAlready, cutAfter, diverged, byNumber, compareUnread, tagsUnread, recordUnread, heldPrivate, quietPrivate, heldOnTip }));
  ok(misnamed.status === 0 && misnamed.said === at(named, true, named, tip) && misnamedTen.status === 0 && misnamedTen.said === at(named, true, named, tip)
    && warned(compareUnread, "the comparison of release-8 with the commit the trial's record names could not be read") && warned(tagsUnread, "the release tags could not be read") && warned(recordUnread, "names no commit that was tried, or could not be read")
    && [held, diverged, cutAlready, cutAfter, misnamed].every(r => !/::warning::/.test(r.log)),
    "the daily run takes as releases only the names releasesIn takes, one with a leading zero or of ten digits counting for none; where the record, the tags or the comparison cannot be read it says which in a warning, and a run that read them all warns of nothing (#2416, point 4)",
    JSON.stringify({ misnamed, misnamedTen, compareUnread, tagsUnread, recordUnread }));
  const unknown = ["", "aheadx", "behind\n::notice::untrusted", "<tag>", "../path", "9999999999"].map(status => step("schedule", { refs: eight, status }));
  ok(unknown.every(r => r.status === 0 && r.said === at(tip, false, tip) && !r.err
    && r.log === `::warning::the comparison of the newest release with the commit the trial's record names returned an unknown status: no cut is tried again today\n${cutAlready.log}`),
    "an unknown comparison status cuts nothing and adds just one fixed warning without echoing the answer (#2416)", JSON.stringify(unknown));
}

// where the commit tried holds workflows main's newest has not, GitHub lets the cut's token create no tag on it: the tag
// stands on main's newest commit where nothing that ships changed since and its checks passed, else the cut fails,
// saying a renewed trial is due; a release standing on a later commit that ships the same leaves nothing to release (#2413)
{
  const file = (name, text) => { fs.mkdirSync(path.dirname(path.join(core, name)), { recursive: true }); return put(name, text); };
  const g = args => git(core, ...args);
  const tried0 = git(core, "rev-parse", "main");
  // (a workflow of the core's own, which no project takes; one a project takes ships)
  const flow = file(".github/workflows/tests.yml", "on: push\n"), kept = file("tests/x-test.mjs", "// a test\n"), ships = file("scripts/x.mjs", "// ships\n");
  ok(cutWay(g, tried0, tried0).way === "tried" && cutWay(g, flow, kept).way === "tried" && cutWay(g, tried0, kept).way === "head"
    && JSON.stringify(cutWay(g, tried0, ships)) === JSON.stringify({ way: "renew", files: ["scripts/x.mjs"] }) && cutWay(g, tried0, "f".repeat(40)).way === "unread"
    && shipped(g, tried0, kept).length === 0 && shipped(g, "f".repeat(40), kept) === null
    && JSON.stringify(shipped(g, tried0, file(".github/workflows/x.yml", "on: push\n"))) === JSON.stringify([".github/workflows/x.yml", "scripts/x.mjs"]),
    "the tried commit stands where its workflows are main's newest's; else main's newest where only the core's own workflows or its tests changed; else a renewed trial; and a diff that cannot be read decides nothing");
  // (what ships is read by the copy's tree alone: a script named like a test, which a script that ships may import,
  // ships, so main's newest cannot carry the tag on its push's checks alone where one changed; its neighbours, a test
  // under tests/ and a workflow of the core's own, still do not, and a script still does, #2416, point 3)
  const both = g(["rev-parse", "main"]), testish = file("scripts/z-test.mjs", "// ships, whatever it is named\n"), flowAgain = file(".github/workflows/tests.yml", "on: pull_request\n");
  ok(JSON.stringify(cutWay(g, both, flowAgain)) === JSON.stringify({ way: "renew", files: ["scripts/z-test.mjs"] }) && cutWay(g, testish, flowAgain).way === "head"
    && shipped(g, both, testish).join() === "scripts/z-test.mjs" && shipped(g, testish, flowAgain).length === 0 && shipped(g, flow, kept).length === 0 && shipped(g, kept, ships).join() === "scripts/x.mjs",
    "a script named like a test ships: where one changed and the workflows differ, a renewed trial is due, where the core's own workflow alone changed after it, main's newest carries the tag (#2416, point 3)", JSON.stringify(cutWay(g, both, flowAgain)));
  // (the files the way leaves out, beside the sync's list of what never matters: over every file the core tracks the two
  // differ in the scripts named like a test alone, which the way counts as shipping; and no script that ships imports a
  // file the way leaves out, so the push's checks on a commit that ships the same are all the proof its tag needs)
  const root = path.resolve(fileURLToPath(new URL("..", import.meta.url))), listed = git(root, "ls-files", "-z").split("\0").filter(Boolean);
  const wider = listed.filter(f => stays(f) && matters(f, null) && !keptInCore(f)), narrower = listed.filter(f => !stays(f) && !matters(f, null) && !/^scripts\/[^/]+-test\.mjs$/.test(f));
  const imports = listed.filter(f => !stays(f) && /\.mjs$/.test(f)).flatMap(f => [...fs.readFileSync(path.join(root, f), "utf8").matchAll(/(?:from|import\()\s*["'](\.[^"']*)["']/g)].map(m => [f, path.posix.join(path.posix.dirname(f), m[1])])).filter(([, to]) => stays(to));
  ok(stays("tests/x") && stays("reports/a.json") && stays("words/a.md") && stays("AGENTS.md") && stays("CLAUDE.md") && !stays("setup/CLAUDE.md") && !stays("AGENTS.mdx") && stays(".github/ISSUE_TEMPLATE/f.yml") && stays("QUEUE.md") && stays(".github/workflows/tests.yml")
    && ["scripts/x-test.mjs", "testsuite/x.mjs", "archive/instructions.md", "choices/x.md", "inventory/jobs/050-release.md", "scripts/holders/x.json", ".github/shape-baseline.json", ".github/workflows/core.yml", "docs/QUEUE.md"].every(f => !stays(f))
    && listed.length > 100 && listed.some(f => !stays(f) && /\.mjs$/.test(f)) && !wider.length && !narrower.length && !imports.length,
    "the way counts every file of the copy's tree as shipping but the folders and files kept in the core, its issue forms and its own files, which the sync's list of what never matters leaves out too; no script that ships imports one it leaves out (#2416, point 3)",
    JSON.stringify({ wider, narrower, imports }));
  const d = fetched(), runsFile = (name, conclusion) => { const f = path.join(tmp, name); fs.writeFileSync(f, JSON.stringify(list(run("tests", "completed", conclusion)))); return f; };
  const passed = runsFile("head-passed.json", "success"), failedRuns = runsFile("head-failed.json", "failure");
  const at = (sha, head, runs = passed) => tagged({ name: "release-50", sha, tip: ships }, head, runs, d);
  const same = at(flow, kept), onHead = at(tried0, kept), headHeld = at(tried0, kept, failedRuns), renewed = at(tried0, ships);
  const notMain = at(tried0, side), notCommit = at(tried0, "not-a-commit"), before = at(kept, flow), unreadRuns = at(tried0, kept, path.join(tmp, "no-such-runs.json"));
  ok(same.sha === flow && !same.said && !same.failed && onHead.sha === kept && /nothing that ships to a project changed since, so the tag stands on/.test(onHead.said ?? "")
    && !headHeld.sha && /checks on it have not all passed[\s\S]*tests: failure/.test(headHeld.failed ?? "") && !unreadRuns.sha && /checks on it have not all passed/.test(unreadRuns.failed ?? "")
    && !renewed.sha && /differ from those of main's newest commit[\s\S]*scripts\/x\.mjs[\s\S]*renewed trial on main's newest commit/.test(renewed.failed ?? "")
    && [notMain, notCommit, before].every(r => !r.sha && /no commit of main's at or after/.test(r.failed ?? "")),
    "the cut tags the commit tried, or main's newest that ships the same once its checks passed; it fails, with its mend, where what ships changed, the checks there hold it, or main's newest is no later commit of main's",
    JSON.stringify({ same, onHead, headHeld, renewed, notMain, notCommit, before, unreadRuns }));
  ok(renewed.failed?.includes("the orchestrator gives a lane by itself")
    && renewed.failed.endsWith("If authorised, prepare the record locally on core fixtures only. " + RECORD_HOLD)
    && !renewed.failed.includes("the merge of its record"),
    "a changed payload still needs a separate renewal on main without authority to submit the record", renewed.failed);
  // (a failure where checks hold the cut carries its mend as the check's own, last, and true of each reason above it: a
  // check that failed, a list not read, one still going, none passed yet, and the tests not run in full, whose own
  // reason says the way, #2416, point 5)
  const mend = "If checks have yet to start or finish, wait. If all checks finished skipped or neutral, run them again or try the release on a newer commit of main. Run failed or cancelled checks again under Actions. If the tests have not run in full, follow the guidance above. The daily release workflow reads any incomplete lists again and retries the cut. For an immediate retry, the owner can start the release workflow again on main under Actions.";
  const listFile = (name, ...runs) => { const f = path.join(tmp, name); fs.writeFileSync(f, JSON.stringify(list(...runs))); return f; };
  const going = listFile("head-going.json", run("tests", "in_progress", null)), nonePassed = listFile("head-none.json", run("tests", "completed", "skipped")), noFull = listFile("no-full.json");
  const why = (runs, full, tip) => whyNot("release-50", tried0, tip, { held: null }, { held: null }, runs, full);
  const neutral = runsFile("head-neutral.json", "neutral"), empty = listFile("head-empty.json");
  const noPass = [nonePassed, neutral, empty].map(runs => at(tried0, kept, runs));
  ok(noPass.every(r => !r.sha && r.failed?.includes("\n  no check has passed on it yet\n") && ownMendOf(r.failed) === mend)
    && ownMendOf(why(neutral, noFull, tried0)) === mend,
    "before any check or after only skipped or neutral checks, the cut waits and explains when to rerun checks or renew the trial and who can retry the cut (#2416)", JSON.stringify(noPass));
  const holds = [headHeld.failed, unreadRuns.failed, at(tried0, kept, going).failed, noPass[0].failed, why(failedRuns, noFull, tried0), why(passed, noFull, ships), why(passed, path.join(tmp, "no-such-full.json"), tried0)];
  ok(holds[5]?.split("\n")[1]?.endsWith("try the release on a newer commit of main whose tests in full have passed. If authorised, prepare the record locally on core fixtures only. " + RECORD_HOLD)
    && !holds[5].includes("record's merge"),
    "if main moved on without a full run, only local preparation is allowed on a newer fully tested commit", holds[5]);
  ok(holds.every(f => f?.endsWith(`\nMend: ${mend}`) && ownMendOf(f) === mend && f.split("\n").length === 3)
    && /\n  tests: failure\n/.test(holds[0]) && /\n  the list of the checks on it could not be read\n/.test(holds[1]) && /\n  tests: in_progress\n/.test(holds[2]) && /\n  no check has passed on it yet\n/.test(holds[3])
    && /\n  tests: failure; the tests have not run in full on it yet[^\n]*start the tests workflow on main by hand[^\n]*\n/.test(holds[4]) && /\n  the tests have not run in full on it[^\n]*try the release on a newer commit of main[^\n]*\n/.test(holds[5]) && /\n  the tests' runs on it could not be read\n/.test(holds[6])
    && ownMendOf(renewed.failed) !== mend,
    "where checks hold the cut, on the commit tried or on main's newest, the failure gives its reasons on one line and then its own mend, true of each: a check failed, still going, none passed, a list not read, the tests not run in full (#2416, point 5)", JSON.stringify(holds));
  // (a diff git cannot read, a tree missing from the repository: the cut says so, with its mend, and tags nothing; beside
  // it the same repository whole, which tags main's newest, #2416, point 6)
  const broken = path.join(tmp, "broken-git"), whole = path.join(tmp, "whole-git");
  for (const copy of [broken, whole]) fs.cpSync(path.join(core, ".git"), copy, { recursive: true });
  const lost = git(core, "rev-parse", `${kept}^{tree}`);
  fs.rmSync(path.join(broken, "objects", lost.slice(0, 2), lost.slice(2)));
  const unreadTree = tagged({ name: "release-50", sha: tried0, tip: ships }, kept, passed, broken), readTree = tagged({ name: "release-50", sha: tried0, tip: ships }, kept, passed, whole);
  ok(!unreadTree.sha && /whether the workflows of [0-9a-f]{7}, the commit its trial tried, are main's, and what ships to a project changed since, could not be read\. Mend: start the release workflow again/.test(unreadTree.failed ?? "") && readTree.sha === kept,
    "where git cannot read what changed up to main's newest, the cut fails saying so, with its mend, and tags nothing (#2416, point 6)", JSON.stringify({ unreadTree, readTree }));
  git(core, "tag", "release-50", kept);
  const covered = next(fetched(), tried0);
  record(tried0);
  const again = repeat(tried0);
  ok(again.status === 0 && /nothing to release/.test(again.stdout) && !/Mend:/.test(again.stdout),
    "a later tag that ships the same leaves a retry with no trial to mend", again.stderr || again.stdout);
  git(core, "tag", "-d", "release-50");
  ok(covered === null, "a release standing on a later commit that ships the same as the commit tried leaves nothing to release", JSON.stringify(covered));
}

// #3193. Prospective delegation leaves the current publication hold intact.
const explainsHold = text => /Release 12.*do not submit or merge the trial record or publish/.test(text)
  && /independent verification and activation.*independent acceptance.*separate concurrence.*all ordinary gates/.test(text)
  && !text.includes("explicit final acceptance");
const stopped = decide("release-12", "the switch stands", null);
const reserved = decide("release-12", null, null);
ok(!stopped.cut && stopped.said?.includes("switch stands") && !stopped.failed
  && !reserved.cut && ownMendOf(reserved.failed)?.includes("independently reviewed PR")
  && ["release-13", "release-999999999", "release-1000000000", "release-01", "bad"].every(name => !decide(name, null, null).cut),
  "the owner switch still takes precedence and a different tag name cannot evade the Release 12 hold");
{
  // Run the real CLI with file-only git. Stand in for gh in Node so Windows runs the same tests.
  const runs = path.join(tmp, "push"), tests = path.join(tmp, "full");
  const sha = put(RECORD, JSON.stringify({ runs: [] }));
  put(TRIAL, JSON.stringify({ commit: sha, day: "2026-12-21", run: 11, attempt: 1, fixtures: 5,
    adoption: { verdict: "attached: yes", seconds: 1, bytes: 15, beside: null, grew: null } }));
  const repo = { id: CORE_ID, full_name: CORE }, pass = { status: "completed", conclusion: "success" };
  const push = list({ ...run("tests", "completed", "success"), event: "push", head_branch: "main", head_sha: sha,
    id: 11, run_attempt: 1, repository: repo, head_repository: repo });
  const jobs = PARTS.map((part, i) => ({ ...pass, id: i + 1, run_id: 11, run_attempt: 1, head_sha: sha,
    name: `upgrade (ubuntu-latest, ${part})`, steps: [{ ...pass, name: STEP }] }));
  fs.writeFileSync(runs, JSON.stringify(push));
  fs.writeFileSync(tests, JSON.stringify(list(full("schedule", "success", 1))));
  const gh = `import child from "node:child_process";
    import { syncBuiltinESMExports } from "node:module";
    const spawn = child.spawnSync;
    child.spawnSync = (cmd, args, options) => {
      if (cmd !== "gh") return spawn(cmd, args, options);
      if (args[1].includes("tests.yml/runs")) return { status: 0, stdout: '${JSON.stringify(push)}' };
      if (args[1].includes("attempts/1/jobs")) return { status: 0, stdout: '${JSON.stringify({ total_count: jobs.length, jobs })}' };
      return { status: 1 };
    };
    syncBuiltinESMExports();`;
  const ordinary = repeat(sha, true);
  ok(ordinary.status === 0 && ordinary.stdout.includes(older("release-7", sha)), "an ordinary preview still explains how older copies take the release");
  git(core, "tag", "release-11", c4);
  const planned = repeat(sha, true);
  ok(planned.status === 0 && explainsHold(planned.stdout) && !/cuts it by itself/.test(planned.stdout),
    "the preview explains why a qualifying record cannot publish release 12", planned.stderr || planned.stdout);
  for (const event of ["push", "workflow_dispatch", "schedule"]) {
    if (event === "schedule") {
      const tip = put(".github/workflows/tests.yml", "on: schedule\n");
      ok(tagged({ name: "release-12", sha, tip }, tip, runs, fetched()).sha === tip, "the retry would qualify for the alternate tag target");
    }
    for (const name of ["release-12", "release-13"]) {
      // A mistaken tag off main takes a number, leaving release-11 the last real release.
      if (name === "release-13") git(core, "tag", "release-12", side);
      const tags = git(core, "tag"), result = repeat(sha, false, { runs, full: tests, gh, event });
      ok(result.status === 1 && result.stderr.includes(`${name} is not cut:`) && explainsHold(result.stderr)
        && git(core, "tag") === tags, `${event} cannot publish the next batch as ${name} after a passing trial`, result.stderr || result.stdout);
      if (name === "release-13") git(core, "tag", "-d", "release-12");
    }
  }
}

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on cutting a release`);
process.exitCode = failed ? 1 : 0;
