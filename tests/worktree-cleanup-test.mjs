// #2760: temporary worktrees belong to one run. A sibling can be offline with work staged, and a lock can
// prevent cleanup even after the checks pass. Exercise Git's registrations and the files behind them together.
import fs from "node:fs";
import path from "node:path";
import { mock } from "node:test";
import { pathToFileURL } from "node:url";
import { inTime, loadedBy, root as core } from "../scripts/scratch-core.mjs";
import { ok, done, tmp, env, git, write, repo, description, run, trees } from "../scripts/before-ready-scratch.mjs";
import { copyAt } from "../scripts/bug-fails-first.mjs";
import { copyOf, takeAway as removeCopies } from "../scripts/mutation-run.mjs";
import { checkRun, Unprepared } from "../scripts/replay-run.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { adoptionAnswerOf } from "../scripts/trial-adoption.mjs";

// Keep a worktree left for recovery inside this test's own temporary folder.
for (const name of ["TMPDIR", "TEMP", "TMP"]) env[name] = process.env[name] = tmp;
const root = repo("project"), text = description("change");
// The test also runs against the uncorrected base. Its cleanup prunes the fourth argument's repository,
// defaulting to the caller's checkout, so always give it this disposable repository.
const takeAway = (copies, scratch, links) => removeCopies(copies, scratch, links, root);
write(root, ".github/workflows/size.yml", "jobs:\n  size:\n    steps: []\n");
const step = command => write(root, ".github/workflows/own-description.yml", `jobs:\n  own-description:\n    steps:\n      - run: ${command}\n`);
const commit = what => { git(root, "add", "-A"); git(root, "commit", "-qm", what); };
step("echo checked");
commit("base");
git(root, "checkout", "-qb", "change");
write(root, "change", "head");
commit("change");
const ready = () => run(root, text, "--base", "main");
const list = () => git(root, "-c", "core.quotePath=false", "worktree", "list", "--porcelain");

// Moving the sibling aside makes it prunable. On return, even its index must still be usable.
function offline(name, act) {
  const other = path.join(tmp, name), away = other + "-away";
  git(root, "worktree", "add", "-qb", name, other);
  write(other, "work", "staged");
  git(other, "add", "work");
  write(other, "work", "unfinished");
  const before = list();
  fs.renameSync(other, away);
  act();
  fs.renameSync(away, other);
  ok(list() === before && git(other, "show", ":work") === "staged" && fs.readFileSync(path.join(other, "work"), "utf8") === "unfinished",
    `${name}: only the run's temporary registrations go and the other index and edits survive`, list());
}
offline("passed", () => ok(ready().status === 0, "the clean merge passes"));
git(root, "config", "gc.worktreePruneExpire", "now");
offline("fetched", () => {
  const origin = repo("local");
  git(origin, "fetch", "-q", root, "main");
  git(origin, "update-ref", "refs/heads/main", "FETCH_HEAD");
  git(root, "remote", "add", "origin", origin);
  const result = run(root, text);
  git(root, "remote", "remove", "origin");
  ok(result.status === 0 && !result.out.includes("could not be fetched") && git(root, "config", "gc.worktreePruneExpire").trim() === "now",
    "the default fetch and merge preserve the project's expiry setting", result.out);
});
offline("replayed", () => ok(checkRun(root, "HEAD", "node -e 0")[0].conclusion === "success" &&
  checkRun(root, "HEAD", "exit 1")[0].conclusion === "failure", "a replay keeps the command's result"));
offline("copies", () => {
  const scratch = path.join(tmp, "copies-tmp"), copies = [];
  for (const name of ["a", "b"]) copyAt(root, "HEAD", [], path.join(scratch, name), [], copies);
  takeAway(copies, scratch, []);
  ok(!fs.existsSync(scratch), "the copies and their scratch folder go");
});
// Copying an edit can fail after checkout, before a mutation worker starts.
{
  const scratch = path.join(tmp, "interrupted"), copies = [], cwd = process.cwd(), before = list();
  const fault = new Error("copy interrupted");
  const copy = mock.method(fs, "copyFileSync", () => { throw fault; });
  let problem;
  try {
    process.chdir(root);
    write(root, "change", "local edit");
    copyOf(path.join(scratch, "tree"), copies);
  } catch (e) { problem = e; } finally {
    copy.mock.restore();
    process.chdir(cwd);
    ok(copies.length === 1 && copies[0].tree === path.join(scratch, "tree"), "the checkout belongs to the run before the edit is copied");
    takeAway(copies, scratch, []);
  }
  ok(problem === fault && !fs.existsSync(scratch) && list() === before, "an interrupted copy leaves no registration");
  write(root, "change", "head");
}
{
  const scratch = path.join(tmp, "no-checkout"), copies = [], before = list();
  fs.mkdirSync(scratch);
  const failure = copyAt(root, "no-such-revision", [], scratch, [], copies);
  ok(!failure && !copies.length && takeAway(copies, scratch, []) === 0 && !fs.existsSync(scratch) && list() === before,
    "a failed checkout that created nothing leaves no cleanup failure or empty folder");
}
step("kill -TERM $$");
commit("interrupt the step");
offline("stopped", () => ok(ready().status === 1, "an interrupted step fails"));
git(root, "checkout", "-q", "main");
write(root, "change", "base");
commit("conflict");
git(root, "checkout", "-q", "change");
offline("conflict", () => {
  const result = ready();
  ok(result.status === 1 && result.out.includes("does not merge"), "the original merge failure is reported", result.out);
});

// A locked worktree cannot be removed. Never turn that into success or erase its files behind Git's back.
step("git worktree lock .");
commit("lock the merge");
const locked = run(root, text, "--base", "HEAD");
ok(locked.status === 1 && /FAIL .*worktree.*Mend: .*resolve any lock/u.test(locked.out) && !locked.out.includes("checks pass on the merge") &&
  locked.out.includes("FAIL 1 of the local preflight steps failed: worktree cleanup. Mend: follow each remedy above. Commit any required branch changes and rerun preflight."),
  "a refused removal fails readiness and tells the builder how to recover", locked.out);
const scratch = path.join(tmp, "partial"), remaining = [];
const [held, free] = ["held", "free"].map(name => copyAt(root, "HEAD", [], path.join(scratch, name), [], remaining).dir);
git(root, "worktree", "lock", held);
const before = trees(root);
const errors = mock.method(console, "error", () => {});
let status;
try { status = takeAway(remaining, scratch, []); } finally { errors.mock.restore(); }
ok(errors.mock.calls.length === 1 && errors.mock.calls[0].arguments[0].includes(held), "the refusal names the affected copy alone");
ok(status === 1 && remaining.length === 1 && remaining[0].tree === held && fs.existsSync(path.join(held, "change")) && !fs.existsSync(free) && trees(root) === before - 1,
  "one refusal leaves the locked copy intact while the next copy is removed");
if (fs.existsSync(held)) git(root, "worktree", "unlock", held);
ok(takeAway(remaining, scratch, []) === 0 && !fs.existsSync(scratch), "the refused removal can be retried after the lock is resolved");
let problem;
try { checkRun(root, "HEAD", "git worktree lock ."); } catch (e) { problem = e; }
ok(problem instanceof Unprepared && problem.message.includes("worktree"), "cleanup failure counts as an unread replay, never a failed or passing check");
const retained = list().split("\n\n").filter(entry => entry.includes("\nlocked")).map(entry => entry.split("\n")[0].slice("worktree ".length));
ok(retained.length === 2 && retained.every(tree => fs.existsSync(path.join(tree, "change"))), "both remaining locked worktrees retain their files", list());

// Even an unchanged directory is insufficient without its Git registration.
{
  const scratch = path.join(tmp, "uncertain"), copies = [];
  const { dir } = copyAt(root, "HEAD", [], scratch, [], copies);
  const marker = path.join(dir, ".git"), saved = path.join(scratch, "saved");
  fs.renameSync(marker, saved);
  const errors = mock.method(console, "error", () => {});
  try {
    ok(takeAway(copies, scratch, []) === 1 && fs.existsSync(saved) && fs.existsSync(path.join(dir, "change")),
      "a missing registration leaves the checkout and its parent for recovery");
  } finally { errors.mock.restore(); }
  if (fs.existsSync(saved)) fs.renameSync(saved, marker);
  ok(takeAway(copies, scratch, []) === 0 && !fs.existsSync(scratch), "restoring the same registration permits cleanup");
}

// Moving a sibling onto a vacated path keeps the worktree count plausible. Read its index and edit after cleanup.
function swapped(name, check) {
  const sibling = path.join(tmp, name), moved = sibling + "-original", recorded = sibling + "-path";
  git(root, "worktree", "add", "-qb", name, sibling);
  write(sibling, "work", "staged");
  git(sibling, "add", "work");
  write(sibling, "work", "unfinished");
  // The fixture is fixed. Give it paths as data, including when the scratch folder contains spaces.
  write(root, "move.json", JSON.stringify({ root, sibling, moved, recorded }));
  write(root, "move.cjs", `const fs = require("node:fs"), path = require("node:path");
const { root, sibling, moved, recorded } = JSON.parse(fs.readFileSync(path.join(__dirname, "move.json"), "utf8"));
const move = (from, to) => require("node:child_process").execFileSync("git", ["worktree", "move", from, to]);
process.chdir(root);
move(__dirname, moved);
move(sibling, __dirname);
fs.writeFileSync(recorded, __dirname);
`);
  // Start outside the tree so even the waiting shell releases its directory on Windows.
  step("cd .. && node merge/move.cjs");
  commit(name);
  const refused = check();
  const tree = fs.readFileSync(recorded, "utf8");
  ok(refused && fs.existsSync(path.join(tree, ".git")) && git(tree, "show", ":work") === "staged" &&
    fs.readFileSync(path.join(tree, "work"), "utf8") === "unfinished" && git(moved, "status", "--porcelain") === "",
    `${name}: the changed registration is refused and both checkouts survive with the sibling's index and edit`);
}
swapped("ready-swap", () => {
  const result = run(root, text, "--base", "HEAD");
  return result.status === 1 && /worktree.*Mend: /u.test(result.out);
});
swapped("replay-swap", () => {
  const command = process.platform === "win32" ? "cd .. && node tree/move.cjs" : "exec node move.cjs";
  try { checkRun(root, "HEAD", command); } catch (e) { return e instanceof Unprepared && e.message.includes("worktree"); }
  return false;
});

// The original checkout can still be in place while another owner moves work into the cleanup area.
const places = ["beside", "home", "inside", "ready", "unmarked", "foreign"];
// Git can print a literal newline in the temporary root or a child's name on systems that allow it.
if (process.platform !== "win32") places.push("multiline", "leading");
for (const where of places) {
  const sibling = path.join(tmp, "owner-" + where), recorded = sibling + "-path";
  const owner = where === "foreign" ? repo("other-project") : root;
  if (owner !== root) git(owner, "commit", "-qm", "another project", "--allow-empty");
  git(owner, "worktree", "add", "-qb", "owner-" + where, sibling);
  write(sibling, "work", "staged");
  git(sibling, "add", "work");
  write(sibling, "work", "unfinished");
  const unmarked = ["unmarked", "multiline", "leading"].includes(where);
  const name = where === "leading" ? "\nsecond" : "second";
  write(root, "park.json", JSON.stringify({ where, root: owner, sibling, recorded, unmarked, name }));
  write(root, "park.cjs", `const fs = require("node:fs"), path = require("node:path");
const { where, root, sibling, recorded, unmarked, name } = JSON.parse(fs.readFileSync("park.json", "utf8"));
const beside = where === "beside" || where === "ready";
const inside = where === "inside" || where === "leading";
const at = path.join(beside ? path.dirname(__dirname) : inside ? __dirname : require("node:os").tmpdir(), name);
const git = (...args) => require("node:child_process").execFileSync("git", ["-C", root, "worktree", ...args]);
git("move", sibling, at);
git("lock", at);
if (unmarked) fs.renameSync(path.join(at, ".git"), path.join(at, "saved"));
fs.writeFileSync(recorded, at);
`);
  step("node park.cjs");
  commit("park " + where);
  let message;
  if (where === "ready") {
    const result = run(root, text, "--base", "HEAD");
    if (result.status === 1) message = result.out;
  } else {
    if (where === "multiline") {
      process.env.TMPDIR = path.join(tmp, "two\nlines");
      fs.mkdirSync(process.env.TMPDIR);
    }
    try { checkRun(root, "HEAD", "node park.cjs"); } catch (e) { if (e instanceof Unprepared) message = e.message; }
    finally { process.env.TMPDIR = tmp; }
  }
  const at = fs.readFileSync(recorded, "utf8");
  if (unmarked && fs.existsSync(path.join(at, "saved"))) fs.renameSync(path.join(at, "saved"), path.join(at, ".git"));
  ok(fs.existsSync(path.join(at, ".git")) && git(at, "show", ":work") === "staged" &&
    fs.readFileSync(path.join(at, "work"), "utf8") === "unfinished" && message?.includes(at.replaceAll("\n", "\\u{A}")) && message.includes("Mend:"),
    `${where}: cleanup reports and preserves a second locked checkout with staged and unstaged work`, message);
}
{
  const other = path.join(tmp, "other-home");
  write(other, "work", "keep");
  write(root, "home.json", JSON.stringify({ other }));
  write(root, "home.cjs", `const fs = require("node:fs"), home = require("node:os").tmpdir();
const { other } = JSON.parse(fs.readFileSync("home.json", "utf8"));
fs.renameSync(home, other + "-saved");
fs.renameSync(other, home);
fs.writeFileSync(other + "-path", home);
`);
  commit("replace home");
  let problem;
  try { checkRun(root, "HEAD", "node home.cjs"); } catch (e) { problem = e; }
  const at = fs.readFileSync(other + "-path", "utf8");
  ok(problem instanceof Unprepared && problem.message.includes(at) && fs.readFileSync(path.join(at, "work"), "utf8") === "keep",
    "a replacement at the temporary home's path keeps its files");
}
{
  const scratch = path.join(tmp, "mutation"), copies = [];
  copyAt(root, "HEAD", [], scratch, [], copies);
  write(scratch, "unaccounted/work", "keep");
  const errors = mock.method(console, "error", () => {});
  try {
    ok(takeAway(copies, scratch, []) === 1 && errors.mock.calls.length === 1 && fs.existsSync(path.join(scratch, "unaccounted/work")),
      "mutation preserves unexpected work beside a verified copy");
  } finally { errors.mock.restore(); }
}

// An unrelated detached checkout can point to the very same commit. Do not even unlink its files.
{
  const scratch = path.join(tmp, "copy swap"), copies = [], other = path.join(tmp, "detached");
  const { dir } = copyAt(root, "HEAD", [], scratch, [], copies);
  const link = path.join(dir, "node_modules");
  git(root, "worktree", "add", "-q", "--detach", other);
  git(root, "worktree", "move", dir, other + "-original");
  git(root, "worktree", "move", other, dir);
  fs.symlinkSync(root, link, "junction");
  const errors = mock.method(console, "error", () => {});
  try {
    ok(takeAway(copies, scratch, [link]) === 1 && fs.existsSync(link) && errors.mock.calls.length === 1,
      "a different detached registration at the same commit keeps its dependency link");
  } finally { errors.mock.restore(); }
}
{
  const scratch = fs.mkdtempSync(path.join(tmp, "refused-"));
  const fault = mock.method(fs, "rmSync", () => { throw new Error("refused"); });
  const errors = mock.method(console, "error", () => {});
  let status;
  try { status = takeAway([], scratch, []); } catch (e) { status = e; }
  finally { errors.mock.restore(); fault.mock.restore(); }
  ok(status === 1 && errors.mock.calls.length === 1 && fault.mock.calls.length === 1,
    "a non-retryable scratch removal failure gives a status without retrying");
}
// Simulate a transient refusal and change the filesystem while the caller is waiting. The stub models
// an internal retry too, so a native rmSync retry would delete the changed directory or its new contents.
const retrySource = repo("retry-source");
git(retrySource, "commit", "-qm", "retry fixture", "--allow-empty");
for (const change of ["new work", "replacement", "none", "held"]) {
  const scratch = fs.mkdtempSync(path.join(tmp, "retry-")), copies = [];
  const copyDir = path.join(scratch, "copy"), original = scratch + "-original", work = path.join(scratch, "work");
  const made = copyAt(retrySource, "HEAD", [], copyDir, [], copies);
  const tree = path.join(copyDir, "base");
  const between = () => {
    if (change === "replacement") {
      fs.renameSync(scratch, original);
      fs.mkdirSync(scratch);
    }
    if (change === "new work") fs.writeFileSync(work, "keep");
  };
  const fault = Object.assign(new Error("held"), { code: "EPERM" }), rm = fs.rmSync;
  let attempts = 0, status;
  const waits = mock.method(Atomics, "wait", between);
  const removal = mock.method(fs, "rmSync", (at, options) => {
    if (at !== scratch) return rm(at, options);
    attempts++;
    if (change === "held") throw fault;
    if (attempts === 1) {
      if (!options.maxRetries) throw fault;
      between();
    }
    return rm(at, options);
  });
  const errors = mock.method(console, "error", () => {});
  try { status = takeAway(copies, scratch, []); }
  finally { errors.mock.restore(); removal.mock.restore(); waits.mock.restore(); }
  const delay = waits.mock.calls.map(call => call.arguments[3]);
  const removedCopy = made?.dir === tree && copies.length === 0 && !fs.existsSync(tree) && trees(retrySource) === 1;
  const detail = JSON.stringify({ status, attempts, delay, removedCopy, scratchExists: fs.existsSync(scratch),
    messages: errors.mock.calls.map(call => call.arguments[0]) });
  if (change === "none") {
    ok(status === 0 && attempts === 2 && delay.join() === String(RETRIED.retryDelay) && removedCopy && !fs.existsSync(scratch),
      "a transient scratch refusal retries once after checkout removal, without removing the checkout again", detail);
  } else if (change === "held") {
    ok(status === 1 && attempts === RETRIED.maxRetries + 1 && delay.length === RETRIED.maxRetries &&
      delay.every((ms, i) => ms === RETRIED.retryDelay * (i + 1)) && removedCopy && fs.existsSync(scratch),
      "a persistent hold exhausts the shared retry budget and keeps the scratch directory", detail);
  } else {
    const kept = change === "new work" ? fs.existsSync(work) && fs.readFileSync(work, "utf8") === "keep" :
      fs.existsSync(original) && fs.existsSync(scratch);
    ok(status === 1 && attempts === 1 && delay.length === 1 && removedCopy && kept && errors.mock.calls.length === 1,
      `${change} during the retry wait stops cleanup and keeps the directory for recovery`, detail);
  }
}
// A refused removal must fail a completed measurement without replacing a setup exception.
{
  const source = repo("kit");
  for (const file of [...loadedBy("adoption.mjs"), "labels.json"]) write(source, `scripts/${file}`, fs.readFileSync(path.join(core, "scripts", file)));
  write(source, "scripts/init.mjs", 'console.log("attached: yes");');
  write(source, "scripts/size.mjs", "");
  git(source, "add", "scripts");
  git(source, "commit", "-qm", "fake kit");
  const { measure } = await import(pathToFileURL(path.join(source, "scripts/adoption.mjs")).href);
  const sha = git(source, "rev-parse", "HEAD").trim();
  ok(measure(sha, tmp).verdict === "attached: yes" && trees(source) === 1, "a completed measurement returns its verdict after removing its worktree");
  const cli = path.join(source, "scripts/adoption.mjs");
  for (const mode of ["clean", "held", "unread", "changed"]) {
    // Enter the CLI branch in an isolated process. Inject only faults of the final scratch removal.
    const result = inTime(`import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const mode = ${JSON.stringify(mode)}, cli = ${JSON.stringify(cli)}, rev = ${JSON.stringify(sha)};
const { mkdtempSync, readdirSync, rmSync } = fs, out = [], err = [];
let scratch, attempts = 0;
fs.mkdtempSync = (...args) => scratch = mkdtempSync(...args);
fs.readdirSync = (dir, ...args) => {
  if (dir === scratch && mode === "unread") throw new Error("unreadable fixture");
  return readdirSync(dir, ...args);
};
fs.rmSync = (dir, ...args) => {
  if (dir !== scratch) return rmSync(dir, ...args);
  attempts++;
  if (mode === "held" || mode === "changed") throw Object.assign(new Error("held by fixture"), { code: "EPERM" });
  return rmSync(dir, ...args);
};
Atomics.wait = () => {
  if (mode === "changed") fs.writeFileSync(path.join(scratch, "work"), "keep");
};
console.log = line => out.push(line);
console.error = line => err.push(line);
process.argv = [process.execPath, cli, "--at", rev, "--against", rev];
await import(pathToFileURL(cli).href);
process.stdout.write(JSON.stringify({ scratch, attempts, status: process.exitCode ?? 0, out: out.join("\\n"), err: err.join("\\n") }));
process.exitCode = 0;`, { cwd: source });
    const { scratch, attempts, status, out, err } = JSON.parse(result ?? "{}");
    const record = adoptionAnswerOf(out, sha).adoption;
    if (mode === "clean") {
      ok(status === 0 && attempts === 1 && record?.verdict === "attached: yes" && !fs.existsSync(scratch),
        "adoption prints a readable record after successful cleanup", result);
    } else if (mode === "held") {
      ok(status === 1 && attempts === RETRIED.maxRetries + 1 && record?.verdict === "attached: yes" && /held by fixture/u.test(err) && fs.existsSync(scratch),
        "adoption preserves its readable record and fails if verified scratch stays held", result);
    } else {
      const kept = scratch && fs.existsSync(scratch) && (mode !== "changed" || fs.readFileSync(path.join(scratch, "work"), "utf8") === "keep");
      ok(status === 1 && out === "" && attempts === Number(mode === "changed") && /Mend:/u.test(err) && kept,
        `adoption retains ${mode} scratch and emits no record when ownership cannot be confirmed`, result);
    }
  }
  {
    const at = fs.mkdtempSync(path.join(tmp, "registration-")), tree = path.join(at, `core-${sha.slice(0, 12)}`);
    const open = fs.openSync;
    const fault = mock.method(fs, "openSync", (file, ...args) => {
      if (path.basename(file) === "gitdir") throw new Error("unreadable");
      return open(file, ...args);
    });
    const errors = mock.method(console, "error", () => {});
    let caught;
    try { measure(sha, at); } catch (e) { caught = e; }
    finally { errors.mock.restore(); fault.mock.restore(); }
    ok(caught?.message.includes("gitdir") && errors.mock.calls[0]?.arguments[0].includes(tree) && fs.existsSync(path.join(tree, ".git")),
      "the initial registration read error survives alongside the retained path");
  }
  for (const fail of [true, false]) {
    const at = fs.mkdtempSync(path.join(tmp, "measure-")), tree = path.join(at, `core-${sha.slice(0, 12)}`);
    const failure = new Error("project setup failed"), mkdir = fs.mkdirSync;
    const setup = mock.method(fs, "mkdirSync", dir => {
      git(source, "worktree", "lock", tree);
      if (fail) throw failure;
      return mkdir(dir);
    });
    const errors = mock.method(console, "error", () => {});
    let caught;
    try { measure(sha, at); } catch (e) { caught = e; }
    finally { errors.mock.restore(); setup.mock.restore(); }
    const message = fail ? errors.mock.calls[0]?.arguments[0] : caught?.message;
    ok((!fail || caught === failure) && message?.includes(tree) && message.includes("Mend:") && fs.existsSync(path.join(tree, ".git")),
      fail ? "setup still throws its own error and reports the retained worktree" : "a refused removal fails a completed measurement");
  }
}
done("temporary worktree cleanup");
