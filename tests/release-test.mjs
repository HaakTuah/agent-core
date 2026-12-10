// Tests of cutting a core release (release.mjs, with the trial on a real project in release-trial.mjs): the next release and
// its number, the checks on the commit it would stand on, the full run of the tests, how a copy older than the last two
// takes one, where a release may be cut and what each ask of a release costs. The trial on a real project and its record,
// which holds the cut: release-trial-test.mjs.
// In a scratch repository that stands in for the core, fetched as the scripts fetch the core (which tags are releases and
// what a sync asks: releases-test.mjs; what a project follows: follows-test.mjs); on Linux and on Windows. Git and Node's own
// modules only.
//
//   node tests/release-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OWN, STOP, costed, decide, fullRun, held, inTheCore, next, older, stopSwitch, tagged, told, tried } from "../scripts/release.mjs";
import { cutWay, shipped } from "../scripts/release-way.mjs";
import { TRIAL, trialRecord } from "../scripts/release-trial.mjs";
import { CASES, RECORD, TOOL } from "../scripts/staged.mjs";
import { STEPS } from "../scripts/steps.mjs";
import { NOTICE } from "../scripts/sync-notes.mjs";
import { scratchCore, victimRepo } from "../scripts/releases-scratch.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { NULL_DEVICE, gitEnv } from "../scripts/revision.mjs";
import { CORE } from "../scripts/core-address.mjs";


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
record(c2);
dir = fetched();
ok(tried(dir) === c2 && next(dir).sha === git(core, "rev-parse", "main"), "and on main's newest commit where the record names one the newest release does not come before");
record("no sha");
dir = fetched();
ok(tried(dir) === null && next(dir).sha === git(core, "rev-parse", "main"), "or where it names no commit");
record(c4);
dir = fetched();
ok(tried(dir) === c4 && next(dir).sha === git(core, "rev-parse", "main"), "or where it names the newest release's own commit");
// (what the release says of the commit tried: the trial's record and the staged cases' newest verdicts, read on main's
// newest commit, a verdict on a commit after the one tried, a fix it lacks, never standing for it)
// (a run the commit tried holds itself stands whatever commit it names, one of a branch merged whole into one commit too)
const put = (file, text) => { fs.writeFileSync(path.join(core, file), text); git(core, "add", "-A"); git(core, "commit", "-q", "-m", file); return git(core, "rev-parse", "main"); };
const staging = (at, commit, verdict, n = 0) => ({ at, commit, tool: TOOL, cases: { [CASES[n].name]: { verdict, why: "a verdict" } } });
const triedAt = put(RECORD, JSON.stringify({ runs: [staging("2026-11-19", side, "fail")] }));
const fix = put(TRIAL, JSON.stringify(trialRecord(triedAt, "2026-11-22", [[{ "a.yml/x": "passed" }, { "a.yml/x": "passed" }]], [{ pure: true, from: "release-1" }], [{ none: "another-owner" }])));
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
// cannot be read, it cuts nothing (#2355, point 1; #2413)
{
  const bin = path.join(tmp, "at-bin"), out = path.join(tmp, "at-output"), named = "b".repeat(40), tip = "c".repeat(40);
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "jq"), "#!/bin/sh\ncat\n", { mode: 0o755 });
  const step = (event, { record = named, refs = "", newest = "8", status = "ahead", unread = false, open = true } = {}) => {
    const compare = status === null ? "exit 1" : `printf '%s\\n' '${status}'`;
    fs.writeFileSync(path.join(bin, "gh"), `#!/bin/sh\ncase "$*" in\n  *release-trial.json*) printf '%s\\n' '${record}' ;;\n  *matching-refs/tags/release-*) ${unread ? "exit 1" : `printf '%s\\n' '${refs}'`} ;;\n  *compare/release-${newest}...${record}*) ${compare} ;;\n  *) exit 3 ;;\nesac\n`, { mode: 0o755 });
    fs.writeFileSync(out, "");
    const r = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", atRun], { encoding: "utf8", env: { PATH: `${bin}${path.delimiter}${process.env.PATH}`, GITHUB_OUTPUT: out, GITHUB_SHA: tip, GITHUB_REPOSITORY: "o/n", EVENT: event, PUBLIC: String(open) } });
    return { status: r.status, said: fs.readFileSync(out, "utf8") };
  };
  const pushed = step("push"), byHand = step("workflow_dispatch"), noRecord = step("push", { record: "" });
  const eight = "refs/tags/release-8", several = "refs/tags/release-9\nrefs/tags/release-10\nrefs/tags/release-x\nrefs/tags/release-08x";
  const held = step("schedule", { refs: eight }), cutAlready = step("schedule", { refs: eight, status: "identical" });
  const cutAfter = step("schedule", { refs: eight, status: "behind" }), diverged = step("schedule", { refs: eight, status: "diverged" });
  const byNumber = step("schedule", { refs: several, newest: "10" }), compareUnread = step("schedule", { refs: eight, status: null });
  const tagsUnread = step("schedule", { unread: true }), recordUnread = step("schedule", { record: "" });
  const heldPrivate = step("schedule", { open: false }), quietPrivate = step("schedule", { open: false, refs: eight, status: "identical" }), heldOnTip = step("schedule", { record: tip });
  const at = (sha, cut, ...on) => `at=${sha}\ncut=${cut}\ncommits=[${on.map(c => `"${c}"`).join(",")}]\n`;
  ok(pushed.status === 0 && pushed.said === at(named, true, named) && byHand.said === at(named, true, named) && noRecord.status !== 0 && !/at=/.test(noRecord.said)
    && held.status === 0 && held.said === at(named, true, named, tip) && cutAlready.status === 0 && cutAlready.said === at(tip, false, tip)
    && cutAfter.status === 0 && cutAfter.said === at(tip, false, tip) && diverged.said === at(named, true, named, tip) && byNumber.said === at(named, true, named, tip)
    && compareUnread.status === 0 && compareUnread.said === at(tip, false, tip)
    && tagsUnread.status === 0 && tagsUnread.said === at(tip, false, tip) && recordUnread.status === 0 && recordUnread.said === at(tip, false, tip)
    && heldPrivate.said === at(named, true, named) && quietPrivate.said === at(tip, false) && heldOnTip.said === at(tip, true, tip),
    "a start by the record or by hand cuts on the commit it names, tested on Windows; the daily run tests main's newest where minutes are free, and tries a held cut again where no release stands on that commit or after it, the newest by its number, testing that commit too; else, or where the tags, the comparison or the record cannot be read, it cuts nothing",
    JSON.stringify({ pushed, byHand, noRecord, held, cutAlready, cutAfter, diverged, byNumber, compareUnread, tagsUnread, recordUnread, heldPrivate, quietPrivate, heldOnTip }));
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
    "the tried commit stands where its workflows are main's newest's; else main's newest where only workflows, records or tests changed; else a renewed trial; and a diff that cannot be read decides nothing");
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
  git(core, "tag", "release-50", kept);
  const covered = next(fetched(), tried0);
  git(core, "tag", "-d", "release-50");
  ok(covered === null, "a release standing on a later commit that ships the same as the commit tried leaves nothing to release", JSON.stringify(covered));
}

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on cutting a release`);
process.exitCode = failed ? 1 : 0;
