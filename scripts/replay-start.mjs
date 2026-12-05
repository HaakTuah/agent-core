// A copy's start in #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, steps 2 and 3): a setup's
// list of operations (replay-ops.mjs) applied to a copy's base and committed there, so the same list on the same base
// gives the same commit; and that start made again outside every copy, from the base in the core's clone and the
// setup's list kept outside every copy, so the reader of the results holds a record's start to its setup whatever the
// copy's own refs say (#2091, "A record's start is held to its setup and its copy"). Node's own modules, git, and
// replay-ops.mjs beside it.
//
//   import { MAIN_REF, applySetup, remadeStart } from "./replay-start.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { leadsOut } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { gitExec } from "./git-entry.mjs";
import { applyOps, parseOps } from "./replay-ops.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const git = (dir, args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();

/** The ref the agent tools' hooks take their scripts from (.claude/settings.json, .codex/hooks.json), and the start
 *  hook what to read: kept in the copy at its start, so its hooks run there as in the core's clone, with no remote
 *  behind it, and print the setup's own reading. */
export const MAIN_REF = "refs/remotes/origin/main";

// (a file of the copy as an operation reads it, through the one reader: its text, or null where nothing stands there;
// a link out of the copy, a folder or a file past the bound is refused)
const readIn = dest => f => {
  const at = path.join(dest, f), text = ownText(at, { root: dest, bound: 16 * MIB });
  if (text !== null) return text;
  if (fs.existsSync(at) || leadsOut(dest, at)) throw new Error(own`${f} is no file of the copy's own (a folder, a link out of it, or past 16 MiB). Mend: leave that base out`);
  return null;
};

/** The setup's list `text` (replay-ops.mjs) applied to the copy at `dest`, made by cloneReplay: the files it changes
 *  written and committed on its branch, by a fixed name at the base's own time, so the same list on the same base
 *  gives the same commit, and MAIN_REF moved there. The copy's start, or its base where the list changes nothing. It
 *  throws, naming each operation that does not apply and why, where any does not, having written nothing. */
export function applySetup(dest, text) {
  const { ops, bad } = parseOps(text), read = readIn(dest);
  const { files, notApplied } = applyOps(read, ops);
  const faults = [...bad.map(b => `${b.line} (${b.why})`), ...notApplied.map(n => `${n.op.line} (${n.why})`)];
  if (faults.length) throw new Error(own`the setup's list does not apply to this base: ${faults.join("; ")}. Mend: leave this base out, named with that reason, and take the next of its kind`);
  if (!files.size) return git(dest, ["rev-parse", "HEAD"]);
  const out = [...files.keys()].find(f => leadsOut(dest, path.join(dest, f)));
  if (out) throw new Error(own`${out} leads out of the copy through a link. Mend: leave that base out`);
  for (const [f, body] of files) { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.writeFileSync(path.join(dest, f), body); }
  git(dest, ["add", "--", ...files.keys()]);
  const when = git(dest, ["log", "-1", "--format=%cI", "HEAD"]), who = { NAME: "replay", EMAIL: "replay@example.invalid" };
  const env = { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when, ...Object.fromEntries(["AUTHOR", "COMMITTER"].flatMap(r => Object.entries(who).map(([k, v]) => [`GIT_${r}_${k}`, v]))) };
  gitExec(["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${os.devNull}`, "commit", "--quiet", "--no-verify", "-m", "The copy's start"], { cwd: dest, env, stdio: ["ignore", "pipe", "pipe"] });
  const start = git(dest, ["rev-parse", "HEAD"]);
  git(dest, ["update-ref", MAIN_REF, start]);
  return start;
}

/** The start a copy of the setup's list `text` holds on `base`, made again in a folder of its own under `tmp`, outside
 *  every copy, from the objects of the core's clone `source` (borrowed through git's alternates, never written) and
 *  removed after: applySetup's commit, the same for the same list on the same base. It throws where the list does not
 *  apply, or `base` is no commit of `source`. */
export function remadeStart(source, base, text, tmp = os.tmpdir()) {
  const dir = fs.mkdtempSync(path.join(tmp, "replay-start-"));
  try {
    git(dir, ["init", "--quiet"]);
    const objects = path.resolve(source, git(source, ["rev-parse", "--git-path", "objects"]));
    fs.writeFileSync(path.resolve(dir, git(dir, ["rev-parse", "--git-path", "objects/info/alternates"])), `${objects}\n`);
    git(dir, ["checkout", "--quiet", "-b", "start", base]);
    return applySetup(dir, text);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
