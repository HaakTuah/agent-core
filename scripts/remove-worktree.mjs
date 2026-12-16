// A path can change hands while a check runs (#2760). Only remove a checkout whose directory and Git
// registration are still the ones we created. Never prune: other worktrees may be temporarily offline.
import fs from "node:fs";
import path from "node:path";
import { gitExec, gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// Git resolves the checkout's pointer (including relative worktree paths), and its registration must still
// point back to this file. Use the directory identities too: both names can be reused. A merge changes HEAD.
function identity({ tree, root, env }) {
  const options = { cwd: tree, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] };
  const rev = (cwd, arg) => gitExec(["rev-parse", "--path-format=absolute", arg], { ...options, cwd }).replace(/\r?\n$/u, "");
  const real = fs.realpathSync.native;
  const admin = rev(tree, "--absolute-git-dir");
  const worktrees = path.join(rev(root, "--git-common-dir"), "worktrees");
  if (path.relative(real(worktrees), real(path.dirname(admin)))) return null;
  const back = readOwn(path.join(admin, "gitdir"), { root: admin, linked: false }).replace(/\r?\n$/u, "");
  const marker = path.join(tree, ".git");
  if (path.relative(real(marker), real(path.resolve(admin, back))) ||
      gitSync(["symbolic-ref", "-q", "HEAD"], options).status !== 1) return null;
  const keys = [tree, marker, admin].map(file => {
    const stat = fs.lstatSync(file, { bigint: true });
    if (stat.isSymbolicLink() || !stat.ino) return null;
    return `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`;
  });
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

/** The cleanup problem, or null. Only unlink dependencies after verifying the checkout they belong to. */
export function removeWorktree(copy, unlink = () => {}) {
  const { root, tree, env, original } = copy;
  try {
    if (!original || identity(copy) !== original) return uncertain(tree);
  } catch { return uncertain(tree); }
  try {
    unlink();
    gitExec(["worktree", "remove", "--force", tree], { cwd: root, env, stdio: "ignore" });
    return null;
  } catch {
    return own`could not remove the temporary worktree ${tree}. Mend: inspect it with git worktree list --verbose, preserve any unfinished work and resolve any lock before removing only that worktree and its temporary files`;
  }
}
