// The one way the core's scripts start git (#1798's next step): each call takes Node's own forms, less the program's
// name, and runs git with revision.mjs's gitEnv, after a look at the repository it runs in. Where that repository's
// own settings (its .git/config, a worktree's and any file they include, and those of each filled submodule git may
// enter by itself, read by git's own parser) hold one outside
// revision.mjs's ALLOWED, git is not started and the call throws, saying the mend, its error marked `refused`, the
// mend said once on the error output too, save to a call that answers for the refusal itself (`caught: true`, its
// answer then carrying the error's text), the line then said at the first later call that does not; the look is made
// once a process for each folder, set of git's options and of git's variables, and again after a call that may fill a
// submodule (any but those that leave the index's submodules as they are). A diff, log, show or blame turns off any
// program of git's for a diff (external diff and textconv) and a
// diff inside a submodule, whatever the caller asked; a filter's program can be named nowhere git reads under the entry,
// so git's own conversions (line ends) still apply.
// tests/git-guard-test.mjs holds that every script held there starts git through here alone.
//
//   import { gitExec, gitSync, gitSpawn, gitCall } from "./git-entry.mjs";
//   gitExec(["rev-parse", "HEAD"], { cwd, encoding: "utf8" })     (as execFileSync("git", ...))
//   printedSync(...gitCall(args, { cwd }))                        (["git", args, options], for a runner of its own)
//   gitExec(args, { cwd, caught: true })                          (a refusal thrown, not printed: the caller says it)
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { elsewhere, gitEnv, guardProcess, stopped } from "./revision.mjs";
import { own } from "./own-mend.mjs";

guardProcess();

// git's options before its command that take the next argument as their value.
const VALUED = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--config-env",
  "--super-prefix",
  "--attr-source",
  "--list-cmds",
]);
// What a command is given, after its name, so it runs none of git's programs for a diff and starts no diff inside a
// submodule, and a fetch or push goes into no submodule, which may not be filled yet (a submodule's own setting stands
// over SAFE's, the command line's over both).
const DIFF = ["--no-ext-diff", "--no-textconv", "--submodule=short"];
const OFF = {
  diff: DIFF,
  log: DIFF,
  show: DIFF,
  whatchanged: DIFF,
  blame: ["--no-textconv"],
  fetch: ["--no-recurse-submodules"],
  pull: ["--no-recurse-submodules"],
  push: ["--recurse-submodules=no"],
};

// git's options and variables that change how it reads a pathspec, which the look's own listing of the index does not
// take, so its ":/" names the whole work tree whatever the call reads its own by.
const PATHSPECS = /^--(?:literal|glob|noglob|icase)-pathspecs$/u,
  PATHSPEC_VARIABLES = /^GIT_(?:LITERAL|GLOB|NOGLOB|ICASE)_PATHSPECS$/iu;
const looked = new Map();
let filling = false;
// (the repository's own settings, looked at with the same options and environment the call runs with, again where a
// variable of git's differs (the settings the caller gives, an include among them, or where git is pointed), and within the
// caller's time where it gives one: a look that runs out of it refuses, as a failed one does, and is not kept, so a
// later call looks again, as one that could not start (no such folder yet) is not; the time it took is taken from the call's. A call that may fill a submodule makes every
// folder be looked at again.)
/** @param {{ timeout?: number, killSignal?: NodeJS.Signals, caught?: boolean }} [options] */
function look(leading, cwd, env, options = {}) {
  const { timeout, killSignal, caught } = options;
  const key = JSON.stringify([
    path.resolve(cwd ?? "."),
    leading,
    Object.entries(env)
      .filter(([name]) => /^GIT_/iu.test(name))
      .sort(),
  ]);
  let seen = looked.get(key),
    unsure = false;
  if (seen === undefined) {
    const end = timeout > 0 ? Date.now() + timeout : 0;
    const run = (args, at, withEnv) => {
      const r = spawnSync("git", args, {
        cwd: at,
        env: withEnv,
        encoding: "utf8",
        maxBuffer: 1 << 26,
        stdio: ["ignore", "pipe", "pipe"],
        ...(end ? { timeout: Math.max(1, end - Date.now()), killSignal } : {}),
      });
      if (r.error?.code === "ETIMEDOUT" || r.error?.code === "ENOENT") unsure = true;
      return r;
    };
    seen = {
      said: settingsSaid(
        leading.filter((a) => !PATHSPECS.test(a)),
        path.resolve(cwd ?? "."),
        Object.fromEntries(Object.entries(env).filter(([name]) => !PATHSPEC_VARIABLES.test(name))),
        run,
        new Set(),
      ),
    };
    if (!unsure) looked.set(key, seen);
  }
  // (said once on its own line too, so a caller that takes a failed git for "none" leaves it seen: at the first call that
  // does not answer for the refusal itself (`caught`), whichever call looked first #1949)
  if (seen.said && !caught && !seen.printed) {
    console.error(`FAIL ${seen.said}`);
    seen.printed = true;
  }
  if (seen.said) throw Object.assign(new Error(seen.said), { refused: true });
}

// (what stops git in a folder: its repository's own settings, then those of each submodule there that is filled, and
// of each filled one inside those, which git enters by itself to tell whether one has changed (a status, a diff, an
// add, a stash, a checkout), whatever git's own settings say, since a submodule's .gitmodules entry stands over them,
// and where its command line cannot say otherwise (an add); each read by git's own parser, as git started there would read it,
// with only the settings the call gives on the command line and none of git's variables that point elsewhere, which
// git drops as it enters one. A folder with no work tree, or an index git cannot read, has none; a list of the index
// cut short refuses, as a failed look does.)
function settingsSaid(leading, at, env, run, seen, within) {
  const said = stopped(
    run([...leading, "config", "--list", "--null", "--show-scope", "--show-origin"], at, env),
    at,
    within,
  );
  if (said) return said;
  const { refused, dirs } = filled(leading, at, env, run, within);
  if (refused) return refused;
  const settings = leading.flatMap((a, j) =>
    a === "-c" || a === "--config-env" ? [a, leading[j + 1]] : [],
  );
  const inner = Object.fromEntries(Object.entries(env).filter(([name]) => !elsewhere.test(name)));
  for (const dir of dirs) {
    const real = fs.realpathSync(dir);
    if (seen.has(real)) continue;
    seen.add(real);
    const found = settingsSaid(settings, dir, inner, run, seen, within ?? at);
    if (found) return found;
  }
  return "";
}

// (the filled submodules of the work tree a folder is in: each the index holds whose folder holds a .git)
function filled(leading, at, env, run, within) {
  const top = run([...leading, "rev-parse", "--show-toplevel"], at, env);
  if (top.error?.code === "ENOENT" || (!top.error && top.status !== 0)) return { dirs: [] };
  const index = top.error
    ? top
    : run([...leading, "ls-files", "--stage", "-z", "--full-name", "--", ":/"], at, env);
  // (an index git cannot read names no submodule for it to enter; a listing cut short refuses)
  if (!index.error && !index.signal && index.status !== 0) return { dirs: [] };
  if (index.error || index.signal)
    return {
      refused: own`git was not started in ${within ?? at}: git could not list the submodules it may enter (${index.error ? `its listing failed: ${index.error.code ?? index.error.message}` : `it ended with ${index.signal}`}). Mend: mend what git says when run there, then run this again`,
    };
  // (only git's own line end is taken off: a folder's name may end in a space)
  const root = path.resolve(at, top.stdout.replace(/\r?\n$/u, ""));
  return {
    dirs: index.stdout
      .split("\0")
      .map((entry) => /^160000 \S+ \d\t(.+)$/su.exec(entry)?.[1])
      .filter(Boolean)
      .map((sub) => path.join(root, sub))
      .filter((dir) => fs.existsSync(path.join(dir, ".git"))),
  };
}

// The commands that leave the index's submodules as they are: any other (an add, a checkout, a reset, a stash, a merge,
// a commit, a submodule's own) may fill one, or record a nested repository as one.
const KEEPS = new Set([
  "version",
  "config",
  "rev-parse",
  "rev-list",
  "status",
  "diff",
  "diff-files",
  "diff-index",
  "diff-tree",
  "log",
  "show",
  "whatchanged",
  "blame",
  "ls-files",
  "ls-tree",
  "ls-remote",
  "cat-file",
  "hash-object",
  "for-each-ref",
  "show-ref",
  "symbolic-ref",
  "describe",
  "name-rev",
  "merge-base",
  "check-ignore",
  "check-attr",
  "var",
  "fetch",
  "push",
  "remote",
  "tag",
  "branch",
]);
// (a call that may fill a submodule makes the next call look at every folder again)
function refill(command, args) {
  if (filling) looked.clear();
  filling =
    !KEEPS.has(command) || args.some((a) => /^--recurse-submodules(?:=(?!no$).*)?$/u.test(a));
}

// ["git", args, options]: the arguments with any of OFF's added after the command's name, and the options with the
// environment gitEnv gives (of the caller's, where it gives one), once the look has passed.
export function gitCall(args = [], options = {}) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) i += VALUED.has(args[i]) ? 2 : 1;
  const leading = args.slice(0, i),
    command = args[i];
  const env = gitEnv(options.env ?? process.env);
  let cwd = options.cwd;
  for (let j = 0; j < leading.length; j++)
    if (leading[j] === "-C") cwd = path.resolve(cwd ?? ".", leading[++j]);
  // (git's version reads no repository; git's settings read following no include run no program of theirs, the editor
  // gitEnv gives running nothing, and a look, which follows each include, would open a file that reading does not)
  const at = Date.now(),
    timed = options.timeout > 0;
  refill(command, args);
  if (command !== "version" && !(command === "config" && args.includes("--no-includes")))
    look(
      leading.filter((a, j) => a !== "-C" && leading[j - 1] !== "-C"),
      cwd,
      env,
      options,
    );
  return [
    "git",
    [...leading, command, ...(OFF[command] ?? []), ...args.slice(i + 1)].filter(
      (a) => a !== undefined,
    ),
    {
      ...options,
      caught: undefined,
      env,
      ...(timed ? { timeout: Math.max(1, options.timeout - (Date.now() - at)) } : {}),
    },
  ];
}

export const gitExec = (args, options) => execFileSync(...gitCall(args, options));
export const gitSync = (args, options) => spawnSync(...gitCall(args, options));
export const gitSpawn = (args, options) => spawn(...gitCall(args, options));
