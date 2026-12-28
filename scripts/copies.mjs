// The copies check ("One fact, one place" in the core's roles/shared/how-to-work.md): fails when the same run of code (8
// lines that are more than brackets, 240 characters at least) or of the rule files' prose (12 words) stands in two
// places, except verified references to one section or where the baseline lists every window in as many places.
// Old copies are removed over time and never added to. A listed window gone or in fewer places fails too, so the
// baseline only shrinks, save a listed window that went with an entry file the starter kit wrote for one tool alone
// and a sync took out of a project that uses no such tool: the core's text, noted and failing nothing, which --write
// drops (copies-kit.mjs, beside this file; #2370). A copy may move (cut from one place, pasted in another), since its places do not grow: moving
// is how a fact reaches its better home. Against the base the config holds too: the baseline stays at the base's path,
// and every file the base's config, and the base's SECURITY.md where it is asked, read is read still, as the same kind,
// one renamed by its new name, or by the file that took in most of its lines (#348, #371, #434); a path may be
// added; and a config moved, with the call that names it, is held to the one the base called (#370). It also lists the near-copies, the runs of code that match once names and numbers are set aside, and fails
// none of them. Node's own modules, and the schemas' checker (schemas.mjs) for its config's shape, which where the core's
// packages cannot be installed it leaves unchecked, saying so, so the check needs no install step. It runs from the project's
// root, whatever the directory it is started from.
// A run of code that stands in a test (the config's "tests") and in a file that is none is reported as a kind of its own, a copy of
// product code in a test, which fails as any new copy does (copies-tests.mjs, beside this file; #460, point 3).
// The files an agent tool takes its instructions from are rule files too, read since #405 (rule-files.mjs, `toolFiles`),
// and a project may hold copies in them from before. Nothing locks a project (core-changes/projects.md of the core): until the
// baseline lists it, a copy in one of those files that the pull request's base held, in as many places, is noted and
// fails nothing, as is every such copy where there is no base to read against (a push to main); one the base did not
// hold fails. --tools lists those copies alone. The starter's empty code list now reads tracked Rust
// sources. --rust may list their old windows once, proved against the pull request's base (#3392).
//
// Last line: yes
// Done: refuse disallowed new copies, newly repeated values, and changes that weaken the baseline or file coverage.
// In a project, require a valid pin for the running kit and a byte-for-byte match for every file in an exempted copy.
//
//   node core/scripts/copies.mjs <config>            the check
//   node core/scripts/copies.mjs <config> --write    lower the baseline to what still stands (it never adds a copy)
//   node core/scripts/copies.mjs <config> --rust     adopt only the starter's old Rust copies, proved against the base
//   node core/scripts/copies.mjs <config> --tools    list in the baseline the copies in an agent tool's files, and
//                                                    lower the rest as --write does
//   node core/scripts/copies.mjs <config> --first    write the first baseline, the copies and the values written twice
//                                                    that stand when a project takes the check; only where no baseline
//                                                    exists yet, or, where one holds no "values" yet, that list alone
//
// The config, a JSON file the project keeps (its *copies check* slot names it), says what is checked: "baseline", the
// baseline's path; "code" and "prose", lists of git pathspecs (":!" leaves a path out); and "proseFromSecurity": true
// to add the project's rule files: those floor rule 3 names, those its SECURITY.md adds, and an agent tool's
// (rule-files.mjs, beside it); "tests", git pathspecs of the files that are tests, and "twice", each value written in two
// files to why both must hold it, for the part that reads a value too short for these runs, a pin or a pattern
// (copies-values.mjs, beside it, which says what it reads and fails).
import "./whole-output.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isUtf8 } from "node:buffer";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { RETRIED } from "./removal-retries.mjs";
import { firstLink, inProject, leadsOut, linkedOut, logged, parseBounded } from "./guards.mjs";
import { placeAt, readAt, ruleFiles, toolFiles } from "./rule-files.mjs";
import { whole } from "./core-owned.mjs";
import { readBlobs } from "./blobs.mjs";
import { MANIFEST, projectAt, readCore, underCopy } from "./core-path.mjs";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { keysOf, shapeFaults } from "./schemas.mjs";
import { didNotRun, installed } from "./packages.mjs";
import { anchorsOf, markdownNow, pointersIn, sectionIn } from "./markdown.mjs";
import { uncommented } from "./yaml-keys.mjs";
import { listForm, listNow, valuesTwice } from "./copies-values.mjs";
import { readPaths } from "./git-paths.mjs";
import { completedKinds, rustAllowance, rustCoverage, rustFiles, rustTracked, starterRust, UNKNOWN_RUST } from "./copies-rust.mjs";
import { rustSource } from "./rust-files.mjs";
import { KIND as TEST_KIND, MEND as TEST_MEND, ofTest, standing, testFiles } from "./copies-tests.mjs";
import { guard } from "./mend.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { stepOutput } from "./step-output.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

// Where the core stands from the root, so a mend names the path a session types: "core/" in a project, nothing in the
// core's own repository, which runs the check on itself (AGENTS.md of the core, "The core abides by its own rules").
// (git says it, as the path from the root to this folder, so no spelling of a path, such as Windows' short names,
// can differ)
const fail = msg => { console.error(`FAIL: ${logged(msg)}`); process.exit(1); };
const HERE = fileURLToPath(new URL(".", import.meta.url));
// (the project's root, a project's whose library carries its core in a submodule included: core-path.mjs)
const where = projectAt(HERE);
if (!where.root) fail(own`copies.mjs stands in no git work tree, and the check reads the files git lists. Mend: run the script that stands in the repository's clone (core/scripts/copies.mjs in a project)`);
const ROOT = where.root, CORE = where.prefix.replace(/scripts\/$/u, "");
const SELF = `node ${CORE}scripts/copies.mjs`, TEMPLATE = `${CORE}setup/template/copies.json.tmpl`;
const git = args => gitExec(args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] });
const configPath = process.argv.slice(2).find(a => !a.startsWith("--"));
if (!configPath) fail(own`no config was named. Mend: name it: ${SELF} <config> [--write | --tools | --first | --rust]`);
// (the config's path from the root, as git names it at the base: git says it, as it says the root, so no spelling of a
// path can differ, and unquoted, -z, so a name outside plain ASCII is the name itself; for a config git does not list
// yet, both folders are made real first (the config's own name kept, a link it is stays the project's), since on Windows git names the root by its long name where Node may name a
// temporary folder by its short one, RUNNER~1, and a path made relative from one to the other leads out of the root)
const real = p => { try { return fs.realpathSync.native(p); } catch { return p; } };
let CONFIG_AT;
try { CONFIG_AT = git(["ls-files", "-z", "--full-name", "--error-unmatch", "--", configPath]).split("\0")[0]; } catch { CONFIG_AT = path.relative(real(ROOT), path.join(real(path.dirname(path.resolve(configPath))), path.basename(configPath))).split(path.sep).join("/"); }
let config;
if (linkedOut(configPath)) fail(own`the config ${configPath} leads out of the project, or nowhere${firstLink(configPath) ? `, through the link ${firstLink(configPath)}` : ""}, so it is not read. Mend: make ${configPath} a regular file of the project's own, reached through no link that leads out of it`);
try { config = JSON.parse(ownText(configPath, { root: path.dirname(configPath), bound: 64 * MIB }) ?? ""); } catch { fail(own`cannot read the config ${configPath} as JSON. Mend: write the config as the starter kit does (${TEMPLATE}): a JSON object with "baseline", the baseline's path, "code" and "prose", lists of git pathspecs, and "proseFromSecurity": true or false`); }
process.chdir(ROOT);
// A key it does not know, or one of the wrong shape, would check less without a word, so it fails: its schema holds
// the config's shape (scripts/schemas/copies.json, schemas.mjs). Where the core's packages are not installed, they are
// installed first (packages.mjs; #1093, point 1); where they cannot be, the shape is not checked, said as a warning,
// and the check goes on (core-changes/projects.md of the core, "Nothing locks a project").
const KEYS = keysOf("copies"), faults = shapeFaults("copies", config, CORE);
if (faults === null) console.log(didNotRun("The config's shape was not checked", "ajv"));
for (const f of faults ?? []) console.error(`FAIL: ${logged(f)}`);
if (faults?.length) process.exit(1);
// (unchecked, what the check itself reads must still be there: an object that names its baseline, lists of paths alone)
if (faults === null && !(config && typeof config === "object" && !Array.isArray(config) && typeof config.baseline === "string" && config.baseline)) fail(own`the config is not a JSON object that names its "baseline". Mend: write the config as the starter kit does (${TEMPLATE}): a JSON object with "baseline", the baseline's path, "code" and "prose", lists of git pathspecs, and "proseFromSecurity": true or false`);
const list = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x) : []);
// (the baseline is read, and written, only inside the project, as a file of its own reached through no link out of it)
if (!inProject(config.baseline) || leadsOut(ROOT, path.join(ROOT, config.baseline))) fail(own`the config's "baseline", ${config.baseline}, lies outside the project. Mend: name the baseline by its path from the project's root, with no ".." that leads above it, as a file of the project's own reached through no link that leads out of it (${TEMPLATE})`);
const BASELINE = config.baseline;
// (read within 64 mebibytes, as the config is: a large project's baseline lists many windows)
const BASELINE_MOST = 64 * MIB;
const CODE_SPECS = list(config.code), PROSE_SPECS = list(config.prose);
let fromSecurity = null;
// The project's rule files, as `read` and `list` find them (rule-files.mjs): those SECURITY.md lists, each a pathspec as
// it is written there, and an agent tool's, each a literal path, so that a name of a glob's form names itself alone.
const withTools = (read, list) => {
  const rules = ruleFiles(read, list), named = new Set(rules);
  return rules.concat(toolFiles(read, list).filter(f => !named.has(f)).map(f => `:(literal)${f}`));
};
const security = () => { if (!fromSecurity) try { fromSecurity = withTools(); } catch (e) { fail(e.message); } return fromSecurity; };
const proseSpecs = PROSE_SPECS.concat(config.proseFromSecurity === true ? security() : []);
const TOOLS = process.argv.includes("--tools"), WRITE = TOOLS || process.argv.includes("--write");
const RUST = process.argv.includes("--rust"), starter = starterRust(config, CORE);
if (RUST && (WRITE || process.argv.includes("--first"))) fail(own`--rust cannot be combined with another writer. Mend: run ${SELF} ${configPath} --rust alone`);
if (!CODE_SPECS.length && !proseSpecs.length) fail(own`the config names nothing to check. Mend: list the code in "code" and the prose in "prose", as git pathspecs, or set "proseFromSecurity" to true`);
const LINES = 8, MIN_CHARS = 240, WORDS = 12;
const hash = s => crypto.hash('sha1', s, 'hex').slice(0, 12);

// Code: each line trimmed, its spaces collapsed; blank lines and lines of brackets, punctuation or a bare comment mark skipped.
function codeUnits(text) {
  const out = [];
  text.split('\n').forEach((raw, i) => {
    const t = raw.trim().replace(/\s+/g, ' ');
    if (!t || /^[\s{}()[\];,.:]*$/.test(t) || /^(\/\/|\*|\/\*|\*\/)\s*$/.test(t)) return;
    out.push({ t, line: i + 1 });
  });
  return out;
}
// Prose: the words, in lower case, without punctuation.
function proseUnits(text) {
  const out = [];
  text.split('\n').forEach((raw, i) => {
    for (const w of raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ')) if (w) out.push({ t: w, line: i + 1 });
  });
  return out;
}
// Markdown drops quote markers and joins wrapped lines. Locate its words in the
// original index so a list number or neighbouring prose never becomes part of a title.
function sectionSpans(source, text, units) {
  const md = markdownNow(text), refs = new Map();
  // The first indexed word on or after a Markdown line, even if that line is
  // punctuation alone. Markdown counts lines from zero and the index from one.
  function start(line) {
    let lo = 0, hi = units.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (units[mid].line <= line) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const matches = (words, at) => words.every((w, i) => w.t === units[at + i]?.t);
  function span(anchor) {
    const words = proseUnits(anchor.title);
    let found;
    for (let at = start(anchor.from); units[at]?.line === anchor.from + 1; at++) {
      if (!matches(words, at)) continue;
      if (found) return; // the parser gives the line, not which occurrence
      found = { start: at, end: at + words.length };
    }
    return found;
  }
  for (const b of md.blocks) {
    const block = b.text;
    let at = start(b.i), cursor = 0;
    if (!matches(proseUnits(block), at)) continue;
    for (const group of pointersIn(block)) {
      const path = group.find(a => a.file)?.file, title = group.find(a => a.title)?.title;
      if (group.length !== 2 || !path || !title) continue;
      // A core rule keeps the core's root after sync. A project's own rule keeps the project's.
      const file = source.startsWith(CORE) ? CORE + path.replace(/^core\//u, "") : path;
      at += proseUnits(block.slice(cursor, group[0].start)).length;
      cursor = group[1].end;
      const end = at + proseUnits(block.slice(group[0].start, cursor)).length;
      for (; at + WORDS <= end; at++) refs.set(at, { file, title, end });
      at = end;
    }
  }
  return { anchors: anchorsOf(md), refs, span };
}

// Each place must fit inside a direct path and quoted title naming the same exact anchor.
// The anchor itself may account for one place. Resolve only against the bounded prose we read.
function sectionReferences(texts, perFile) {
  const docs = new Map(), sources = new Set();
  for (const [file, text] of texts) if (text.includes("`")) sources.add(file);
  function doc(file) {
    if (!docs.has(file)) {
      const text = texts.get(file);
      let spans = null;
      if (text && file.endsWith(".md") && Buffer.byteLength(text) <= PROSE && !/\r(?!\n)/u.test(text)) {
        try { spans = sectionSpans(file, text, perFile.get(file)); } catch { /* unreadable Markdown grants no credit */ }
      }
      docs.set(file, spans);
    }
    return docs.get(file);
  }
  return (places, len) => {
    const refs = places.map(p => sources.has(p.file) ? doc(p.file)?.refs.get(p.at) : null);
    const ref = refs.find(Boolean);
    if (!ref || refs.filter(r => !r).length > 1) return false;
    const target = doc(ref.file), a = target && sectionIn(target.anchors, ref.title);
    if (a?.title !== ref.title || target.anchors.some(b => b !== a && b.title === ref.title)) return false;
    const title = target.span(a);
    if (!title) return false;
    return places.every((p, i) => {
      const r = refs[i];
      if (r) return r.file === ref.file && r.title === ref.title && p.at + len <= r.end;
      return p.file === ref.file && p.at >= title.start && p.at + len <= title.end;
    });
  };
}

// The `size` units from `i` on, joined.
const windowAt = (u, i, size, joiner) => u.slice(i, i + size).map(x => x.t).join(joiner);
// Every window of every file, read in order: the units per file, and the places each window's hash stands in.
function indexWindows(files, units, size, joiner, minChars, read) {
  const perFile = new Map(), seen = new Map();
  for (const f of files) {
    const u = units(read(f));
    perFile.set(f, u);
    for (let i = 0; i + size <= u.length; i++) {
      const s = windowAt(u, i, size, joiner);
      if (s.length < minChars) continue;
      const h = hash(s);
      if (!seen.has(h)) seen.set(h, []);
      seen.get(h).push({ file: f, at: i });
    }
  }
  return { perFile, seen };
}
// The windows that stand in at least two places that do not overlap, each with those places.
function apartPlaces(seen, size) {
  const dup = new Map();
  for (const [h, list] of seen) {
    const apart = list.filter((p, k) => list.some((q, m) => m !== k && (q.file !== p.file || Math.abs(q.at - p.at) >= size)));
    if (apart.length >= 2) dup.set(h, apart);
  }
  return dup;
}
// How many units a copy runs: it grows while its next window stands in exactly the same places, one further on; where
// the places change (a part copied once more, or once less), a new copy starts, so no part of a block hides another
// copy of it.
function copyLength(places, size, joiner, perFile, dup) {
  let len = size;
  for (;;) {
    const step = len - size + 1;
    const next = places.map(p => windowAt(perFile.get(p.file), p.at + step, size, joiner));
    const there = next[0] && dup.get(hash(next[0]));
    if (next.some(t => t !== next[0]) || !there || there.length !== places.length
      || !places.every(p => there.some(q => q.file === p.file && q.at === p.at + step))) break;
    len++;
  }
  return len;
}
// One copy: the hashes of its windows, its files, its places as file:first-last line, and how it starts.
function describeCopy(places, len, size, joiner, perFile, u, i) {
  const windows = [];
  for (let k = 0; k <= len - size; k++) windows.push(hash(windowAt(u, i + k, size, joiner)));
  return {
    windows,
    files: places.map(p => p.file),
    places: places.map(p => { const pu = perFile.get(p.file); return `${p.file}:${pu[p.at].line}-${pu[Math.min(p.at + len - 1, pu.length - 1)].line}`; }),
    starts: windowAt(u, i, size, joiner).replace(/\n/g, ' / ').slice(0, 80),
  };
}
// Every run of `size` units found in two places that do not overlap; overlapping finds of one copy merge into one,
// keyed by a hash of its first run, so its key stays the same while the copy stands.
function find(files, units, size, joiner, minChars, read = f => ownText(f, { bound: CODE }) ?? "") {
  const texts = new Map();
  const { perFile, seen } = indexWindows(files, units, size, joiner, minChars, f => {
    const text = read(f);
    if (units === proseUnits) texts.set(f, text);
    return text;
  });
  const dup = apartPlaces(seen, size);
  const reference = texts.size && dup.size && installed("marked") ? sectionReferences(texts, perFile) : null;
  const references = [];
  const copies = [], used = new Set();
  // The index keeps each window's first place in file order. Where two places stand apart, the
  // first stands apart from one too, so apartPlaces keeps it. Grow copies in that same order.
  for (const places of dup.values()) {
    const { file: f, at: i } = places[0];
    if (used.has(f + ':' + i)) continue;
    const len = copyLength(places, size, joiner, perFile, dup);
    for (const p of places) for (let k = 0; k <= len - size; k++) used.add(p.file + ':' + (p.at + k));
    const copy = describeCopy(places, len, size, joiner, perFile, perFile.get(f), i);
    if (reference?.(places, len)) references.push(copy);
    else copies.push(copy);
  }
  for (const c of references) for (const h of c.windows) dup.delete(h);
  return { copies, dup, references };
}

// The files git lists, each read once (floor rule 5, in floor/topics/input.md): `placeOf` gives where each leads, as
// a path from the root, or null where it is unread, and those that lead to the same file are read as one, under the
// name of the one that is that file itself, else the first's, so that a link inside the project and the file it
// leads to are no copy of each other.
function once(files, placeOf) {
  const by = new Map();
  for (const f of files) { const at = placeOf(f); if (at !== null && (!by.has(at) || f === at)) by.set(at, f); }
  const kept = new Set(by.values());
  return files.filter(f => kept.delete(f));
}
// Where a file of the work tree leads, as once() reads it: a regular file of the project's own of at most `bound` bytes
// (CODE of code, PROSE of prose, the bound SECURITY.md gives an agent tool's files), and at most TOTAL bytes of them in
// each run, each file counted once however many links lead to it; one that leads out of the project, to a folder, a
// device or a pipe, or past a bound, is unread, and counted in `unread`, which the check notes.
const CODE = 1 << 23, PROSE = 1 << 20, TOTAL = 1 << 28, unread = new Set();
function workingFile(f) {
  try {
    if (!leadsOut(ROOT, f)) {
      const bytes = fs.realpathSync.native(f, { encoding: "buffer" });
      if (!isUtf8(bytes)) throw new Error("invalid target name");
      const real = bytes.toString("utf8"), st = fs.statSync(real);
      if (st.isFile()) return { at: path.relative(fs.realpathSync.native("."), real).split(path.sep).join("/"), size: st.size };
    }
  } catch { /* missing or inaccessible */ }
  unread.add(f);
  return null;
}
const placeHere = bound => {
  const counted = new Set();
  let readSoFar = 0;
  return f => {
    const file = workingFile(f);
    if (!file) return null;
    const { at, size } = file;
    if (size <= bound && (counted.has(at) || readSoFar + size <= TOTAL)) {
      if (!counted.has(at)) { counted.add(at); readSoFar += size; }
      return at;
    }
    unread.add(f);
    return null;
  };
};
function starterFiles(files) {
  const sizes = new Map();
  const place = f => {
    const file = workingFile(f);
    if (!file) return null;
    sizes.set(file.at, file.size);
    return file.at;
  };
  return rustFiles(files, place, f => sizes.get(f), CODE, TOTAL, unread);
}
// An empty list checks nothing: git ls-files would list every file. `env` can name a temporary index.
const ls = (specs, env = process.env) => {
  if (!specs.length) return [];
  try {
    const { paths, status } = readPaths(["ls-files", "-z", "--", ...specs], ROOT, 1 << 28, { env });
    if (paths) return paths;
    // Explain Git's syntax with an example. Even a single pathspec can name a private file.
    if (status > 0) {
      return fail(own`git ls-files failed for the copies check. For example, git cannot read the pathspecs :(bogus)x: "bogus" is unknown magic and x stands for any path. Mend: write each as a plain git pathspec, a path or a glob with ":!" before an exclusion, in the config's "code", "prose" or "tests" or on SECURITY.md's "the rule files:" line. Check access with git ls-files locally and rerun the check`);
    }
  } catch { /* Keep Git diagnostics and private paths out of the log. */ }
  return fail(own`git cannot read a complete file list for the copies check. Mend: check access and pathspecs with git ls-files locally, use valid UTF-8 paths and rerun the check`);
};
// An index of its own, so Git applies the same pathspecs as it does in the work tree. Each writer runs with Git's
// split index off, which would leave a shared index in the project's own Git folder.
function temporaryIndex(fill) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "copies-")), env = { ...process.env, GIT_INDEX_FILE: path.join(dir, "index") };
  const remove = () => fs.rmSync(dir, { recursive: true, force: true, ...RETRIED });
  try { fill(env); } catch (e) { remove(); throw e; }
  return { env, remove };
}
function lsIn(fill, specs) {
  if (!specs.length) return [];
  const { env, remove } = temporaryIndex(fill);
  try { return ls(specs, env); } finally { remove(); }
}
// Reuse a temporary index for the pathspecs read together at the verified base. Open it for the first nonempty
// query and close it before other work. An early refusal also removes it.
function listingAt(commit) {
  let index;
  const list = specs => {
    if (!specs.length) return [];
    if (!index) {
      index = temporaryIndex(env => gitExec(["-c", "core.splitIndex=false", "read-tree", commit], { env, stdio: "ignore" }));
      process.once("exit", index.remove);
    }
    return ls(specs, index.env);
  };
  const close = () => {
    if (!index) return;
    process.removeListener("exit", index.remove);
    index.remove();
    index = null;
  };
  return { list, close };
}
// What became of a commit's files in the tree as git holds it now: { to: each renamed file's new name, gone: those
// deleted, grown: those added or changed, each with its blob at the commit (null where it is new) and now }, read by
// the blob ids git gives, never by a path, which a name such as "0:x" would turn to another file. A file of the core's
// copy (core/ in a project) that moved counts as gone, not followed: a sync moves those, and the core's own pull
// request held the move, so a sync never fails for it.
function renamed(commit) {
  const to = new Map(), gone = new Set(), grown = new Map();
  const parts = git(["diff", "-M", "--raw", "--no-abbrev", "-z", "--cached", commit, "--"]).split("\0");
  for (let i = 0; i < parts.length;) {
    if (!parts[i].startsWith(":")) { i += 1; continue; }
    const [, , was, now, status] = parts[i].slice(1).split(" ");
    if (/^[RC]/u.test(status)) {
      if (status[0] === "R" && CORE && parts[i + 1].startsWith(CORE)) gone.add(parts[i + 1]);
      else if (status[0] === "R") to.set(parts[i + 1], parts[i + 2]);
      i += 3;
    }
    else {
      if (status === "D") gone.add(parts[i + 1]);
      else if (status === "A" || status === "M") grown.set(parts[i + 1], { was: /^0+$/u.test(was) ? null : was, now });
      i += 2;
    }
  }
  return { to, gone, grown };
}
// The lines of a text that hold a letter or a number of any script, as proseUnits reads them, each once, trimmed: what
// a file "holds" of another's.
const wordLines = text => new Set(String(text ?? "").split(/\r\n|\r|\n/u).map(l => l.trim()).filter(l => /[\p{L}\p{N}]/u.test(l)));
// Where the text of a commit's files that git calls deleted went: to the file the tree adds or changes whose new
// lines hold more than half of its own, so that one renamed and rewritten past half, which git reads as deleted and
// added, or one moved into another file, is followed all the same (#434); null where none does, the file deleted with
// its text. Only the lines a file gained count, so a copy that stood before is never taken for the text moved; a file
// of fewer than three such lines is never followed, since two lines as common as a heading and a "TODO" are no text
// moved. No file of the core's copy takes it in, as a sync moves those, and a file whose text cannot be read, binary
// or past a megabyte, takes none (blobs.mjs). The files are read only once a deleted file is looked up.
const FOLLOWED_FROM = 3;
function linesMoved(commit, grown) {
  const to = new Map(), show = readAt(commit);
  let index = null;
  const indexed = () => {
    const map = new Map(), mine = [...grown].filter(([f]) => !(CORE && f.startsWith(CORE)));
    const read = readBlobs(mine.flatMap(([, b]) => [b.was, b.now]));
    if (read.failure) fail(read.failure);
    const text = read.text;
    for (const [f, { was, now }] of mine) {
      if (!text.has(now) || (was && !text.has(was))) continue;
      const had = wordLines(was && text.get(was));
      for (const l of wordLines(text.get(now))) if (!had.has(l)) (map.get(l) ?? map.set(l, []).get(l)).push(f);
    }
    return map;
  };
  return f => {
    if (!to.has(f)) {
      index ??= indexed();
      const was = wordLines(show(f)), held = new Map();
      for (const l of was) for (const a of index.get(l) ?? []) held.set(a, (held.get(a) ?? 0) + 1);
      to.set(f, was.size < FOLLOWED_FROM ? null : [...held].find(([, n]) => n * 2 > was.size)?.[0] ?? null);
    }
    return to.get(f);
  };
}
// A config of this check's at a path of a commit, or null: an object of this check's keys alone that names its
// baseline, and that baseline, there, an object of "windows", so that another check's config (the shape check's, which
// names a baseline too) is never taken for one.
function configAt(commit, at) {
  const json = file => { try { return JSON.parse(git(["show", `${commit}:${file}`])); } catch { return null; } };
  const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const c = json(at);
  if (!object(c) || typeof c.baseline !== "string" || Object.keys(c).some(k => !KEYS.includes(k))) return null;
  const windows = json(c.baseline)?.windows;
  return object(windows) ? c : null;
}
// The configs the workflows call this check with, at a commit or (null) as git holds them now: each `config:` or `copies:` value
// and each word after `copies.mjs` on a line, comments left out, of each file git lists that is a file (no link
// followed); what is no config of this check's is passed over where it is read (configAt).
const CALLED = [/^[ \t-]*(?:config|copies):[ \t]*(["']?)([^\s"']+)\1[ \t]*$/u, /copies\.mjs["']?[ \t]+(["']?)([^\s"';&|]+)\1/gu];
function called(commit) {
  const files = (commit ? lsBase : ls)([".github/workflows"]).filter(f => /\.ya?ml$/iu.test(f));
  const found = new Set();
  for (const f of files) {
    let text = "";
    if (commit) try { text = git(["show", `${commit}:${f}`]); } catch { /* (no such file there: none called) */ }
    else text = ownText(f, { linked: false }) ?? "";
    for (const line of text.split(/\r\n|\r|\n/u).map(uncommented)) {
      for (const m of [CALLED[0].exec(line), ...line.matchAll(CALLED[1])]) if (m) found.add(m[2].replace(/^\.\//u, ""));
    }
  }
  return found;
}
// The base's config, each as { at, config }: the one at this config's path; where the base holds none there, each its
// workflows called that the tree's workflows call no more, or call where the tree no longer holds it (a config moved
// with its call); else none.
function heldTo(commit) {
  const here = configAt(commit, CONFIG_AT);
  if (here) return [{ at: CONFIG_AT, config: here }];
  // (a call to a config the tree no longer holds could never run; a path the system cannot even look up, too long or
  // through a file, holds none, the safe side, so the base's config is held)
  const held = at => { try { return fs.lstatSync(at, { throwIfNoEntry: false })?.isFile() === true; } catch { return false; } };
  const now = new Set([...called(null)].filter(held));
  return [...called(commit)].filter(at => !now.has(at)).map(at => ({ at, config: configAt(commit, at) })).filter(h => h.config);
}
// The files an agent tool takes its instructions from that the check read no other way (rule-files.mjs, `toolFiles`),
// at a commit (`show` reads its files, `list` a folder of its tree) or in the work tree: where a project may hold
// copies from before the check read them (#405). None where the config reads no rule files.
function toolsOnly(show, list, specs) {
  if (!config.proseFromSecurity) return new Set();
  let rules;
  try { rules = show ? ruleFiles(show, list) : ruleFiles(); } catch { return new Set(); }
  const before = new Set(specs(PROSE_SPECS.concat(rules)));
  return new Set(specs((show ? toolFiles(show, list) : toolFiles()).map(f => `:(literal)${f}`)).filter(f => !before.has(f)));
}
const TOOL_ONLY = toolsOnly(null, null, ls);
// What a commit held of the copies in those files: each prose window that stood there with one of its places in such a
// file, by its hash, and in how many places. Read only where a copy or the baseline asks it.
function toolCopiesAt(commit) {
  const place = placeAt(commit), show = readAt(commit, place), list = dir => lsBase([`:(literal)${dir}`]), there = specs => once(lsBase(specs), place);
  const tools = toolsOnly(show, list, there);
  if (!tools.size) return new Map();
  let rules;
  try { rules = withTools(show, list); } catch { return new Map(); }
  const { dup } = find(there(PROSE_SPECS.concat(rules)), proseUnits, WORDS, " ", 0, f => show(f) ?? "");
  return new Map([...dup].filter(([, at]) => at.some(p => tools.has(p.file))).map(([h, at]) => [h, at.length]));
}
// The starter's empty selection takes tracked Rust sources outside the copy.
// Leave explicit Git choices alone. Name gaps against the larger discovery set.
const selected = starter ? rustTracked(ls, CORE) : ls(CODE_SPECS);
const CODE_FILES = starter ? starterFiles(selected) : once(selected, placeHere(CODE));
const readSources = new Set();
const readCode = f => {
  const text = ownText(f, { bound: CODE });
  if (text !== null && rustSource(f)) readSources.add(f);
  return text ?? "";
};
const byCode = (files, read) => find(files, codeUnits, LINES, "\n", MIN_CHARS, read);
// (the files of the config's "tests" among them, and the copies between one of them and a file that is none: copies-tests.mjs)
// (read at the first copy, so a config whose pathspecs git cannot read fails with the values' mend where no copy stands)
let TESTS = null;
const inTest = c => ofTest(c.files, TESTS ??= testFiles(list(config.tests), new Set(CODE_FILES), ls));
const runs = [byCode(CODE_FILES, readCode), find(once(ls(proseSpecs), placeHere(PROSE)), proseUnits, WORDS, " ", 0)];
const coverage = rustCoverage(ROOT, CORE, readSources);
if (coverage) console.log(coverage);
if (coverage === UNKNOWN_RUST && (RUST || process.argv.includes("--first"))) {
  fail(own`the copies check could not verify the Rust path list. Mend: fix Git listing warnings and any invalid UTF-8 names, then rerun the baseline command`);
}
if (unread.size) console.log(`note ${unread.size} of the files the config names ${unread.size === 1 ? "is" : "are"} not read: a link that leads out of the project or to no regular file, a file of code past ${CODE >> 20} MiB or of prose past ${PROSE >> 20} MiB, or past the ${TOTAL >> 20} MiB a run reads (${logged([...unread].slice(0, 5).join(", "))}${unread.size > 5 ? ", and more" : ""})`);
const found = runs.flatMap(r => r.copies);
const places = new Map(runs.flatMap(r => [...r.dup].map(([h, list]) => [h, list.length])));
const rustCopies = new Set(starter ? runs[0].copies : []);
const inTools = c => !rustCopies.has(c) && c.files.some(f => TOOL_ONLY.has(f));
// (the values written twice as the baseline's "values" lists them: copies-values.mjs)
const RUN = { core: CORE, config, configPath, configAt: CONFIG_AT, ls, baseline: BASELINE, self: SELF };
if (process.argv.includes("--first")) {
  let had = null;
  if (fs.existsSync(BASELINE)) try { had = JSON.parse(readOwn(BASELINE, { bound: BASELINE_MOST })); } catch { /* (said below) */ }
  if (fs.existsSync(BASELINE) && !(had && typeof had === "object" && !Array.isArray(had) && !("values" in had))) fail(own`${BASELINE} exists${had && "values" in had ? ` and lists its "values"` : ""}, and --first writes only a project's first baseline, or the first list of values where one holds none yet. Mend: run the check without --first, or --write to lower the baseline`);
  const list = listNow(RUN);
  if (had) {
    stepOutput.writeFileSync(BASELINE, JSON.stringify({ ...had, values: list }, null, 2) + "\n");
    console.log(`${BASELINE}: the first list of values, ${Object.keys(list).length} written twice, to be read from one file over time`);
  } else {
    const first = { windows: Object.fromEntries([...places].sort()), values: list, ...(starter && readSources.size ? { rust: true } : {}) };
    stepOutput.writeFileSync(BASELINE, JSON.stringify(first, null, 2) + "\n");
    console.log(`${BASELINE}: the first baseline, ${found.length} old copies in ${places.size} windows and ${Object.keys(list).length} values written twice, to be removed over time`);
  }
  process.exit(0);
}
if (!fs.existsSync(BASELINE)) fail(own`no baseline at ${BASELINE}. Mend: write the project's first with ${SELF} ${configPath} --first, and commit it`);
// (a window that stood in an entry file of the starter kit's for one tool alone, which the one process takes out of a
// project that uses no such tool: the core's text, as this copy's templates hold it. Its number counts the places that
// file held, standing or not, so the sync that takes it out turns nothing red, and a copy that fills its place is new;
// `went`, the places those taken out held, read from the templates wherever such a file does not stand, and only of one
// the check read while it stood: one its pathspecs list, the rule files' among them where it reads those, each ":!" of
// theirs applying as it does in the check's own listing. None where the
// kit cannot be read, each such window then failing as any other. A window in fewer than two places is in none here,
// so one of theirs counts as one left. copies-kit.mjs, #2370)
const went = new Map();
let TAKEN_OUT = "";
try {
  const kit = await import("./copies-kit.mjs"), { texts, out } = kit.takenOut(ROOT, CORE);
  TAKEN_OUT = kit.TAKEN_OUT;
  const blob = out.size ? gitExec(["hash-object", "--stdin"], { input: "", encoding: "utf8" }).trim() : "";
  const fill = env => gitExec(["-c", "core.splitIndex=false", "update-index", "-z", "--add", "--index-info"], { env, input: [...out].map(f => `100644 ${blob}\t${f}\0`).join(""), stdio: ["pipe", "ignore", "ignore"] });
  const read = new Set(lsIn(fill, config.proseFromSecurity === true ? [...proseSpecs, ...[...out].map(f => `:(literal)${f}`)] : PROSE_SPECS));
  if (read.size) for (const [h, list] of apartPlaces(indexWindows([...texts.keys()], proseUnits, WORDS, " ", 0, f => texts.get(f)).seen, WORDS)) {
    const n = list.filter(p => read.has(p.file)).length;
    if (n) went.set(h, n);
  }
} catch { /* (the kit unread: each such window fails as any other) */ }
let base;
try { base = JSON.parse(readOwn(BASELINE, { bound: BASELINE_MOST })); } catch { fail(own`cannot read ${BASELINE} as JSON. Mend: take it back as main holds it (git checkout origin/main -- ${BASELINE}), then run --write to lower it`); }
if (!base || typeof base.windows !== "object" || base.windows === null || Array.isArray(base.windows)) fail(own`${BASELINE} has no "windows" object. Mend: take it back as main holds it (git checkout origin/main -- ${BASELINE}); { "windows": {} } lists none`);
// A count is a whole number of places, at least two; anything else would let a copy through, so it fails.
const counted = (w, where) => {
  const bad = Object.entries(w || {}).filter(([h, n]) => !/^[0-9a-f]{12}$/.test(h) || !Number.isInteger(n) || n < 2);
  if (bad.length) { console.error(own`FAIL: ${logged(where)} holds ${bad.length} windows without a whole count of two or more. Mend: take the baseline back as main holds it (git checkout origin/main -- ${logged(BASELINE)}), then run --write to lower it`); process.exit(1); }
  return w;
};
counted(base.windows, BASELINE);
const pendingRust = coverage !== UNKNOWN_RUST && readSources.size > 0 && !base.rust;
let needsRust = starter && pendingRust;
if ("rust" in base && base.rust !== true) fail(own`${BASELINE} has an invalid "rust" marker. Mend: restore the baseline from main and run ${SELF} ${configPath} --rust to list old Rust copies`);
// A project may already have listed the same words. Preserve those counts for comparison
// and lowering, without adding reference windows to a new baseline.
for (const c of runs[1].references) {
  const windows = c.windows.filter(h => h in base.windows);
  for (const h of windows) places.set(h, c.places.length);
  if (windows.length) found.push({ ...c, windows });
}
// (a list of values, where it stands, holds keys of a value each to a whole count of one or more: copies-values.mjs)
const valuesOf = (b, where) => {
  if (!b || !("values" in b)) return undefined;
  if (!listForm(b.values)) { console.error(own`FAIL: ${logged(where)}'s "values" is no object of keys of 12 hexadecimal characters, each to a whole count of one or more. Mend: take the baseline back as main holds it (git checkout origin/main -- ${logged(BASELINE)}), then run --write to lower it`); process.exit(1); }
  return b.values;
};
const listed = valuesOf(base, BASELINE);
let listedBase;
// The baseline holds the old copies window by window: each run of lines or words that is copied, by its hash, and how
// many places it stands in. Every copied window must be listed with at least as many places, so a copy that is new,
// spreads to another place, grows, or is copied in part fails.
// The baseline only shrinks against the branch a PR merges into (COPIES_BASE, set by the workflow): a window it adds or a
// count it raises there fails, whoever wrote it.
// On a local upgrade without a pull request base, use HEAD rather than letting
// the writer absorb an uncommitted copy. A pull request always proves it anew.
const from = process.env.COPIES_BASE || (pendingRust && runs[0].copies.length ? "HEAD" : "");
const verifiedBase = () => {
  try { return git(["rev-parse", "--verify", `${from}^{commit}`]).trim(); }
  catch { console.error(own`FAIL: COPIES_BASE ${from} is not a commit here. Mend: fetch it (git fetch origin ${from}) before the check runs`); process.exit(1); }
};
const baseCommit = from ? verifiedBase() : null;
const { list: lsBase, close: closeBase } = listingAt(baseCommit);
// Apply the same file and run bounds, and count links to one place only once.
function rustWindowsAt(commit, place, copy) {
  const read = readAt(commit, place, { bound: CODE });
  const files = rustFiles(rustTracked(lsBase, copy), place, place.size, CODE, TOTAL);
  return byCode(files, f => read(f) ?? "").dup;
}
let stoodInRust = (_hash, _count) => false;
let atBase = null;
const stood = (h, n) => !!baseCommit && TOOL_ONLY.size > 0 && ((atBase ??= toolCopiesAt(baseCommit)).get(h) ?? 0) >= n;
if (from) {
  // The config is held to the base's too, so that the check never reads less than it did there (#348): the baseline
  // stays where the base keeps it (one moved would be held to nothing), and every file the base's config read is read
  // still, as code or prose as it was: each the base's specs read in the tree as it stands, and each they read at the
  // base, followed through a rename, or to the file that took in most of its lines, a file deleted with its text
  // being no narrowing (#371, #434). The base's config is the one at this path, or, where the base holds none here,
  // each config its workflows called that the tree's workflows call no more, so that a config moved with its call is
  // held all the same (#370). A config beside one still called, or where the base called none, is the check's first
  // on that branch, held to nothing. Any widening passes.
  const held = heldTo(baseCommit), place = placeAt(baseCommit);
  // A move of the copy can also change every starter prose pattern. Recognise
  // the previous selection at the previous path and exclude each tree's own copy.
  const previousCore = CORE && held.some(h => h.config.proseFromSecurity === true)
    ? readCore(readAt(baseCommit, place, { bound: MIB })(MANIFEST)).path : null;
  const wasCore = previousCore ?? CORE;
  const starters = new Set(held.filter(h => starterRust(h.config, wasCore)));
  if (held.length) {
    const at = held.map(h => h.at).join(" and "), moved = held[0].at !== CONFIG_AT;
    const who = moved ? `${CONFIG_AT}, called in place of ${at} (the config ${from}'s workflows call),` : CONFIG_AT;
    const back = own`Mend: take the config back as ${from} holds it (git checkout ${from} -- ${at})${moved ? ", and name it in the call again" : ""}, then widen it if need be: a path may be added, never taken out`;
    if (!held.some(h => h.config.baseline === BASELINE)) fail(`${who} moves the baseline from ${held.map(h => h.config.baseline).join(" and ")} to ${BASELINE} against ${from}, and a baseline moved is held to nothing there. ${back}`);
    // (each config the base called read on its own: one's ":!" leaves out only what that one read)
    const specs = (h, key) => Array.isArray(h.config[key]) ? h.config[key].filter(x => typeof x === "string" && x) : [];
    const moves = renamed(baseCommit), movedTo = linesMoved(baseCommit, moves.grown), was = new Map();
    const lost = (kind, before, now, automatic = false) => {
      const keep = new Set(now), at = automatic ? rustTracked(lsBase, wasCore) : lsBase(before);
      const here = automatic ? (starter ? selected : rustTracked(ls, CORE)) : ls(before);
      for (const f of at.filter(f => moves.gone.has(f))) { const to = movedTo(f); if (to) was.set(to, f); }
      const read = new Set([...here, ...at.map(f => (moves.gone.has(f) ? movedTo(f) : moves.to.get(f) ?? f)).filter(Boolean)]);
      return [...read].filter(f => !keep.has(f)).map(f => `${f} (${kind}${was.has(f) ? `, which took in most of the lines of ${was.get(f)}, deleted` : ""})`);
    };
    // (the base's rule files as its own SECURITY.md lists them, so a file taken off that list is no narrowing unseen)
    let wasRules = [];
    if (held.some(h => h.config.proseFromSecurity === true)) try { wasRules = withTools(readAt(baseCommit, place), dir => lsBase([`:(literal)${dir}`])); } catch { /* the base read none */ }
    const less = [...new Set(held.flatMap(h => lost("code", specs(h, "code"), selected, starters.has(h))
      .concat(lost("prose", specs(h, "prose").concat(h.config.proseFromSecurity === true ? wasRules : []), ls(proseSpecs)))))];
    if (less.length) fail(`${who} reads ${less.length} files fewer than ${from}'s config read: ${less.slice(0, 5).join(", ")}${less.length > 5 ? ", and more" : ""}. ${back}`);
  }
  let there = true;
  try { git(["cat-file", "-e", `${baseCommit}:${BASELINE}`]); } catch { there = false; } // no baseline on that branch yet
  const atBaseline = there ? parseBounded(git(["show", `${baseCommit}:${BASELINE}`])) : null;
  const old = there ? counted(atBaseline.windows, `${from}:${BASELINE}`) || null : null;
  listedBase = there ? valuesOf(atBaseline, `${from}:${BASELINE}`) : undefined;
  if (atBaseline?.rust === true && !base.rust) fail(own`${BASELINE} drops its "rust" marker against ${from}. Mend: restore the marker from ${from} and use --write to lower the baseline`);
  // Step 870 can finish a starter's prose selection just before step 941.
  // Prove the listing itself, never grant that custom base an unlisted allowance.
  const completed = starter && (RUST || base.rust) && previousCore === CORE && held.length === 1 &&
    held[0].at === CONFIG_AT && completedKinds(held[0].config, config, CORE);
  if (old && coverage !== UNKNOWN_RUST && !("rust" in atBaseline) && held.length && (starters.size === held.length || completed)) {
    needsRust = pendingRust;
    // Widening a starter can introduce other languages. Only all-Rust windows
    // on actual selected targets outside the copy can inherit starter counts.
    if (!starter) {
      const eligible = f => rustSource(f) && !underCopy(f, CORE) && workingFile(f)?.at === f;
      for (const c of runs[0].copies) if (c.files.every(eligible)) rustCopies.add(c);
    }
    const windows = new Set([...rustCopies].flatMap(c => c.windows));
    stoodInRust = rustAllowance(old, windows, () => rustWindowsAt(baseCommit, place, wasCore));
  }
  // (save a window of a copy that stands in an agent tool's file and that the base held there in as many places:
  // listing what stood is what --tools does, and the base is the list until it is written; #405)
  const toolWindows = new Set(found.filter(inTools).flatMap(c => c.windows));
  const raised = old ? Object.entries(base.windows).filter(([h, n]) => (!(h in old) || n > old[h])
    && !(base.rust && stoodInRust(h, n)) && !(toolWindows.has(h) && stood(h, n - (went.get(h) ?? 0)))) : [];
  if (raised.length) { console.error(own`FAIL: ${logged(BASELINE)} adds or raises ${raised.length} windows against ${logged(from)}, and the baseline only shrinks. Mend: take it back as ${logged(from)} holds it (git checkout ${logged(from)} -- ${logged(BASELINE)}), point the new copy to one place, and run --write`); process.exit(1); }
}
closeBase();
if (starter && needsRust) console.log(`note Rust copies need a first listing in ${logged(BASELINE)}. Run ${SELF} ${logged(configPath)} --rust and commit that baseline`);
// Near-copies (tasks/code-shape.md, "Near-copies are reported"; #246): the runs of code that match once names and
// numbers are set aside, and are no exact copy. Reported, never failed: code that only looks alike is no second copy
// of a fact, and whether one function should serve both is a reader's call, the audit's.
const KEPT = new Set(("if else for while do switch case default break continue return function class const let var new try catch finally throw import export from async await yield typeof "
  + "instanceof in of void delete this super extends static public private protected readonly interface type enum namespace def elif pass lambda with as and or not is using struct foreach true false null").split(" "));
const skeleton = line => line.replace(/\b\d[\w.]*/g, "0").replace(/[A-Za-z_$][\w$]*/g, w => (KEPT.has(w) ? w : "N"));
const NEAR_CHARS = 120;
function nearCopies() {
  const lines = new Map();
  const exact = place => {
    const [, file, from, to] = /^(.*):(\d+)-(\d+)$/s.exec(place);
    if (!lines.has(file)) lines.set(file, (ownText(file, { bound: CODE }) ?? "").split("\n"));
    return codeUnits(lines.get(file).slice(from - 1, to).join("\n")).map(u => u.t).join("\n");
  };
  return find(CODE_FILES, text => codeUnits(text).map(u => ({ ...u, t: skeleton(u.t) })), LINES, "\n", NEAR_CHARS).copies.filter(c => new Set(c.places.map(exact)).size > 1);
}
if (!WRITE) {
  const near = nearCopies();
  const nearTests = near.filter(inTest);
  if (near.length) console.log(`note ${near.length} ${near.length === 1 ? "run of code matches another" : "runs of code match others"} once names and numbers are set aside${nearTests.length ? `, ${nearTests.length} of them a ${TEST_KIND}` : ""} (reported, never failed: the audit's reader judges whether one function should serve both)`);
  for (const c of near.slice(0, 10)) console.log(`  ${logged(c.places.join(" and "))}${inTest(c) ? " (a test and a product file)" : ""}`);
  if (near.length > 10) console.log(`  and ${near.length - 10} more`);
}
const heldWith = h => (places.get(h) ?? (went.has(h) ? 1 : 0)) + (went.get(h) ?? 0);
// (--tools: every window of a copy in an agent tool's file listed, in as many places as it stands in now)
if (TOOLS) for (const c of found.filter(inTools)) for (const h of c.windows) base.windows[h] = Math.max(base.windows[h] ?? 0, heldWith(h));
const over = h => !(h in base.windows) || heldWith(h) > base.windows[h];
// (a copy in an agent tool's file that the baseline does not list yet: noted where the base held it, or where there is
// no base to read against; #405)
const before = c => rustCopies.has(c)
  ? needsRust && c.windows.filter(over).every(h => stoodInRust(h, places.get(h)))
  : inTools(c) && (!process.env.COPIES_BASE || c.windows.filter(over).every(h => stood(h, places.get(h))));
// (in a project, only the kit's own text in every place is the core's. If the kit cannot be read, judge each copy
// as the project's own. The core itself has no pinned copy, and keeps its whole-file check. #1083, #1103)
const above = found.filter(c => c.windows.some(over));
const candidates = new Set(above.filter(c => c.files.every(whole)).flatMap(c => c.files));
let written = where.prefix === "scripts/" ? candidates : new Set();
if (CORE && candidates.size) try {
  const { asWritten } = await import("./copies-kit.mjs");
  written = await asWritten(ROOT, CORE, candidates);
} catch { /* (no kit to compare with) */ }
const kits = c => c.files.every(f => written.has(f));
const fresh = above.filter(c => !kits(c) && !before(c)), unlisted = above.filter(c => !kits(c) && before(c));
closeBase();
for (const c of above.filter(kits)) console.log(`note ${logged(`a copy in the core's own files, as the starter kit writes them: ${c.places.join(" and ")} (it starts "${c.starts}")`)}: the core's text, failing nothing`);
// (a listed window gone with an entry file of that kind: noted, failing nothing, and dropped by --write as any gone)
const kitOut = WRITE ? [] : Object.keys(base.windows).filter(h => went.has(h) && !places.has(h));
if (kitOut.length) console.log(`note ${kitOut.length} ${kitOut.length === 1 ? "window" : "windows"} ${TAKEN_OUT}, which a sync takes out of a project that uses no such tool: the core's text, failing nothing; ${SELF} ${logged(configPath)} --write drops ${kitOut.length === 1 ? "it" : "them"}`);
const shrunk = Object.keys(base.windows).filter(h => heldWith(h) < base.windows[h]);
// A custom selection cannot prove the old starter allowance on the next push.
const awaitingRust = unlisted.filter(c => rustCopies.has(c));
if (awaitingRust.length && !starter && !RUST) fail(own`${configPath} leaves the starter with unlisted Rust copies. Mend: keep the starter selection, run ${SELF} ${configPath} --rust and merge the baseline in a separate pull request before widening the selection, or remove those copies`);
for (const c of awaitingRust) console.log(`note old copy in Rust held at ${logged(from)} and awaiting --rust in ${logged(c.places.join(" and "))}`);
for (const c of unlisted.filter(inTools)) console.log(`note ${logged(`an old copy in an agent tool's file, not yet in the baseline: ${c.places.join(" and ")} (it starts "${c.starts}")`)}: ${process.env.COPIES_BASE ? "the pull request's base held it" : "with no base to read against"}, so it fails nothing; list it with ${SELF} ${logged(configPath)} --tools, and commit ${logged(BASELINE)}`);
for (const c of fresh) console.error(own`FAIL: ${logged(`a new ${inTest(c) ? TEST_KIND : "copy"}: ${c.places.join(' and ')} (it starts "${c.starts}")`)}. Mend: ${inTest(c) ? TEST_MEND : "keep it in the one place it belongs and point there from the others"}`);
if (WRITE) {
  base.windows = Object.fromEntries(Object.entries(base.windows).filter(([h]) => places.has(h)).map(([h, n]) => [h, Math.min(n, heldWith(h))]));
  // (the list of values lowered the same way, never added to: one that holds none yet is written by --first)
  if (listed) { const now = listNow(RUN); base.values = Object.fromEntries(Object.entries(listed).filter(([h]) => h in now).map(([h, n]) => [h, Math.min(n, now[h])])); }
  stepOutput.writeFileSync(BASELINE, JSON.stringify(base, null, 2) + '\n');
  console.log(`${logged(BASELINE)}: ${Object.keys(base.windows).length} windows kept, ${shrunk.length} lowered or dropped${TOOLS ? `, the copies in an agent tool's files listed` : ""}`);
  if (fresh.length) process.exit(1);
} else {
  if (shrunk.length) console.error(own`FAIL: ${logged(BASELINE)} lists ${shrunk.length} windows that are gone or in fewer places now. Mend: run ${SELF} ${logged(configPath)} --write and commit the baseline it lowers`);
  const pending = awaitingRust.length ? "awaiting listing" : "in an agent tool's files";
  if (!fresh.length && !shrunk.length) console.log(`ok   no new copies (${found.length - unlisted.length} old ones, listed in ${logged(BASELINE)}, to be removed${unlisted.length ? `; ${unlisted.length} ${pending}, noted above` : ""})`);
  // (the old copies of product code in a test, noted at every run as a debt: copies-tests.mjs)
  const oldTests = found.filter(c => inTest(c) && !fresh.includes(c));
  for (const line of standing(oldTests, logged)) console.log(line);
  // (a value written out in two files, a pin or a pattern, too short for the runs above: copies-values.mjs)
  const values = valuesTwice({ ...RUN, base: baseCommit ?? "", baseRef: from, listed, listedBase });
  if (fresh.length || shrunk.length || values) process.exit(1);
  if (RUST && needsRust) {
    for (const [h, list] of runs[0].dup) if (!(h in base.windows) && stoodInRust(h, list.length)) base.windows[h] = list.length;
    base.rust = true;
    stepOutput.writeFileSync(BASELINE, JSON.stringify(base, null, 2) + "\n");
    console.log(`${logged(BASELINE)} now lists the starter's old Rust copies`);
  }
}
