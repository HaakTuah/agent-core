// The reading-size check ("Read little" and "Split by meaning" in roles/shared/how-to-work.md), for every project that takes
// the core, measured on every PR. Its marks are the project's *size marks*, a JSON file (its SECURITY.md names it under
// rule 3, among the checks on the work), and it fails:
//   - when a file every session reads ("read") is past its mark (about 20 KB, "each"; one past that has a mark of its
//     own, its size: when the file shrinks, the mark comes down with it), or the project's own among them total past
//     "total" (the core's copy under core/, which the core's check holds to the core's tree, is left out: the core's
//     own cap, scripts/size.mjs there, holds what of it every session reads, so that no sync fails a project over what
//     the core grew, the core's core-changes/projects.md, "Nothing locks a project"; where "total" leaves room above the
//     project's own files for more than half that copy, a note gives the mark to set);
//   - when "past" lists a file no longer past "split" (about 50 KB);
//   - when "reports" names where the project keeps its reports (paths, as "skip" does; #460, point 5) and a file there
//     past the split mark is not in the baseline beside the config (reports-baseline.json), has grown or shrunk from its
//     size there, or is listed but no longer past the mark or tracked; the baseline only shrinks against the base and is
//     never deleted. Where none stands yet, such a file is noted only. --write-reports writes it, then only lowers it.
// A file past "split" that the PR changes asks how a split lets someone read less (tasks/cleaning.md, "Size asks"; #469),
// noted and never failed (#1413, point 6), unless "past" answers it, as { "mark", "why" }: a mark it has not grown a
// quarter past, and why it stays whole or the issue of its split (a line of a mark alone that stood on the base answers
// it until the file grows past it); the scheduled look keeps each such question as a task (look-split.mjs, beside this
// file; the judgement, split-mark.mjs). The copy of the core (core/, changed only by a sync PR), the paths under
// "skip" (such as the archive: dated records, added to by every merge) and binary files are not counted.
// A PR that crosses a mark moves the mark in the config only as roles/shared/review-guidelines.md says ("A mark on what
// every session reads", and "What blocks"). The PR's changes are those against SIZES_BASE (set by the copies workflow,
// .github/workflows/copies.yml, which runs this), else where HEAD left origin/main; in CI that is HEAD^1, the first
// parent of the PR's merge commit, given as a commit (scripts/checks.mjs; #1217): the base's tip as GitHub made that
// merge, so a run after the base moves on counts its new changes too. Node's own modules only.
// A file's size is its bytes without each carriage return before a line feed (file-size.mjs, beside this file), so it
// is the same on a machine where git converts line endings on checkout as on GitHub.
// It checks the project it lies in (core/scripts/ there), whatever the directory it is started from; the config's own
// path is read from that directory.
//
// Last line: yes
// Done: reject a malformed config, invalid "read" entries, breaches of reading marks or the reports
// baseline, and stale "past" entries. Known moves of untracked core paths and split questions are notices.
//
//   node core/scripts/reading-size.mjs <config> [--write-reports]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coreItself, floorCopy, copyOf, projectAt } from "./core-path.mjs";
import { sizeOf as size } from "./file-size.mjs";
import { asText, firstLink, leadsOut, linkedOut, logged, parseBounded } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { ownText } from "./own-read.mjs";
import { ASK, entryFor, markOf, unanswered } from "./split-mark.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { movedFiles } from "./moved.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

// (a listing of the tracked paths grows with the project: 256 MB, not Node's default 1 MB; #1204)
const git = args => gitExec(args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const MARKS = process.argv[2];
if (!MARKS) { console.error(ownMend`FAIL: no config was named. Mend: name it: node <the core's path, core/ as a rule>scripts/reading-size.mjs <config>`); process.exit(1); }
let marks;
if (linkedOut(MARKS)) { console.error(asText(ownMend`FAIL: ${MARKS} leads out of the project, or nowhere${firstLink(MARKS) ? `, through the link ${firstLink(MARKS)}` : ""}, so it is not read. Mend: make ${MARKS} a regular file of the project's own, reached through no link that leads out of it`)); process.exit(1); }
try { marks = parseBounded(ownText(MARKS, { bound: 1 << 26 }) ?? ""); } catch (e) { console.error(ownMend`FAIL: ${MARKS} could not be read as JSON (${String(e.message).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]/gu, "?")}). Mend: name the config the copies workflow is given, and write it as JSON`); process.exit(1); }
if (!marks || typeof marks !== "object" || Array.isArray(marks)) marks = {}; // (JSON's null, a list or a value alone: the form below refuses it)
const num = v => Number.isInteger(v) && v > 0, obj = o => o && typeof o === "object" && !Array.isArray(o), nums = o => obj(o) && Object.values(o).every(num);
// (a line of "past": a mark alone, as written before it took a why, or { "mark", "why" })
const line = v => num(v) || (obj(v) && num(v.mark) && (v.why === undefined || typeof v.why === "string"));
const shape = [num(marks.each), nums(marks.read), num(marks.total), num(marks.split), marks.past === undefined || (obj(marks.past) && Object.values(marks.past).every(line)),
  marks.skip === undefined || Array.isArray(marks.skip) && marks.skip.every(s => typeof s === "string" && s.length),
  marks.reports === undefined || Array.isArray(marks.reports) && marks.reports.every(s => typeof s === "string" && s.length)];
if (shape.includes(false)) {
  console.error(ownMend`FAIL: ${MARKS} is not in the form the check reads. Mend: write it to hold "each", "total" and "split" (byte counts), "read" (each file to its mark), and, if it needs them, "past" (each file to { "mark": its byte count, "why": why it stays whole }), "skip" and "reports" (paths)`);
  process.exit(1);
}
marks.past ??= {};
// (the config's path from where it was named, read on the base after the move below; as the file system spells it, since git names a folder by its long name where the shell gave a short one, as on Windows)
const real = p => { try { return fs.realpathSync.native(p); } catch { return p; } };
const MARKS_AT = real(path.resolve(MARKS));
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
process.chdir(projectAt(process.cwd()).root || git(["rev-parse", "--show-toplevel"]).trim()); // (a carried core's project too: core-path.mjs)
// (a submodule's files too, at their paths from here: a library that carries the core brings its copy so; core-path.mjs)
let tracked;
try { tracked = new Set(git(["ls-files", "-z", "--recurse-submodules"]).split("\0").filter(Boolean)); }
catch (e) { console.error(ownMend`FAIL: ${logged(`git could not list the tracked paths (${e.code ?? String(e.message).split("\n")[0]})`)}. Mend: run \`git ls-files\` here and mend what it reports (an unreadable index, a submodule not set up, more paths than the 256 MB the check reads), then run this again`); process.exit(1); }
const kb = n => (n / 1024).toFixed(1);
// (the core's copy at the manifest's path, and the floor's own copy a repository whose core a library carries keeps:
// kinds/repositories.md; core-path.mjs)
// (none in the core's own repository, whatever manifest stands at its root: core-path.mjs's coreItself)
const ofCore = coreItself(".") ? [] : [copyOf("."), ...[floorCopy(".")].filter(Boolean)];
const skip = [...ofCore, ...(marks.skip ?? [])];
const fail = [], notes = [], asked = [];
// (the sync's step writes exact moves only once the sync merges: note an old path without failing it, naming a
// replacement only where the step can write one; #2472, #2566)
const copy = ofCore[0], moved = copy ? movedFiles() : new Map();

// the files every session reads; their total, the project's own alone (the core's copy left out)
const counted = [], SHOWN = 5;
let total = 0, core = 0, missing = 0;
for (const [f, mark] of Object.entries(marks.read)) {
  if (!tracked.has(f)) {
    const file = copy && f.startsWith(copy) ? moved.get(f.slice(copy.length)) : undefined;
    if (file === undefined) {
      // Count every miss, but build and record only a few examples of the same mend (#2806).
      missing++;
      if (missing <= SHOWN) fail.push(ownMend`${f.length > 512 ? f.slice(0, 512) + "…" : f} is listed under "read" in ${MARKS} but is no tracked file. Mend: in ${MARKS}, name it as it now stands, or take it out where no session reads it`);
    } else if (file === null) notes.push(ownMend`${f} is listed under "read" in ${MARKS}, but its rules now stand in several files, so it is not counted and fails nothing. Mend: name the files every session now reads in its place, each with its own mark`);
    else {
      const to = `${copy}${file}`;
      notes.push(ownMend`${f} is listed under "read" in ${MARKS} at a path the core's rules left, now ${to}, so it is not counted and fails nothing. Mend: name it ${to} there, as the sync's step does once the sync merges`);
    }
    continue;
  }
  // (a device, a pipe or a folder, or a link to one, is never read: a device can be endless, and a pipe never ends; nor
  // is a link that leads out of the project, to no file of its own; #446)
  if (leadsOut(".", f) || !fs.statSync(f, { throwIfNoEntry: false })?.isFile()) { fail.push(ownMend`${f} is listed under "read" in ${MARKS} but is no regular file of the project's own (a folder, a device, a pipe, a link to one, or a link that leads out of the project), which no session reads. Mend: make it a file of the project's own, or take it out of "read" in ${MARKS}`); continue; }
  const n = size(f);
  counted.push(`${f} ${kb(n)} KB`);
  if (ofCore.some(p => f.startsWith(p))) core += n; else total += n;
  if (n > mark) fail.push(ownMend`${f} is ${n} bytes, past its mark of ${mark}. Mend: make it smaller, moving what no session needs at every start to a file read when needed; or, once a fresh session that wrote none of it has read the project's own such files whole for more to trim and found too little, raise its mark in ${MARKS}`);
  else if (mark > marks.each && n < mark) fail.push(ownMend`${f} has shrunk to ${n} bytes. Mend: lower its mark in ${MARKS} from ${mark} to ${Math.max(n, marks.each)}`);
}
if (missing > SHOWN) fail.push(ownMend`${missing - SHOWN} more untracked path${missing - SHOWN === 1 ? "" : "s"} under "read" in ${MARKS}. Mend: compare the paths with \`git ls-files --recurse-submodules\`, correct each name or remove it where no session reads it`);
// (a total that leaves room above the project's own files for more than half of what the core's copy every session
// reads comes to, as one set when it counted that copy does however the core grew since: said, with the mark to set
// in one step, never failed. The mark takes that copy off as often as the room holds it, keeping what room is left,
// and is never below a KB above the project's own files, as the starter kit writes one)
const least = (Math.ceil(total / 1024) + 1) * 1024;
const over = marks.total - total - core / 2;
const to = core && over > 0 ? Math.max(marks.total - Math.ceil(over / core) * core, least) : marks.total;
if (to < marks.total) notes.push(`the total in ${MARKS}, ${marks.total}, leaves ${marks.total - total} bytes of room above the project's own files, more than half what the core's copy every session reads comes to (${core}), which the core's own cap holds: set it to ${to} (core/setup/sync-notes.md, 14 November 2026)`);
if (total > marks.total) fail.push(ownMend`the project's own files every session reads total ${total} bytes, past their mark of ${marks.total}. Mend: make them smaller, moving what no session needs at every start to a file read when needed; or, once a fresh session that wrote none of it has read the project's own such files whole for more to trim and found too little, raise the total in ${MARKS}`);

// Step 0: files past the split mark that the PR changes
// (a file is read to be counted only where its bytes on disk are past the mark: counted, it is never larger)
// (a link that leads out of the project is none of its own, and is never read: #446; nor is any link, a folder, a device
// or a pipe, as lstat finds them, a link's file being counted as itself where it is tracked; of a regular file only
// the first 8,000 bytes are read to tell whether it is binary)
const regularOwn = f => { try { const st = fs.lstatSync(f); return st.isFile() && !leadsOut(".", f) ? st : null; } catch { return null; } };
const big = [...tracked].filter(f => !skip.some(s => f.startsWith(s)) && regularOwn(f)?.size > marks.split
  && ownText(f, { head: 8000, bytes: true, linked: false })?.includes(0) === false && size(f) > marks.split);
// The reports ("reports" in the config): each file of those paths past the split mark, by its size, against the baseline.
const WRITE = process.argv.slice(3).includes("--write-reports"), up = f => f.split(path.sep).join("/");
const BASELINE = up(path.relative(real(process.cwd()), path.join(path.dirname(MARKS_AT), "reports-baseline.json")));
const WRITER = `node ${up(path.relative(process.cwd(), fileURLToPath(import.meta.url)))} ${MARKS} --write-reports`;
const formed = b => obj(b) && nums(b.listed), sizes = Object.create(null); // (report to size, past the mark)
const own = (o, k) => Object.hasOwn(o, k);
let reportNotes = null, listed = null, there = false; // (the notes' count before the report notes, null where the report notes' block did not run (a baseline stands, or a failure came first); the baseline's list, null where none stands; whether its file does)
if (!marks.reports) {
  if (WRITE) { console.error(ownMend`FAIL: --write-reports needs "reports" in ${MARKS}. Mend: list the paths of the project's reports there, or leave the flag out`); process.exit(1); }
} else {
  const earlier = fail.length, mark = `${marks.split}-byte mark of a report`;
  for (const f of [...tracked].sort()) {
    if (marks.reports.some(s => f.startsWith(s)) && !ofCore.some(s => f.startsWith(s)) && regularOwn(f)?.size > marks.split && ownText(f, { head: 8000, bytes: true, linked: false })?.includes(0) === false && size(f) > marks.split) sizes[f] = size(f);
  }
  try { there = fs.lstatSync(BASELINE, { throwIfNoEntry: false }) !== undefined; } catch { there = true; } // (refused below)
  if (BASELINE.startsWith("../") || !there && leadsOut(".", BASELINE)) fail.push(ownMend`the baseline of the reports, ${BASELINE}, lies outside the project or behind a link out. Mend: keep ${MARKS} inside the project, where it is written beside it`);
  else if (there) {
    let b;
    try { b = fs.lstatSync(BASELINE).isFile() && !leadsOut(".", BASELINE) ? parseBounded(ownText(BASELINE, { bound: 1 << 26 }) ?? "") : undefined; } catch { b = undefined; }
    if (formed(b)) listed = b.listed;
    else fail.push(ownMend`${BASELINE} is no plain file of the project's own holding { "listed": { "<a report>": <its bytes> } }. Mend: take it back (git checkout origin/main -- ${BASELINE}), or delete it and write it again with ${WRITER}`);
  }
  if (WRITE) {
    if (fail.length > earlier) { for (const x of fail.slice(earlier)) console.error(asText(`FAIL: ${x}`)); process.exit(1); }
    const next = Object.create(null); // (the first lists each report past the mark; after it a size only lowers, none joins)
    for (const f of Object.keys(sizes)) if (listed === null) next[f] = sizes[f]; else if (own(listed, f)) next[f] = Math.min(listed[f], sizes[f]);
    try { fs.mkdirSync(path.dirname(BASELINE), { recursive: true }); fs.writeFileSync(BASELINE, `${JSON.stringify({ listed: next }, null, 2)}\n`); }
    catch (e) { console.error(ownMend`FAIL: ${logged(`${BASELINE} could not be written (${e.code ?? String(e.message).split("\n")[0]})`)}. Mend: make it a file of the project's own that can be written`); process.exit(1); }
    console.log(asText(`ok   ${BASELINE}: ${Object.keys(next).length} report(s) listed${listed === null ? ", the first baseline" : ""}`));
    process.exit(0);
  }
  if (listed === null && !fail.length) {
    reportNotes = notes.length;
    for (const f of Object.keys(sizes).slice(0, SHOWN)) notes.push(ownMend`${f} is ${sizes[f]} bytes, past the ${mark}, and ${BASELINE} is not there yet, which fails nothing. Mend: write it with ${WRITER} and commit it`);
    if (Object.keys(sizes).length > SHOWN) notes.push(`${Object.keys(sizes).length - SHOWN} more reports are past it`);
  } else if (listed !== null) {
    for (const [f, n] of Object.entries(sizes)) {
      if (!own(listed, f)) fail.push(ownMend`${f} is ${n} bytes, past the ${mark} and not in the baseline. Mend: make it smaller, or split it into dated reports under the mark`);
      else if (n > listed[f]) fail.push(ownMend`${f} is ${n} bytes, past the ${listed[f]} the baseline holds. Mend: make it smaller than that, moving what was added to another report`);
      else if (n < listed[f]) fail.push(ownMend`${f} has shrunk to ${n} bytes. Mend: lower its size in ${BASELINE} with ${WRITER}`);
    }
    for (const f of Object.keys(listed)) if (!own(sizes, f)) fail.push(ownMend`${f} is listed in ${BASELINE} but is ${tracked.has(f) ? `no report past ${marks.split} bytes now` : "no tracked file"}. Mend: take it out of the baseline with ${WRITER}`);
  }
}
let base = process.env.SIZES_BASE;
if (!base) try { base = git(["merge-base", "origin/main", "HEAD"]).trim(); } catch { base = ""; }
if (base) {
  // (a submodule's files show here only as its path: one changed by moving the library is not seen as changed)
  let changed;
  try { changed = new Set(git(["diff", "--name-only", "-z", base]).split("\0")); } catch (e) { if (e.code === "ENOBUFS") { console.error(ownMend`FAIL: git could not read the changed paths: more than the 256 MB the check reads. Mend: split the pull request, or bring its branch up to date with the default branch, then run this again`); process.exit(1); } console.error(ownMend`FAIL: ${base} is not a commit here. Mend: fetch it (git fetch origin ${base}), or set SIZES_BASE to the pull request's base`); process.exit(1); }
  // (the base's own lines of "past", where its config can be read there: a line the base did not hold is this PR's)
  let basePast = {};
  try { const was = JSON.parse(git(["show", `${base}:${path.relative(real(process.cwd()), MARKS_AT).split(path.sep).join("/")}`])); if (was?.past && typeof was.past === "object") basePast = was.past; } catch { /* (no config on the base: every line is this PR's) */ }
  // (the baseline only shrinks)
  if (marks.reports && (listed || !there)) {
    let was = null;
    try { const b = JSON.parse(git(["show", `${base}:${BASELINE}`])); if (formed(b)) was = b.listed; } catch { /* (none on the base: this PR's first) */ }
    if (was && !listed) { fail.push(ownMend`${BASELINE} is not there, and the base's lists ${Object.keys(was).length} report(s). Mend: take it back (git checkout ${base} -- ${BASELINE}); it is never deleted`); if (reportNotes !== null) notes.splice(reportNotes); }
    else if (was) for (const [f, n] of Object.entries(listed)) {
      if (!Object.hasOwn(was, f)) fail.push(ownMend`${BASELINE} lists ${f}, which the base's baseline does not. Mend: take it out, and make the report smaller`);
      else if (n > was[f]) fail.push(ownMend`${BASELINE} lists ${f} at ${n} bytes, past the ${was[f]} the base's baseline holds. Mend: put it back at ${was[f]} or lower`);
    }
  }
  // (each changed file whose question stands is noted, never failed: the scheduled look keeps it as a task, as it keeps
  // a cap the default branch stands past; #1413, point 6)
  for (const f of big.filter(f => changed.has(f))) {
    const at = marks.past[f], n = size(f), was = markOf(basePast[f]), why = unanswered(n, at, basePast[f] === at);
    if (why) { asked.push(f); notes.push(ownMend`${f} is ${n} bytes, past the ${marks.split}-byte mark, and this PR changes it, which fails nothing: ${why}. Mend: ${ASK} ${entryFor(n)}, here or later; until then the scheduled look keeps it as a task`); }
    else if (Number.isInteger(at)) notes.push(`${f} is listed under "past" in ${MARKS} with a mark alone: when next you change its line, write it as ${entryFor(n)} (core/tasks/cleaning.md, "Size asks")`);
    else if (Number.isInteger(was) && markOf(at) > was) notes.push(`${f}: this PR raises its mark under "past" in ${MARKS} from ${was} to ${markOf(at)}, so the question is asked again: the reviews read that its why still holds (core/tasks/cleaning.md, "Size asks")`);
  }
} else notes.push("no base to compare with (set SIZES_BASE), so the files past the split mark were not checked for changes");
for (const f of Object.keys(marks.past)) if (!big.includes(f)) fail.push(ownMend`${MARKS} lists ${f} under "past", but it is not past ${marks.split} bytes now. Mend: take it out of "past"`);

// (each line as text alone: a file's name in it is the pull request's; #1348)
for (const n of notes) console.log(asText(`note ${n}`));
for (const x of fail) console.error(asText(`FAIL: ${x}`));
if (fail.length) process.exit(1);
const past = base ? `${big.length} file${big.length === 1 ? "" : "s"}; unanswered split questions here: ${asked.length}` : big.join(", ") || "none";
console.log(asText(`ok   read by every session: ${counted.join(", ") || "none"}; the project's own ${kb(total)} of ${kb(marks.total)} KB. `
  + `Past ${kb(marks.split)} KB: ${past}`
  + (marks.reports ? `; reports past it: ${Object.keys(sizes).length}` : "")));
