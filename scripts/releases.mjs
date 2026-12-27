// The core's releases (README.md, "How a project takes the core", point 1): a release is a tag `release-N` on a commit
// of the core's main, cut on the owner's word (core-changes/releases.md, "A release is cut on the owner's word"; release.mjs, beside
// this file). A project follows either the core's main or its releases: what its manifest's *follows* row says, and
// with no such row, main where its *owner's account* is the account the core is under, the releases where its owner is
// another, who then takes only what the core's owner chose to hand on. The sync and the core-moved check (sync.mjs,
// core-moved.mjs) ask here what a project follows, which release is the newest, and whether it asks a sync of the
// project at all (staysAt). Every function reads; none writes but fetchCore, into the empty folder it is given. Git,
// Node's own modules, and gh where no workflow's event says whose account holds the repository (hostAccount).
// Last line: yes
// Done: greenMain must hold commits without a passing push or with a scheduled or Windows check still held on them.
// A shallow or unverified core fetch, failed pin comparison or failed manifest history read
// must not decide an update, notice, reading or review exemption.
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE, OWNER } from "./core-address.mjs";
import { readCore } from "./core-path.mjs";
import { aCommit, aRepository, logged } from "./guards.mjs";
import { slotRows } from "./manifest-rows.mjs";
import { repoOf } from "./inbox.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { MODULES, THERE, leftOut } from "./reading.mjs";
import { NULL_DEVICE, elsewhere, guardProcess, guardedEnv } from "./revision.mjs";
import { gitExec, gitSync } from "./git-entry.mjs";
import { entries, notesAt, quietAt } from "./sync-notes.mjs";
import { LOOK, OWN, passed, checksAt } from "./main-checks.mjs";
export { OWN, CUT_JOB } from "./main-checks.mjs";
guardProcess();

const SHA = /^[0-9a-f]{40}$/;
// a release's name: the word and a whole number above zero, written without leading zeros
export const RELEASE = /^release-([1-9][0-9]{0,8})$/;
// the core's sync notes: what a sync asks of a project beyond the copy (sync-notes.mjs, beside this file)
export { NOTES } from "./sync-notes.mjs";
// The environment with none of git's own variables that point a command at another repository than the folder it is
// run in (revision.mjs's `elsewhere`): every call here and in release.mjs takes it, so each lands in the folder it names
// and nowhere else, whoever imports it.
export const plainEnv = () => Object.fromEntries(Object.entries(process.env).filter(([name]) => !elsewhere.test(name)));

// Read the original objects and their parents throughout a core history decision.
// Keep the repository's shallow boundary but ignore local grafts. Git for Windows
// warns on an empty path. Use the null device and turn off only the deprecation
// hint Git gives when it opens a graft file, even an empty one (#3362).
function historyOptions(options) {
  const env = { ...(options.env ?? plainEnv()) };
  for (const key of Object.keys(env)) if (/^GIT_((SHALLOW|GRAFT)_FILE|NO_REPLACE_OBJECTS)$/iu.test(key)) delete env[key];
  return { ...options, env: guardedEnv({ ...env, GIT_GRAFT_FILE: NULL_DEVICE, GIT_NO_REPLACE_OBJECTS: "1" },
    ["-c", "advice.graftFileDeprecated=false"]) };
}
export const coreGit = (args, options) => gitExec(args, historyOptions(options));

// Git in the bare repository at `dir`, which every call names outright (--git-dir), never finding it from the folder it
// runs in: git refuses that where its safe.bareRepository is `explicit`, as Git 3.0 makes it by default. Each script
// that makes such a repository (fetchCore, sync.mjs, pure-sync.mjs, release.mjs) reaches it through this alone.
export const inBare = (dir, args, options = {}) =>
  coreGit([`--git-dir=${dir}`, ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options });
// An archive git wrote (`input`), unpacked into the folder `dir`, which the caller has just made and which holds nothing yet, never a project's checkout. Tar is run in that folder and
// never given its path: GNU tar, as Git for Windows carries it, unquotes a backslash's escape in the path -C names
// (`kits\now`, a line's end), and Windows' own tar, which the PATH may find first, knows no --force-local (#1212).
// ("-f -": Windows' own reads a tape drive unless told to read its input.) Every script that unpacks an archive of the
// core's does it through this alone.
export const untar = (dir, input) => execFileSync("tar", ["-x", "-f", "-"], { cwd: dir, input });
const git = (args, dir) => inBare(dir, args).trim();
// The git folder of `dir`, a work tree or a bare repository alike, to hand inBare: a work tree's (`.git` in it, a
// folder or a linked work tree's file) as git itself gives it, found from that folder alone; else `dir`, the bare
// repository. Without it a work tree, such as a runner's checkout, is refused as no repository (#1544).
export const gitDirOf = dir => fs.existsSync(`${dir}/.git`)
  ? gitExec(["rev-parse", "--absolute-git-dir"], { cwd: dir, env: plainEnv(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
  : dir;
const holds = (args, dir) => { try { git(args, dir); return true; } catch { return false; } };

// A GitHub login: letters, digits and hyphens, as the row's form has it.
const LOGIN = /^[A-Za-z0-9-]+$/;

// The repository's own account as the host gives it, { login, type } (type "User" where a person holds it, as GitHub
// says), or null where it cannot be read: from the event GitHub's runner hands a workflow (GITHUB_EVENT_PATH), else
// asked of gh for `repo` (owner/name: GITHUB_REPOSITORY, else origin's address on github.com). It reads, and never
// guesses (tasks/rules.md, "What can be read is never asked or declared"; #481).
export function hostAccount(env = process.env, ask = args => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 })) {
  const said = o => (typeof o?.login === "string" && LOGIN.test(o.login) && typeof o?.type === "string" ? { login: o.login, type: o.type } : null);
  // (the event's own account, where the event is of the repository asked about: GITHUB_REPOSITORY, where it is set; the
  // runner's file read in its own folder, at most the mebibyte of an answer)
  try {
    const r = JSON.parse(ownText(env.GITHUB_EVENT_PATH, { root: path.dirname(env.GITHUB_EVENT_PATH) }))?.repository, o = said(r?.owner);
    if (o && (!env.GITHUB_REPOSITORY || String(r?.full_name ?? "").toLowerCase() === env.GITHUB_REPOSITORY.toLowerCase())) return o;
  } catch { /* (no event to read) */ }
  let repo = env.GITHUB_REPOSITORY;
  if (!repo) try { repo = repoOf(gitExec(["remote", "get-url", "origin"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); } catch { /* (no origin) */ }
  if (!aRepository(repo)) return null;
  try { return said(JSON.parse(ask(["api", `repos/${repo}`, "--jq", ".owner | {login, type}"]))); } catch { return null; }
}

// The manifest's *owner's account* (core.yml checks the row's form), or, with no such row at all, the repository's own
// account where the host says a person holds it (`host`: as hostAccount gives it, or a function that gives it, asked
// only where no row stands). Null where a row is there twice or in another form, or none is and an organisation, or
// nothing read, holds the repository: whose word counts is never guessed.
export function ownerOf(manifest, host = null) {
  // (the one row of its form decides, as before #481; with none, any row whose first cell names the owner's account,
  // however spelt, is still a row, which no host's answer is read past)
  const lines = String(manifest).split(/\r?\n/);
  const found = lines.map(l => /^\| \*owner's account\* \| `([A-Za-z0-9-]+)` \|$/.exec(l)?.[1]).filter(Boolean);
  if (found.length) return found.length === 1 ? found[0] : null;
  if (lines.some(l => /^\|[^|\n]*owner['’`]?s[ \t]+account[^|\n]*\|/i.test(l))) return null;
  const read = typeof host === "function" ? host() : host;
  return read?.type === "User" && LOGIN.test(read.login ?? "") ? read.login : null;
}

// hostAccount asked once, and only when called (as ownerOf calls it, where no row stands), saying through `say` what it
// read, so that a wrong reading is seen and a row written over it (#481).
export function hostSaid(say = console.log, read = hostAccount) {
  let held;
  return () => {
    if (held !== undefined) return held;
    held = read();
    say(held ? `read from the host: ${held.login}, ${held.type === "User" ? "a person's account" : `an account of the type ${logged(held.type)}`}, holds the repository; a row of core-manifest.md's slots says otherwise where it is wrong` : "read from the host: nothing, so whose account holds the repository is not known");
    return held;
  };
}

// What the project follows, "main" or "releases": its manifest's *follows* row (| *follows* | `releases` |), and with
// no such row, by whose project it is (its owner's account, read as ownerOf reads it with `host`). Null where the row
// is there twice or says anything else, or where there is no row and no one owner's account to go by: a script that
// gets null stops, and never guesses.
export function followsOf(manifest, host = null) {
  const rows = slotRows(manifest, "follows", { rejectLoose: true });
  if (rows.length > 1) return null;
  if (rows.length === 1) return /^`(main|releases)`$/.exec(rows[0].trim())?.[1] ?? null;
  const owner = ownerOf(manifest, host);
  if (owner === null) return null;
  return owner.toLowerCase() === OWNER.toLowerCase() ? "main" : "releases";
}

// The core's main and its release tags, with their history, fetched into the empty folder `dir`, so that which commit
// is past which can be told there. Tests substitute a local source for the core's address.
export function fetchCore(dir, url = `https://github.com/${CORE}`) {
  try {
    git(["init", "-q", "--bare", dir], dir);
    // Otherwise Git can skip refs from a shallow source and still succeed.
    // Record its boundary in this disposable repository so we can reject it.
    git(["fetch", "-q", "--no-tags", "--update-shallow", url, "+refs/heads/main:refs/heads/main", "+refs/tags/release-*:refs/tags/release-*"], dir);
  } catch (error) {
    if (error.refused) throw error;
    throw new ReleaseHistoryError(own`The core's history could not be fetched. Mend: check access to the core and try again.`);
  }
  requireFullHistory(dir);
}

function shallowCore(dir) {
  const depth = gitSync([`--git-dir=${dir}`, "rev-parse", "--is-shallow-repository"], historyOptions({ cwd: dir, encoding: "utf8" }));
  if (!answered(depth) || !["true\n", "false\n"].includes(depth.stdout)) throw unreadable("the fetched core");
  return depth.stdout === "true\n";
}

// A release reader can also be given an existing repository, without a fresh fetch.
function requireFullHistory(dir) {
  if (shallowCore(dir)) throw unreadable("the fetched core");
}

const ancestry = (older, newer) => ["merge-base", "--is-ancestor", older, newer];

// Whether the commit `older` is `newer` or one it came from; false too where either is no commit there.
export const past = (older, newer, dir) => SHA.test(older) && holds(ancestry(older, newer), dir);

// A listing can omit an unresolved ref. Only a confirmed absence permits fallback.
// Before Git 2.43 (--exists), check both the exact ref and the symbolic name.
export function absentRef(read, ref) {
  const result = read("show-ref", "--exists", ref);
  if (result.error || result.stdout) return false;
  if (result.status !== 129) return result.status === 2;
  return [["show-ref", "--verify", "--quiet"], ["symbolic-ref", "--quiet"]].every(args => {
    const probe = read(...args, ref);
    return probe.status === 1 && !probe.error && !probe.stdout && !probe.stderr;
  });
}

const projectGit = (args, encoding) => gitSync(args, {
  encoding, env: { ...plainEnv(), GIT_NO_LAZY_FETCH: "1" }, maxBuffer: 1 << 26,
  stdio: ["ignore", "pipe", "pipe"],
});
const projectRead = (...args) => projectGit(args, "utf8");
const answered = r => r.status === 0 && !r.error && !r.signal && !r.stderr.length;
const manifestError = () => new ReleaseHistoryError(own`Git could not read the history of core-manifest.md. Mend: restore the project's Git history in a complete clone and try again to check whether the project needs a whole reading.`);

// A project can have its first copy before its first commit. Check the exact
// branch: trimming whitespace or replacing invalid bytes can name another one.
function unbornBranch() {
  const head = projectGit(["symbolic-ref", "--quiet", "HEAD"], "buffer");
  if (!answered(head) || !isUtf8(head.stdout)) return false;
  const line = head.stdout.toString();
  if (!line.startsWith("refs/heads/") || !line.endsWith("\n") || line.includes("\0")) return false;
  const ref = line.slice(0, -1);
  const valid = projectRead("check-ref-format", ref);
  return answered(valid) && !valid.stdout && absentRef(projectRead, ref);
}

function manifestCommits(manifest, rev) {
  const log = projectRead("log", "--format=%H", "-n", "200", rev, "--", manifest);
  if (!answered(log)) {
    if (rev === "HEAD" && log.status === 128 && !log.error && !log.signal && unbornBranch()) return [];
    throw manifestError();
  }
  // Accept only complete records, including in a SHA-256 project.
  if (!/^(?:(?:[0-9a-f]{40}|[0-9a-f]{64})\n){0,200}$/u.test(log.stdout)) throw manifestError();
  return [rev, ...log.stdout.split("\n").slice(0, -1)];
}

function manifestPin(manifest, commit) {
  const found = projectRead("show", `${commit}:${manifest}`);
  if (answered(found)) return readCore(found.stdout).pin;
  // The path may be absent at HEAD or at a commit that deleted it.
  const entry = projectRead("ls-tree", "-z", "--name-only", commit, "--", manifest);
  if (answered(entry) && entry.stdout === "") return null;
  throw manifestError();
}

// The pins the manifest named before `pin`, read from the project's history at `rev` (the sync's HEAD, the proof's
// base), newest first, `rev` itself first: each other commit of the core's main, fetched to `dir`, that a "Core:" line
// of it named, the first the pin before. Their kits are how the one process, and the proof that renders it, know a file
// an earlier kit wrote and no sync since wrote again, as one before the process came (#1246, point 5).
export function pinsBefore(manifest, pin, dir, rev = "HEAD") {
  const pins = [];
  for (const c of manifestCommits(manifest, rev)) {
    const was = manifestPin(manifest, c);
    if (was && was !== pin && !pins.includes(was) && pinOnLine(was, "refs/heads/main", dir)) pins.push(was);
  }
  return pins;
}

export class ReleaseHistoryError extends Error {}
const unreadable = name => new ReleaseHistoryError(own`Git could not verify the history of ${name}. Mend: check that main and the release tags were fetched with their full history, then try again.`);

// Only an ordinary exit 1 can be a negative answer. Keep Git's own guard refusal and its mend intact.
function readHistory(dir, name, args) {
  try { return git(args, dir); }
  catch (e) {
    if (e.refused) throw e;
    if (args[0] === "merge-base" && (e.stderr || e.stdout)) throw unreadable(name);
    if (e.status === 1 && !e.signal && !e.code) return null;
    throw unreadable(name);
  }
}

// Both revisions are required. A negative answer here can authorise a write.
const projectPin = "the project pin";
export const pinAncestor = (older, newer, dir) =>
  readHistory(dir, projectPin, ancestry(older, newer)) !== null;

// A manifest can name an object the fetched core does not hold. Only Git's
// explicit answer excludes it. A failed lookup is not evidence of absence.
const objectTypes = ["cat-file", "--batch-check=%(objecttype)"];
function pinIsCommit(pin, type) {
  if (type === "commit\n") return true;
  if ([`${pin} missing\n`, "tree\n", "blob\n", "tag\n"].includes(type)) return false;
  throw unreadable(projectPin);
}

export function pinOnLine(pin, line, dir) {
  if (!SHA.test(pin)) return false;
  const result = gitSync([`--git-dir=${dir}`, ...objectTypes],
    historyOptions({ cwd: dir, encoding: "utf8", input: `${pin}\n` }));
  if (result.error || result.signal || result.status !== 0 || result.stderr) throw unreadable(projectPin);
  return pinIsCommit(pin, result.stdout) && pinAncestor(pin, line, dir);
}

// A supplied repository's commit graph can outlive the objects it describes.
// Both reports need evidence from the objects still available locally.
function suppliedRead(dir, args, input = "") {
  // Older Git ignores GIT_NO_LAZY_FETCH. Allow no transport to a promisor remote.
  const env = { ...plainEnv(), GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" };
  return gitSync([`--git-dir=${dir}`, "-c", "core.commitGraph=false", ...args],
    historyOptions({ cwd: dir, env, input, encoding: "utf8",
      timeout: 10000, killSignal: "SIGKILL", maxBuffer: MIB }));
}

// Revision parsing can substitute a different branch or tag for a missing main.
function suppliedMain(dir) {
  const ref = suppliedRead(dir, ["show-ref", "--verify", "--hash", "refs/heads/main"]);
  if (!answered(ref) || !/^[0-9a-f]{40}\n$/u.test(ref.stdout)) throw unreadable("the core's main");
  return ref.stdout.slice(0, -1);
}

function visibleAncestor(pin, tip, dir) {
  const types = suppliedRead(dir, objectTypes, `${tip}\n${pin}\n`);
  if (!answered(types) || !types.stdout.startsWith("commit\n")) throw unreadable(projectPin);
  if (!pinIsCommit(pin, types.stdout.slice("commit\n".length))) return false;
  const match = suppliedRead(dir, ancestry(pin, tip));
  if (match.error || match.signal || match.stdout || match.stderr || ![0, 1].includes(match.status)) throw unreadable(projectPin);
  return match.status === 0;
}

// Even a nonshallow repository can lack the line or a parent. Count reachable
// roots without reading their messages. In a shallow repository Git can list
// a cutoff as a root, so inspect the real parent lines in --header instead.
// At a true root the author follows the tree immediately.
function reachesOnlyRoots(line, dir) {
  const shallow = shallowCore(dir);
  const roots = suppliedRead(dir, ["rev-list", "--max-parents=0", shallow ? "--header" : "--count", line, "--"]);
  if (!answered(roots)) return false;
  const records = roots.stdout;
  if (!shallow) return /^[1-9][0-9]*\n$/u.test(records);
  return records.endsWith("\0") && records.slice(0, -1).split("\0")
    .every(record => /^[0-9a-f]{40}\ntree [0-9a-f]{40}\nauthor /u.test(record));
}

// A visible path proves ancestry. Excluding the pin requires readable
// history on the compared line, regardless of other branches.
export function pinInSuppliedHistory(pin, line, dir) {
  const tip = line === "refs/heads/main" ? suppliedMain(dir) : line;
  if (!SHA.test(tip) || !SHA.test(pin)) throw unreadable(projectPin);
  if (visibleAncestor(pin, tip, dir)) return true;
  if (!reachesOnlyRoots(tip, dir)) throw unreadable(projectPin);
  return false;
}

function releaseCommit(dir, name) {
  const ref = `refs/tags/${name}`;
  const sha = readHistory(dir, name, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  if (sha && SHA.test(sha)) return sha;
  // A failed commit lookup alone cannot distinguish a noncommit tag from a missing object.
  if (sha === null && ["tree", "blob"].includes(readHistory(dir, name, ["cat-file", "-t", `${ref}^{}`]))) return null;
  throw unreadable(name);
}

// Every tag there with a release's name, by its number, lowest first, with the commit it stands on: followed through
// to a commit however the tag was made (a tag of a tag too), so a release is never anything but a commit; null where
// it leads to none.
export function namedReleases(dir) {
  const tags = readHistory(dir, "the release tags", ["for-each-ref", "--format=%(refname:strip=2)", "refs/tags/"]);
  if (tags === null) throw unreadable("the release tags");
  return tags.split("\n")
    .map(name => ({ name, n: Number(RELEASE.exec(name)?.[1]) })).filter(r => Number.isSafeInteger(r.n))
    .map(r => ({ ...r, sha: releaseCommit(dir, r.name) }))
    .sort((a, b) => a.n - b.n);
}

// The releases in a repository that holds the core's main and its tags, the newest (the highest number) first. A tag
// counts only where its name is a release's, its commit is one of `line` (main, or another commit whose history is
// read, as adoption.mjs reads a commit measured), and it is at or past the release numbered before it: a tag on
// anything else, or one numbered high on an older commit by mistake, is no release, so the newest by number is always
// the newest in that history too. Unlike a project pin, each release's history must be readable.
export function releasesIn(dir, line = "refs/heads/main") {
  requireFullHistory(dir);
  const kept = [];
  for (const r of namedReleases(dir)) {
    if (!r.sha || readHistory(dir, r.name, ancestry(r.sha, line)) === null) continue;
    if (kept.length && readHistory(dir, r.name, ancestry(kept.at(-1).sha, r.sha)) === null) continue;
    kept.push(r);
  }
  return kept.reverse();
}

// The newest release there, with whether it is past the pin (`moved`: the project's copy is behind it), or null where
// the core has cut none. A pin at or past the newest release has nothing to take: a project never goes back.
export function newestRelease(pin, dir) {
  const [newest] = releasesIn(dir);
  return newest ? { ...newest, moved: newest.sha !== pin && pinOnLine(pin, newest.sha, dir) } : null;
}

// Whether a copy at `old` is older than the core's last two releases: a commit of main from before the second newest
// release, so that a sync from it jumps past two at least (tasks/core-reading.md, "A project is read against the core
// once, then for what each release changes"; #464). False where the core has cut fewer than two, or `old` is no
// commit of main there.
export function jumped(old, dir, releases = releasesIn(dir)) {
  const [, second] = releases;
  return !!second && pinOnLine(old, "refs/heads/main", dir) && !pinAncestor(second.sha, old, dir);
}

// A trial may reach further back than the usual search. Keep every newer first parent: a release job
// there may have tested the requested commit on Windows (#2613). One MiB of history, 40 digits and LF per SHA.
function mainCommits(repo, depth, trial) {
  if (trial !== "" && !aCommit(trial)) return [];
  const count = trial ? Math.floor(MIB / 41) : depth;
  const history = inBare(repo, ["rev-list", "--first-parent", "-n", String(count), "refs/heads/main"],
    trial ? { timeout: 30000, killSignal: "SIGKILL" } : {});
  const shas = history.trim().split("\n").filter(x => SHA.test(x));
  return trial ? shas.slice(0, shas.indexOf(trial) + 1) : shas;
}

// Following main (#733): newest of its last `depth` first parents whose push passed and whose scheduled and Windows checks
// passed where they ran (#2613). For a trial (#2023) only the requested SHA may stand. Allow five minutes for that
// reading. No such commit or no answer: null SHA.
// `dir` holds refs/heads/main in a bare repository or a work tree. Unreadable history throws.
export function greenMain(dir, ask = undefined, depth = 30, now = () => performance.now(), trial = "") {
  const until = trial ? now() + 300000 : Infinity;
  const repo = gitDirOf(dir), blocked = new Set();
  const shas = mainCommits(repo, depth, trial);
  const readGit = (args, timeout) => inBare(repo, args, { timeout, killSignal: "SIGKILL" });
  for (const [i, sha] of shas.entries()) {
    try {
      if (!checksAt(sha, { ask, now, readGit, held, blocked, until })) continue;
    } catch { return { sha: null, said: `the host could not be asked (gh signed in answers it) or the checks and their targets could not be read in time, so no commit is taken` }; }
    if (trial) {
      if (sha === trial) return { sha, said: `the requested commit of main at ${sha.slice(0, 7)} passed its checks` };
      continue;
    }
    return { sha, said: i === 0 ? `the core's main is at ${sha.slice(0, 7)}, its checks all passed` : `the core's main is at ${shas[0].slice(0, 7)}, whose checks have not all passed; the newest whose have is ${sha.slice(0, 7)}, ${i} commits back` };
  }
  if (trial) return { sha: null, said: "the requested commit could not be confirmed green on main" };
  return { sha: null, said: `none of the last ${shas.length} commits of the core's main has passed all its checks yet` };
}

// Why a release may not stand on a commit yet, each reason a line, from GitHub's list of the workflow runs that the
// push of that commit to main started (repos/<core>/actions/runs?head_sha=<sha>&branch=main&event=push); none where
// it may. It may where every such run has finished and passed, and at least one did more than skip: a run still going,
// one that failed or was cancelled, a list read only in part, and a commit no check has run on yet each hold it, so a
// release never stands on a commit whose checks the core's own main has not passed. Nothing is guessed: a list in any
// other form holds it too.
export function held(list, excludedPath = OWN) {
  const runs = list?.workflow_runs;
  if (!Array.isArray(runs) || !Number.isSafeInteger(list.total_count)) return ["the list of the checks on it could not be read"];
  if (list.total_count !== runs.length) return [`${list.total_count} runs stand on it and ${runs.length} were read`];
  const checks = runs.filter(r => r?.path !== excludedPath);
  const reasons = checks.filter(r => !passed(r)).map(r => `${r?.name ?? "a check"}: ${r?.status === "completed" ? r.conclusion : r?.status ?? "unreadable"}`);
  if (!reasons.length && !checks.some(r => r.conclusion === "success")) reasons.push("no check has passed on it yet");
  return reasons;
}

// A reason of held's for a run still going, not one that failed (merge-line.mjs, release-due.mjs).
export const going = r => /: (?:queued|in_progress|waiting|pending|requested)$/u.test(r);


// What taking the core from `old` to `pin` asks of a project beyond the copy: the entries the sync notes hold at `pin`
// and did not at `old`, each read whole, in a file or in the folder (a commit from before the notes gives every entry),
// or null where either commit cannot be read: never an all-clear.
export function asksBetween(old, pin, dir) {
  try {
    for (const rev of [old, pin]) git(["rev-parse", "--verify", "--quiet", `${rev}^{commit}`], dir);
    const at = rev => entries(notesAt(rev, args => inBare(dir, args)));
    const before = new Set(at(old));
    return at(pin).filter(l => !before.has(l));
  } catch { return null; }
}
// What the report a sync prints asks of a project (#1094): the entries asksBetween gives, but those whose step says it
// asks nothing of what stands, which stay in the notes and are counted: { asks, quiet }, or null where asksBetween is.
export function asksLeft(old, pin, dir) {
  const all = asksBetween(old, pin, dir);
  if (all === null) return null;
  const quiet = quietAt(pin, args => inBare(dir, args));
  return { asks: all.filter(l => !quiet.has(l)), quiet: all.filter(l => quiet.has(l)).length };
}

// The core's own files that no project reads (#342): its queue, and each of its workflows that no project can call,
// named one by one, never by a pattern (each has no workflow_call trigger and no starter-kit file names it:
// releases-test.mjs).
export const OWN_FILES = ["QUEUE.md", ".github/workflows/own-description.yml", LOOK, ".github/workflows/own-model-checks.yml",
  ".github/workflows/own-security-review.yml", ".github/workflows/own-security-review-start.yml", ".github/workflows/release.yml", ".github/workflows/size.yml",
  ".github/workflows/tests.yml"];

// What never matters to a project (#242; README.md, point 1): a list exact and short, never a guess. A module its
// manifest leaves out by kind or, in the old form, its "Modules:" line does not name and "Not taken:" does (one the list
// forgot matters, as does every one where the line says "all" or cannot be read), a test of the core's own scripts (which nothing a
// project runs names: releases-test.mjs), under tests/, which the copy leaves out, or under scripts/, where releases
// before #527 held them, the core's own issue forms, and OWN_FILES. Every other file of the core is something the
// project takes.
export function matters(file, manifest) {
  if (/^scripts\/[^/]+-test\.mjs$/.test(file) || file.startsWith("tests/") || file.startsWith(".github/ISSUE_TEMPLATE/") || OWN_FILES.includes(file)) return false;
  const module = [...MODULES, THERE].includes(file.slice(0, Math.max(0, file.lastIndexOf("/")))) && file.endsWith(".md") ? file.slice(file.lastIndexOf("/") + 1) : undefined;
  return !(module && leftOut(manifest).has(module));
}

// What of what the project takes changed from `old` to `pin` (each file, a removed or renamed one by both its names),
// or null where the change cannot be read: never an all-clear.
export function takenBetween(old, pin, manifest, dir) {
  let files;
  try { files = inBare(dir, ["diff", "--name-only", "--no-renames", "-z", old, pin]).split("\0").filter(Boolean); } catch { return null; }
  return files.filter(f => matters(f, manifest));
}

// Whether a project that follows the releases stays at its pin, the newest release asking no sync of it (#242): its pin
// is the release just before the newest, and nothing it takes changed between the two. One release at most is passed
// over: the upgrade test proves a sync from each of the last two (upgrade-test.mjs), so a project that stayed syncs at
// the next release, whatever that one changes. In doubt it syncs.
export function staysAt(pin, manifest, dir) {
  const [newest, before] = releasesIn(dir);
  if (!newest || before?.sha !== pin || newest.sha === pin) return false;
  return takenBetween(pin, newest.sha, manifest, dir)?.length === 0;
}
