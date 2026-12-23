// Last line: yes. The final automated comparison of caps and marks runs with --raise.
// Done: reject unreadable or inconsistent limits, raises over one KB and raises without a counted "Leanness check:" answer.
// The caps on the core's rules (README.md, "Two layers"): what a role reads at its start stays under that role's cap,
// so a new rule there replaces text rather than adding to it (core archive 134 and 234; #304). A role's start is what
// the reading script gives for it (reading.mjs, beside this file): the floor's security.md, the role's own file under
// roles/ and the files that names, with every module a tool's session reads at its start (a builder's own part), and
// here the core's own AGENTS.md, which CLAUDE.md imports, so that every session reads it at its start (#1202); a file
// read only when a task calls for it is held instead by the reviews' "content put where its readers must read past it"
// (roles/shared/review-guidelines.md; core archive 201). A cap keeps the rules lean and decides nothing else: no rule
// is moved, cut short or left out to fit, and a change that honest trimming gives no room for raises that role's cap in
// the same pull request, saying why, once a fresh session has read all the rules for room and found too little
// (core-changes/rules.md, "The size caps keep the rules lean and decide nothing else"; core archive 179 and 181). That
// session's answer stands in the pull request as a comment that opens "Leanness check:"
// (roles/shared/review-guidelines.md, "A mark on what every session reads"), and with --raise this script fails a pull
// request that raises a cap or mark and has no such comment from an account the security-review check counts
// (review-writers.mjs's counted: the repository's owner, or a person whose rights the host gives as letting them
// write, read by the size workflow for those who posted one), and one that raises it by more than one step. It holds
// that the comment is there, not what it says, when it was written or that a fresh session wrote it: whether the
// session found too little room stays with the reviews, as does any change to this check itself and the first cap of a
// role that had none. A start or the queue past its cap fails a pull request only where its own change grows it there,
// against the base; where the default branch itself stands past one, since pull requests that each fitted merged
// together, it is a task, never a red: a warning here, and an issue the scheduled look keeps (`due`, which look.mjs
// reads; #750, point 6). The size workflow (.github/workflows/size.yml) runs the raise twice: the default branch's
// version, from the base's own copy before any of the pull request's code runs, reads the head's file as text alone, so
// that no change to this file decides whether the raise its text sets has its answer; and the pull request's version,
// as itself, which holds that the caps its text sets are those it runs with. What caps the head's code really holds the
// rules to, and its count of each role's start, stay its own and its reviews'. Run from this repository's root by the
// size workflow; git and Node's own modules only.
//
//   node scripts/size.mjs [--base <revision>]              what each role reads at its start, against its cap, and
//                                                          the queue against its own mark; with --base, the pull
//                                                          request's base, a start or the queue that this change
//                                                          grows past its cap fails, and one past it there already
//                                                          that it does not grow is a warning, as with no base
//   node scripts/size.mjs --raise <base> <comments> [<rights> [<head>]]
//                                                          a raise has its leanness check: <base>, this file as the
//                                                          pull request's base holds it; <comments>, the pull
//                                                          request's comments as GitHub's API gives them; <rights>,
//                                                          the host's answers on the rights of those who posted one;
//                                                          <head>, this file as the pull request would merge it, read
//                                                          as text, its caps those the text sets (left out, this
//                                                          file itself, its caps those it runs with); OWNER, the
//                                                          repository's owner's login
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { counted as bytesOf, sizeOf } from "./file-size.mjs";
import { gather, library, real, reading } from "./reading.mjs";
import { counted as countedBy, writersOf } from "./review-writers.mjs";
import { asText, logged, opener, reportRules } from "./guards.mjs";
import { guard, named } from "./mend.mjs";
import { MIB, coreText, readOwn } from "./own-read.mjs";
import { guardProcess, REVISION as BASE_FORM, SAFE } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { coreFiles } from "./kit-skills.mjs";
import { ownText } from "./own-read.mjs";
import { projectStart } from "./project-start.mjs";
guardProcess();

// Each role's cap, a whole number of KB: one line a role, spelled exactly so. The record of each cap's raises, with its
// leanness check's numbers, stands in scripts/size-raises.md; whoever raises a cap adds its entry there.
export const CAPS = {
  builder: 33 * 1024,
  design: 34 * 1024,
  orchestrator: 51 * 1024,
  adviser: 37 * 1024,
  reviewer: 29 * 1024,
  "stand-in": 22 * 1024,
  auditor: 20 * 1024,
};
// The core's *progress file*, read at every session's start here, held to a mark of its own, below the general mark a
// project's size marks give each such file (roles/shared/inbox.md, "The progress file holds order only"; core archive 216):
// set at its first trim, as each project sets its own. For raises see scripts/size-raises.md.
// A pull request that grows the queue past it, or lowers it below the queue, fails (#750, point 6).
export const QUEUE = { file: "QUEUE.md", mark: 7 * 1024 };
// The core's own AGENTS.md, counted in every role's start here, and its share of every role's cap: each role's start is
// held to its line in CAPS and this mark together, so that the file every session reads takes room once, in every start
// alike (#1202). Its first mark, the whole KB next above the file once most of its rules moved to core-changes/, stands
// with the reviews, as a role's first cap does; a raise of it is held as a role's is, one step with its leanness check's
// answer. A whole number of KB, spelled exactly so.
export const AGENTS = { file: "AGENTS.md", mark: 18 * 1024 };
// The core's part of a project builder's start, as project-start.mjs counts it, held to a mark of its own (#2265, point
// 1; #1909): the owner's word sets it at 20 KB, which the pull requests of that point reach in steps, each setting it at
// the whole KB next above what it leaves. A whole number of KB, spelled exactly so.
export const PROJECT = { what: "the core's part of a project builder's start", mark: 39 * 1024 };
// A role's cap, its line in CAPS with AGENTS.md's share where its start counts that file.
export const capOf = (role, agents = true) => CAPS[role] === undefined ? undefined : CAPS[role] + (agents ? AGENTS.mark : 0);
// Mark identifiers cannot collide with the lower-case role names, even if PROJECT.what changes.
const markNames = { QUEUE: QUEUE.file, PROJECT: PROJECT.what };
const nameOf = role => markNames[role] ?? (role === AGENTS.file ? `${AGENTS.file}'s share of every role's start` : `the role ${role}`);
const WRITERS = ["OWNER", "MEMBER", "COLLABORATOR"]; // GitHub's own word for who wrote a comment, not the comment's
const ANSWER = /^(?:\*\*)?Leanness check:/u;

// The files a role reads at its start, in the core at `dir`, by their paths there: what the reading script gives for
// the role, each module a tool's session reads at its start, and AGENTS.md where it stands there. Null where the role
// has no file.
export const counted = (role, dir = ".") => startIn(library(dir, ""), role, fs.existsSync(`${dir}/${AGENTS.file}`));
function startIn(lib, role, agents = false) {
  const got = reading(lib, { role });
  if (got.error) return null;
  const parts = Object.entries(lib.modules).filter(([, w]) => w?.start && (w.tools.length || w.others.length)).map(([f]) => f);
  return [...new Set([...got.start, ...parts, ...(agents ? [AGENTS.file] : [])])];
}

// What each role reads at its start, the queue and a project builder's start come to at a revision of this repository,
// read from git: { role: bytes }, with the queue under QUEUE.file and the start under PROJECT.what. Null where the
// revision is not named as one or git cannot read it, so that the caller fails.
export async function sizesAt(revision) {
  if (!BASE_FORM.test(String(revision ?? ""))) return null;
  const show = f => { try { return gitExec([...SAFE, "show", `${revision}:${f}`], { stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 26 }); } catch { return null; } };
  try { gitExec([...SAFE, "rev-parse", "--verify", "--quiet", `${revision}^{commit}`], { stdio: "ignore" }); } catch { return null; }
  const list = folder => { try { return gitExec([...SAFE, "ls-tree", "--name-only", `${revision}:${folder}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(f => f.endsWith(".md")).sort().map(f => `${folder}/${f}`); } catch { return []; } };
  const lib = gather(f => show(f)?.toString("utf8") ?? null, list), size = f => { const b = show(f); return b === null ? 0 : bytesOf(b); };
  const sizes = { [QUEUE.file]: size(QUEUE.file) }, agents = show(AGENTS.file) !== null;
  for (const role of Object.values(lib.roles).map(r => r.name)) sizes[role] = (startIn(lib, role, agents) ?? []).reduce((sum, f) => sum + size(f), 0);
  sizes[PROJECT.what] = await projectAt(show, list);
  return sizes;
}

// A project builder's start at a revision, counted by that revision's own code: its scripts/project-start.mjs and the
// scripts that imports, written from git (`show(file)`, a Buffer or null) to a scratch folder and loaded from there, so
// that a change to the count's own code (the descriptions, what is imported, the hook's line) is measured against what
// the base's code counted, not against the base read by the head's (#2265, point 1). Where the revision holds no such
// script, this file's own count reads it. `list(folder)` gives a folder's Markdown files at the revision.
const IMPORTED = /\b(?:from|import) "(\.{1,2}\/[^"\n]+)"/gu;
export async function projectAt(show, list) {
  const text = f => show(f)?.toString("utf8") ?? null;
  if (show("scripts/project-start.mjs") === null) return projectStart(text, list)?.total ?? 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "start-"));
  try {
    const seen = new Set(["scripts/project-start.mjs"]), todo = [...seen];
    while (todo.length) {
      const file = todo.shift(), body = show(file);
      if (body === null) continue;
      fs.mkdirSync(path.join(dir, path.posix.dirname(file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), body);
      for (const [, to] of body.toString("utf8").matchAll(IMPORTED)) {
        const next = path.posix.normalize(path.posix.join(path.posix.dirname(file), to));
        if (next.startsWith("scripts/") && !seen.has(next)) { seen.add(next); todo.push(next); }
      }
    }
    const { projectStart: count } = await import(pathToFileURL(path.join(dir, "scripts", "project-start.mjs")).href);
    return count(text, list)?.total ?? 0;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Each mark has its own history. Older revisions may predate one or both.
const QUEUE_MARK = /^export const QUEUE = \{ file: "QUEUE\.md", mark: ([1-9][0-9]{0,5}) \* 1024 \};\r?$/m;
const PROJECT_MARK = /^export const PROJECT = \{ what: "[^"\n]*", mark: ([1-9][0-9]{0,5}) \* 1024 \};\r?$/m;
function marksOf(text) {
  const found = {};
  for (const [line, name] of text.matchAll(/^export const (QUEUE|PROJECT)\b.*$/gm)) {
    const match = (name === "QUEUE" ? QUEUE_MARK : PROJECT_MARK).exec(line);
    if (!match || name in found) return null;
    found[name] = Number(match[1]) * 1024;
  }
  return found;
}

// A revision's marks and each role's cap with AGENTS.md's share where it counts.
export function capsAt(revision) {
  if (!BASE_FORM.test(String(revision ?? ""))) return {};
  let text;
  try { text = gitExec([...SAFE, "show", `${revision}:scripts/size.mjs`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return {}; }
  let held = true;
  try { gitExec([...SAFE, "cat-file", "-e", `${revision}:${AGENTS.file}`], { stdio: "ignore" }); } catch { held = false; }
  const mark = QUEUE_MARK.exec(text), project = PROJECT_MARK.exec(text), { [AGENTS.file]: set = 0, ...caps } = capsOf(text) ?? {}, share = held ? set : 0;
  return { ...Object.fromEntries(Object.entries(caps).map(([role, cap]) => [role, cap + share])), ...(mark ? { [QUEUE.file]: Number(mark[1]) * 1024 } : {}),
    ...(project ? { [PROJECT.what]: Number(project[1]) * 1024 } : {}) };
}
// The roles the core has a file for, at `dir`.
export const rolesAt = (dir = ".") => Object.values(library(dir, "").roles).map(r => r.name);

// The caps a version of this file sets, in bytes, read from its text, { role: bytes }: the one block that sets CAPS,
// a line a role, each a whole number of KB, spelled exactly as above; or, of a version from before each role had its
// own, the one line that set CAP, read as the builder's (with `export` before it or, as it stood at first, without).
// Null where there is no one such block or line, or both: a caller that gets null fails, and never guesses.
const ONE = /^(?:export )?const CAP = ([1-9][0-9]{0,5}) \* 1024;\r?$/m;
// (AGENTS.md's share, where the version sets one, under its file's name: one line, spelled as AGENTS spells it)
const SHARE = /^export const AGENTS = \{ file: "AGENTS\.md", mark: ([1-9][0-9]{0,5}) \* 1024 \};\r?$/gm;
export function capsOf(text) {
  if (typeof text !== "string") return null;
  const blocks = [...text.matchAll(/^export const CAPS = \{\r?\n((?:  (?:[a-z][a-z0-9-]*|"[a-z][a-z0-9-]*"): [1-9][0-9]{0,5} \* 1024,\r?\n)+)\};\r?$/gm)];
  const one = [...text.matchAll(/^(?:export )?const CAP = ([1-9][0-9]{0,5}) \* 1024;\r?$/gm)];
  if (blocks.length + one.length !== 1) return null;
  if (one.length) return { builder: Number(one[0][1]) * 1024 };
  const share = [...text.matchAll(SHARE)];
  if (share.length > 1) return null;
  const caps = share.length ? { [AGENTS.file]: Number(share[0][1]) * 1024 } : {};
  for (const m of blocks[0][1].matchAll(/^  "?([a-z][a-z0-9-]*)"?: ([1-9][0-9]{0,5}) \* 1024,\r?$/gm)) {
    if (m[1] in caps) return null;
    caps[m[1]] = Number(m[2]) * 1024;
  }
  return caps;
}

// Whether the comments of a pull request, as GitHub's API gives them (a list, or a list of pages), hold a leanness
// check's answer: a comment that opens with it, from the owner, a member or a collaborator, by GitHub's own word, whose
// account `whose` counts (a function of a comment's user, as whoseOf gives it; none, where it is not given).
export function answered(comments, whose = () => false) {
  return (Array.isArray(comments) ? comments.flat() : []).some(c => c !== null && typeof c === "object"
    && WRITERS.includes(c.author_association) && typeof c.body === "string" && ANSWER.test(c.body) && whose(c.user) === true);
}
// Whose answer counts: the repository's owner (`owner`, a login) and the people the host's answers on rights
// (`rights`, as review-writers.mjs's writersOf reads them) let write.
export const whoseOf = (owner, rights) => countedBy({ base: { repo: { owner: { login: owner } } } }, [], writersOf(rights));

// What is wrong with a pull request's raise of a cap, as one line; null where nothing is: no cap is raised, or one is
// raised one step and the raise has its answer. `base` and `head` are this file's text at the pull request's base and
// as it would merge, and `running` the caps the head's script really holds the rules to: where the block read from its
// text says another (a look-alike block in a comment, the real one spelled otherwise), the text is not trusted and the
// check fails. A role the base gives no cap is at its first cap: no raise against the one cap of before, which counted
// no role but the builder; against a base with a cap a role, no raise up to the smallest cap that base holds, and above
// it a raise that needs its answer, so that a role's file given another name takes no room its old name had not.
// AGENTS.md's share is held so too, its first mark against the smallest role's cap (#1202).
export function raised(base, head, comments, running, whose = () => false) {
  return comparison(base, head, comments, running, whose).wrong;
}

// Only comparable caps can fire the size rule. An unreadable or untrusted block still stops the check.
function comparison(base, head, comments, running, whose, liveMarks) {
  const from = capsOf(base), to = capsOf(head);
  const sorted = caps => JSON.stringify(Object.entries(caps).sort());
  if (to === null || running === null || (running !== undefined && sorted(to) !== sorted(running))) return { wrong: own`scripts/size.mjs: its block that sets CAPS is not the one block the check reads, or does not set the caps the script runs with. Mend: write it as export const CAPS = {, then a line a role as   <role>: <KB> * 1024, and }; with nothing else that sets CAPS or CAP` };
  if (from === null) return { wrong: own`the base's scripts/size.mjs has no block that sets CAPS, nor the one line that set CAP, as the check reads them, so whether this pull request raises a cap cannot be told. Mend: bring the branch up to date with main, whose scripts/size.mjs sets them so, and run the check again` };
  const prior = marksOf(base), next = marksOf(head);
  if (!prior || !next || Object.keys(prior).some(key => !(key in next)) || (liveMarks && sorted(liveMarks) !== sorted(next)))
    return { wrong: own`scripts/size.mjs: QUEUE or PROJECT is missing, unreadable, repeated or differs from its running mark. Mend: keep each existing declaration once, as on main, with its mark written as <KB> * 1024 and no other assignment` };
  const limits = { ...from, ...prior }, proposed = { ...to, ...next };
  const wrong = capProblem(base, limits, proposed, comments, whose);
  return { from: limits, to: running ? { ...running, ...next } : proposed, wrong };
}

function capProblem(base, from, to, comments, whose) {
  const least = Math.min(...Object.entries(from).filter(([r]) => r !== AGENTS.file && !(r in markNames)).map(([, c]) => c));
  for (const [role, cap] of Object.entries(to)) {
    const was = from[role];
    if (was === undefined) {
      if (role in markNames || ONE.test(base) || cap <= least || answered(comments, whose)) continue;
      return own`scripts/size.mjs: ${nameOf(role)}, new here, takes a first cap of ${cap} bytes, above the smallest the base holds (${least}), and the pull request has no comment that opens "Leanness check:" from the owner or a person the host lets write. Mend: have a fresh session read what the role reads at its start for room, post its answer from such an account in a comment that opens "Leanness check:", and run this check again; or set its cap at ${least / 1024} * 1024 or under`;
    }
    if (cap <= was) continue;
    if (cap - was !== 1024) return own`scripts/size.mjs: the cap of ${nameOf(role)} rises from ${was} to ${cap} bytes, more than one step. Mend: set it to ${was / 1024 + 1} * 1024, one step of a whole KB, or leave it and trim the text without changing its meaning`;
    if (!answered(comments, whose)) return own`scripts/size.mjs: the cap of ${nameOf(role)} rises from ${was} to ${cap} bytes, and the pull request has no comment that opens "Leanness check:" from the owner or a person the host lets write. Mend: have a fresh session read all the rules for room (for a queue raise, read the whole queue), post its answer from such an account in a comment that opens "Leanness check:", and run this check again; or leave the cap and trim the text without changing its meaning`;
  }
  return null;
}

const SIZE = "core-changes/rules.md: The size caps keep the rules lean and decide nothing else";
const ROLE = "tasks/roles.md: A file for each role";

// (a file the workflow names, read in its own folder: the comments and the rights, answers of the host's, to its 64 MB)
const given = (file, bound = MIB) => readOwn(file, { root: path.dirname(file), bound });
function raise(baseFile, commentsFile, rightsFile, headFile) {
  let base = null, comments = null, rights = [], head = null;
  try { base = given(baseFile); comments = JSON.parse(given(commentsFile, 64 * MIB)); } catch { /* (said below) */ }
  // (rights that cannot be read let no one write: the owner's answer still counts)
  try { if (rightsFile) rights = JSON.parse(given(rightsFile, 64 * MIB)); } catch { rights = []; }
  try { head = headFile === undefined ? coreText("scripts/size.mjs") : given(headFile); } catch { /* (said below) */ }
  if (comments === null || head === null) { reportRules([]); console.error(own`FAIL: the base's size.mjs, the pull request's comments or the head's size.mjs could not be read. Mend: name them, readable: node ${named(import.meta.url)} --raise <base> <comments, as JSON> [<rights> [<head>]]`); return 1; }
  const running = headFile === undefined ? { ...CAPS, [AGENTS.file]: AGENTS.mark } : undefined;
  const liveMarks = running && { QUEUE: QUEUE.mark, PROJECT: PROJECT.mark };
  const { wrong, from, to } = comparison(base, head, comments, running, whoseOf(process.env.OWNER, rights), liveMarks);
  if (wrong) { reportRules(from ? [SIZE] : []); console.error(asText(`FAIL: ${wrong}`)); return 1; }
  const up = Object.keys(to).filter(r => from[r] !== undefined && from[r] < to[r]).map(r => markNames[r] ?? r);
  console.log(up.length ? `ok   the cap of ${up.join(", ")} rises one step, and the pull request holds a leanness check's answer` : "ok   no role's cap is raised and neither mark rises");
  return 0;
}
// One role's start against its cap: { total, wrong }, wrong the failure with its mend where the start cannot be counted.
function startOf(role, roles, previousTotal, previousCap) {
  const files = roles.includes(role) ? counted(role) : null, cap = capOf(role, files?.includes(AGENTS.file));
  if (files === null) return { key: ROLE, wrong: own`scripts/size.mjs gives the role ${role} a cap, and roles/ holds no file for it. Mend: take its line out of CAPS, or put its file back` };
  if (cap === undefined) return { key: ROLE, wrong: own`the role ${role} has no cap. Mend: give it a line in CAPS of scripts/size.mjs, the whole KB next above what it reads at its start, and say so in the pull request` };
  const missing = files.filter(f => !fs.existsSync(f));
  if (missing.length) return { wrong: own`what the role ${role} reads at its start cannot be counted: ${missing.join(", ")}. Mend: put back the file moved or taken out, or name it as it now stands in roles/${role}.md` };
  // (each counted only as a regular file of the checkout's own, no link on its way: reading.mjs)
  const odd = files.filter(f => real(".", f) !== "file");
  if (odd.length) return { wrong: notFile(odd, `what the role ${role} reads at its start`) };
  const total = files.reduce((sum, f) => sum + sizeOf(f), 0);
  if (total !== previousTotal || cap !== previousCap || total > cap) {
    console.log(asText(`what the role ${role} reads at its start (${files.join(", ")}): ${total} bytes of ${cap}${files.includes(AGENTS.file) ? ` (${CAPS[role]} its own, ${AGENTS.mark} ${AGENTS.file}'s share)` : ""}`));
  }
  return { total, cap };
}

// The failure for files that stand as no regular file of the checkout's own (a link, a device, a folder), which are not
// counted.
const notFile = (files, what) => own`${what} cannot be counted: ${files.join(", ")} ${files.length === 1 ? "is" : "are"} no regular file of the checkout's own. Mend: put the file itself in its place, and run the check again`;

const TRIM = {
  // (on one line, so the failure, written as text alone, still ends with the mend the tag recorded: own-mend.mjs)
  role: "say the rules this pull request changes in fewer words and trim what is said twice; raise the role's cap by one KB only once a fresh session "
    + "has read all the rules for room and found too little, its answer posted in a comment that opens \"Leanness check:\".",
  queue: "take out each finished line, and any note, which belongs in the description of its line's pull request: the file holds what is next and nothing done.",
  project: "say the rules of the files a project's start imports in fewer words and trim what is said twice, and keep each module's opening sentence to when it is read.",
};

// What is past its cap, each { what, total, cap, kind }: kind "role", "queue" or "project", a project builder's start. `wrong` gathers what cannot be counted.
function measured(roles, wrong, keys = [], base, caps) {
  const out = [];
  if (base) console.log("When role byte counts and caps match the base, only overages are shown. Run node scripts/size.mjs for all roles.");
  for (const role of [...new Set([...roles, ...Object.keys(CAPS)])]) {
    const got = startOf(role, roles, base?.[role], caps?.[role]);
    if (got.key) keys.push(got.key);
    if (got.wrong) wrong.push(got.wrong);
    else out.push({ what: role, total: got.total, cap: got.cap, kind: "role", said: `what the role ${role} reads at its start` });
  }
  if (real(".", QUEUE.file) !== "file") { wrong.push(notFile([QUEUE.file], "the queue")); return out.filter(m => m.total > m.cap); }
  const queue = sizeOf(QUEUE.file);
  console.log(`the queue (${QUEUE.file}): ${queue} bytes of its mark, ${QUEUE.mark}`);
  out.push({ what: QUEUE.file, total: queue, cap: QUEUE.mark, kind: "queue", said: QUEUE.file });
  const core = coreFiles(".", ownText), project = core && projectStart(core.read, core.list);
  if (!project) { wrong.push(own`${PROJECT.what} cannot be counted: a template of setup/template/ or a file it imports is not here. Mend: put back what was moved or taken out, or name it as it now stands`); return out.filter(m => m.total > m.cap); }
  console.log(`${PROJECT.what} (${project.files.join(", ")}; the skills' list, ${project.skills}; the start hook's line, ${project.hook}): ${project.total} bytes of its mark, ${PROJECT.mark}`);
  out.push({ what: PROJECT.what, total: project.total, cap: PROJECT.mark, kind: "project", said: PROJECT.what });
  return out.filter(m => m.total > m.cap);
}

// What a pull request or the default branch makes of each start or the queue past its cap: { fail, task }. Against
// `base` ({ role or QUEUE.file: bytes }) and the caps it set (`caps`, the same form), one this change grows past its
// cap fails, and so does one past a cap this change lowered; one past it at the base already that the change neither
// grows nor lowers the cap of, and any where no base is told, is a task (#750, point 6).
export function judged(over, base = null, caps = {}) {
  const fail = [], task = [];
  for (const m of over) {
    const was = base?.[m.what] ?? 0, by = m.total - m.cap, had = caps[m.what];
    if (base && had !== undefined && m.cap < had) fail.push(own`${m.said} is ${by} bytes over its ${m.kind === "role" ? "cap" : "mark"}, which this change lowers from ${had / 1024} KB to ${m.cap / 1024} KB. Mend: set it back to ${had / 1024} * 1024, the base's ${m.kind === "role" ? "cap" : "mark"}, in scripts/size.mjs, or trim what stands to fit under the lower one in the same pull request`);
    else if (base && m.total > was) fail.push(own`${m.said} is ${by} bytes over its ${m.kind === "project" ? "mark" : "cap"}${was > m.cap ? `, ${m.total - was} of them this change's own` : ""}. Mend: ${TRIM[m.kind]}`);
    else task.push(`${m.said} is ${by} bytes over its ${m.kind === "project" ? "mark" : "cap"}${base ? ", as it stood before this change, which does not grow it" : ""}`);
  }
  return { fail, task };
}

// The issue the scheduled look keeps while what a role reads at its start, or the queue, stands past its cap on the
// default branch (look.mjs, its readers of what is due): in the core alone, where no manifest stands; a body of null,
// once nothing stands past one, closes it. Counted at the root it is run from.
export const DUE_TITLE = "What a role reads at its start passes its cap";
export function due({ manifest }) {
  if (manifest !== null || !fs.existsSync("roles") || !fs.existsSync(QUEUE.file)) return null;
  const log = console.log, wrong = [];
  console.log = () => {};
  let over;
  try { over = measured(rolesAt(), wrong); } finally { console.log = log; }
  const { task } = judged(over);
  if (!task.length) return { title: DUE_TITLE, body: null };
  return { title: DUE_TITLE, body: [`Pull requests that each fitted merged together and took the default branch past a cap (\`node scripts/size.mjs\`; core-changes/rules.md, "The size caps keep the rules lean and decide nothing else"). A task to trim, which fails no pull request: say the rules in fewer words and trim what is said twice, the role's cap raised one KB only as that rule says.`, "", ...task.map(t => `- ${t}.`)].join("\n") };
}

async function main([flag, baseFile, commentsFile, rightsFile, headFile]) {
  if (flag === "--raise") return raise(baseFile, commentsFile, rightsFile, headFile);
  const roles = rolesAt();
  if (!roles.length || !fs.existsSync(QUEUE.file)) { reportRules([]); console.error(own`FAIL: what each role reads at its start cannot be counted: ${roles.length ? QUEUE.file : "roles/"} is not here. Mend: run it from the core's root, where roles/ and ${QUEUE.file} stand, or put back what was moved or taken out`); return 1; }
  if (flag !== undefined && flag !== "--base") { reportRules([]); console.error(own`FAIL: ${flag} is no option of this check. Mend: run node scripts/size.mjs, with --base <the pull request's base> on a pull request, or --raise <base> <comments> [<rights> [<head>]]`); return 1; }
  const base = flag === "--base" ? await sizesAt(baseFile) : null;
  if (flag === "--base" && base === null) { reportRules([]); console.error(own`FAIL: git cannot read the base ${baseFile ?? "(none named)"}. Mend: name a revision git holds here (the workflow fetches the merge commit's parents: HEAD^1)`); return 1; }
  const wrong = [], keys = [], caps = base ? capsAt(baseFile) : {};
  const result = judged(measured(roles, wrong, keys, base, caps), base, caps);
  return report(result, wrong, keys);
}

// Give each counted breach and each failed measurement its mend, and only the rules that fired.
function report({ fail, task }, wrong, keys) {
  // (each role's and file's name in a line as text alone, a pull request's to choose; #1348)
  for (const t of task) console.log(`${opener("warning")}${logged(t)}, which fails nothing: a task to trim, which the scheduled look keeps as the issue "${DUE_TITLE}"`);
  for (const w of [...wrong, ...fail]) console.error(asText(`FAIL: ${w}`));
  if (fail.length) keys.push(SIZE);
  if (!wrong.length && !fail.length) return 0;
  reportRules(keys);
  return 1;
}

if (guard(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
