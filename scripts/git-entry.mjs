// The one way the core's scripts start git (#1798's next step): each call takes Node's own forms, less the program's
// name, and runs git with revision.mjs's gitEnv, after a look at the repository it runs in. Where that repository's
// own settings (its .git/config, a worktree's and any file they include, read by git's own parser) hold one outside
// revision.mjs's ALLOWED, git is not started and the call throws, saying the mend, its error marked `refused`, the
// mend said on the error output too; the look is made once a process for each folder, set of git's options and of git's
// variables. A diff, log, show or blame turns off any program of git's for a diff (external diff and textconv) and a
// diff inside a submodule, whatever the caller asked; a filter's program can be named nowhere git reads under the entry,
// so git's own conversions (line ends) still apply.
// tests/git-guard-test.mjs holds that every script held there starts git through here alone.
//
//   import { gitExec, gitSync, gitSpawn, gitCall } from "./git-entry.mjs";
//   gitExec(["rev-parse", "HEAD"], { cwd, encoding: "utf8" })     (as execFileSync("git", ...))
//   printedSync(...gitCall(args, { cwd }))                        (["git", args, options], for a runner of its own)
import { execFileSync, spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { gitEnv, guardProcess, stopped } from "./revision.mjs";

guardProcess();

// git's options before its command that take the next argument as their value.
const VALUED = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix", "--attr-source", "--list-cmds"]);
// What a command is given, after its name, so it runs none of git's programs for a diff and starts no diff inside a
// submodule, and a fetch or push goes into no submodule, whose settings no look has read (a submodule's own setting stands over SAFE's, the command line's over both).
const DIFF = ["--no-ext-diff", "--no-textconv", "--submodule=short"];
const OFF = { diff: DIFF, log: DIFF, show: DIFF, whatchanged: DIFF, blame: ["--no-textconv"], fetch: ["--no-recurse-submodules"], pull: ["--no-recurse-submodules"], push: ["--recurse-submodules=no"] };

const looked = new Map();
// (the repository's own settings, looked at with the same options and environment the call runs with, again where a
// variable of git's differs (the settings the caller gives, an include among them, or where git is pointed), and within the
// caller's time where it gives one: a look that runs out of it refuses, as a failed one does, and is not kept, so a
// later call looks again; the time it took is taken from the call's)
function look(leading, cwd, env, { timeout, killSignal } = {}) {
  const key = JSON.stringify([path.resolve(cwd ?? "."), leading, Object.entries(env).filter(([name]) => /^GIT_/iu.test(name)).sort()]);
  let said = looked.get(key);
  if (said === undefined) {
    const r = spawnSync("git", [...leading, "config", "--list", "--null", "--show-scope", "--show-origin"], { cwd, env, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"], timeout, killSignal });
    said = stopped(r, path.resolve(cwd ?? "."));
    // (said once on its own line too, so a caller that takes a failed git for "none" leaves it seen)
    if (said) console.error(`FAIL ${said}`);
    if (r.error?.code !== "ETIMEDOUT") looked.set(key, said);
  }
  if (said) throw Object.assign(new Error(said), { refused: true });
}

// ["git", args, options]: the arguments with any of OFF's added after the command's name, and the options with the
// environment gitEnv gives (of the caller's, where it gives one), once the look has passed.
export function gitCall(args = [], options = {}) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) i += VALUED.has(args[i]) ? 2 : 1;
  const leading = args.slice(0, i), command = args[i];
  const env = gitEnv(options.env ?? process.env);
  let cwd = options.cwd;
  for (let j = 0; j < leading.length; j++) if (leading[j] === "-C") cwd = path.resolve(cwd ?? ".", leading[++j]);
  // (git's version reads no repository; git's settings read following no include run no program of theirs, the editor
  // gitEnv gives running nothing, and a look, which follows each include, would open a file that reading does not)
  const at = Date.now(), timed = options.timeout > 0;
  if (command !== "version" && !(command === "config" && args.includes("--no-includes"))) look(leading.filter((a, j) => a !== "-C" && leading[j - 1] !== "-C"), cwd, env, timed ? options : {});
  return ["git", [...leading, command, ...OFF[command] ?? [], ...args.slice(i + 1)].filter(a => a !== undefined), { ...options, env, ...timed ? { timeout: Math.max(1, options.timeout - (Date.now() - at)) } : {} }];
}

export const gitExec = (args, options) => execFileSync(...gitCall(args, options));
export const gitSync = (args, options) => spawnSync(...gitCall(args, options));
export const gitSpawn = (args, options) => spawn(...gitCall(args, options));
