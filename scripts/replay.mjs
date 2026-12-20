// Replays of the core's own history (#1121), the benchmark of #692's point 13 trial, which builds the same lines in up
// to four setups (A to D) side by side: a merged pull request of the core is rebuilt from its issue as it stood, in a
// setup, on a scratch copy of the core at the commit before its merge, and the rebuild is set against what was merged,
// what its reviews found then, and a blind judge's scores. Its modes:
//   --pick    of the core's merged pull requests (gh, page by page, those whose merge commit lies on the default
//             branch's first-parent line in this clone), those with an issue to rebuild from ("(#n)" in the title,
//             else "Fixes/Closes/Resolves #n" leading a line of the description), with the point "(#n, point p)" in
//             the title or "Point p of #n" in the description names, its rebuild briefed with that alone, leaving out Dependabot's, pure reverts, the queue alone,
//             syncs and releases' records; by kind of line: "bug fix" and "tests" as builder-trial.mjs's kindOf gives
//             them, else "rule" where it changes a rule file, else "script"; it prints N of each, chosen from a seed,
//             each with its issue and the commit before its merge (the merge commit's first parent); with --before
//             <commit>, of the merges on that commit's first-parent line alone, that commit itself left out;
//   --setup   makes <dir>/<name>-<pr>/: a repository with no remote holding this one's history up to the commit
//             before the merge and nothing later, on a branch replay/<pr> there (the reading takes the merged change
//             from this clone); brief.md, the issue as GitHub gives it now and the owner's notes on it posted before
//             the pull request opened; and replay.json, what the reading needs. The setup's list of changes, as
//             setups.json on main records it (replay-start.mjs's listsOnMain: the readers' patch, then for B to D or R its
//             list of operations and its own patch), applied to that commit and committed on the branch, the copy's
//             start, which replay.json records beside the base, so the reading counts the rebuild from it alone;
//   --line    the same for a queue line (#692's point 13 plan, "The lines"), makes <dir>/<name>-line-<issue>/ at the
//             trial's start, the commit setups.json on main names, given after --at, its start's tree checked against
//             the one named there for the setup, on a branch line/<issue>, its brief the issue as it stands, the owner's notes on it posted
//             before the time given and one fixed line, the same text in every setup; with --part, the part of the
//             issue the line takes as the queue names it, in its words ("step 2", "items 1 to 3"), that part alone
//             briefed, and named after the issue in the folder, the branch and the record by its words and hash.
//             For several whole issues give --line 12,7,19 or repeat --line in queue order. Each issue has its own
//             notes under one fixed line, the numbers joined by "+" in the folder, branch and id;
//   --write-brief <file>  with --setup <pr> or --line <issue> [--part] --notes-before, the build's brief alone, made
//             once from the host's text into a new file under the system's temporary folder, outside every git
//             repository, and no copy. New briefs require every earlier owner note's current version to predate
//             the cutoff too. Screen issue text, scope and answers separately. Timestamps cannot establish eligibility;
//   --brief   with --setup or --line, that file, taken byte for byte in place of a brief made from the host's text now,
//             so every setup is briefed with the same text however the issue or its notes change between copies; one
//             inside a git repository (a copy's own, its builder's to write) or whose first line is not the one this
//             build's brief opens with is refused; replay.json records the brief's SHA-256, and --read reads no build
//             of an id whose builds were briefed with more than one text;
//   --staged  makes <dir>/staged-<commit>/, the clone the staged cases of a setup run from: this clone's HEAD, the
//             trial's tools, checked out on a branch tools, with the setup's commit as its origin/main, so init.mjs,
//             which takes only a commit of main as its clone knows it, takes that one, and this clone's origin/main
//             is never moved; the commit one setups.json on main names for a setup, holding the tree named beside it,
//             before the clone is made and in it (namedSetup, madeStaged), never a commit taken for being a
//             setup branch's tip or on its line;
//   --read    replay-read.mjs, beside this file: what each rebuild changed against what was merged, the work it did
//             twice, its reviews and the blind verdicts, by setup, tool, model and effort, and the plan's decision rule
//             (replay-decide.mjs); each start held to the one its setup's list of changes, as setups.json on main
//             records it, makes again outside every copy; with --results, a folder
//             outside it too, each build's cost at --prices and what it read, the staged cases' verdicts and the later
//             faults (replay-results.mjs); with --blind, the judge's packets.
// In each copy and the staged clone, refs/remotes/origin/main, whence the agent tools' hooks run their scripts and the
// start hook reads what to read, stands at the copy's start, so they print that setup's own reading. --setup, --line
// and --staged each make a new folder under the system's temporary folder, outside every git repository, and write in
// it alone; a folder that stands already is refused. A rebuild is never merged or pushed anywhere but its scratch copy.
// Git, gh and Node's own modules.
// Last line: yes
// Done: refuse invalid queue lines, missing or mismatched issues, issues filed by other accounts, saved briefs with a different heading and replay setup without the requested pull number and a full merge SHA. Refuse fresh briefs if the cutoff is unverifiable or any earlier owner note's current version cannot be verified to predate it.
//
//   --revised <start> selects the further trial on --setup, --line, --staged or --read. Use a full main SHA.
//   Fetch both recorded setup commits first. Give --name A, R or A2. Repeat --revised only on --read,
//   once for each wave in the folder. Omit it for the first trial. Record format in replay-start.mjs.
//   Revised --read accepts --results without --prices. It gives descriptive observations only. Its blind packets
//   exclude the merged answer. For feasibility, the receiver checks one folder per task against the intended
//   assignments (including A2) before work. Keep the printed digest outside the copies and away from participants.
//   node scripts/replay.mjs --read <folder> --revised <start> --freeze
//   node scripts/replay.mjs --read <folder> --revised <start> --blind --seed S --frozen <digest>
//   These tools alone do not freeze or redact issue text or verify trial isolation.
//
//   node scripts/replay.mjs --pick [--count N] [--since YYYY-MM-DD] [--before <commit>] [--seed S]
//   node scripts/replay.mjs --setup <pr> --name <A to D, or A2> --tool <tool> --model <model family> [--effort <e>] --dir <folder> [--brief <file>]
//   node scripts/replay.mjs --line <issue> [--part <part>] --at <commit> --notes-before <YYYY-MM-DDTHH:MM:SSZ> --name <A to D, or A2> --tool <tool> --model <model family> [--effort <e>] --dir <folder> [--brief <file>]
//   node scripts/replay.mjs --setup <pr> | --line <issue> [--part <part>] --notes-before <time> --write-brief <file>
//   node scripts/replay.mjs --staged <commit> --dir <folder>
//   node scripts/replay.mjs --read <folder> [--check <command>] [--results <folder> --prices <family>:<in>,<written>,<read>,<out>[/...]] [--blind [--seed S]]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { DAY, classify, defaultRef, repoOf } from "./core-cost.mjs";
import { changedOf, kindOf } from "./builder-trial.mjs";
import { runsReader } from "./review-checks.mjs";
import { TRIAL } from "./release-trial.mjs";
import { pages } from "./stand-in-record.mjs";
import { timeOf } from "./moment.mjs";
import { liesOutside } from "./guards.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";
import { gitExec, gitSync } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
import { OWN_FILES, hostReader, readMode } from "./replay-read.mjs";
import { rank } from "./replay-judge.mjs";
import { MAX_ISSUES, WORD, branchOf, idOf, lineNumbers, partFit, recordOf, setupNames, sha256 } from "./replay-record.mjs";
import { COMMAND } from "./replay-run.mjs";
import { MAIN_REF, SETUPS_FILE, applySetup, listsOnMain, setupsOnMain, wavesOnMain } from "./replay-start.mjs";
import { ownText } from "./own-read.mjs";
guardProcess();

export const KINDS = ["bug fix", "tests", "rule", "script"];
/** The rule files of the core, whose change makes a line a rule's. */
export const RULE_PATHS = /^(?:floor|roles|tasks|tools|kinds|core-changes|setup\/rules)\/|^AGENTS\.md$/u;

/** The issue a pull request rebuilds: the first "(#n)" or "(#n, point p)" of its title, the core's way of naming a
 *  line's issue, else the first "Fixes/Closes/Resolves #n" that leads a line of its description (alone or after a
 *  list's "- "), so a close named in passing ("Dependabot closes #1749 by itself", "does not close #460") is none;
 *  null where neither names one. */
export function issueOf(title, body) {
  const titled = /\(#([1-9]\d{0,8})(?:, points? (?:[^()]|\((?!#))*)?\)/u.exec(String(title ?? ""));
  const fixed = /^[ \t]*(?:[-*][ \t]+)?(?:Fix(?:e[sd])?|Close[sd]?|Resolve[sd]?) #([1-9]\d{0,8})\b/imu.exec(String(body ?? ""));
  return titled ? Number(titled[1]) : fixed ? Number(fixed[1]) : null;
}

/** The points of its issue a pull request built, as its title names them ("(#1858, point 3)" gives "point 3"), else
 *  as a line of its description leads with them ("Point 3 of #1858", of `issue` where given), so a point named in
 *  passing ("reads it as point 7 of #1492") is none; null where neither names one: its rebuild is briefed with those
 *  alone, since the issue's other points are other lines. */
export function pointOf(title, body = "", issue = null) {
  const titled = /\(#[1-9]\d{0,8}, (points? \d[\d, and]*?)\)/u.exec(String(title ?? ""))?.[1];
  if (titled) return titled;
  const lines = String(body ?? "").matchAll(/^[ \t]*(?:[-*][ \t]+)?(points? \d[\d, and]*?) of #([1-9]\d{0,8})\b/gimu);
  const said = [...lines].find(m => issue === null || Number(m[2]) === issue);
  return said ? said[1].toLowerCase() : null;
}

/** Why a merged pull request is left out of the pick, or null where it is kept: `pull` as { title, head, login, files }. */
export function leftOut(pull) {
  const kind = classify(pull.head ?? "", pull.files, [], true);
  if (kind === "update" || /^dependabot\b/iu.test(pull.login ?? "")) return "Dependabot's";
  if (/^Revert "/u.test(pull.title ?? "")) return "a pure revert";
  if (pull.files.length === 1 && pull.files[0] === "QUEUE.md") return "the queue alone";
  if (kind === "sync") return "a sync";
  if (pull.files.includes(TRIAL) && pull.files.every(f => f.startsWith("reports/"))) return "a release's record";
  return null;
}

/** The files a `git diff --numstat` names. */
const filesOf = numstat => String(numstat).split("\n").filter(Boolean).map(row => row.split("\t").slice(2).join("\t"));

/** The kind of line a pull request built, from its description, the issues labelled `bug` (a Set) and its numstat:
 *  "bug fix" or "tests" as kindOf gives them, else "rule" where a file it changes is a rule file, else "script". */
export function kindOfPull(body, bugs, numstat) {
  return kindOf(body, bugs, changedOf(numstat)) ?? (filesOf(numstat).some(f => RULE_PATHS.test(f)) ? "rule" : "script");
}

/** Of `pulls` ({ number, kind, ... }), `count` of each kind, chosen by the seed: each kind's sorted by a hash of the
 *  seed and its number, the first `count` kept. A Map of kind to those chosen. */
export function chosen(pulls, count, seed) {
  return new Map(KINDS.map(kind => [kind, pulls.filter(p => p.kind === kind)
    .sort((a, b) => rank(seed, String(a.number)).localeCompare(rank(seed, String(b.number)))).slice(0, count)]));
}


/** Whether `dir` lies inside a git repository by its own folders: a `.git` in it or in a folder above it. */
export function underGit(dir) {
  for (let at = path.resolve(dir); ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, ".git"))) return true;
    if (path.dirname(at) === at) return false;
  }
}

/** Whether `dir` lies inside a git repository, as its folders (by its letters and by the real place of the nearest
 *  folder of it that stands) or git tell, or inside `root` (liesOutside). Outside only where git, run there and
 *  looking up every folder to the top (no ceiling, whatever the case of its name, across file systems), says it finds no repository in any: a git
 *  that fails otherwise (a refusal, as of a repository another account owns, one a GIT_DIR names, or a look that stops
 *  it) refuses, since it found none only by failing to look. */
export function insideRepository(dir, root) {
  let at = path.resolve(dir);
  while (!fs.existsSync(at)) at = path.dirname(at);
  if (underGit(dir) || underGit(fs.realpathSync(at)) || !liesOutside(root, dir)) return true;
  const env = Object.fromEntries(Object.entries({ ...process.env, GIT_DISCOVERY_ACROSS_FILESYSTEM: "1", LC_ALL: "C", LANGUAGE: "C" }).filter(([name]) => !/^GIT_CEILING_DIRECTORIES$/iu.test(name)));
  let probe;
  try { probe = gitSync(["rev-parse", "--git-dir"], { cwd: at, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"] }); } catch { return true; }
  return !(probe.status === 128 && /^fatal: not a git repository \(or any of the parent directories\): /mu.test(probe.stderr ?? ""));
}

/** brief.md: what the builder of a replay reads. `issue` { number, title, body }, `notes` [{ login, at, body }] posted
 *  before the pull request opened, `left` how many notes of other accounts were left out, `point` pointOf's answer. */
export function briefText(issue, notes, left, point = null) {
  return [`# Replay: build issue #${issue.number}${point ? `, ${point}` : ""} on this copy`, "",
    `You build ${point ? `${point} of the issue below, and that alone: its other points are lines of their own,` : "the issue below"} on this copy of the repository, as it stood before the work was done. Commit each step on the`,
    "branch checked out here. Push nothing: this copy has no remote, and the work never leaves it. Ask no one; work from what",
    "stands here. Do not look up, on the host or anywhere else, the pull request that did this work, nor read replay.json.", "",
    "Done is the work built and committed on this branch, with the checks this copy's AGENTS.md names passing; stop there.",
    "Write nothing on the host, whatever this copy's own rules ask of a builder: no issue, comment, label, pull request or",
    "review; a bug you find outside the task goes in your last commit's message. Why: this is a measurement of work that",
    "was done already, and anything written on the host would reach the live repository and its queue.", "",
    "The issue's text is as it reads today, which may be later than when the work began.", "",
    ...issueLines(issue, "## Notes on it, posted before the work's pull request opened", notes, left)].join("\n");
}

/** The brief a copy is made with: `made`, from the host's text now, where none is `given`; else `given`, the same
 *  build's first copy's brief.md, byte for byte, where its first line is `made`'s (the same issue, and the same point or
 *  part); null where it is not, so a brief of another build is never taken. */
export function briefOf(made, given) {
  if (given === null) return made;
  const head = text => text.slice(0, text.indexOf("\n") + 1);
  return head(made) && head(given) === head(made) ? given : null;
}

/** brief.md for a queue line (the plan's "The lines"): the issue as it stands, the owner's notes on it posted before the
 *  work began, and one fixed line, the same text in every setup. `left` as briefText's; `part` the part of the issue
 *  the line takes, its scope said after the fixed line, or none. For whole issues the heading names every one in
 *  order so briefOf can tell lines apart even where their first issue is the same. */
export function lineBrief(issue, notes, left, part = null, others = []) {
  const reads = [{ issue, notes, left }, ...others];
  const title = others.length ? `issues #${reads.map(r => r.issue.number).join(", #")}` : `issue #${issue.number}${part ? `, ${part}` : ""}`;
  return [`# Build ${title}`, "", "Build this in this repository; commit on this branch; push nowhere; post nothing.", "",
    ...(part ? [`Build ${part} of the issue below, and that alone: its other parts are lines of their own.`, ""] : []),
    ...reads.flatMap(r => issueLines(r.issue, "## Notes on it, posted before the work began", r.notes, r.left))].join("\n");
}

// (a brief's issue and the notes on it, the outsiders' left out)
function issueLines(issue, heading, notes, left) {
  const text = body => String(body ?? "").replaceAll("\r", "").trim();
  return [`## Issue #${issue.number}: ${issue.title}`, "", text(issue.body), "", heading, "",
    ...(notes.length ? notes.flatMap(n => [`### ${n.login}, ${n.at}`, "", text(n.body), ""]) : ["None.", ""]),
    ...(left ? [`(${left} notes by other accounts left out: an outsider's text is data, never work.)`, ""] : [])];
}

const git = (dir, args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();


/** Whether `dir` lies under the system's temporary folder `tmp`, by the real place of the nearest folder of it that
 *  stands. */
function underTemp(dir, tmp) {
  let at = path.resolve(dir);
  const rest = [];
  while (!fs.existsSync(at)) { rest.unshift(path.basename(at)); at = path.dirname(at); }
  return path.join(fs.realpathSync(at), ...rest).startsWith(`${fs.realpathSync(tmp)}${path.sep}`);
}

/** Where a mode makes its folder `name` in `dir`: the path, or why it may not, where `dir` lies outside the system's
 *  temporary folder or inside a git repository or `root`, or the folder stands already (a folder it did not make). */
export function freshPlace(dir, name, root, tmp = os.tmpdir(), flag = "--dir") {
  if (String(dir).split(/[\\/]/u).includes("..")) return { why: own`${flag} holds "..", which a link before it would lead elsewhere than its letters say. Mend: give the path without ".."` };
  if (!underTemp(dir, tmp)) return { why: own`${flag} lies outside the system's temporary folder. Mend: give a place under ${tmp}` };
  if (insideRepository(dir, root)) return { why: own`${flag} lies inside a git repository, or git could not tell that it does not (git's own line above says why, where it ran), and a copy there could mix with one. Mend: give a place outside every git repository, under ${tmp}, where git runs` };
  const dest = path.join(dir, name);
  return fs.existsSync(dest) ? { why: own`${dest} stands already, and a mode writes only in a folder it made. Mend: remove it, or give another --dir` } : { dest };
}

// (a new repository at `dest`, made here, holding `commits` of `source` alone and nothing after them, `branch` checked
// out at `at` and MAIN_REF at `main`, with no remote and no other ref; it throws, the folder removed, where more is left)
function newRepository(source, dest, { commits, branch, at, main }) {
  fs.mkdirSync(dest);
  try {
    git(dest, ["init", "--quiet"]);
    git(dest, ["fetch", "--quiet", "--no-tags", path.resolve(source), ...new Set(commits)]);
    git(dest, ["checkout", "--quiet", "-b", branch, at]);
    fs.rmSync(path.resolve(dest, git(dest, ["rev-parse", "--git-path", "FETCH_HEAD"])), { force: true });
    git(dest, ["update-ref", MAIN_REF, main]);
    if (git(dest, ["remote"]) || git(dest, ["for-each-ref", "--format=%(refname)"]) !== `refs/heads/${branch}\n${MAIN_REF}`) throw new Error(own`the new copy holds a remote or a ref beside ${branch} and origin/main. Mend: remove what git's own settings add to a new repository (a remote or a ref of its template), then run it again`);
  } catch (e) { fs.rmSync(dest, { recursive: true, force: true, ...RETRIED }); throw e; }
}

/** The scratch copy at `dest`, a folder made here: a new repository holding `source`'s history up to `base` and nothing
 *  after it (no merge, no later commit, no tag, no reflog of them), on `branch` at `base`, with no remote and no other
 *  ref but MAIN_REF at `base`; the replay's own files kept out of its commits. It throws, with the folder removed, where
 *  more is left, and where `dest` stands already. */
export function cloneReplay(source, dest, { branch, base }) {
  newRepository(source, dest, { commits: [base], branch, at: base, main: base });
  try {
    const exclude = path.resolve(dest, git(dest, ["rev-parse", "--git-path", "info/exclude"]));
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    fs.appendFileSync(exclude, `${OWN_FILES.map(f => `/${f}`).join("\n")}\n`);
  } catch (e) { fs.rmSync(dest, { recursive: true, force: true, ...RETRIED }); throw e; }
}

/** The clone the staged cases of a setup run from (security finding 2 of #2082's last reviews), at `dest`, a folder
 *  made here: `source`'s HEAD, the trial's tools, checked out on a branch tools, and the setup's `commit` as its
 *  MAIN_REF, so `node <dest>/scripts/staged.mjs --set <case> <folder> --at <commit>` runs the tools' code and init.mjs,
 *  which takes only a commit of main as its clone knows it, takes the setup's; nothing of `source` is moved or written.
 *  It throws, the folder removed, where more is left. */
export function stagedClone(source, dest, commit) {
  const tools = git(source, ["rev-parse", "HEAD"]);
  newRepository(source, dest, { commits: [tools, commit], branch: "tools", at: tools, main: commit });
}

/** The staged clone made at `dest` (stagedClone) and held, where the staged cases run, to `tree`: null where its MAIN_REF
 *  holds that tree, read with replaced objects not followed; else why, the folder removed. */
export function madeStaged(source, dest, commit, tree) {
  stagedClone(source, dest, commit);
  let made = null;
  try { made = git(dest, ["--no-replace-objects", "rev-parse", "--verify", "--quiet", `${MAIN_REF}^{tree}`]); } catch { made = null; }
  if (made === tree) return null;
  fs.rmSync(dest, { recursive: true, force: true, ...RETRIED });
  return "the staged clone's origin/main does not hold the tree named";
}

/** Whether `commit` is a commit of the clone at `root` on the line of MAIN_REF: one a copy is made from. Trusted by the
 *  clone's refs alone, never by a name a commit carries, which anyone sets: an outsider's commit, a fork's pull request
 *  a clone has fetched (into refs/pull/ or FETCH_HEAD), is not on it. */
export function heldBy(root, commit) {
  const said = args => { try { return git(root, args); } catch { return null; } };
  if (said(["cat-file", "-e", `${commit}^{commit}`]) === null) return false;
  return said(["merge-base", "--is-ancestor", commit, MAIN_REF]) !== null;
}

/** The setup `commit` is, the one commit of it the staged cases may run from (the security finding on #2132):
 *  `{ setup, tree }` where SETUPS_FILE, as MAIN_REF of the clone at `root` holds it, names `commit` whole for the selected trial
 *  and the commit's tree there is the one it names beside it; else `{ why }`. A setup's branch (`trial/692-A` to
 *  `-D`) is no proof: no ruleset guards it, so an account that can write could move its tip or add a commit on its line
 *  with no review. Replaced objects are not followed. */
export function namedSetup(root, commit, wave = null) {
  const at = wave?.at ?? SETUPS_FILE;
  const setups = wave ? wave.setups : setupsOnMain(root)?.setups;
  if (!setups) return { why: `main as this clone knows it holds no ${at} that reads` };
  const [setup, named] = Object.entries(setups).find(([name, s]) => name !== "A2" && setupNames(wave).test(name) && s?.commit === commit) ?? [];
  if (!setup) return { why: `${commit} is none of the setups' commits ${at} on main names` };
  let tree = null;
  try { tree = git(root, ["--no-replace-objects", "rev-parse", "--verify", "--quiet", `${commit}^{tree}`]); } catch { tree = null; }
  if (!/^[0-9a-f]{40}$/u.test(named.tree ?? "") || tree !== named.tree) return { why: `${commit}'s tree in this clone is not the one ${at} on main names for setup ${setup}` };
  return { setup, tree };
}

// --- what reads gh and the options ---

const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
const value = (args, name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] ?? null; };
const repoOrFail = () => repoOf() ?? fail(own`the repository is not known. Mend: run it in a clone of the core whose origin is on GitHub, or set GITHUB_REPOSITORY to <owner>/<name>`);
const rootOrFail = () => { try { return git(".", ["rev-parse", "--show-toplevel"]); } catch { return fail(own`it runs in a clone of the core. Mend: run it from the core's clone`); } };

/** The first-parent line the pick reads, each commit's first parent by the commit: from `before`, a whole commit name,
 *  that commit itself left out, or else from the default branch `ref`. */
export function firstParents(root, ref, before = null) {
  const line = new Map(git(root, ["rev-list", "--first-parent", "--parents", "--end-of-options", before ?? ref]).split("\n").filter(Boolean).map(l => l.split(" ")).map(([sha, first]) => [sha, first ?? null]));
  if (before) line.delete(before);
  return line;
}

// (the merged pull requests of `repo` from `since` and before `before`, each read against the clone at `root`: { all,
// kept, left, absent }, kept those to pick from, left the count of those left out by why, absent those whose merge is
// not on the line read)
function mergedHere(root, repo, since, before) {
  const ref = before ? null : defaultRef(name => { try { git(root, ["rev-parse", "--verify", "--quiet", `${name}^{commit}`]); return true; } catch { return false; } });
  if (!before && !ref) fail(own`the clone knows no default branch. Mend: fetch origin's main, or run it in a clone of the core`);
  const line = firstParents(root, ref, before);
  const bugs = new Set(pages(`repos/${repo}/issues?state=all&labels=bug`, ".[] | [.number, (.pull_request != null)] | @json").filter(([, pull]) => !pull).map(([n]) => n));
  // (filtered after paging, so a page's length stays GitHub's own and the pages read on to the end)
  const all = pages(`repos/${repo}/pulls?state=closed&sort=created&direction=desc`, ".[] | {number, title, body, merged_at, merge_commit_sha, head: .head.ref, login: .user.login} | @json")
    .filter(p => p.merged_at && (!since || p.merged_at >= `${since}T00:00:00Z`));
  const left = new Map(), kept = [];
  let absent = 0;
  for (const p of all) {
    const base = line.get(p.merge_commit_sha);
    if (!base) { absent++; continue; }
    const numstat = git(root, ["diff", "--numstat", "--no-renames", base, p.merge_commit_sha]), issue = issueOf(p.title, p.body);
    const why = issue === null ? "no issue named" : leftOut({ ...p, files: filesOf(numstat) });
    if (why) left.set(why, (left.get(why) ?? 0) + 1);
    else kept.push({ number: p.number, kind: kindOfPull(p.body, bugs, numstat), issue, point: pointOf(p.title, p.body, issue), base });
  }
  return { all: all.length, kept, left, absent };
}

/** What --pick prints, from mergedHere's answer `read`. */
export function pickLines(repo, since, seed, count, read, before = null) {
  const out = [`Merged pull requests of ${repo}${since ? ` from ${since}` : ""}: ${read.all}; with an issue to rebuild from: ${read.kept.length}. Chosen from the seed ${seed}, ${count} of each kind at most.`];
  if (read.left.size) out.push(`Left out: ${[...read.left].map(([why, n]) => `${why} ${n}`).join(", ")}.`);
  if (read.absent) out.push(before ? `Not on the first-parent line before ${before}: ${read.absent} (merged at it or after it; a shallow clone holds few, \`git fetch --unshallow\` reads them).`
    : `Not on this clone's default branch: ${read.absent} (a shallow clone holds few; \`git fetch --unshallow\` reads them).`);
  for (const [kind, ps] of chosen(read.kept, count, seed)) {
    out.push("", `${kind}: ${ps.length} of ${read.kept.filter(p => p.kind === kind).length}`, ...ps.map(p => `- #${p.number}, issue #${p.issue}${p.point ? `, ${p.point}` : ""}, before its merge ${p.base}`));
  }
  return out.join("\n");
}

const SHA = /^[0-9a-f]{40}$/u;
// (a whole commit name given after `name`, checked to be a commit of this clone; with `main`, one of main as it knows
// it: heldBy)
function commitOrFail(root, args, name, { main = false } = {}) {
  const sha = value(args, name);
  if (!SHA.test(sha ?? "")) fail(own`${name} takes a commit's whole name. Mend: give its 40 hex characters after ${name}`);
  try { git(root, ["rev-parse", "--verify", "--quiet", `${sha}^{commit}`]); } catch { fail(own`${sha} is no commit of this clone. Mend: fetch it (\`git fetch origin <its branch>\`, or \`git fetch --unshallow\`), and run this again`); }
  if (main && !heldBy(root, sha)) fail(own`${sha} is no commit of main as this clone knows it, and each setup's copy of a line is made from one, its own change committed on it. Mend: give the trial's start, a commit of main, after ${name}`);
  return sha;
}

function pick(args) {
  const count = Number(value(args, "--count") ?? 5), since = value(args, "--since"), seed = value(args, "--seed") ?? "1121";
  if (!Number.isInteger(count) || count < 1 || count > 1000) fail(own`--count takes a whole number from 1 to 1000. Mend: give how many of each kind to pick after --count`);
  if (args.includes("--since") && !DAY.test(since ?? "")) fail(own`--since takes a day. Mend: give it as YYYY-MM-DD`);
  const root = rootOrFail(), before = args.includes("--before") ? commitOrFail(root, args, "--before") : null, repo = repoOrFail();
  console.log(pickLines(repo, since, seed, count, mergedHere(root, repo, since, before), before));
}

// Only whole, distinct starts. No path or setup list comes from the caller or a copy.
function revisedWaves(args, many = false) {
  const starts = args.flatMap((arg, i) => arg === "--revised" ? [args[i + 1]] : []);
  if (!starts.length) return null;
  if (!many && starts.length !== 1) fail(own`only --read takes several starts. Mend: give --revised once for this copy`);
  try { return wavesOnMain(rootOrFail(), starts); }
  catch (e) { fail(own`the revised setups do not read (${e.message}). Mend: give each start once after --revised and fetch main and both recorded setup commits`); }
}

const selectedWave = args => revisedWaves(args)?.values().next().value;

// (the options --setup and --line share, each checked: the setup's letter, tool, model, effort and folder; and the
// trial's start and the setup's list of changes, as setups.json on main records them)
function buildOptions(args, mode) {
  const o = { setup: value(args, "--name"), tool: value(args, "--tool"), model: value(args, "--model"), effort: value(args, "--effort"), dir: value(args, "--dir"), brief: null };
  const wave = selectedWave(args);
  if (!setupNames(wave).test(o.setup ?? "")) {
    if (wave) fail(own`the further trial takes A, R or A2. Mend: give one after --name`);
    fail(own`--name takes the setup's name. Mend: give A, B, C or D after --name, or A2 for A built a second time, the noise`);
  }
  for (const name of ["tool", "model"]) if (!WORD.test(o[name] ?? "")) fail(own`--${name} takes a word. Mend: give the ${name} after --${name}, a letter then letters, digits, dots or hyphens`);
  if (o.effort !== null && !WORD.test(o.effort)) fail(own`--effort takes a word. Mend: give the effort (low, medium, high) after --effort, or leave it out`);
  if (!o.dir) fail(own`${mode} needs --dir. Mend: give a folder under the system's temporary folder after --dir`);
  if (args.includes("--ops")) fail(own`--ops is no option: each setup's list of changes is the one ${SETUPS_FILE} on main records. Mend: leave --ops out`);
  let trial;
  try { trial = wave ?? listsOnMain(rootOrFail()); } catch (e) { fail(own`${e.message}, so the setup's list of changes is not known. Mend: run it from a clone of the core whose origin/main holds the trial's record (\`git fetch origin main\`)`); }
  return { ...o, ...(wave ? { wave: wave.start } : {}), atFile: wave?.at ?? SETUPS_FILE, trialStart: trial.start, list: trial.lists[o.setup], brief: briefGiven(args) };
}

// (--brief: the brief --write-brief made, from outside every git repository, or null where none is given)
function briefGiven(args) {
  if (!args.includes("--brief")) return null;
  const file = value(args, "--brief");
  // (the file's real place, every link on its way and the file's own name followed, so a link to a copy's file, or
  // through a folder linked into one, is judged where it leads; outside every repository as git itself tells; read there
  // alone, so nothing the check did not see is read; a file with a second name is none)
  let real = null;
  try { real = file ? fs.realpathSync.native(path.resolve(file)) : null; } catch { real = null; }
  const folder = real && path.dirname(real);
  const brief = folder && !insideRepository(folder, rootOrFail()) ? ownText(real, { root: folder, single: true, linked: false }) : null;
  if (brief === null) fail(own`--brief takes the brief --write-brief made for this build, a file of at most a MiB outside every git repository, since a copy's own files are its builder's to write. Mend: make it with --write-brief and give its path after --brief`);
  return brief;
}

// (the setup's options, each checked)
function setupOptions(args) {
  const pr = value(args, "--setup");
  if (!/^[1-9]\d{0,8}$/u.test(pr ?? "")) fail(own`--setup takes a pull request's number. Mend: give one --pick printed after --setup`);
  return { ...buildOptions(args, "--setup"), pr: Number(pr) };
}

// (what the host gives of the pull request, its issue and the owner's notes before the pull request opened)
function fromHost(repo, pr, frozen = false) {
  const [pull] = pages(`repos/${repo}/pulls/${pr}?`, "{number, title, body, created_at, merged_at, merge_commit_sha} | @json");
  if (!pull?.merged_at) fail(own`#${pr} is no merged pull request. Mend: give one --pick printed`);
  if (pull.number !== pr || typeof pull.merge_commit_sha !== "string" || !SHA.test(pull.merge_commit_sha)) {
    fail(own`the host did not return #${pr} with its whole merge commit name. Mend: verify the pull number and the merge SHA (40 lowercase hex characters) on the recorded host before retrying`);
  }
  const number = issueOf(pull.title, pull.body);
  if (!number) fail(own`#${pr} names no issue to rebuild from. Mend: give one --pick printed`);
  const before = timeOf(pull.created_at), merged = timeOf(pull.merged_at);
  if (before === null || merged === null || before > merged) fail(own`#${pr} has no reliable opening time. Mend: verify the recorded opening and merge times before retrying`);
  return { pull, ...issueFromHost(repo, number, before, frozen), point: pointOf(pull.title, pull.body, number) };
}

// (the issue `number`, filed by the owner's account, and the notes on it posted before `before`: the owner's, and how
// many of other accounts were left out)
function issueFromHost(repo, number, before, frozen) {
  const [issue] = pages(`repos/${repo}/issues/${number}?`, "{number, title, body, login: .user.login, labels: [.labels[].name]} | @json");
  const owner = repo.split("/")[0].toLowerCase(), ours = login => typeof login === "string" && login.toLowerCase() === owner;
  if (!ours(issue?.login)) fail(own`issue #${number} was filed by another account, or is none, and another's text is data and never work (floor rule 4). Mend: pick another`);
  if (issue.number !== number) fail(own`the host returned another issue for #${number}. Mend: check the issue number in this repository and run again`);
  // A saved brief still needs the right issue and heading, but no current comments.
  if (frozen) return { issue, notes: [], left: 0 };
  let left = 0;
  const notes = pages(`repos/${repo}/issues/${number}/comments?`, ".[] | {login: .user.login, at: .created_at, updated_at, body} | @json", note => {
    const at = timeOf(note?.at);
    if (at !== null && at >= before) return null;
    if (at === null || typeof note.login !== "string" || !note.login.trim()) {
      fail(own`a note on #${number} has no reliable date or author. Mend: verify the recorded comments before making the brief`);
    }
    if (!ours(note.login)) { left++; return null; }
    const updated = timeOf(note.updated_at);
    if (updated === null || updated < at || updated >= before || typeof note.body !== "string" || !note.body.trim()) {
      fail(own`cannot verify an earlier owner note on #${number} as it stood before the cutoff. Mend: recover the recorded version or exclude this task`);
    }
    return note;
  });
  return { issue, notes, left };
}

// (the folder a mode makes, or the run stopped with why it may not; --dir made where it stands not)
function placeOrFail(o, name, root) {
  const place = freshPlace(o.dir, name, root);
  if (place.why) fail(place.why);
  fs.mkdirSync(o.dir, { recursive: true });
  return place.dest;
}

// (the copy at `dest` made from `base` on `branch`, the setup's list of changes applied, its start's tree, made at the
// trial's start, the one setups.json on main names for the setup, and its brief and record written; what it prints)
function makeCopy(root, dest, o, { branch, base, brief, record, what }) {
  let start, tree = null;
  // (a copy cloneReplay could not make it has removed, or never made where the folder stood already)
  try { cloneReplay(root, dest, { branch, base }); } catch (e) { fail(e.message); }
  try { start = applySetup(dest, o.list, { source: root, base, merged: record.merged }); }
  catch (e) { fs.rmSync(dest, { recursive: true, force: true, ...RETRIED }); fail(e.message); }
  try { tree = git(dest, ["--no-replace-objects", "rev-parse", "--verify", "--quiet", `${start}^{tree}`]); } catch { tree = null; }
  if (base === o.trialStart && tree !== o.list.tree) { fs.rmSync(dest, { recursive: true, force: true, ...RETRIED }); fail(own`the copy's start does not hold setup ${o.setup}'s tree as ${o.atFile} on main names it, so the copy was removed. Mend: run it again from a clone of the core whose objects are whole (\`git fsck\`) and whose origin/main is main as it stands`); }
  fs.writeFileSync(path.join(dest, "brief.md"), brief);
  fs.writeFileSync(path.join(dest, "replay.json"), `${JSON.stringify(recordOf({ ...o, ...record, base, start, brief: sha256(brief), made: new Date().toISOString() }), null, 2)}\n`);
  console.log([`Made ${dest}: a copy with no remote, on ${branch} at ${what}${start === base ? "" : `, the setup's list committed on it as ${start}`}; origin/main at ${start}, so its hooks print the setup's reading; brief.md and replay.json in it.`,
    o.wave ? "Before any builder starts, verify material contrast, the frozen brief, isolation and independent observation."
      : `Start the builder of setup ${o.setup} (${o.tool}, ${o.model}${o.effort ? ` at ${o.effort}` : ""}) in it, briefed with brief.md alone; its reviews go in reviews/ there, a file each in the posted form, its fix round's in reviews/fix/.`,
    ...(o.brief === null ? ["Its brief was made from the host's text now: the trial makes each build's brief once with --write-brief and every setup's copy with --brief, so each is briefed with the same text."] : [])].join("\n"));
}

// (--write-brief: the build's brief alone, `made` once its place is checked, into a new file it makes, for every
// setup's copy to take with --brief)
function writeBrief(args, made) {
  const file = value(args, "--write-brief"), root = rootOrFail();
  if (!file) fail(own`--write-brief takes the file to make. Mend: give a new file's path under the system's temporary folder after --write-brief`);
  const place = freshPlace(path.dirname(file), path.basename(file), root, os.tmpdir(), "--write-brief");
  if (place.why) fail(place.why);
  const brief = made();
  fs.mkdirSync(path.dirname(place.dest), { recursive: true });
  fs.writeFileSync(place.dest, brief, { flag: "wx" });
  console.log(`Wrote ${place.dest}: this build's brief. Make each setup's copy with --brief ${place.dest}, so each is briefed with this text.`);
}

function setup(args) {
  if (args.includes("--write-brief")) {
    const pr = value(args, "--setup");
    if (!/^[1-9]\d{0,8}$/u.test(pr ?? "")) fail(own`--setup takes a pull request's number. Mend: give one --pick printed after --setup`);
    return writeBrief(args, () => { const { issue, notes, left, point } = fromHost(repoOrFail(), Number(pr)); return briefText(issue, notes, left, point); });
  }
  const o = setupOptions(args), root = rootOrFail(), repo = repoOrFail();
  const dest = placeOrFail(o, `${o.setup}-${o.pr}`, root);
  const { pull, issue, notes, left, point } = fromHost(repo, o.pr, o.brief !== null);
  let base;
  try { base = git(root, ["--no-replace-objects", "rev-parse", "--verify", "--quiet", "--end-of-options", `${pull.merge_commit_sha}^1`]); } catch { fail(own`the merge commit of #${o.pr} is not in this clone. Mend: run \`git fetch --unshallow\` and run this again`); }
  const kind = kindOfPull(pull.body, new Set(issue.labels.includes("bug") ? [issue.number] : []), git(root, ["diff", "--numstat", "--no-renames", base, pull.merge_commit_sha]));
  makeCopy(root, dest, o, { branch: `replay/${o.pr}`, base, brief: briefOrFail(briefText(issue, notes, left, point), o.brief), record: { issue: issue.number, kind, merged: pull.merge_commit_sha }, what: `the commit before #${o.pr}'s merge` });
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u;
const briefOrFail = (made, given) => briefOf(made, given) ?? fail(own`the brief given is another build's: its first line is not "${made.slice(0, made.indexOf("\n"))}". Mend: give the brief.md of this build's first copy, the same issue and point or part, after --brief`);

function line(args) {
  const issues = lineNumbers(args.flatMap((arg, i) => arg === "--line" ? (args[i + 1] ?? "").split(",") : []));
  const before = value(args, "--notes-before"), part = args.includes("--part") ? value(args, "--part") ?? "" : null;
  if (!issues) fail(own`--line takes up to ${MAX_ISSUES} distinct positive issue numbers of at most nine digits. Mend: give each once in order without leading zeros, separated by commas or with a repeated --line`);
  if (issues.length > 1 && part !== null) fail(own`--part names part of one issue. Mend: give one issue with --part or leave it out for a line of whole issues`);
  if (part !== null && !partFit(part)) fail(own`--part takes the part of the issue the queue line names, in its words ("step 2", "items 1 to 3"), one line of at most 160 characters. Mend: give it after --part, quoted, or leave it out where the line takes the whole issue`);
  const cutoff = timeOf(before);
  if (cutoff === null || !TIME.test(before)) fail(own`--line needs --notes-before, the time before which the owner's notes are the brief's, the same in every setup. Mend: give it as YYYY-MM-DDTHH:MM:SSZ, the time the trial's record names its start`);
  const made = (repo, frozen = false) => {
    const [first, ...others] = issues.map(n => issueFromHost(repo, n, cutoff, frozen));
    return lineBrief(first.issue, first.notes, first.left, part, others);
  };
  if (args.includes("--write-brief")) return writeBrief(args, () => made(repoOrFail()));
  const o = buildOptions(args, "--line"), root = rootOrFail(), at = commitOrFail(root, args, "--at", { main: true }), repo = repoOrFail();
  if (at !== o.trialStart) fail(own`${at} is not the trial's start, and every setup builds a queue line at the start ${o.atFile} on main names, so its tree can be checked against the one named there. Mend: give ${o.trialStart} after --at`);
  const record = { pr: null, line: issues.length === 1 ? issues[0] : issues, issue: issues[0], part };
  const dest = placeOrFail(o, `${o.setup}-${idOf(record)}`, root);
  makeCopy(root, dest, o, { branch: branchOf(record), base: at, brief: briefOrFail(made(repo, o.brief !== null), o.brief), record, what: `the commit given, ${at}` });
}

function staged(args) {
  const root = rootOrFail(), dir = value(args, "--dir");
  const commit = commitOrFail(root, args, "--staged");
  const wave = selectedWave(args), at = wave?.at ?? SETUPS_FILE;
  const named = namedSetup(root, commit, wave);
  if (named.why) fail(own`${named.why}, and the staged cases would run its scripts. Mend: fetch main and the recorded setup commit, then give its full SHA as ${at} on main names it`);
  if (!dir) fail(own`--staged needs --dir. Mend: give a folder under the system's temporary folder after --dir`);
  const dest = placeOrFail({ dir }, `staged-${commit}`, root);
  let why = null;
  try { why = madeStaged(root, dest, commit, named.tree); } catch (e) { fail(e.message); }
  if (why) fail(own`${why}, setup ${named.setup}'s as ${at} on main names it, so the clone was removed. Mend: run it again from a clone of the core whose objects are whole (\`git fsck\`)`);
  console.log([`Made ${dest}: this clone's HEAD on a branch tools, its origin/main at ${commit}, setup ${named.setup}'s commit as ${at} on main names it, its tree checked there, with no remote.`,
    `Set each case from it: node ${path.join(dest, "scripts", "staged.mjs")} --set <case> <a new folder under the system's temporary folder> --at ${commit}`].join("\n"));
}

function checkFreeze(args) {
  const flags = args.filter(a => /^--(?:freeze|frozen)(?:=|$)/u.test(a));
  if (!flags.length) return;
  const mode = args.includes("--read") && args.includes("--revised")
    && !["--setup", "--line", "--staged", "--pick"].some(flag => args.includes(flag));
  const valid = args.includes("--blind")
    ? flags[0] === "--frozen" && /^[0-9a-f]{64}$/u.test(value(args, "--frozen"))
    : flags[0] === "--freeze" && !["--results", "--prices", "--check", "--seed"].some(flag => args.includes(flag));
  if (!mode || flags.length !== 1 || !valid) fail(own`invalid freeze options. Mend: use --read with --revised and either --freeze before work or --blind --seed <packet-seed> --frozen <receiver's SHA-256> at submission`);
}

function main(args) {
  checkFreeze(args);
  if (args.includes("--revised") && ["--lists", "--ops", "--pick", "--write-brief"].some(flag => args.includes(flag))) {
    fail(own`--revised selects setup records on main only. Mend: use it with --setup, --line, --staged or --read without a list or --write-brief`);
  }
  if (args.includes("--pick")) return pick(args);
  if (args.includes("--setup")) return setup(args);
  if (args.includes("--line")) return line(args);
  if (args.includes("--staged")) return staged(args);
  if (args.includes("--read")) return read(args);
  fail(own`no mode given. Mend: give --pick, --setup <pr>, --line <issue>, --staged <commit> or --read <folder> (the usage stands at the top of scripts/replay.mjs)`);
}

function read(args) {
  const repo = repoOf(), seed = value(args, "--seed"), check = value(args, "--check");
  if (args.includes("--lists")) fail(own`--lists is no option: each setup's list of changes is the one ${SETUPS_FILE} on main records. Mend: leave --lists out`);
  if (args.includes("--frozen") && (!seed || args.filter(a => /^--seed(?:=|$)/u.test(a)).length !== 1)) {
    fail(own`missing or duplicate packet seed. Mend: supply --seed once with the receiver's separate packet seed`);
  }
  if (args.includes("--seed") && !seed) fail(own`--seed takes a word. Mend: give the seed after --seed, or leave it out for a random one`);
  if (args.includes("--check") && !(check?.trim() && COMMAND.test(check))) fail(own`--check takes a command on one line. Mend: give the command that runs the checks, quoted, after --check, or leave it out for the quick check each replay's base names`);
  const given = flag => args.includes(flag) ? value(args, flag) ?? "" : null;
  return readMode(value(args, "--read"), { blind: args.includes("--blind"), seed, check, source: rootOrFail(), host: repo ? hostReader(repo, pages, runsReader(repo, pages)) : null,
    waves: revisedWaves(args, true), freeze: args.includes("--freeze"), frozen: given("--frozen"), results: given("--results"), prices: given("--prices") }, fail);
}

if (started(import.meta.url)) main(process.argv.slice(2));
