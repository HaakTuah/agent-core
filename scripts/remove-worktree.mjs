// A path can change hands while a check runs (#2760). Only remove a checkout whose directory and Git
// registration are still the ones we created. Never prune: other worktrees may be temporarily offline.
// Last line: yes.
// Done: stop temporary checkout or scratch removal when its ownership cannot be confirmed before the attempt.
import fs from "node:fs";
import path from "node:path";
import { gitExec, gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { readOwn } from "./own-read.mjs";
import { RETRIED } from "./removal-retries.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

function keyOf(stat) {
  if (stat.isSymbolicLink() || !stat.ino) return null;
  return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
}
const key = file => keyOf(fs.lstatSync(file, { bigint: true }));

const worktreesAt = options => path.join(gitExec(["rev-parse", "--path-format=absolute", "--git-common-dir"], options).replace(/\r?\n$/u, ""), "worktrees");
const pointsTo = admin => path.resolve(admin, readOwn(path.join(admin, "gitdir"), { root: admin, linked: false }).replace(/\r?\n$/u, ""));

// Git resolves the checkout's pointer (including relative worktree paths), and its registration must still
// point back to this file. Use the directory identities too: both names can be reused. A merge changes HEAD.
function identity({ tree, root, env }) {
  const options = { cwd: tree, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const real = fs.realpathSync.native;
  const admin = gitExec(["rev-parse", "--absolute-git-dir"], options).replace(/\r?\n$/u, "");
  const worktrees = worktreesAt({ ...options, cwd: root });
  if (path.relative(real(worktrees), real(path.dirname(admin)))) return null;
  const marker = path.join(tree, ".git");
  if (path.relative(real(marker), real(pointsTo(admin))) ||
      gitSync(["symbolic-ref", "-q", "HEAD"], options).status !== 1) return null;
  const keys = [tree, marker, admin].map(key);
  return keys.includes(null) ? null : keys.join("/");
}

const uncertain = tree => own`cannot confirm ownership of the temporary worktree at ${tree}. Mend: inspect the registrations with git worktree list --verbose and preserve both checkouts before recovering the temporary files`;

/** Register the checkout before the caller can copy or run anything. A failed add with no checkout needs
 *  no cleanup. A partial or unverifiable checkout must keep its parent, too. */
export function addWorktree(copies, root, tree, revision, env = undefined) {
  const copy = { tree, root: path.resolve(root), env, original: null };
  copies.push(copy);
  try {
    gitExec(["worktree", "add", "-q", "--detach", tree, revision], { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    if (!fs.lstatSync(tree, { throwIfNoEntry: false })) copies.pop();
    throw e;
  }
  copy.original = identity(copy);
  if (!copy.original) throw new Error(uncertain(tree));
  return tree;
}

const retained = at => own`cannot safely remove temporary files around ${at}. Mend: inspect this path and git worktree list --verbose, preserve any other work and remove only this run's temporary files`;

// A path may contain a literal newline. On older Git that rejects -z, read each registration's
// return path whole, even for a temporarily missing checkout. Any other listing failure stops removal.
function registrations({ root, env }) {
  const options = { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const list = gitSync(["worktree", "list", "--porcelain", "-z"], options);
  if (list.status === 129) {
    const dir = worktreesAt(options);
    const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (!stat) return [];
    if (!stat.isDirectory()) return null;
    return fs.readdirSync(dir, { withFileTypes: true }).map(entry => {
      const marker = entry.isDirectory() && pointsTo(path.join(dir, entry.name));
      return marker && path.basename(marker) === ".git" ? path.dirname(marker) : "";
    });
  }
  if (list.status !== 0 || !list.stdout.endsWith("\0\0")) return null;
  return list.stdout.split("\0\0").slice(0, -1).map(record => {
    const first = record.split("\0", 1)[0];
    return first.startsWith("worktree ") ? first.slice("worktree ".length) : "";
  });
}

function registeredBelow(dir, source) {
  const top = fs.realpathSync.native(dir), paths = registrations(source);
  if (!paths) return retained(dir);
  for (const at of paths) {
    if (!path.isAbsolute(at)) return retained(dir);
    const rel = path.relative(top, at);
    if (rel && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel)) return retained(path.join(dir, rel));
  }
  return null;
}

// Git's forced removal also takes nested checkouts. Look for their markers without following links,
// including those of other repositories. Only the verified checkout or a project we initialized has its own.
function nested(dir, marker = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.toLowerCase() === ".git") {
      if (marker === "checkout" && entry.isFile() || marker === "project" && entry.isDirectory()) continue;
      return retained(dir);
    }
    if (!entry.isDirectory()) continue;
    const problem = nested(path.join(dir, entry.name));
    if (problem) return problem;
  }
  return null;
}

/** Record the other entries a caller creates beside the checkout before any work runs inside them. */
export function recordScratch(made, at, marker = "") {
  const original = key(at);
  if (!original) throw new Error(retained(at));
  made.set(at, { original, marker });
}

/** After checkout removal only the caller's own files, output folders and newly initialized projects
 *  may remain. Empty parent folders left by Git are harmless. Leave anything unexpected for recovery. */
function scratchProblem(dir, source, made) {
  const other = source && registeredBelow(dir, source);
  if (other) return other;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const at = path.join(dir, entry.name);
    const expected = made.get(at);
    if (!expected && entry.isDirectory() && !fs.readdirSync(at).length) continue;
    if (!expected || key(at) !== expected.original) return retained(at);
    const problem = entry.isDirectory() && nested(at, expected.marker);
    if (problem) return problem;
  }
  return null;
}

// Match Node's retryable filesystem errors and linear delay, but check ownership again before each removal.
const RETRYABLE = new Set(["EBUSY", "EMFILE", "ENFILE", "ENOTEMPTY", "EPERM"]);
export function removeOwnedScratch(dir, source, { made = new Map() } = {}) {
  let original;
  for (let attempt = 0; ; attempt++) {
    try {
      const stat = fs.lstatSync(dir, { bigint: true, throwIfNoEntry: false });
      if (!stat) return original ? retained(dir) : null;
      const current = stat.isDirectory() && keyOf(stat);
      if (!current || (original && current !== original)) return retained(dir);
      original = current;
      const problem = scratchProblem(dir, source, made);
      if (problem) return problem;
      if (key(dir) !== original) return retained(dir);
    } catch { return retained(dir); }
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 0 });
      return null;
    } catch (e) {
      if (attempt >= RETRIED.maxRetries || !RETRYABLE.has(e?.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRIED.retryDelay * (attempt + 1));
    }
  }
}

/** The cleanup problem, or null. Only unlink dependencies after verifying the checkout they belong to. */
export function removeWorktree(copy, unlink = () => {}) {
  const { root, tree, env, original } = copy;
  try {
    if (!original || identity(copy) !== original) return uncertain(tree);
    const problem = registeredBelow(tree, copy) ?? nested(tree, "checkout");
    if (problem) return problem;
  } catch { return uncertain(tree); }
  try {
    unlink();
    gitExec(["worktree", "remove", "--force", tree], { cwd: root, env, stdio: "ignore" });
    return null;
  } catch {
    return own`could not remove the temporary worktree ${tree}. Mend: inspect it with git worktree list --verbose, preserve any unfinished work and resolve any lock before removing only that worktree and its temporary files`;
  }
}
