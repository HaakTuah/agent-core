#!/usr/bin/env node
// Last line: yes
// Done: limit step inputs and time, and clean up on interruption only where the temporary work is still ours.
// The description and size checks, run by a builder on its own machine before it marks its pull request ready
// (roles/shared/work-flow.md, "A description is written in as few edits as the work allows"; #1413, point 6), on the
// description it is about to write, so that a failure is mended before the host runs them. It makes the merge the
// host's run checks, the branch's commit merged into the base in a worktree of its own outside the repository, and runs
// there what the host runs on it:
//   - in the core's own repository (coreItself: a manifest at its root does not make it a project, #1821), the steps of own-description.yml's job and size.yml's
//     as they stand, each with the values the host would give it (EXPRESSIONS) and the description read from the file;
//     the host alone checks cap raises against PR comments and reads the bugs job's result.
//     Run the Tests job's copies check after the description job's package setup. A change to tracked
//     paths or the inventory also runs the core's inventory test on this merge. Changes under scripts/
//     or to .claude/settings.json run the one-reader check before the inventory test and workflow steps.
//   - in a project, its copy's checks.mjs, the parts copies (the reading-size check among them) and description, each
//     with the inputs the project's own calls to the core's workflows give it (--from-calls), and never the package
//     checks, which install or restore the change's packages.
// The host alone has the event's labels. Set PR_HARDENING=true to try the labelled case here.
// Only for the builder's own branch. Steps run as the builder, with the inputs in before-ready-env.mjs.
// It fails a repository that tracks both the core's own script and a manifest with a "Core:" line (core-both.mjs, #1843).
// Only committed work is read: what is not committed is said, never read. A worktree Git cannot remove is reported;
// the merge's author is a name of this script's, no one's. Git and Node's own modules, and the YAML reader.
//
//   node core/scripts/before-ready.mjs <a file that holds the description> [--base <rev>] [--created <the PR's opening, ISO>]
//        (in the core's own repository: node scripts/before-ready.mjs ...; the base: origin/main, fetched, by default)
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bothSignals } from "./core-both.mjs";
import { MANIFEST, coreItself, corePath } from "./core-path.mjs";
import { CORE_ROOT, ownText, readOwn } from "./own-read.mjs";
import { CONDITIONS, draftAdvice, guardAdvice, hostStep, runSteps, stepInputs } from "./before-ready-steps.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { hostTime } from "./pr-waits.mjs";
import { started } from "./started.mjs";
import { addWorktree, recordScratch, removeOwnedScratch, removeWorktree } from "./remove-worktree.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec, gitSync } from "./git-entry.mjs";
import { own, ownParts } from "./own-mend.mjs";
import { hostEnv, localEnv } from "./before-ready-env.mjs";
guardProcess();

// The jobs the host runs on the core's own pull requests that this reads: own-description.yml's and size.yml's.
export const JOBS = [[".github/workflows/own-description.yml", "own-description"], [".github/workflows/size.yml", "size"]];
// What each expression a step of theirs holds stands for here, given the description, the base and the opening.
export const EXPRESSIONS = {
  ...CONDITIONS,
  "github.event.pull_request.body": v => v.body,
  "github.event.pull_request.created_at": v => v.created,
  "contains(github.event.pull_request.labels.*.name, 'hardening')": () => process.env.PR_HARDENING ?? "", // labels known on the host
  "github.event.pull_request.base.sha": v => v.base,
  "github.token": () => process.env.GH_TOKEN ?? "",
  "github.event_name == 'pull_request' && 'HEAD^1' || ''": () => "HEAD^1",
};
const fail = (what, mend) => { console.error(own`FAIL ${what} Mend: ${mend}`); process.exit(1); };

// Read each opening in the source once. Supplied values may themselves contain workflow syntax.
function supplied(text, name, values) {
  const [first, ...rest] = String(text).split("${{");
  return first + rest.map(part => {
    const end = part.indexOf("}}");
    if (end < 0) throw new Error(own`the step "${name}" holds an unfinished expression. Mend: add its closing braces and run the checks again.`);
    const e = part.slice(0, end).trim();
    if (!Object.hasOwn(EXPRESSIONS, e)) throw new Error(own`the step "${name}" holds \${{ ${e} }}, which this script does not know the value of. Mend: add it to EXPRESSIONS in scripts/before-ready.mjs with the value the host gives it on a pull request, or run the step on the host.`);
    return EXPRESSIONS[e](values) + part.slice(end + 2);
  }).join("");
}

// The steps of the core's two jobs as this runs them: { name, run, env } with each value given, or { name, note, host: true }
// for a step the host alone runs; one whose expression stands nowhere in EXPRESSIONS throws, its mend with it.
export function stepsOf(top, values) {
  const out = [];
  for (const [file, job] of JOBS) {
    let workflow;
    try { workflow = parseYaml(readOwn(path.join(top, file), { root: top })); } catch (e) { throw new Error(own`${file}'s job ${job} could not be read (${e.message}). Mend: run this from the core's own repository, its workflows as the default branch holds them.`); }
    for (const s of runSteps(workflow, file, job, values)) {
      const name = `${file.slice(file.lastIndexOf("/") + 1)}: ${s.name ?? s.run.split("\n")[0]}`;
      if (hostStep(job, s, name)) {
        const note = job === "size" ? `the pull request's comments. A cap raise needs a "Leanness check:" comment.` : "the result of the bugs job.";
        out.push({ name, note, host: true });
        continue;
      }
      const given = text => supplied(text, name, values);
      out.push({ name, run: given(s.run), env: stepInputs(name, s.env, given) });
    }
  }
  return out;
}

// The repository's owner and name, as the host names it, from the address of origin, for the checks that read the host.
function repoOf(top) {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  try { return /(?<![A-Za-z0-9_.-])([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(\.git)?\/?$/u.exec(gitExec(["-C", top, "remote", "get-url", "origin"], { encoding: "utf8" }).trim())?.[1] ?? ""; } catch { return ""; }
}

// Like the quick hook, stop a POSIX group, or the Windows tree while its root is live.
// Each local step gets the full five minutes of either core job. Wait for close before cleanup.
const windows = process.platform === "win32";
const signals = ["SIGINT", "SIGTERM", "SIGHUP", ...(windows ? ["SIGBREAK"] : [])];

function group(pid, signal) {
  try { process.kill(-pid, signal); return "present"; }
  catch (e) { return e.code === "ESRCH" ? "gone" : "unknown"; }
}

function stopTree(pid) {
  if (!windows) return group(pid, "SIGKILL") !== "unknown";
  if (!process.env.SystemRoot) return false;
  const tool = path.join(process.env.SystemRoot, "System32", "taskkill.exe");
  return spawnSync(tool, ["/T", "/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true, timeout: 10_000 }).status === 0;
}

// A successful stop request is not evidence that the work completed or that the group is empty.
function unconfirmedGroup(stop, pid) {
  if (!stop.signal.aborted) {
    const result = group(pid, "SIGKILL");
    if (result === "gone") return false;
    stop.abort("left unfinished work");
    if (result === "unknown") return true;
  }
  // Give the system time to collect killed descendants, without sending another stop.
  for (let i = 0; i < 5; i++) {
    if (group(pid, 0) === "gone") return false;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  }
  return group(pid, 0) !== "gone";
}

class Stopped extends Error {}

function bounded(session, name, cmd, args, options) {
  const { stop } = session;
  return new Promise((resolve, reject) => {
    let child;
    try { child = spawn(cmd, args, { ...options, detached: !windows }); }
    catch (e) {
      if (cmd !== "gh") console.error(own`FAIL ${name} could not start (${e.code}). Mend: check the executable and the size of the step's environment, then run preflight again.`);
      return resolve(false);
    }
    const halt = () => {
      if (child.pid && !stopTree(child.pid)) {
        session.uncertain = true;
        if (!child.kill("SIGKILL")) {
          child.unref();
          child.off("close", finished);
          finished(null);
        }
      }
    };
    const timer = setTimeout(() => stop.abort("timed out after five minutes"), 300_000);
    stop.signal.addEventListener("abort", halt);
    let error;
    child.on("error", e => { error = e; });
    function finished(code) {
      clearTimeout(timer);
      stop.signal.removeEventListener("abort", halt);
      if (!windows && child.pid && unconfirmedGroup(stop, child.pid)) session.uncertain = true;
      if (stop.signal.aborted) {
        session.failed.push(name);
        reject(new Stopped(own`FAIL ${name} ${stop.signal.reason}. Mend: check why the step stopped and run preflight again.`));
      } else resolve(!error && code === 0);
    }
    child.once("close", finished);
  });
}

const git = (cwd, ...a) => gitExec(["-C", cwd, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
// Fetch and merge can themselves trigger automatic maintenance. Keep offline worktrees through both (#2760).
const KEEP_TREES = ["-c", "gc.worktreePruneExpire=never"];
const FLAGS = ["--base", "--created"];

// What it was given: { file, body, created, baseName }, or it fails saying how it is run.
function given(args) {
  const at = flag => { const i = args.indexOf(flag); return i < 0 ? undefined : args[i + 1]; };
  const file = args.find((a, i) => !a.startsWith("--") && !FLAGS.includes(args[i - 1]));
  if (!file || args.some(a => a.startsWith("--") && !FLAGS.includes(a)) || FLAGS.some(f => args.includes(f) && !at(f))) fail("this script takes a file that holds the description, and at most --base <rev> and --created <time>.", "run node core/scripts/before-ready.mjs <a file that holds the description> [--base <rev>] [--created <the pull request's opening, ISO>].");
  let body;
  try { body = readOwn(file, { root: path.dirname(file) }); } catch { fail(`${file} cannot be read.`, "write the description you are about to give the pull request into a file, and give its path."); }
  const opened = at("--created") ?? new Date().toISOString();
  if (Number.isNaN(Date.parse(opened))) fail(`--created ${opened} is no time.`, "give the pull request's opening as GitHub gives it, such as 2026-11-28T09:00:00Z, or leave it out for now.");
  // (in the form the host gives it, whole seconds, which the description check needs to ask its lines at all: #1855)
  return { body, created: hostTime(opened), baseName: at("--base") };
}

// The repository's top, the base's commit and the head's; origin/main fetched where no base is given.
function commits(baseName) {
  let top;
  try { top = git(".", "rev-parse", "--show-toplevel").trim(); } catch { fail("this is no git repository.", "run it from the clone of the repository whose pull request it is."); }
  if (!baseName) { try { git(top, ...KEEP_TREES, "fetch", "-q", "--no-tags", "origin", "+refs/heads/main:refs/remotes/origin/main"); } catch { console.log("note origin/main could not be fetched: the base is origin/main as this clone last fetched it"); } }
  const name = baseName ?? "origin/main";
  try { return { top, name, base: git(top, "rev-parse", "--verify", "-q", `${name}^{commit}`).trim(), head: git(top, "rev-parse", "HEAD").trim() }; } catch { fail(`${name} is no commit here.`, "fetch the branch the pull request merges into (git fetch origin main), or give its commit with --base."); }
}

// Where a step asks what this script does not know, the script run here may be older than the merge's workflows: the
// merge's own copy of it, which the host's run would use, differs from this one when the base moved past the branch
// (#1890). Then the failure's own mend is to bring the branch up to date before adding what the base knows.
function behind(tree) {
  try {
    const here = fileURLToPath(import.meta.url);
    return readOwn(path.join(tree, "scripts", "before-ready.mjs"), { root: tree }) !== readOwn(here, { root: path.dirname(here) });
  } catch { return false; }
}

// The checks the host runs, in the merge's worktree `tree`; the names of those that failed.
async function checks(session, { top, tree, scratch, made, project, body, created, base, baseRef }) {
  const { failed } = session;
  const repo = repoOf(top);
  if (process.env.PR_HARDENING !== "true") console.log("note no pull request labels read here. The host checks the hardening label. Set PR_HARDENING=true to try that case.");
  const run = async (name, cmd, cmdArgs, inputs) => {
    console.log(`== ${name}`);
    const env = localEnv("GH_TOKEN" in inputs || "PR_CREATED" in inputs ? hostEnv(repo, inputs) : inputs);
    if (!await bounded(session, name, cmd, cmdArgs, { cwd: tree, env, stdio: ["ignore", "inherit", "inherit"] })) failed.push(name);
  };
  if (project) {
    const text = path.join(scratch, "description.md");
    fs.writeFileSync(text, body, { flag: "wx" });
    recordScratch(made, text);
    await run("the copies and description checks (checks.mjs)", process.execPath, [path.join(tree, corePath(tree) || "core/", "scripts/checks.mjs"), "copies", "description", "--from-calls", "--description", text, "--base", "HEAD^1"],
      { PR_CREATED: created, BASE_SHA: base, PR_HARDENING: process.env.PR_HARDENING, GH_TOKEN: process.env.GH_TOKEN });
    return;
  }
  let steps;
  try { steps = stepsOf(tree, { body, created, base, baseRef }); } catch (e) { const { what, mend } = ownParts(e.message); console.error(mend !== null && behind(tree) ? own`FAIL ${what}. The script run here is not the merge's own, which differs from it, so the base may have moved past this branch and know it already (or this file holds an edit not committed). Mend: bring the branch up to date with the base, a merge made here is enough, commit what is changed, and run this again; if it fails the same: ${mend}` : `FAIL ${e.message}`); failed.push("the steps"); return; }
  // Git can expand a short Windows path that Node keeps. Require the same checkout on disk.
  let ownCheckout;
  try { ownCheckout = fs.realpathSync.native(CORE_ROOT) === fs.realpathSync.native(top); } catch {
    console.error(own`FAIL the checkout's location could not be verified. Mend: run the checks from the checkout's own readable folder.`);
    failed.push("the checkout identity");
    return;
  }
  // A copy never runs the enclosing repository's tests, even if its manifest is missing.
  const ownCore = ownCheckout && coreItself(tree);
  if (ownCore) {
    guardAdvice(tree, base);
    const available = (file, what) => {
      if (ownText(path.join(tree, file), { root: tree, linked: false, head: 1 })) return true;
      console.error(own`FAIL ${file} is missing or unsafe. Mend: restore the ${what} check as a regular file in the core.`);
      failed.push(file);
      return false;
    };
    // The first step installs the packages. Pins can occur outside the configured prose and code.
    // Use the actual base even if Git made no merge commit.
    const copies = "scripts/copies.mjs";
    if (available(copies, "copies")) steps.splice(1, 0, {
      name: copies, run: `node scripts/printer.mjs node ${copies} .github/copies.json`, env: { COPIES_BASE: base },
    });
    const check = "core-changes/ready-inventory.mjs";
    if (available(check, "inventory")) await run(check, process.execPath, [check], { BASE_SHA: base });
  }
  const answers = repo && await bounded(session, "gh", "gh", ["api", `repos/${repo}`], { env: localEnv(hostEnv(repo, { GH_TOKEN: process.env.GH_TOKEN })), stdio: "ignore" });
  draftAdvice(body, { ownCore, hostAnswered: answers });
  if (!answers) console.log(own`note gh could not read the repository. Description checks that need the base may be skipped. Mend: look for skips even on "ok" lines and verify results on GitHub.`);
  for (const s of steps) {
    if (s.host) { console.log(`== ${s.name}\nnote read on the host alone: ${s.note}`); continue; }
    const script = path.join(scratch, `step-${made.size}.sh`);
    fs.writeFileSync(script, s.run, { flag: "wx" });
    recordScratch(made, script);
    await run(s.name, "bash", ["--noprofile", "--norc", "-eo", "pipefail", script], s.env);
  }
}

// A large untracked listing must not block a checkout whose tracked status we can read.
function omittedWork(top) {
  const scan = mode => {
    const result = gitSync(["--no-optional-locks", "status", "--porcelain", `--untracked-files=${mode}`],
      { cwd: top, timeout: 10_000, killSignal: "SIGKILL", maxBuffer: 1 << 20, stdio: ["ignore", "pipe", "pipe"], caught: true });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error("git status failed");
    if (result.stdout.length) return "what is not committed is not read";
    // Git can skip an unreadable directory with only a warning, even on success.
    return result.stderr.length ? "git status may be incomplete" : null;
  };
  try { return scan("normal"); }
  catch (e) {
    if (e.refused || !["ENOBUFS", "ETIMEDOUT"].includes(e.code)) throw e;
    return scan("no") ?? "could not check for untracked files";
  }
}

// The names of failed checks, including any worktree left for recovery.
export async function main(args) {
  const { body, created, baseName } = given(args);
  const { top, name, base, head } = commits(baseName);
  const both = bothSignals(top);
  if (both) { console.error(`FAIL ${both}`); return ["the repository"]; }
  let note;
  try { note = omittedWork(top); }
  catch {
    console.error(own`FAIL could not read git status. Mend: check the checkout and Git settings, resolve any refusal and rerun preflight.`);
    return ["git status"];
  }
  if (note) console.log(`note ${note}: the checks read the branch's commit. Review local changes, commit intended work and rerun preflight.`);
  const session = { stop: new AbortController(), uncertain: false, failed: [] };
  const { stop } = session;
  const interrupt = signal => stop.abort(signal);
  for (const signal of signals) process.on(signal, interrupt);
  try { return await preflight(session, { top, name, base, head, body, created }); }
  finally { for (const signal of signals) process.off(signal, interrupt); }
}

async function preflight(session, { top, name, base, head, body, created }) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "before-ready-")), tree = path.join(scratch, "merge");
  const { failed } = session, copies = [], made = new Map();
  try {
    try { addWorktree(copies, top, tree, base); } catch (e) { console.error(own`FAIL git could not make a worktree for the merge (${String(e.stderr ?? e.message).trim()}). Mend: check the free space and the path git names, and run this again.`); failed.push("the worktree"); return failed; }
    const merge = gitSync(["-C", tree, ...KEEP_TREES, "-c", "user.name=before-ready", "-c", "user.email=before-ready@example.invalid", "-c", "commit.gpgsign=false", "merge", "-q", "--no-ff", "--no-edit", head], { encoding: "utf8" });
    if (merge.status !== 0) { console.error(own`FAIL the branch does not merge into ${name} without a conflict. Mend: bring the branch up to date with ${name}, mend the conflict, commit, and run this again.`); failed.push("the merge"); return failed; }
    const baseRef = name.replace(/^(refs\/(remotes\/origin|heads)|origin)\//u, "");
    await checks(session, { top, tree, scratch, made, project: fs.existsSync(path.join(top, MANIFEST)) && !coreItself(top), body, created, base, baseRef });
  } catch (e) {
    if (!(e instanceof Stopped)) throw e;
    console.error(e.message);
  } finally {
    const problem = session.uncertain ? own`could not confirm that the process tree stopped at ${scratch}. Mend: stop the remaining processes and inspect the worktree before removing any temporary files.` :
      (copies.length ? removeWorktree(copies[0]) : null) ??
      removeOwnedScratch(scratch, copies[0], { made });
    if (problem) {
      console.error(`FAIL ${problem}`);
      failed.push("worktree cleanup");
    }
  }
  return failed;
}

if (started(import.meta.url)) {
  const failed = await main(process.argv.slice(2));
  if (failed.length) fail(`${failed.length} of the local preflight steps failed: ${failed.join("; ")}.`, "follow each remedy above. Commit any required branch changes and rerun preflight.");
  console.log("ok   completed local checks pass on the merge. Review any skips above and verify required checks on GitHub.");
  console.log("Before marking ready, check authority, local results, draft evidence and holds (tasks/reviews.md, point 10). The optional ready-evidence.mjs reads one gate. Readiness starts verification.");
}
