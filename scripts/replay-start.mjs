// A copy's start in #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, steps 2, 3 and 9): a setup's
// list of changes as setups.json on main records it (the readers' patch every setup takes, then the setup's list of
// operations, replay-ops.mjs, then its own patch) applied to a copy's base and committed there, so the same list on the
// same base gives the same commit; and that start made again outside every copy, from the base in the core's clone and
// the same record, so the reader of the results holds a record's start to its setup whatever the copy's own refs say
// (#2091, "A record's start is held to its setup and its copy"). Node's own modules, git, and replay-ops.mjs and
// replay-record.mjs beside it.
// Last line: yes
// Done: refuse a setup list unless the record and every patch and operations file it names are blobs at one commit of main.
//
//   import { MAIN_REF, SETUPS_FILE, applySetup, listsOnMain, remadeStart, setupsOnMain } from "./replay-start.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { leadsOut } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { gitExec } from "./git-entry.mjs";
import { applyOps, parseOps } from "./replay-ops.mjs";
import { NOISE } from "./replay-record.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const run = (dir, args, more = {}) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28, ...more });
const git = (dir, args) => run(dir, args).trim();

/** The ref the agent tools' hooks take their scripts from (.claude/settings.json, .codex/hooks.json), and the start
 *  hook what to read: kept in the copy at its start, so its hooks run there as in the core's clone, with no remote
 *  behind it, and print the setup's own reading. */
export const MAIN_REF = "refs/remotes/origin/main";

/** The trial's record of its setups (step 9): its start, the readers' patch every setup takes, and each setup's list,
 *  patch, commit and tree, each file named beside it in its folder. */
export const SETUPS_FILE = "reports/2026-12-05-the-reading-trial-setups/setups.json";
const FOLDER = path.posix.dirname(SETUPS_FILE), FILE = /^[\w-]+(?:\.[\w-]+)+$/u, SHA = /^[0-9a-f]{40}$/u;

// A fetch can move MAIN_REF between the record and the files it names. Read blobs only, since git show would
// also give the listing of a folder whose name fits FILE.
const fileAt = (root, main, f) => { try { return run(root, ["--no-replace-objects", "cat-file", "blob", `${main}:${f}`]); } catch { return null; } };

function trialOnMain(root) {
  try {
    const main = git(root, ["--no-replace-objects", "rev-parse", "--verify", `${MAIN_REF}^{commit}`]);
    const text = fileAt(root, main, SETUPS_FILE);
    const record = text === null ? null : JSON.parse(text);
    return record?.setups && typeof record.setups === "object" ? { main, record } : null;
  } catch { return null; }
}

/** SETUPS_FILE as MAIN_REF of the clone at `root` holds it, read: an object with its `setups`, or null where none
 *  stands there or it does not read. Main, which only a reviewed pull request moves, is the one place it is read from:
 *  a setup's branch (`trial/692-A` to `-D`) has no ruleset, and a checkout's own file is any session's to write. */
export function setupsOnMain(root) {
  return trialOnMain(root)?.record ?? null;
}

/** Each setup's list of changes as SETUPS_FILE on MAIN_REF of the clone at `root` records it, each file it names read
 *  at the same commit: `{ main, start, lists }`, `main` that commit, `lists` holding `{ readers, ops, patch, tree }`
 *  for A to D (each file's text, or null where the record names none) and for A2, the noise's build, A's. It throws,
 *  saying why, where the record, a file it names or a setup's tree does not read. */
export function listsOnMain(root) {
  const trial = trialOnMain(root);
  if (!trial || !SHA.test(trial.record.start ?? "")) throw new Error(`main as this clone knows it holds no ${SETUPS_FILE} that reads`);
  const { main, record } = trial;
  const file = name => {
    const text = typeof name === "string" && FILE.test(name) ? fileAt(root, main, `${FOLDER}/${name}`) : null;
    if (text === null) throw new Error(`${SETUPS_FILE} on main names ${JSON.stringify(name)}, which is no file of its folder there`);
    return text;
  };
  const readers = record.patch === undefined ? null : file(record.patch), lists = {};
  for (const setup of ["A", "B", "C", "D"]) {
    const s = record.setups[setup];
    if (!SHA.test(s?.tree ?? "")) throw new Error(`${SETUPS_FILE} on main names no setup ${setup} with its tree`);
    lists[setup] = { readers, ops: s.ops === undefined ? null : file(s.ops), patch: s.patch === undefined ? null : file(s.patch), tree: s.tree };
  }
  return { main, start: record.start, lists: { ...lists, [NOISE]: lists.A } };
}

// (a file of the copy as an operation reads it, through the one reader: its text, or null where nothing stands there;
// a link out of the copy, a folder or a file past the bound is refused)
const readIn = dest => f => {
  const at = path.join(dest, f), text = ownText(at, { root: dest, bound: 16 * MIB });
  if (text !== null) return text;
  if (fs.existsSync(at) || leadsOut(dest, at)) throw new Error(own`${f} is no file of the copy's own (a folder, a link out of it, or past 16 MiB). Mend: leave that base out`);
  return null;
};

// (the patch `text`, where one is given, applied to the copy at `dest` and its index, as git apply does: whole or not
// at all)
function patched(dest, text, what) {
  if (text === null) return;
  try { run(dest, ["apply", "--index"], { input: text, stdio: ["pipe", "pipe", "pipe"] }); } catch (e) {
    throw new Error(own`${what} does not apply to this base (${String(e.stderr || e.message).trim().split("\n")[0]}). Mend: leave this base out, named with that reason, and take the next of its kind`);
  }
}

/** The setup's list of changes `list` (listsOnMain's: `readers`, `ops` and `patch`, each a text or null) applied to
 *  the copy at `dest`, made by cloneReplay, in that order, each on what the one before it left: the files they change
 *  written and committed on its branch as one commit, by a fixed name at the base's own time, so the same list on the
 *  same base gives the same commit, and MAIN_REF moved there. The copy's start, or its base where the list changes
 *  nothing. It throws, naming each operation that does not apply and why, or the patch that does not, where any does
 *  not, its list's lines checked before anything is written; the copy is then its maker's to remove. */
export function applySetup(dest, { readers = null, ops = null, patch = null }) {
  const parsed = ops === null ? { ops: [], bad: [] } : parseOps(ops);
  if (parsed.bad.length) throw new Error(own`the setup's list does not apply to this base: ${parsed.bad.map(b => `${b.line} (${b.why})`).join("; ")}. Mend: leave this base out, named with that reason, and take the next of its kind`);
  patched(dest, readers, "the readers' patch");
  const { files, notApplied } = applyOps(readIn(dest), parsed.ops);
  if (notApplied.length) throw new Error(own`the setup's list does not apply to this base: ${notApplied.map(n => `${n.op.line} (${n.why})`).join("; ")}. Mend: leave this base out, named with that reason, and take the next of its kind`);
  const out = [...files.keys()].find(f => leadsOut(dest, path.join(dest, f)));
  if (out) throw new Error(own`${out} leads out of the copy through a link. Mend: leave that base out`);
  for (const [f, body] of files) { fs.mkdirSync(path.dirname(path.join(dest, f)), { recursive: true }); fs.writeFileSync(path.join(dest, f), body); }
  if (files.size) git(dest, ["add", "--", ...files.keys()]);
  patched(dest, patch, "the setup's own patch");
  if (git(dest, ["write-tree"]) === git(dest, ["rev-parse", "HEAD^{tree}"])) return git(dest, ["rev-parse", "HEAD"]);
  const when = git(dest, ["log", "-1", "--format=%cI", "HEAD"]), who = { NAME: "replay", EMAIL: "replay@example.invalid" };
  const env = { ...process.env, GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when, ...Object.fromEntries(["AUTHOR", "COMMITTER"].flatMap(r => Object.entries(who).map(([k, v]) => [`GIT_${r}_${k}`, v]))) };
  gitExec(["-c", "commit.gpgsign=false", "-c", `core.hooksPath=${os.devNull}`, "commit", "--quiet", "--no-verify", "-m", "The copy's start"], { cwd: dest, env, stdio: ["ignore", "pipe", "pipe"] });
  const start = git(dest, ["rev-parse", "HEAD"]);
  git(dest, ["update-ref", MAIN_REF, start]);
  return start;
}

/** The start a copy of the setup's list of changes `list` (applySetup's) holds on `base`, made again in a folder of its
 *  own under `tmp`, outside every copy, from the objects of the core's clone `source` (borrowed through git's
 *  alternates, never written) and removed after: applySetup's commit, the same for the same list on the same base. It
 *  throws where the list does not apply, or `base` is no commit of `source`. */
export function remadeStart(source, base, list, tmp = os.tmpdir()) {
  const dir = fs.mkdtempSync(path.join(tmp, "replay-start-"));
  try {
    git(dir, ["init", "--quiet"]);
    const objects = path.resolve(source, git(source, ["rev-parse", "--git-path", "objects"]));
    fs.writeFileSync(path.resolve(dir, git(dir, ["rev-parse", "--git-path", "objects/info/alternates"])), `${objects}\n`);
    git(dir, ["checkout", "--quiet", "-b", "start", base]);
    return applySetup(dir, list);
  } finally { fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
}
