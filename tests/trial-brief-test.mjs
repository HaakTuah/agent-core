// Tests of the brief of a release's trial (scripts/trial-brief.mjs; #1413, point 1): the brief read for each step the
// trial's rules ask (read-only and the blocks on the clone, the daily try's counts, the pure-sync
// reading, the drafts in the owner's own projects, the record), each command one the script it names takes, the projects
// found through a stand-in for gh, and no brief where gh gives no answer. Every name is invented. Node's own modules.
//
//   node tests/trial-brief-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { brief, briefFor, carryWhy, run } from "../scripts/trial-brief.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { ownCount } from "../scripts/release-trial.mjs";
import { owned } from "../scripts/daily-try.mjs";
import { projects, ownTakers } from "../scripts/state-report.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SHA = "0123456789abcdef0123456789abcdef01234567";
const OWN = ["example-owner/game-one", "example-owner/game-two"], OTHER = "someone-else/their-app";
const text = brief(SHA, OWN, [OTHER]);
const step = n => text.split("\n").reduce((acc, line) => {
  const m = /^(\d+)\. /.exec(line);
  if (m) acc.at = Number(m[1]);
  if (acc.at === n) acc.lines.push(line);
  return acc;
}, { at: -1, lines: [] }).lines.join("\n");

// the projects: each found one of the owner's own with a draft, the one given of another owner's with none, named in
// no public text
ok(OWN.every(n => text.includes(`\`${n}\`, the owner's own: tried read-only, its sync opened as a draft pull request`)), "each of the owner's own projects is tried read-only and gets a draft", text.slice(0, 900));
ok(text.includes(`\`${OTHER}\`, of another owner: outside the daily try`) && /Name it in no public text/.test(text) && /given in private/.test(text), "the project of another owner is left untried, written to not at all, and named in no public text");
ok(/no project of the owner's takes the core, and none of another owner's was given\. Step 8 records a trial of none/.test(brief(SHA, [], [])), "with no project found or given, the brief says to record a trial of none");

// read-only, and the blocks on the clone
const one = step(1);
ok(/keeping its remote `origin`/.test(one) && /remote set-url --push origin no-push:\/\/the-trial/.test(one) && /remote get-url --push origin` prints `no-push:\/\/the-trial`/.test(one), "the clone keeps its remote, its push address is blocked, and the block is checked by reading it", one);
ok(/Never check it by trying a push/.test(one) && !/(try|attempt)[a-z]* (a|to) push(?! and waiting)/i.test(text.replace("Never check it by trying a push and waiting for a refusal", "")), "no step asks for a push expected to be refused, which on a project the account can write goes through (release 6's fault)");
ok(/Nothing is written to the project's repository but the draft step 6 opens/.test(one), "nothing is written to a project but the draft in the owner's own");
ok(/Never clone, run, send to a runner or write to it/.test(text) && !text.includes("someone-else--their-app") && text.split(OTHER).length === 2, "another owner's project appears only in private, with neither a clone nor a run");
ok(/outside every repository/.test(step(0)) && new RegExp(`checkout --detach ${SHA}`).test(step(0)), "the scratch folder lies outside every repository, and the core is cloned at the commit tried");
ok(new RegExp(`push origin ${SHA}:refs/heads/release-trial\``).test(step(0)) && /never force it/.test(step(0)) && !/--force[^-]/.test(step(0)), "the trial marks the commit it tries with the branch the merge line reads, before any project, never forcing it (#2445)", step(0));
const mark = "refs/heads/release-trial";
ok(step(0).includes(`origin\` reads and writes only \`${CORE}\``) && step(0).includes(`git ls-remote origin ${mark}\` shows \`${SHA}\``) && /If either fails, stop before step 1 and tell the orchestrator/.test(step(0))
  && !/go on/.test(step(0)), "a refused push or an unconfirmed mark stops the trial before the first project (#2522)", step(0));
ok(step(0).includes(`node <scratch>/core/scripts/adoption.mjs --at ${SHA} > <scratch>/adoption.txt`) && text.indexOf("adoption.mjs --at") < text.indexOf("--adoption <scratch>/adoption.txt"), "the trial measures taking the core at the commit tried, into the file the record is given (#1113)", step(0));

// The single run replaces both local checks, keeping the sync and draft.
const order = ["workflow run own-look.yml", "run watch", "sync.mjs " + SHA, "pure-sync.mjs --trial " + SHA, "trial-draft.mjs <owner>/<name> <its number> " + SHA, "release.mjs --trial " + SHA].map(s => text.indexOf(s));
ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), "the daily try, sync, its reading, draft and record come in order", JSON.stringify(order));
ok(step(2).includes(`gh workflow run own-look.yml --repo ${CORE} --ref main -f trial_sha=${SHA}`) && step(2).includes("the core's runners fetch the toolchain"), "the core's workflow gets the full commit as an input on main");
ok(step(3).includes(`gh run watch <run id> --repo ${CORE} --exit-status`) && step(3).includes(SHA) && /repeat the whole try/.test(step(3)), "wait for exactly the requested try and reject partial runs");
ok(/git stash pop/.test(step(7)) && /never pushed/.test(step(7)) && !/after\.json/.test(step(7)), "step writes stay local and no run after is asked of the builder");

// the pure-sync reading, and the drafts
ok(/pure-sync\.mjs --trial [0-9a-f]{40} > <scratch>\/<name>-sync\.txt/.test(step(5)) && /stops no cut; a trial recorded without it for a project does/.test(step(5)), "the sync's reading is taken against the commit tried, to a file outside every repository");
const six = step(6);
ok(/agents-stop/.test(six) && /draft=true/.test(six) && /pinned to 0123456/.test(six) && /takes it once the release is cut/.test(six) && /never the steps' writes, never marked ready, never merged before the cut/.test(six), "the draft is opened only where the stop switch does not stand, pinned, the pure sync alone, never ready or merged before the cut", six);
ok(new RegExp(`trial-draft\\.mjs <owner>/<name> none ${SHA}`).test(six), "another owner's project, or one behind its stop switch, takes the reading of none");
ok(/`--gate <the check>` only for[\s\S]*Only where that condition stood the same on main before the sync, in the project's own workflow or in a core workflow at the pin it already had, never one the release brought or changed/.test(six) && /set apart by `--gate` and why, with whether its condition stands in the project's own workflow or the core's and that the sync left it unchanged/.test(step(8)),
  "the draft's step gives `--gate` only for a condition that stood before the sync, and the record says where each stands", six);
ok(/how many checks the reading names as passed on main with no run at all on the draft and of which kind[^]*never a name that says anything of the project/.test(step(8)),
  "the record's description says of each check the reading names as passed on main with no run at all on the draft of which kind, by count and never by name (#1599)", step(8));
const later = brief("fedcba9876543210fedcba9876543210fedcba98", OWN);
const branches = t => [...t.matchAll(/(?:switch -c |refs\/heads\/|head=(?:<owner>:)?)([\w-]+)/g)].map(m => m[1]);
ok(branches(text).join() === branches(later).join() && branches(text).includes("core-trial") && /--force HEAD:refs\/heads\/core-trial`/.test(six) && /open no second draft/.test(six) && /ls-remote https:\/\/github\.com\/<owner>\/<name> refs\/heads\/core-trial` prints nothing, or the branch of an open draft/.test(six) && /ls-remote https:\/\/github\.com\/<owner>\/<name> refs\/heads\/agents-stop`/.test(six) && /push https:\/\/github\.com\/<owner>\/<name> --force/.test(six) && /a branch of the project's own, push nothing/.test(six) && /fresh scratch folder/.test(six), "a trial moved to a newer commit pushes to the same branch, so the same draft moves forward, from a fresh scratch folder, and no second draft is opened (#1334)", branches(text).join());
ok(/switch -c core-trial-after/.test(step(7)) && /stays the pure sync/.test(step(7)) && !/core-trial-after/.test(six), "the steps' writes are committed on a branch of their own, never the draft's, so a retry pushes the pure sync alone");
ok(!/check\.mjs|toolchain\.mjs|--verdicts|--own-repository|before\.json|after\.json/.test(text) && text.includes("No session runs a project's checks"), "no step runs checks or supplies local verdicts");
ok(brief(SHA, []).includes("Skip them where none was found"), "no try or sync is asked for where no project takes the core");

// the record
const nine = step(9);
ok(nine.includes("Keep the mark until the cut") && nine.includes("drops the trial before its record merges") && nine.includes("no open record")
  && nine.includes("no other trial runs or starts during cleanup") && nine.includes("Recheck the core's stop switch and origin")
  && nine.includes(`git push --force-with-lease=${mark}:${SHA} origin :${mark}\``) && nine.includes("On refusal, stop"),
  "only a dropped trial with no successor clears its own mark, conditional on the exact commit tried (#2522)", nine);
ok(/^9\. \*\*The clean-up\.\*\* Once the record's pull request merges/.test(nine) && nine.includes("`rm -rf <scratch>`") && /each machine that held one/.test(nine) && six.includes("fresh scratch folder, the old one removed at once (`rm -rf <scratch>`, as step 9 does)") && text.indexOf("9. **The clean-up") > text.indexOf("8. **The record"), "the brief ends by removing the scratch folder, so the hook stops reading its clones, and a trial moved forward removes the old one", nine);
const eight = step(8);
ok(/changes `reports\/release-trial\.json` alone/.test(eight) && /--run <run id> --sync <scratch>\/<name>-sync\.txt --draft <scratch>\/<name>-draft\.txt/.test(eight) && /naming no project/.test(eight) && new RegExp(`release\\.mjs --trial ${SHA} --adoption <scratch>/adoption\\.txt\` alone`).test(eight) && (eight.match(/--adoption <scratch>\/adoption\.txt/g) ?? []).length === 2,"the record is written by release.mjs --trial with one run id and each project's two readings, in a pull request of its own that names no project");

// each script the brief runs is the core's, and takes the options the brief gives it
const takes = { "pure-sync.mjs": ["--trial"], "trial-draft.mjs": ["none", "--gate"], "release.mjs": ["--trial", "--run", "--adoption", "--sync", "--draft"], "adoption.mjs": ["--at"], "sync.mjs": [], "trial-commit.mjs": [] };
const named = [...new Set([...text.matchAll(/scripts\/([\w-]+\.mjs)/g)].map(m => m[1]))].filter(f => f !== "trial-brief.mjs");
ok(named.length === Object.keys(takes).length && named.every(f => Object.hasOwn(takes, f)), "the brief runs the trial's scripts alone", named.join(", "));
const missing = Object.entries(takes).flatMap(([f, opts]) => { const src = fs.readFileSync(path.join(ROOT, "scripts", f), "utf8"); return opts.filter(o => !src.includes(`"${o}"`) && !src.includes(`${o} `)).map(o => `${f} ${o}`); });
ok(!missing.length, "each option the brief gives a script is one that script reads", missing.join(", "));

// each step of the brief that commits or pushes is one the core's commit hook lets through from a session in another
// repository, the core's say, the scratch clone outside it (#2368): run through the hook as it stands, from that
// repository, as written and from the clone's own folder; and each commit, run, is made in the clone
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
  // The hook checks the core session's origin. Nothing fetches from or pushes to it.
  git(session, "remote", "add", "origin", "https://example.invalid/example-owner/core");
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
  // (the brief's names filled in: the clone, the scratch folder, the project, and the core at the commit tried, this one)
  // (each path as the disk holds it, links followed and a short name of Windows's made long, with forward slashes, which
  // bash keeps as they stand where it drops a backslash; #2394)
  const shell = p => fs.realpathSync.native(p).replaceAll("\\", "/");
  const filled = span => span.replaceAll("<scratch>/core", shell(ROOT)).replaceAll("<n>", shell(n)).replaceAll("<scratch>", shell(scratch)).replaceAll("<owner>/<name>", OWN[0]).replaceAll("<name>", "game-one");
  const spans = s => [...step(s).matchAll(/`([^`]+)`/g)].map(m => m[1]).filter(c => /(?:^|&& )git (?:-C \S+ )?(?:commit|push)\b|trial-commit\.mjs/.test(c));
  const writes = [4, 6, 7].map(s => [s, spans(s)]);
  ok(writes.every(([, c]) => c.length > 0), "steps 4 and 7 each commit, and step 6 pushes, in a command the brief prints", JSON.stringify(writes));
  const hook = (command, cwd) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "tool-hooks.mjs"), "commit"], { cwd: session, input: JSON.stringify({ session_id: "brief", cwd, tool_name: "Bash", tool_input: { command } }), encoding: "utf8", env: { ...env, CLAUDE_PROJECT_DIR: session } });
  // (the hook's plain form takes a clone by a whole path that starts at /, never by one that starts at a drive, as
  // Windows's do, so there it refuses a run of trial-commit.mjs, as it does any form it cannot read: it fails closed;
  // #2394, the form's widening #2399)
  const drive = /^[A-Za-z]:\//.test(shell(n));
  // Check the mark as command text only. The scratch clone is outside the session and is not a kept trial clone.
  const commands = [...spans(0), ...spans(9)];
  const checked = commands.map(c => hook(filled(c), session));
  ok(commands.length === 2 && commands[0] === `git push origin ${SHA}:${mark}` && checked.every(r => r.status === 0),
    "both mark commands run from the core session, where the commit hook allows them (#2522)", checked.map(r => r.stderr).join(" "));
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
  ok(!/git (?:-C \S+ )?commit\b/.test(text), "the brief commits only through trial-commit.mjs, never by git's own commit, which the hook refuses outside the session's repository");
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
  ok(loose.status === 2 && /not the whole path of a work tree's top/.test(loose.stderr) && / Mend: run the script alone in its command, as the brief prints it/.test(loose.stderr), "a run of trial-commit.mjs the hook reads as naming its clone by no whole path is refused", loose.stderr);
  const script = `${ROOT}/scripts/trial-commit.mjs`;
  for (const form of [`/usr/bin/env node -r ./x.cjs ${script} ${n} "x"`, `node -e "import('${script}')" ${n} "x"`, `nodejs ${script} ${tmp}/no-such-folder "x"`,
    `node ${script} <n> "x"`, `node ${script} </dev/null ${n} "x"`, `TMPDIR=${tmp} node ${script} ${n} "x"`, `XDG_CONFIG_HOME=${tmp} node ${script} ${n} "x"`,
    `ls && node ${script} ${n} "x"`, `node ${script} ${n} "$(echo x)"`, `node ${script} ${n}{,} "x"`, `node ${script} ${n}* "x"`,
    `node ${script} ${n}\n'x'`, `node ${script}\n${n} "x"`, `cd ${n} && node trial-commit.mjs ${n} "x"`, `echo 'node <scratch>/core/scripts/trial-commit.mjs <n> "x"'`]) {
    const r = hook(form, session);
    ok(r.status === 2 && /in a form other than the one the trial's brief prints/.test(r.stderr), `\`${form.replaceAll(tmp, "<tmp>").replaceAll(ROOT, "<core>")}\` is refused: only the brief's plain form, alone in its command, runs the script`, r.stderr);
  }
  const plain = hook(`/usr/bin/node ${script} ${n} 'a message'`, session);
  if (drive) ok(plain.status === 2 && /not the whole path of a work tree's top/.test(plain.stderr), "the plain form with node by its whole path and a message in single quotes, its clone named from a drive, is refused", plain.stderr);
  else ok(plain.status !== 2, "the plain form with node by its whole path and a message in single quotes is let through", plain.stderr);
  for (const form of ["git add scripts/trial-commit.mjs", `grep -n trial-commit.mjs scripts/trial-brief.mjs`, `cat ${script}`]) {
    const r = hook(form, session);
    ok(r.status !== 2 || !/in a form other than the one the trial's brief prints/.test(r.stderr), `\`${form.replace(ROOT, "<core>")}\` names the script but runs it not, and is not refused for it`, r.stderr);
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
const core = host();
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
const refused = briefFor(SHA, [], host({ pushed: push("cancelled") }));
ok(!refused.text && /cannot carry the cut/.test(refused.why ?? "") && mended(`FAIL: ${refused.why}`), "no brief for a commit that cannot carry the cut, and the failure says the mend", refused.why ?? "");

// the projects found through gh: the account's own that pin a copy, not the core, not another's
{
  const manifest = Buffer.from(`# Core manifest\n\nCore: ${CORE} at ${SHA}, copied whole under core/ (never edited here).\n`).toString("base64");
  const own = { login: "example-owner" }, theirs = { login: "friend" };
  // (forks as a list gives them, with no parent: one of the owner's own repository, one of another's)
  const repos = [{ full_name: "example-owner/game-one", private: true, fork: false, owner: own }, { full_name: "example-owner/notes", private: false, fork: false, owner: own }, { full_name: "friend/shared", private: true, fork: false, owner: theirs }, { full_name: CORE, private: false, fork: false, owner: own }, { full_name: "example-owner/game-copy", private: true, fork: true, owner: own }, { full_name: "example-owner/shared", private: true, fork: true, owner: own }, { full_name: "example-owner/no-field", private: true, owner: own }, { full_name: "example-owner/half", private: true, fork: true, owner: own }].map(r => ({ ...r, archived: false }));
  const whole = { "repos/example-owner/game-copy": { full_name: "example-owner/game-copy", fork: true, owner: own, parent: { owner: own }, source: { owner: own } }, "repos/example-owner/shared": { full_name: "example-owner/shared", fork: true, owner: own, parent: { owner: theirs }, source: { owner: theirs } },
    "repos/example-owner/no-field": { full_name: "example-owner/no-field", fork: false, owner: own }, "repos/example-owner/half": { full_name: "example-owner/half", fork: true, owner: own, parent: { owner: own }, source: { owner: theirs } } };
  const gh = (...a) => {
    if (a[0] === "--paginate" || a[0].startsWith(`repos/${CORE}/`)) return core(...a);
    if (a[0] === "user") return "example-owner\n";
    if (a[0].startsWith("user/repos")) return JSON.stringify(a[0].includes("page=1") ? repos : []);
    if (Object.hasOwn(whole, a[0])) return JSON.stringify(whole[a[0]]);
    const m = /^repos\/(.+)\/contents\/core-manifest\.md$/.exec(a[0]);
    if (m && m[1] !== "example-owner/notes") return JSON.stringify({ content: manifest });
    throw new Error("gh: Not Found (HTTP 404)");
  };
  const onlyOther = briefFor(SHA, [OTHER], (...args) => args[0].startsWith("user/repos") ? JSON.stringify([repos[1]]) : gh(...args));
  ok(!onlyOther.text && /keep the trial open/.test(onlyOther.why ?? ""), "a request to try only another owner's project cannot become a trial of none");
  const got = briefFor(SHA, [OTHER], gh);
  ok(got.text?.includes("`example-owner/game-one`, the owner's own") && !/example-owner\/notes|friend\/shared/.test(got.text) && !got.text.includes(`\`${CORE}\`, the owner's`), "of what gh lists, only the account's own repositories whose manifest pins a copy are the owner's projects", got.why ?? "");
  ok(got.text?.includes("`example-owner/game-copy`, the owner's own") && !got.text.includes("example-owner/shared") && !got.text.includes("example-owner/half"), "a fork is the owner's own only where its parent and source are the account's too: a fork of another's repository, under the account's name, is not, nor one whose source is another's", got.why ?? "");
  ok(got.text?.includes("`example-owner/no-field`, the owner's own"), "a list's answer that does not say whether it is a fork is read from the repository's own answer", got.why ?? "");
  // (the state report reads them the same way, and the trial's record counts the owner's own from what it prints)
  const printed = [], log = console.log;
  console.log = l => printed.push(l);
  try { projects([], gh); } finally { console.log = log; }
  const rows = printed.join("\n");
  ok(ownCount(rows) === 3 && (rows.match(/^- a project of another owner: /gm) ?? []).length === 3, "--projects names as the owner's own the same three, and the forks of another's beside another owner's project as another owner's", rows);
  // Read one active pin, one private archive and a consumer whose library alone pins a copy by all three routes.
  const frozen = { ...repos[0], full_name: "example-owner/retired", archived: true };
  const sample = [{ ...repos[0], archived: false }, frozen, { ...repos[0], full_name: "example-owner/consumer", archived: false }];
  const mixed = (...args) => {
    if (args[0].startsWith("user/repos")) return JSON.stringify(sample);
    if (args[0] === "repos/example-owner/consumer/contents/core-manifest.md") return JSON.stringify({ content: Buffer.from(`Core: ${CORE}, carried by lib/ under lib/core/\n`).toString("base64") });
    return gh(...args);
  };
  const reading = briefFor(SHA, [], mixed), printedMixed = [];
  console.log = l => printedMixed.push(l);
  try { projects([], mixed); } finally { console.log = log; }
  const report = printedMixed.join("\n");
  ok(ownTakers([], mixed).join() === "example-owner/game-one" && owned(true, mixed, own.login).map(p => p.name).join() === "example-owner/game-one" && ownCount(report) === 1,
    "the brief, draft record and signed-in daily try count the same one active owner pin", report);
  ok(/archived.*read-only/i.test(report) && /1 archived.*no draft/i.test(reading.text ?? "") && !/retired|consumer/.test(report + reading.text),
    "the archive stays visible, read-only and unmeasured, and no private name escapes", report);
  const onlyArchive = briefFor(SHA, [], (...args) => args[0].startsWith("user/repos") ? JSON.stringify([frozen]) : gh(...args));
  ok(/1 archived.*Step 8 records a trial of none/.test(onlyArchive.text ?? "") && !onlyArchive.text.includes("retired"), "a confirmed archive alone records why there is no active target");
  delete frozen.archived;
  let held = 0;
  for (const read of [() => projects([], mixed), () => owned(true, mixed, own.login)]) try { read(); } catch { held++; }
  ok(held === 2 && !!briefFor(SHA, [], mixed).why, "unknown archive state refuses the reading everywhere");
  const unread = briefFor(SHA, [], (...a) => { if (a[0] === "repos/example-owner/shared") throw new Error("gh: HTTP 502 Bad Gateway"); return gh(...a); });
  ok(!unread.text && /Mend: run it again where gh answers/.test(unread.why ?? ""), "where a fork's own answer cannot be read, no brief, never the fork read as the owner's own or not", unread.why ?? "");
  const down = briefFor(SHA, [], (...a) => { if (a[0] === "--paginate" || a[0].startsWith(`repos/${CORE}/`)) return core(...a); throw new Error("gh: connection refused"); });
  ok(!down.text && /nothing read is not none found\. Mend: run it again where gh answers/.test(down.why ?? ""), "where gh gives no answer, no brief, and the mend says why");
  const empty = briefFor(SHA, [], (...a) => a[0] === "user" ? "example-owner\n" : a[0].startsWith("user/repos") ? "[]" : gh(...a));
  ok(!empty.text && /Mend: run it again where gh answers/.test(empty.why ?? ""), "where gh lists no repository at all, no brief, never one that records a trial of none");
  ok(/Mend: give --other only for a project of another owner/.test(briefFor(SHA, ["Example-Owner/game-one"], gh).why ?? ""), "an --other that names one of the owner's own projects is refused");
  const asked = [];
  const named = briefFor(SHA, [], (...a) => { asked.push(a[0]); if (a[0].startsWith("user/repos")) throw new Error("gh: listing refused (HTTP 403)"); if (a[0] === "repos/example-owner/game-two") return JSON.stringify({ full_name: "example-owner/game-two", archived: false, private: false, fork: false, owner: own, permissions: { push: true } }); if (a[0] === "repos/example-owner/shared") return JSON.stringify({ ...whole[a[0]], private: true, permissions: { push: true } }); return gh(...a); }, ["example-owner/game-two", "example-owner/shared"]);
  ok(named.text?.includes("release.mjs --trial " + SHA + " --adoption <scratch>/adoption.txt --repo example-owner/game-two ") && !named.text.includes("--repo example-owner/shared"), "with --repo, step 8's command carries each project's repository found there, so it can be copied as written (#1598)");
  ok(named.text?.includes("`example-owner/game-two`, the owner's own") && !named.text.includes("game-one") && !named.text.includes("example-owner/shared") && !asked.some(r => r.startsWith("user/repos")), "with --repo, the repositories named are read in place of the account's list", named.why ?? asked.join(" "));
}

// the command line: each refusal says its mend, and gives no brief
const never = () => { throw new Error("gh is not asked for a command line it refuses"); };
for (const [args, what] of [[["abc"], "a commit that is no full SHA"], [[SHA, "--other"], "an --other with no name"], [[SHA, "--other", "no-slash"], "an --other that is no repository"], [[SHA, "--repo", "--other", "a/b"], "a --repo with no name"], [[SHA, "--loose"], "an option it does not take"]]) {
  const r = run(args, never);
  ok(!r.text && mended(`FAIL: ${r.why}`), `${what} is refused, its failure saying the mend, and no brief given`, r.why ?? r.text);
}

console.log(`${count} assertions on the trial's brief${failed ? `, ${failed} failed` : ""}`);
if (failed) process.exit(1);
