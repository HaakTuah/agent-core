// The run of a replay's checks on one commit of its rebuild (#1121; replay-read.mjs reads the work done twice from it).
// The rebuild's code is the rebuilding session's, so it runs here as no more than code: the command is never the
// replay's own (its folder is that session's to write), but the one given to the reading, else the quick check the
// AGENTS.md at the replay's base names in the core's clone; and it runs in a detached worktree with an environment of
// the names in KEPT alone and a home and temporary folder of its own, so no sign-in, token, agent's socket or setting of
// the reader's reaches it. Its limit: the network is the machine's, so the reading runs where the project's code may run
// (floor rule 18). Git and Node's own modules.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

/** One run of a replay's checks, at most: a check that hangs fails. */
export const RUN_LIMIT = 30 * 60 * 1000;
/** The names of the reader's environment a run is given: where programs and the language are found, nothing else. */
export const KEPT = ["PATH", "LANG", "LC_ALL", "TZ", "SYSTEMROOT", "COMSPEC", "PATHEXT"];
/** A command given to the reading: one line, no control character, bounded. */
export const COMMAND = /^[^\p{Cc}]{1,1000}$/u;

const git = (dir, args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });

/** The quick check an AGENTS.md names (the text in backticks after "the *quick check*:"), or null. */
export const quickCheckOf = text => /the \*quick check\*: `([^`]+)`/u.exec(String(text ?? ""))?.[1] ?? null;

/** The command a replay's checks run: `check`, given to the reading, else the quick check of the AGENTS.md at `base` in
 *  `source`, the core's clone; null where neither names one. */
export function commandFor(source, base, check = null) {
  if (check) return check;
  try { return quickCheckOf(git(source, ["show", `${base}:AGENTS.md`])); } catch { return null; }
}

/** A run's environment: the names KEPT of `from`, and `home` as its home and temporary folder. */
export function runEnv(home, from = process.env) {
  const env = Object.fromEntries(KEPT.filter(name => from[name] !== undefined).map(name => [name, from[name]]));
  for (const name of ["HOME", "USERPROFILE", "TMPDIR", "TMP", "TEMP"]) env[name] = home;
  return { ...env, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
}

/** One run of `command` on commit `sha` of the clone at `dir`, in a detached worktree of its own that is removed after:
 *  [{ conclusion }], "success" where it ended with 0, else "failure", as checksOn reads a commit's check runs. */
export function checkRun(dir, sha, command) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), "replay-run-")), home = fs.mkdtempSync(path.join(os.tmpdir(), "replay-home-"));
  try {
    git(dir, ["worktree", "add", "--detach", "--quiet", at, sha]);
    const r = spawnSync(command, { cwd: at, shell: true, stdio: "ignore", timeout: RUN_LIMIT, env: runEnv(home) });
    return [{ conclusion: !r.error && r.status === 0 ? "success" : "failure" }];
  } catch { return [{ conclusion: "failure" }]; } finally {
    try { git(dir, ["worktree", "remove", "--force", at]); } catch { /* (removed below, and pruned) */ }
    for (const made of [at, home]) fs.rmSync(made, { recursive: true, force: true });
    try { git(dir, ["worktree", "prune"]); } catch { /* (nothing to prune) */ }
  }
}
