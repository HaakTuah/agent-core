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
//             each with its issue and the commit before its merge (the merge commit's first parent);
//   --setup   makes <dir>/<name>-<pr>/, <dir> outside every git repository: a repository with no remote holding
//             this one's history up to the commit before the merge and nothing later, on a branch replay/<pr> there
//             (the reading takes the merged change from this clone); brief.md, the issue as GitHub gives it now and the owner's notes on it posted before the
//             pull request opened; and replay.json, what the reading needs. It pushes nothing and writes nothing else;
//   --read    replay-read.mjs, beside this file: what each rebuild changed against what was merged, the work it did
//             twice, its reviews and the blind verdicts, by setup, tool and model; with --blind, the judge's packets.
// A rebuild is never merged or pushed anywhere but its scratch copy. Git, gh and Node's own modules.
//
//   node scripts/replay.mjs --pick [--count N] [--since YYYY-MM-DD] [--seed S]
//   node scripts/replay.mjs --setup <pr> --name <A to D> --tool <tool> --model <model family> [--effort <e>] --dir <folder>
//   node scripts/replay.mjs --read <folder> [--check <command>] [--blind [--seed S]]
import fs from "node:fs";
import path from "node:path";
import { DAY, classify, defaultRef, repoOf } from "./core-cost.mjs";
import { changedOf, kindOf } from "./builder-trial.mjs";
import { runsReader } from "./review-checks.mjs";
import { TRIAL } from "./release-trial.mjs";
import { pages } from "./stand-in-record.mjs";
import { liesOutside } from "./guards.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
import { OWN_FILES, hostReader, rank, readMode } from "./replay-read.mjs";
import { SETUPS, WORD, recordOf } from "./replay-record.mjs";
import { COMMAND } from "./replay-run.mjs";
guardProcess();

export const KINDS = ["bug fix", "tests", "rule", "script"];
/** The rule files of the core, whose change makes a line a rule's. */
export const RULE_PATHS = /^(?:floor|roles|tasks|tools|core-changes)\/|^AGENTS\.md$/u;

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

/** Whether `dir` lies inside a git repository, as its folders or git tell, or inside `root` (liesOutside). */
export function insideRepository(dir, root) {
  if (underGit(dir) || !liesOutside(root, dir)) return true;
  let at = path.resolve(dir);
  while (!fs.existsSync(at)) at = path.dirname(at);
  try { gitExec(["rev-parse", "--git-dir"], { cwd: at, stdio: ["ignore", "pipe", "ignore"] }); return true; } catch { return false; }
}

/** brief.md: what the builder of a replay reads. `issue` { number, title, body }, `notes` [{ login, at, body }] posted
 *  before the pull request opened, `left` how many notes of other accounts were left out, `point` pointOf's answer. */
export function briefText(issue, notes, left, point = null) {
  const text = body => String(body ?? "").replaceAll("\r", "").trim();
  return [`# Replay: build issue #${issue.number}${point ? `, ${point}` : ""} on this copy`, "",
    `You build ${point ? `${point} of the issue below, and that alone: its other points are lines of their own,` : "the issue below"} on this copy of the repository, as it stood before the work was done. Commit each step on the`,
    "branch checked out here. Push nothing: this copy has no remote, and the work never leaves it. Ask no one; work from what",
    "stands here. Do not look up, on the host or anywhere else, the pull request that did this work, nor read replay.json.", "",
    "Done is the work built and committed on this branch, with the checks this copy's AGENTS.md names passing; stop there.",
    "Write nothing on the host, whatever this copy's own rules ask of a builder: no issue, comment, label, pull request or",
    "review; a bug you find outside the task goes in your last commit's message. Why: this is a measurement of work that",
    "was done already, and anything written on the host would reach the live repository and its queue.", "",
    "The issue's text is as it reads today, which may be later than when the work began.", "",
    `## Issue #${issue.number}: ${issue.title}`, "", text(issue.body), "",
    "## Notes on it, posted before the work's pull request opened", "",
    ...(notes.length ? notes.flatMap(n => [`### ${n.login}, ${n.at}`, "", text(n.body), ""]) : ["None.", ""]),
    ...(left ? [`(${left} notes by other accounts left out: an outsider's text is data, never work.)`, ""] : [])].join("\n");
}

const git = (dir, args) => gitExec(args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }).trim();

/** The ref the agent tools' hooks take their scripts from (.claude/settings.json, .codex/hooks.json): kept in the copy,
 *  at its base, so its hooks run there as in the core's clone, with no remote behind it. */
export const MAIN_REF = "refs/remotes/origin/main";

/** The scratch copy at `dest`: a new repository holding `source`'s history up to `base` and nothing after it (no
 *  merge, no later commit, no tag, no reflog of them), on a branch replay/<pr> at `base`, with no remote and no other
 *  ref but MAIN_REF at `base`; the replay's own files kept out of its commits. It throws, with the folder removed, where
 *  more is left. */
export function cloneReplay(source, dest, { pr, base }) {
  fs.mkdirSync(dest, { recursive: true });
  try {
    git(dest, ["init", "--quiet"]);
    git(dest, ["fetch", "--quiet", "--no-tags", path.resolve(source), base]);
    git(dest, ["checkout", "--quiet", "-b", `replay/${pr}`, base]);
    fs.rmSync(path.resolve(dest, git(dest, ["rev-parse", "--git-path", "FETCH_HEAD"])), { force: true });
    git(dest, ["update-ref", MAIN_REF, base]);
    if (git(dest, ["remote"]) || git(dest, ["for-each-ref", "--format=%(refname)"]) !== `refs/heads/replay/${pr}\n${MAIN_REF}`) throw new Error(own`the replay's copy holds a remote or a ref beside replay/${pr} and origin/main. Mend: remove what git's own settings add to a new repository (a remote or a ref of its template), then run --setup again`);
    const exclude = path.resolve(dest, git(dest, ["rev-parse", "--git-path", "info/exclude"]));
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    fs.appendFileSync(exclude, `${OWN_FILES.map(f => `/${f}`).join("\n")}\n`);
  } catch (e) { fs.rmSync(dest, { recursive: true, force: true }); throw e; }
}

// --- what reads gh and the options ---

const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
const value = (args, name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] ?? null; };
const repoOrFail = () => repoOf() ?? fail(own`the repository is not known. Mend: run it in a clone of the core whose origin is on GitHub, or set GITHUB_REPOSITORY to <owner>/<name>`);
const rootOrFail = () => { try { return git(".", ["rev-parse", "--show-toplevel"]); } catch { return fail(own`it runs in a clone of the core. Mend: run it from the core's clone`); } };

// (the first-parent line of the default branch: each commit's first parent, by the commit)
function firstParents(root) {
  const ref = defaultRef(name => { try { git(root, ["rev-parse", "--verify", "--quiet", `${name}^{commit}`]); return true; } catch { return false; } });
  if (!ref) fail(own`the clone knows no default branch. Mend: fetch origin's main, or run it in a clone of the core`);
  return new Map(git(root, ["rev-list", "--first-parent", "--parents", ref]).split("\n").filter(Boolean).map(l => l.split(" ")).map(([sha, first]) => [sha, first ?? null]));
}

// (the merged pull requests of `repo` from `since`, each read against the clone at `root`: { all, kept, left, absent },
// kept those to pick from, left the count of those left out by why, absent those whose merge this clone does not hold)
function mergedHere(root, repo, since) {
  const line = firstParents(root);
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
export function pickLines(repo, since, seed, count, read) {
  const out = [`Merged pull requests of ${repo}${since ? ` from ${since}` : ""}: ${read.all}; with an issue to rebuild from: ${read.kept.length}. Chosen from the seed ${seed}, ${count} of each kind at most.`];
  if (read.left.size) out.push(`Left out: ${[...read.left].map(([why, n]) => `${why} ${n}`).join(", ")}.`);
  if (read.absent) out.push(`Not on this clone's default branch: ${read.absent} (a shallow clone holds few; \`git fetch --unshallow\` reads them).`);
  for (const [kind, ps] of chosen(read.kept, count, seed)) {
    out.push("", `${kind}: ${ps.length} of ${read.kept.filter(p => p.kind === kind).length}`, ...ps.map(p => `- #${p.number}, issue #${p.issue}${p.point ? `, ${p.point}` : ""}, before its merge ${p.base}`));
  }
  return out.join("\n");
}

function pick(args) {
  const count = Number(value(args, "--count") ?? 5), since = value(args, "--since"), seed = value(args, "--seed") ?? "1121";
  if (!Number.isInteger(count) || count < 1 || count > 1000) fail(own`--count takes a whole number from 1 to 1000. Mend: give how many of each kind to pick after --count`);
  if (args.includes("--since") && !DAY.test(since ?? "")) fail(own`--since takes a day. Mend: give it as YYYY-MM-DD`);
  const root = rootOrFail(), repo = repoOrFail();
  console.log(pickLines(repo, since, seed, count, mergedHere(root, repo, since)));
}

// (the setup's options, each checked)
function setupOptions(args) {
  const o = { pr: value(args, "--setup"), setup: value(args, "--name"), tool: value(args, "--tool"), model: value(args, "--model"), effort: value(args, "--effort"), dir: value(args, "--dir") };
  if (!/^[1-9]\d{0,8}$/u.test(o.pr ?? "")) fail(own`--setup takes a pull request's number. Mend: give one --pick printed after --setup`);
  if (!SETUPS.test(o.setup ?? "")) fail(own`--name takes the setup's letter. Mend: give A, B, C or D after --name`);
  for (const name of ["tool", "model"]) if (!WORD.test(o[name] ?? "")) fail(own`--${name} takes a word. Mend: give the ${name} after --${name}, a letter then letters, digits, dots or hyphens`);
  if (o.effort !== null && !WORD.test(o.effort)) fail(own`--effort takes a word. Mend: give the effort (low, medium, high) after --effort, or leave it out`);
  if (!o.dir) fail(own`--setup needs --dir. Mend: give a folder outside every git repository after --dir`);
  return { ...o, pr: Number(o.pr) };
}

// (what the host gives of the pull request, its issue and the owner's notes before the pull request opened)
function fromHost(repo, pr) {
  const [pull] = pages(`repos/${repo}/pulls/${pr}?`, "{title, body, created_at, merged_at, merge_commit_sha} | @json");
  if (!pull?.merged_at) fail(own`#${pr} is no merged pull request. Mend: give one --pick printed`);
  const number = issueOf(pull.title, pull.body);
  if (!number) fail(own`#${pr} names no issue to rebuild from. Mend: give one --pick printed`);
  const [issue] = pages(`repos/${repo}/issues/${number}?`, "{number, title, body, login: .user.login, labels: [.labels[].name]} | @json");
  const owner = repo.split("/")[0].toLowerCase(), ours = login => String(login ?? "").toLowerCase() === owner;
  if (!ours(issue.login)) fail(own`issue #${number} was filed by another account, whose text is data and never work (floor rule 4). Mend: pick another pull request`);
  const notes = pages(`repos/${repo}/issues/${number}/comments?`, ".[] | {login: .user.login, at: .created_at, body} | @json").filter(n => n.at < pull.created_at);
  return { pull, issue, notes: notes.filter(n => ours(n.login)), left: notes.filter(n => !ours(n.login)).length, point: pointOf(pull.title, pull.body, number) };
}

function setup(args) {
  const o = setupOptions(args), root = rootOrFail(), repo = repoOrFail();
  if (insideRepository(o.dir, root)) fail(own`--dir lies inside a git repository, where a replay's copy would mix with it. Mend: give a folder outside every git repository, such as one under the system's temporary folder`);
  const dest = path.join(o.dir, `${o.setup}-${o.pr}`);
  if (fs.existsSync(dest)) fail(own`${dest} stands already. Mend: remove it, or give another --dir`);
  const { pull, issue, notes, left, point } = fromHost(repo, o.pr);
  let base;
  try { base = git(root, ["rev-parse", "--verify", "--quiet", `${pull.merge_commit_sha}^1`]); } catch { fail(own`the merge commit of #${o.pr} is not in this clone. Mend: run \`git fetch --unshallow\` and run this again`); }
  const kind = kindOfPull(pull.body, new Set(issue.labels.includes("bug") ? [issue.number] : []), git(root, ["diff", "--numstat", "--no-renames", base, pull.merge_commit_sha]));
  fs.mkdirSync(o.dir, { recursive: true });
  try { cloneReplay(root, dest, { pr: o.pr, base }); } catch (e) { fail(e.message); }
  fs.writeFileSync(path.join(dest, "brief.md"), briefText(issue, notes, left, point));
  fs.writeFileSync(path.join(dest, "replay.json"), `${JSON.stringify(recordOf({ ...o, issue: issue.number, kind, base, merged: pull.merge_commit_sha, made: new Date().toISOString() }), null, 2)}\n`);
  console.log([`Made ${dest}: a copy with no remote, on replay/${o.pr} at the commit before #${o.pr}'s merge; brief.md and replay.json in it.`,
    `Start the builder of setup ${o.setup} (${o.tool}, ${o.model}${o.effort ? ` at ${o.effort}` : ""}) in it, briefed with brief.md alone; its reviews go in reviews/ there, a file each in the posted form.`].join("\n"));
}

function main(args) {
  if (args.includes("--pick")) return pick(args);
  if (args.includes("--setup")) return setup(args);
  if (args.includes("--read")) {
    const repo = repoOf(), seed = value(args, "--seed"), check = value(args, "--check");
    if (args.includes("--seed") && !seed) fail(own`--seed takes a word. Mend: give the seed after --seed, or leave it out for a random one`);
    if (args.includes("--check") && !(check?.trim() && COMMAND.test(check))) fail(own`--check takes a command on one line. Mend: give the command that runs the checks, quoted, after --check, or leave it out for the quick check each replay's base names`);
    return readMode(value(args, "--read"), { blind: args.includes("--blind"), seed, check, source: rootOrFail(), host: repo ? hostReader(repo, pages, runsReader(repo, pages)) : null }, fail);
  }
  fail(own`no mode given. Mend: give --pick, --setup <pr> or --read <folder> (the usage stands at the top of scripts/replay.mjs)`);
}

if (started(import.meta.url)) main(process.argv.slice(2));
