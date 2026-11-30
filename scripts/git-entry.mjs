// The one way the core's scripts start git (#1798's next step): each call takes Node's own forms, less the program's
// name, and runs git with revision.mjs's gitEnv, after a look at the repository it runs in. Where that repository's
// own settings (its .git/config, a worktree's and any file they include, read by git's own parser) hold one outside
// revision.mjs's ALLOWED, git is not started and the call throws, saying the mend, its error marked `refused`, the
// mend said on the error output too; the look is made once a process for each folder and set of git's options. A diff,
// log, show or blame turns off any program of git's for a diff (external diff and textconv), whatever the caller asked;
// a filter's program can be named nowhere git reads under the entry, so git's own conversions (line ends) still apply.
// tests/git-guard-test.mjs holds that every script held there starts git through here alone.
//
//   import { gitExec, gitSync, gitSpawn, gitFile, gitCall } from "./git-entry.mjs";
//   gitExec(["rev-parse", "HEAD"], { cwd, encoding: "utf8" })     (as execFileSync("git", ...))
//   printedSync(...gitCall(args, { cwd }))                        (["git", args, options], for a runner of its own)
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { gitEnv, guardProcess, refusedSettings } from "./revision.mjs";

guardProcess();

// git's options before its command that take the next argument as their value.
const VALUED = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix", "--attr-source", "--list-cmds"]);
// What a command is given, after its name, so it runs none of git's programs for a diff.
const OFF = { diff: ["--no-ext-diff", "--no-textconv"], log: ["--no-ext-diff", "--no-textconv"], show: ["--no-ext-diff", "--no-textconv"], whatchanged: ["--no-ext-diff", "--no-textconv"], blame: ["--no-textconv"] };

const looked = new Map();
// What stops git in a folder, from the listing of its repository's own settings: each outside the list; a listing that
// failed or could not be read whole (git's failure, a signal, its output past the buffer), since then none is known;
// and nothing where git could not be started there at all (no such folder, no git), the call left to fail as it would.
export function stopped(r, where) {
  if (r.error?.code === "ENOENT") return "";
  if (r.error || r.status !== 0) return `git was not started in ${where}: git could not read its repository's own settings (${r.error ? `its listing failed: ${r.error.code ?? r.error.message}` : `it ended with ${r.status ?? r.signal}`}). Mend: mend what git says when run there, then run this again`;
  const refused = refusedSettings(r.stdout);
  return refused.length ? `git was not started in ${where}: its repository's own settings hold ${refused.map(s => `${s.key} (in ${s.origin})`).join(", ")}, which may name a program for git to run. Mend: remove each there (\`git config --local --unset-all <key>\`, or the line in the file named) and run this again; where the core should allow one, report it to the core` : "";
}

// (the repository's own settings, looked at with the same options and environment the call runs with)
function look(leading, cwd, env) {
  const key = JSON.stringify([path.resolve(cwd ?? "."), leading, env.GIT_DIR ?? "", env.GIT_WORK_TREE ?? ""]);
  if (!looked.has(key)) {
    const r = spawnSync("git", [...leading, "config", "--list", "--null", "--show-scope", "--show-origin"], { cwd, env, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });
    const said = stopped(r, path.resolve(cwd ?? "."));
    // (said once on its own line too, so a caller that takes a failed git for "none" leaves it seen)
    if (said) console.error(`FAIL ${said}`);
    looked.set(key, said);
  }
  if (looked.get(key)) throw Object.assign(new Error(looked.get(key)), { refused: true });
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
  // (git's version alone reads no repository)
  if (command !== "version") look(leading.filter((a, j) => a !== "-C" && leading[j - 1] !== "-C"), cwd, env);
  return ["git", [...leading, command, ...OFF[command] ?? [], ...args.slice(i + 1)].filter(a => a !== undefined), { ...options, env }];
}

export const gitExec = (args, options) => execFileSync(...gitCall(args, options));
export const gitSync = (args, options) => spawnSync(...gitCall(args, options));
export const gitSpawn = (args, options) => spawn(...gitCall(args, options));
export const gitFile = (args, options, callback) => typeof options === "function" ? execFile(...gitCall(args), options) : execFile(...gitCall(args, options), callback);
