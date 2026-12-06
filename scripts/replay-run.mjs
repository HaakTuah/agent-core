// The run of a replay's checks on one commit of its rebuild (#1121; replay-read.mjs reads the work done twice from it).
// The rebuild's code is the rebuilding session's, so it runs here as no more than code: the command is never the
// replay's own (its folder is that session's to write), but the one given to the reading, else the quick check the
// AGENTS.md at the replay's base names in the core's clone; and it runs in a detached worktree with an environment of
// the names in KEPT alone and a home and temporary folder of its own, its packages installed first from that commit's
// lock files, where they pass what install.mjs holds the core's own to (installFault). Its limits: that trim keeps the
// reader's sign-ins out of the run's environment by accident alone, and is no isolation. The command runs as the
// reader's own account, so it can read what that account can (the real home's files by their path, the reading
// process's own state), reach the machine's network, and start a process that outlives the run, since its time limit
// ends the shell alone. So --read runs only where the rebuild's code may run with whatever that account holds, in a box
// set up for project code where the owner has one (floor rule 18). Git and Node's own modules.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gitExec } from "./git-entry.mjs";
import { leadsOut, parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { lockFaults, npmrcOthers } from "./packages.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

/** One run of a replay's checks, at most: a check that hangs fails. */
export const RUN_LIMIT = 30 * 60 * 1000;
/** The names of the reader's environment a run is given: where programs and the language are found, nothing else. */
export const KEPT = ["PATH", "LANG", "LC_ALL", "TZ", "SYSTEMROOT", "COMSPEC", "PATHEXT"];
/** A command given to the reading: one line, no control character, bounded. */
export const COMMAND = /^[^\p{Cc}]{1,1000}$/u;

const git = (dir, args) =>
  gitExec(args, {
    cwd: dir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 28,
  });

/** The quick check an AGENTS.md names (the text in backticks after "the *quick check*:"), or null. */
export const quickCheckOf = (text) =>
  /the \*quick check\*: `([^`]+)`/u.exec(String(text ?? ""))?.[1] ?? null;

/** The command a replay's checks run: `check`, given to the reading, else the quick check of the AGENTS.md at `base` in
 *  `source`, the core's clone; null where neither names one. */
export function commandFor(source, base, check = null) {
  if (check) return check;
  try {
    return quickCheckOf(git(source, ["show", `${base}:AGENTS.md`]));
  } catch {
    return null;
  }
}

/** A run's environment: the names KEPT of `from`, and `home` as its home and temporary folder. */
export function runEnv(home, from = process.env) {
  const env = Object.fromEntries(
    KEPT.filter((name) => from[name] !== undefined).map((name) => [name, from[name]]),
  );
  for (const name of ["HOME", "USERPROFILE", "TMPDIR", "TMP", "TEMP"]) env[name] = home;
  return { ...env, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
}

/** The folders whose lock file a commit's packages are installed from, as the suites install the core's. */
export const PACKAGES = [".packages", ".packages/parser"];
/** The names an install is given beside a run's: how the machine reaches npm's registry. npm runs no package's code
 *  (--ignore-scripts), so they reach npm alone, never the rebuild's code. */
export const REACH = [
  "HTTPS_PROXY",
  "https_proxy",
  "HTTP_PROXY",
  "http_proxy",
  "NO_PROXY",
  "no_proxy",
  "NODE_EXTRA_CA_CERTS",
];
/** A lock file read, at most, as install.mjs reads the core's. */
const LOCK_MAX = 64 * MIB;
/** One install, at most. */
export const INSTALL_LIMIT = 10 * 60 * 1000;

/** Thrown where a commit's packages cannot be installed: the replay is not read, since its checks would fail for that. */
export class Unprepared extends Error {}

/** What keeps the install of the package folder `folder` of the worktree at `at` from running, as install.mjs holds
 *  the core's own installs, or null: the folder or its lock file leading out of the worktree through a link, an install
 *  folder in the commit (a link, or files git tracks), which npm ci would empty, a shrinkwrap, which npm reads first,
 *  an .npmrc line beside the core's two settings, or an etc/ folder, where npm given --prefix looks for its global
 *  settings, either of which could send the install and the names REACH gives it elsewhere or have npm write outside
 *  the folder, and a package list or lock file naming any source but npm's registry, which some npm fetches whatever
 *  its options. */
export function installFault(at, folder) {
  const dir = path.join(at, folder),
    file = (f) => path.join(dir, f);
  if (leadsOut(at, file("package-lock.json")) || leadsOut(at, file("package.json")))
    return `${folder} or its package list or lock file leads out of the worktree, through a link`;
  if (fs.lstatSync(file("etc"), { throwIfNoEntry: false }))
    return `${folder}/etc is in the commit, where npm would read settings beside the core's`;
  if (fs.lstatSync(file("node_modules"), { throwIfNoEntry: false }))
    return `${folder}/node_modules is in the commit, which the install would empty`;
  if (fs.lstatSync(file("npm-shrinkwrap.json"), { throwIfNoEntry: false }))
    return `${folder} holds a shrinkwrap, which npm would install from`;
  try {
    if (npmrcOthers(readOwn(file(".npmrc"), { root: dir })).length)
      return `${folder}/.npmrc holds a line beside the core's own two settings`;
  } catch (e) {
    if (e.code !== "ENOENT") return `${folder}/.npmrc is no plain file of the folder's own`;
  }
  try {
    const faults = lockFaults(
      parseBounded(readOwn(file("package.json"), { root: dir })),
      parseBounded(readOwn(file("package-lock.json"), { root: dir, bound: LOCK_MAX })),
    );
    return faults.length
      ? `${folder}'s package list or lock file names more than npm's registry holds (${faults.length})`
      : null;
  } catch {
    return `${folder}'s package list or lock file does not read`;
  }
}

/** The packages of the worktree at `at`, installed from each lock file of PACKAGES it holds, with the home `home`;
 *  Unprepared, npm not started, where installFault finds one. */
export function installIn(at, home, from = process.env) {
  const env = {
    ...runEnv(home, from),
    ...Object.fromEntries(
      REACH.filter((name) => from[name] !== undefined).map((name) => [name, from[name]]),
    ),
  };
  // (a package folder the commit holds as a link stands as a plain file where git makes no links, as git for Windows by
  // default, with no lock file under it to be seen: refused as the link is, never taken for no packages to install; #2041)
  const stat = (f) => {
    try {
      return fs.lstatSync(path.join(at, f), { throwIfNoEntry: false });
    } catch {
      return undefined;
    }
  };
  const notFolder = PACKAGES.find((f) => stat(f)?.isFile());
  if (notFolder)
    throw new Unprepared(
      own`the packages of a commit of the rebuild were not installed: ${notFolder} is a file, no folder, in its worktree (a link, which git writes as a file where it makes none). Mend: leave that replay out of the trial, or read the commit by hand where its code may run; its rebuild changed what the install reads`,
    );
  for (const folder of PACKAGES.filter((f) => stat(path.join(f, "package-lock.json")))) {
    const fault = installFault(at, folder);
    if (fault)
      throw new Unprepared(
        own`the packages of a commit of the rebuild were not installed: ${fault}. Mend: leave that replay out of the trial, or read the commit by hand where its code may run; its rebuild changed what the install reads`,
      );
    // (its arguments written out, so the licence scan reads what it runs; through the shell on Windows, as npm is npm.cmd;
    // started in the run's own home, never the rebuild's worktree, so a `.` or an empty entry of PATH, or the shell's
    // look in its own folder, finds no program the rebuild holds, and given the worktree's folder by --prefix, quoted for
    // the shell on Windows, whose paths hold no quote; its global and user settings each an empty file of the run's home,
    // two since npm refuses one file loaded twice, so npm reads no settings file but the folder's .npmrc, checked above)
    const quoted = (p) => (process.platform === "win32" ? `"${p}"` : p);
    const prefix = quoted(path.join(at, folder)),
      global = path.join(home, "npmrc-global"),
      user = path.join(home, "npmrc-user");
    for (const empty of [global, user]) fs.writeFileSync(empty, "");
    const r = spawnSync(
      "npm",
      [
        "ci",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--allow-git=none",
        "--allow-remote=none",
        "--allow-file=none",
        "--allow-directory=none",
        "--workspaces=false",
        "--globalconfig",
        quoted(global),
        "--userconfig",
        quoted(user),
        "--prefix",
        prefix,
      ],
      {
        cwd: home,
        stdio: "ignore",
        timeout: INSTALL_LIMIT,
        env,
        shell: process.platform === "win32",
      },
    );
    if (r.error || r.status !== 0)
      throw new Unprepared(
        own`the packages of ${folder} could not be installed for a commit of the rebuild (npm ci failed). Mend: run --read where npm's registry can be reached, or mend the lock file the rebuild changed`,
      );
  }
}

/** One run of `command` on commit `sha` of the clone at `dir`, in a detached worktree of its own that is removed after,
 *  its packages installed first (installIn, which throws Unprepared): [{ conclusion }], "success" where it ended with
 *  0, else "failure", as checksOn reads a commit's check runs. */
export function checkRun(dir, sha, command) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "replay-run-")),
    home = fs.mkdtempSync(path.join(os.tmpdir(), "replay-home-"));
  try {
    git(dir, ["worktree", "add", "--detach", "--quiet", at, sha]);
    installIn(at, home);
    const r = spawnSync(command, {
      cwd: at,
      shell: true,
      stdio: "ignore",
      timeout: RUN_LIMIT,
      env: runEnv(home),
    });
    return [{ conclusion: !r.error && r.status === 0 ? "success" : "failure" }];
  } catch (e) {
    if (e instanceof Unprepared) throw e;
    return [{ conclusion: "failure" }];
  } finally {
    try {
      git(dir, ["worktree", "remove", "--force", at]);
    } catch {
      /* (removed below, and pruned) */
    }
    for (const made of [at, home]) fs.rmSync(made, { recursive: true, force: true });
    try {
      git(dir, ["worktree", "prune"]);
    } catch {
      /* (nothing to prune) */
    }
  }
}
