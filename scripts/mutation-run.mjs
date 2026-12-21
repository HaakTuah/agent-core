// Run the project's tests in a temporary checkout. Stryker selects tests for each file here.
// The checks that try a test on the base share the runner and cleanup. Installed packages
// are linked, so a test that writes there changes the project's own install.
// Last line: yes
// Done: Never count a failed launch or an unconfirmed adapter result as a test outcome.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { leadsOut } from "./guards.mjs";
import { andHidden } from "./hidden.mjs";
import { links, reached } from "./select-reach.mjs";
import { notLinked, parseConfig, standing, survey, where } from "./shape.mjs";
import { refuse } from "./strength-report.mjs";
import { addWorktree, removeOwnedScratch, removeWorktree } from "./remove-worktree.mjs";
import { SAFE, guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const LONGEST = 60; // seconds: a test slower as it stands (a whole upgrade) is no test a fault is run against
// The time a test may take with a fault in, in seconds, from the time it took as it stands: past it, the fault is caught.
export const limitOf = took => Math.max(10, Math.ceil(3 * took + 5));
// (git's settings that run a command by themselves, off: no hook runs as a working copy is checked out)
const git = (args, cwd = ".") => gitExec([...SAFE, ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });

// The tests that name a file: the test files whose text holds its name, not as the end of a longer one, or that import
// it by a path ending in its name without its ending, or with a JavaScript one, as TypeScript's imports are written
// (#1274); its own (<name>-test or <name>.test) first, so that a fault is mostly caught by the first test it runs.
export function testsOf(file, tests) {
  const stem = path.posix.basename(file).replace(/\.[^.]+$/u, ""), name = path.posix.basename(file).replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const bare = stem.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), named = new RegExp(`(^|[^\\w-])${name}|/${bare}(\\.[cm]?jsx?)?["'\`]`, "u"), own = t => new RegExp(`(^|/)${stem.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}[-.]test\\.`, "u").test(t);
  return Object.keys(tests).filter(t => named.test(tests[t])).sort((x, y) => Number(own(y)) - Number(own(x)) || x.localeCompare(y));
}

// For --every: each file's tests that reach it, through a barrel or a wrapper too, as the selection maps them
// (select-reach.mjs), so that every test that would catch a fault runs against it.
function reachersOf(texts, tests, config) {
  const out = new Map();
  for (const [t, files] of reached(tests, links(texts, tests, survey(texts, config, tests).reach))) for (const f of files) if (f !== t) out.set(f, [...(out.get(f) ?? []), t]);
  return out;
}

// The tests of a file: those that name it, and with --every those that reach it too.
// Build the reach map only once for the run.
export function testsAgainst({ texts, tests, testTexts, config }, every) {
  const reaching = every ? reachersOf(texts, tests, config) : null;
  return file => (reaching ? [...new Set([...testsOf(file, testTexts), ...(reaching.get(file) ?? [])])] : testsOf(file, testTexts));
}

// The tests running now, each stopped with what it started where the run is stopped (`stopAll`).
const live = new Set();
export const stopAll = () => { for (const stop of live) stop(); };

// A test file as a word that is never an option to node (#2440). An absolute path stands as it is.
// The Vitest adapter also takes this word as a literal path, never as a CLI filter (#2480).
export const fileWord = file => (path.isAbsolute(file) ? file : `./${file}`);

// One run of a test file in a working copy: "passed", "failed" or "timeout", and how long it took, in seconds. `test`
// is the file node runs, told as `fileWord` tells it, or the words node is given (a runner's program, its words and the
// file: stryker.mjs, argsOf, which tells the file the same way). A failure to start also carries `launchError`.
// `started` is told the test's process id as it starts (off Windows, its group's too). Given `tail`, a count of
// bytes, it keeps that much of the end of the run's errors, as `err` (test-first.mjs reads what node could not import),
// and once the run ends stops what it left running and lets its errors go, so that nothing it started holds the caller.
// Without a tail, an adapter may require a one-byte receipt on its own pipe as well as its exit code.
/** @param {(pid: number) => void} [started] */
export function run(test, cwd, limit, env = process.env, started = () => {}, tail = 0, receipt = undefined) {
  return new Promise(done => {
    // (in a group of its own off Windows, so that a test past its time is stopped with what it started)
    const start = Date.now(), group = process.platform !== "win32", args = typeof test === "string" ? [fileWord(test)] : test;
    let child, err = "", over = false;
    const finish = (result, launchError = "") => done({ result, took: result === "timeout" ? limit : (Date.now() - start) / 1000, ...(tail ? { err } : {}), ...(launchError ? { launchError } : {}) });
    // Some OS failures throw before spawn returns a child. Leave argument and other errors to the caller.
    try { child = spawn(process.execPath, args, { cwd, env, stdio: receipt ? ["ignore", "ignore", "ignore", "pipe"] : tail ? ["ignore", "ignore", "pipe"] : "ignore", detached: group }); }
    catch (e) {
      if (e?.syscall !== "spawn") throw e;
      return finish("failed", e.code);
    }
    const stop = () => { try { if (group) process.kill(-child.pid, "SIGKILL"); else child.kill("SIGKILL"); } catch { /* (it ended) */ } };
    const end = (result, launchError = "") => {
      if (over) return;
      over = true; clearTimeout(timer); live.delete(stop);
      if (tail) { stop(); child.stderr?.destroy(); }
      finish(result, launchError);
    };
    if (child.pid) started(child.pid);
    live.add(stop);
    const timer = setTimeout(() => { stop(); child.stdio?.[3]?.destroy(); end("timeout", receipt?.(null)); }, limit * 1000);
    child.on("error", e => end("failed", "code" in e ? String(e.code) : "unknown error"));
    if (receipt) {
      let byte;
      // Wait for the whole pipe. A second byte, even in another chunk, invalidates the result.
      const pipe = child.stdio?.[3];
      pipe?.on("data", data => { byte = byte === undefined && data.length === 1 ? data[0] : -1; });
      pipe?.on("error", () => { byte = -1; });
      child.on("close", code => {
        const problem = receipt(code, byte);
        end(!problem && code === 0 ? "passed" : "failed", problem);
      });
      return;
    }
    if (!tail) { child.on("exit", code => end(code === 0 ? "passed" : "failed")); return; }
    child.stderr?.on("data", d => { err = (err + d).slice(-tail); });
    // (its errors read to their end, or, where something it started holds them open, a second after it exits)
    child.on("close", code => end(code === 0 ? "passed" : "failed"));
    child.on("exit", code => setTimeout(() => end(code === 0 ? "passed" : "failed"), 1000));
  });
}

// The links to installed dependencies the working copies hold: each taken away, the link alone, before its copy, so
// that removing the copy never goes into what the project installed (git on Windows reads a junction as a folder).
const linked = [];
const unlink = to => { try { fs.unlinkSync(to); } catch { try { fs.rmdirSync(to); } catch { /* (gone) */ } } };

// A file's path in a copy made free of links: where HEAD holds a link the working folder has since replaced (at the
// file or at a folder on its way), the link itself is taken away, so that nothing is written through it outside the copy.
function noLinkOnTheWay(dir, f) {
  let at = dir;
  for (const part of f.split("/")) {
    at = path.join(at, part);
    let stat = null;
    try { stat = fs.lstatSync(at); } catch { return; }
    if (!stat.isSymbolicLink()) continue;
    unlink(at);
    let still = false;
    try { still = fs.lstatSync(at).isSymbolicLink(); } catch { /* (taken away) */ }
    if (still) refuse(`a link at ${f} in a working copy could not be taken away`, "take the link out of the project's HEAD, or commit the file that replaced it, and run again");
    return;
  }
}

// A working copy of the project: a git worktree of HEAD, with the files that differ from it, staged or not, and the new
// ones copied in, those deleted taken out, and its installed dependencies linked. The path is returned for the
// worker. The registration goes into copies for takeAway before any copying or linking can throw.
export function copyOf(dir, copies) {
  addWorktree(copies, ".", dir, "HEAD");
  const differ = [...git(["diff", "-z", "--name-only", "--no-renames", "HEAD"]).split("\0"), ...git(["ls-files", "-z", "--others", "--exclude-standard"]).split("\0")].filter(Boolean);
  for (const f of differ) {
    const from = path.join(".", f), to = path.join(dir, f);
    let here = null;
    try { here = fs.lstatSync(from); } catch { /* (deleted in the working folder) */ }
    if (!here) { noLinkOnTheWay(dir, f); fs.rmSync(to, { force: true }); continue; } // (gone here, so gone in the copy too)
    if (here.isSymbolicLink() || here.isDirectory()) continue; // (a folder's files come one by one)
    noLinkOnTheWay(dir, f);
    // (a file that replaced a folder of HEAD's: the copy's folder goes first; no link stands on its way, and taking a
    // folder away removes the links in it, never what they lead to)
    try { if (fs.lstatSync(to).isDirectory()) fs.rmSync(to, { recursive: true, force: true, ...RETRIED }); } catch { /* (nothing there) */ }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
  // (the dependencies a Node project installed, beside each package.json and ignored by git, reached from the copy so
  // that a test that imports one runs there as it does in the project)
  for (const manifest of git(["ls-files", "-z", "--", ":(glob)**/package.json"]).split("\0").filter(Boolean)) {
    const installed = path.join(path.dirname(manifest), "node_modules"), to = path.join(dir, installed);
    if (fs.existsSync(installed) && !fs.existsSync(to)) linkInstalled(installed, to, dir);
  }
  return dir;
}

// A copy's node_modules: where no link in it leads into the project's own files, one link to the project's whole folder,
// a junction on Windows, so that a package's real path lies in the node_modules a script reads it from, as packages.mjs
// asks of the core's own install (#984); a test that writes or removes there does so in the project's (as the header says).
// Otherwise a folder of its own whose every entry (and every entry of a @scope folder) reaches the project's: a folder by
// a link and a file by a copy, which needs no right to make. A link that leads into the project's own files, a workspace's
// package, leads to the same place in the copy, so that its faults are the copy's; one that leads into a node_modules
// (pnpm's store) or outside, to where it led; a dangling one is left out. `links` gathers each link it makes, to be
// taken away before the copy; `project`, the project's folder the copy is of (bug-fails-first.mjs's copy of a base too).
export function linkInstalled(installed, to, dir, links = linked, project = ".") {
  const root = fs.realpathSync.native(project), inCopy = from => {
    try {
      const inside = path.relative(root, fs.realpathSync.native(from));
      return inside && inside !== ".." && !inside.startsWith(".." + path.sep) && !path.isAbsolute(inside) && !inside.split(path.sep).includes("node_modules") ? path.join(path.resolve(dir), inside) : null;
    } catch { return null; }
  }, entries = []; // each entry of the folder, and of a @scope folder in it, with its place in the copy
  for (const entry of fs.readdirSync(installed, { withFileTypes: true })) {
    const from = path.join(installed, entry.name);
    if (!entry.name.startsWith("@") || !entry.isDirectory()) entries.push([from, path.join(to, entry.name)]);
    else for (const inner of fs.readdirSync(from)) entries.push([path.join(from, inner), path.join(to, entry.name, inner)]);
  }
  if (!entries.some(([from]) => fs.lstatSync(from).isSymbolicLink() && inCopy(from))) {
    fs.symlinkSync(path.resolve(installed), to, "junction");
    links.push(to);
    return;
  }
  for (const [from, at] of entries) {
    let target = path.resolve(from);
    if (fs.lstatSync(from).isSymbolicLink()) {
      try { target = fs.realpathSync.native(from); } catch { continue; }
      target = inCopy(from) ?? target;
    }
    fs.mkdirSync(path.dirname(at), { recursive: true });
    if (!fs.statSync(path.resolve(from)).isDirectory()) { fs.copyFileSync(from, at); continue; }
    fs.symlinkSync(target, at, "junction");
    links.push(at);
  }
}

// Remove only links still inside this checkout. A junction on Windows must be gone before Git removes the tree.
function releaseLinks(tree, links) {
  for (const to of links) {
    if (!to.startsWith(tree + path.sep)) continue;
    if (leadsOut(tree, path.dirname(to))) throw new Error("link outside checkout");
    const stat = fs.lstatSync(to, { throwIfNoEntry: false });
    if (!stat) continue;
    if (stat.isSymbolicLink()) unlink(to);
    if (fs.lstatSync(to, { throwIfNoEntry: false })) throw new Error("dependency link changed or still present");
  }
}

// The working copies taken away as the run ends or is stopped, even when a copy was never finished.
// Keep refused copies for recovery and give the command a failing exit status.
export function takeAway(copies, scratch, links = linked, contents = undefined) {
  const source = copies[0];
  for (const copy of copies.splice(0)) {
    const problem = removeWorktree(copy, () => releaseLinks(copy.tree, links));
    if (problem) { console.error(`FAIL ${problem}`); copies.push(copy); }
  }
  if (copies.length) return 1;
  links.length = 0;
  try {
    const problem = removeOwnedScratch(scratch, source, contents);
    if (problem) { console.error(`FAIL ${problem}`); return 1; }
  } catch {
    console.error(ownMend`FAIL could not remove the temporary folder ${scratch}. Mend: check which files are still open and remove only this run's temporary files`);
    return 1;
  }
  return 0;
}

// The project's code and tests, as the shape check's config (where shape.mjs finds it) reads them: the config, each
// file's text, the tests, the files of code that are no test, and each test's text.
export function projectOf() {
  const rules = ownText(path.join(".", "core-manifest.md")) ?? andHidden(".", "AGENTS.md", ownText(path.join(".", "AGENTS.md")), ownText);
  const configAt = where(rules);
  try { notLinked(configAt); } catch (e) { refuse(String(e.message).split(". Mend: ")[0], "make the shape check's config a plain file of the project's own"); }
  const config = parseConfig(readOwn(configAt), configAt);
  const { texts, tests } = standing(config);
  const code = Object.keys(texts).filter(f => !tests.has(f) && !f.endsWith("package.json"));
  return { config, texts, tests, code, testTexts: Object.fromEntries([...tests].filter(t => t in texts).map(t => [t, texts[t]])) };
}
