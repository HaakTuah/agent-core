// The total read (core-changes/cleaning.md, "A cut or a join lowers the total read"; #469): what the core's tasks read, each
// file opened a cost of its own. Its readers: each role's start, each kind of task, and the builder and reviewer of each
// of the last 30 merged pull requests, each reading AGENTS.md, its start with each tool's start part (as size.mjs counts
// it) and what its kind or changed paths call for (reading.mjs); the starts and kinds are readers beside the tasks so
// that a cut that helps a kind no recent pull request was of still counts. Beside it, a project's half: the same roles'
// starts and kinds as a project's copy reads them, `core-changes/` left out and every file of it that they name counted,
// and no merged pull request, the core's history being no project's (#1778). With --compare, on a cut or a join (CUT,
// cuts below) it fails unless the two halves' sum goes down, no reader of either reads more (save a merged pull request's,
// or a kind of task's whose case its opening names, that reads more only by opening a topic of a floor move the owner
// agreed to, .github/read-total.json, every role's start and every other kind then reading less; #2141, #2311), and none loses a file that
// still stands, save one a line `Never needed:` of the description (PR_BODY) names and says why; a split by place
// (cuts below) is held to the sum and the last alone (core-changes/rules.md, "A file is taken or left whole"); a move
// between two files that both stand is not seen, and stays with the reviews. A module moved by a rename or join
// also fails where scripts/moved.json leads nowhere from it (unmapped below). --candidates lists the files several kinds open, most read first, for the core's audit.
// It reads the core's own repository alone: in a project's copy it says so and decides nothing. It reads only, git's
// settings that run commands off; what it reads of a pull request is data, held to LIMITS, its names printed safe.
//
// Last line: yes
// Done: with --compare, reject detected cuts or joins that fail the total or reader conditions above,
// and module renames or joins without a mapping to an existing destination.
//
//   node scripts/read-total.mjs [--from <rev>]          the sum on this tree, the tasks from <rev>'s history (HEAD)
//   node scripts/read-total.mjs --compare <base>        the sums and conditions, with exact deltas for a split by place
//   node scripts/read-total.mjs --candidates            the files several kinds of task open, by what is read of each
//   node scripts/read-total.mjs --line                  one line for the state report
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { counted } from "./file-size.mjs";
import { FLOOR, FLOOR_WHEN, HERE, MODULES, STEPS, attributeArgs, attributeSourceAvailable, budget, displayedPath as shown, gather, kindsOf, reading, taken, testSpecs, testsByPath, textOf, writtenOut } from "./reading.mjs";
import { matchTestPaths } from "./reading-pathspec.mjs";
import { movedMap } from "./moved.mjs";
import { asText, parseBounded } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { ownText } from "./own-read.mjs";
import { guardProcess, REVISION, SAFE } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend, shownThrough } from "./own-mend.mjs";
import { pullNumberOf } from "./pull-number.mjs";
guardProcess();

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
// A file opened costs this many bytes beside its own: the call that opens it and the frame its answer comes in, about
// what a tool's call and answer add to a session's context. A reading, not a measure; it only weighs an open against
// its bytes, so that a split into many small files does not read as free.
export const OPEN = 1024;
export const TASKS = 30;
// The roles a merged pull request is read by: its builder, and its reviewer.
const READERS = ["builder", "reviewer"];
// A file added is a cut's part, or one taken out a join's, where at least this many of its sentences, and a quarter of
// them, stand in the other side's named files; a sentence counts where it holds 40 characters or more, so that a
// heading or a list's lead shared by chance is not taken for moved text. A pair of which nine in ten sentences stand in
// the other, both ways, each path in them read as its file's name, is a rename. Readings, not measures: the reviews read what the check does not see.
export const CUT = { lines: 3, share: 0.25, long: 40, rename: 0.9 };

const QUIET = { GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1", GCM_INTERACTIVE: "never" };
const git = (args, encoding = "utf8", cwd = ROOT) => gitExec(["--no-optional-locks", ...SAFE, "-c", "core.quotePath=false", ...args],
  { cwd, encoding, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...QUIET } });
// Show marks as in the reading report, keeping each line text alone (#1348, #1414).
const safe = s => asText(writtenOut(String(s)));

// What the total read reads at most, on either tree: a file of this many bytes (past it, its size alone is counted, and
// its text is not read), this many bytes of all the files' text together, this many rule files and kinds of task, this
// many names they give (a role's start line, a module's kinds, paths and tools), and this many of the reading script's
// steps for all its readers' tries of their paths on the path patterns (reading.mjs, STEPS, #673);
// past the last five it fails, saying so. The steps, not the names, bound the path patterns: on about 1,350 paths, some
// 240 patterns run a tree past them though within the names, and the failure's mend says so. The core's rule files are
// 44, about 330 KB in all, giving 92 names of which 32 kinds, among them 16 path patterns, and their tries take a few
// percent of the steps (about 2.5% on the 426 paths of main's last 30 merged pull requests, on 19 November 2026, a share
// that moves with them); at these limits the worst case reads in about 2 s, within the 5 s SECURITY.md allows.
export const LIMITS = { bytes: 1 << 20, all: 8 << 20, files: 200, kinds: 100, names: 300, steps: STEPS };
const TOO_MUCH = ownMend`the rule files' text is past the ${LIMITS.all / (1 << 20)} MB the total read reads. Mend: keep the rule files to what the core holds, a module for each subject`;
// A name the tree is asked for is a path inside it: relative, with no empty, "." or ".." segment, so that no name a rule
// file gives (a role's line "Reads at its start:") reaches a file outside the tree.
const inside = f => typeof f === "string" && f.length > 0 && !path.isAbsolute(f) && !/^[A-Za-z]:/u.test(f) && f.split(/[\\/]/u).every(s => s && s !== "." && s !== "..");

// A tree to read: the working tree at `root` (rev null) or a commit's. { read(f) → text | null, list(folder) → [path],
// size(f) → bytes }. Of the working tree it reads only regular files and folders of the tree's own: a link, which could
// lead out of it or to a pipe or a device that never ends, is read as no file (#446). Each file is read once.
export function tree(rev = null, root = ROOT) {
  const got = new Map();
  let all = 0;
  // (a file's bytes, once, or null: a name outside the tree, no regular file, or past LIMITS.bytes, whose size alone is kept)
  const once = (f, load) => {
    if (!inside(f)) return null;
    if (!got.has(f)) {
      const b = load(f);
      if (b && b.buffer) { all += b.buffer.length; if (all > LIMITS.all) throw new Error(TOO_MUCH); }
      got.set(f, b);
    }
    return got.get(f);
  };
  let load, list;
  if (!rev) {
    const real = fs.realpathSync.native(root);
    const own = (f, kind) => { try { const p = path.join(root, f); if (fs.realpathSync.native(p) !== path.join(real, f)) return null; const st = fs.statSync(p); return st[kind]() ? st : null; } catch { return null; } };
    load = f => { const st = own(f, "isFile"); if (!st) return null; if (st.size > LIMITS.bytes) return { size: st.size }; const buffer = ownText(path.join(root, f), { root, bytes: true, bound: LIMITS.bytes }); return buffer && { buffer }; };
    list = folder => { if (!inside(folder) || !own(folder, "isDirectory")) return []; try { return fs.readdirSync(path.join(root, folder)).filter(f => f.endsWith(".md")).sort().map(f => `${folder}/${f}`).filter(f => own(f, "isFile")); } catch { return []; } };
  } else {
    load = f => { let b; try { b = git(["show", `${rev}:${f}`], "buffer", root); } catch { return null; } return b.length > LIMITS.bytes ? { size: b.length } : { buffer: b }; };
    list = folder => { if (!inside(folder)) return []; try { return git(["ls-tree", "-z", "--name-only", `${rev}:${folder}`], "utf8", root).split("\0").filter(f => f.endsWith(".md")).sort().map(f => `${folder}/${f}`); } catch { return []; } };
  }
  const read = f => once(f, load)?.buffer?.toString("utf8") ?? null;
  const sizes = new Map();
  const size = f => { if (!sizes.has(f)) { const b = once(f, load); sizes.set(f, b ? (b.buffer ? counted(b.buffer) : b.size) : null); } return sizes.get(f); };
  const matchTests = (paths, specs) => {
    const attrs = attributeArgs(specs, rev);
    return attributeSourceAvailable(root, attrs) ? matchTestPaths(root, paths, specs, attrs) : null;
  };
  return { read, list, size, matchTests };
}

// The last `n` pull requests merged into `rev`'s history, each as the commit that merged it (a merge commit or a squash
// commit) and the paths it changed. A pull request is a commit of the first-parent line that pull-number.mjs gives a number
// (#1927; #1928; #1931), and has a parent to diff against.
export function tasks(rev = "HEAD", n = TASKS, root = ROOT) {
  let pulls = [];
  try {
    pulls = git(["log", "--first-parent", "--format=%H%x09%P%x09%s", rev], "utf8", root).split("\n").filter(Boolean)
      .map(l => { const [sha, parents, ...subject] = l.split("\t"); return { sha, parents, subject: subject.join("\t") }; })
      .filter(c => c.parents !== "" && pullNumberOf(c.subject, c.parents) !== null).slice(0, n).map(c => c.sha);
  } catch { /* (no history: no task) */ }
  return pulls.map(m => ({ id: m.slice(0, 7), paths: git(["diff", "--name-only", "-z", "--no-renames", `${m}^1`, m], "utf8", root).split("\0").filter(Boolean) }));
}

// What a reading costs on a tree: the files it opens, their bytes, and the cost, bytes and opens weighed together.
function cost(t, files) {
  const there = [...new Set(files)].filter(f => t.size(f) !== null);
  const bytes = there.reduce((sum, f) => sum + t.size(f), 0);
  return { files: there, bytes, opens: there.length, cost: bytes + there.length * OPEN };
}
// The file every session in the core reads at its start whatever its role, through its tool's entry file (CLAUDE.md
// imports it, and every other tool's entry names it).
export const ENTRY = "AGENTS.md";
// A reading's files: the entry file, the parts each tool reads at the start, every tool's, as scripts/size.mjs counts
// a start, and what the role and the task call for.
const filesOf = (lib, r) => (r.error ? [] : [ENTRY, ...r.start, ...Object.entries(lib.modules).filter(([, w]) => w?.start && (w.tools.length || w.others.length)).map(([f]) => f), ...r.task.map(c => c.file)]);
// The path of a project's copy of the core, as reading.mjs takes the core's rules in one (`taken`).
const COPY = "core/";
// A project's reading of the same files: not the core's entry file, which a project's sessions read only as the core's
// text, and each file of the core's own folder (HERE) that one of them names in backticks, where a project's session is
// sent by a pointer though the reading script leaves the folder out (#1778).
const SENT = new RegExp(`\`(${HERE}/[^\`\\s]+\\.md)\``, "gu");
// `sentBy` gives a file's names once for each tree, only those among the modules gathered (`known`), so that their
// count is bounded by LIMITS.files and no reader scans a file again.
const sentBy = (t, known, memo = new Map()) => f => {
  if (!memo.has(f)) memo.set(f, [...new Set([...(t.read(f) ?? "").matchAll(SENT)].map(m => m[1]).filter(n => known.has(n)))]);
  return memo.get(f);
};
const theirs = (files, sent) => { const own = files.filter(f => f !== ENTRY); return [...new Set([...own, ...own.flatMap(sent)])]; };
// The place a file stands in, by its folder (core-changes/rules.md, "Where a file stands says whom it is for"): the
// core alone, a project alone, or every project and the core. The entry file is the core's alone: in a project it is
// the copy of the core's and none of the project's.
export const placeOf = f => (f === ENTRY || f.startsWith(`${HERE}/`) ? "core" : f.startsWith("setup/") ? "project" : "shared");

// Each role's start and each kind of task on a library, by name after `who`, its files as `seen` gives them.
function starts(t, lib, roles, kinds, who = "", seen = files => files) {
  const out = new Map();
  for (const role of roles) out.set(`${who}the role ${role}, at its start`, cost(t, seen(filesOf(lib, { ...reading(lib, { role }), task: [] }))));
  for (const kind of kinds) out.set(`${who}a builder's task of the kind ${kind}`, cost(t, seen(filesOf(lib, reading(lib, { role: "builder", kinds: [kind] })))));
  return out;
}

// The total on a tree for the tasks given: { sum, readers: Map(name → { files, bytes, opens, cost }), project: { sum,
// readers, kinds }, named: Set, read, roles, kinds }, `sum` and `readers` the core's half. `like`, a total of the other
// side, adds its roles and kinds, so that one either side lacks is read on both, as what it reads where its file or its
// kind's last module is gone. Its readers' changed paths are tried on
// the path patterns within `steps`, a budget the tree spends alone, whatever another tree spent; past them it fails,
// since a reading that takes every pattern left as matching weighs no cut or join.
export function total(t, given, like = null, steps = LIMITS.steps) {
  const all = gather(t.read, t.list), lib = taken(all, new Set()), mine = taken(all, new Set(), COPY);
  // (the names the rule files give, the files a role's start line names and each module's kinds, paths and tools,
  // counted before any is read, since the reading script's work grows with them beyond a straight line)
  const names = Object.values(all.roles).reduce((n, r) => n + (r.start?.length ?? 0), 0) + Object.values(all.modules).reduce((n, w) => n + (w ? w.kinds.length + w.paths.length + w.tools.length + w.others.length : 0), 0);
  if (names > LIMITS.names) throw new Error(ownMend`the rule files give ${names} names (the files a role reads at its start, and each module's kinds, paths and tools), past the ${LIMITS.names} the total read reads. Mend: keep each rule file's opening to the few kinds, paths and tools that read it, and each role's start line to the files it reads`);
  const files = Object.keys(all.roles).length + Object.keys(all.modules).length, many = kindsOf(all).size;
  if (files > LIMITS.files || many > LIMITS.kinds) throw new Error(ownMend`the rule files name ${files} files and ${many} kinds of task, past the ${LIMITS.files} files and ${LIMITS.kinds} kinds the total read reads. Mend: keep the rule files to what the core holds, a module for each subject, each naming the few kinds of task that read it`);
  const roles = [...new Set([...Object.values(lib.roles).map(r => r.name), ...(like?.roles ?? [])])].sort();
  const kinds = [...new Set([...kindsOf(lib).keys(), ...(like?.kinds ?? [])])].sort();
  const readers = starts(t, lib, roles, kinds), within = budget(steps);
  const paths = given.flatMap(task => task.paths);
  const isTest = testsByPath(paths, paths.length ? testSpecs(null, t.read, t.size) : null, specs => t.matchTests?.(paths, specs));
  for (const task of given) for (const role of READERS.filter(r => roles.includes(r))) readers.set(`the ${role} of ${task.id}`, cost(t, filesOf(lib, reading(lib, { role, paths: task.paths, within, isTest }))));
  if (within.over) throw new Error(ownMend`the rule files' path patterns, tried on the paths of the ${given.length} merged pull requests read, take more than the ${steps} steps the total read gives one tree. Mend: keep each module's opening to the few path patterns that call it; where the merged pull requests' own paths take the base past them too, raise LIMITS.steps in scripts/read-total.mjs in this pull request`);
  // (a project's half: the same roles, and the kinds its modules name, with the other side's)
  const sent = sentBy(t, new Set(Object.keys(all.modules)));
  const theirKinds = [...new Set([...kindsOf(mine).keys(), ...(like?.project.kinds ?? [])])].sort();
  const project = { readers: starts(t, mine, roles, theirKinds, "in a project, ", files => theirs(files, sent)), kinds: theirKinds };
  const sumOf = m => [...m.values()].reduce((s, c) => s + c.cost, 0);
  project.sum = sumOf(project.readers);
  const named = new Set([ENTRY, FLOOR, ...Object.keys(FLOOR_WHEN), ...Object.keys(all.roles), ...Object.keys(all.modules)].filter(f => t.size(f) !== null));
  return { sum: sumOf(readers), readers, project, named, read: t.read, roles, kinds, caseOf: f => all.modules[f]?.kinds ?? [] };
}

const kb = n => `${(n / 1024).toFixed(1)} KB`;
// A text's sentences, its lines joined and its list marks and spacing set aside, so that a move whose lines are wrapped
// anew is still seen.
const linesOf = text => new Set(textOf(text).replace(/^[^\S\n\r\u2028\u2029]*(?:[-*+]|\d+\.)\s+/gmu, "").replace(/\s+/gu, " ").split(/(?<=[.;:!?])\s/u).map(l => l.trim()).filter(l => l.length >= CUT.long));
// The sentences of all the texts given, gathered once.
const allOf = texts => new Set(texts.flatMap(t => [...linesOf(t)]));
// The share of `mine`'s sentences that stand in `there` (a set of sentences), and how many.
function standIn(mine, there) {
  const hit = [...mine].filter(l => there.has(l)).length;
  return { hit, share: mine.size ? hit / mine.size : 0 };
}
const moved = s => s.hit >= CUT.lines && s.share >= CUT.share;
// A text whose paths to a Markdown file are each cut to the file's name, its folders set aside.
const byName = text => String(text ?? "").replace(/(?<![\w./-])(?:[\w.-]+\/)+(?=[\w.-]+\.md\b)/gu, "");

// The files added and taken out that make a cut or a join: { added, gone, byPlace }, each [file], renames and new or
// dropped text left out (CUT); `byPlace`, the files added whose folder is another place than the base's file that held
// the most of their text (placeOf; #1778), never the entry file, which stands in no place's folder: a move out of it is
// a cut held to every condition.
export function cuts(base, head) {
  const { added, gone, byPlace } = classify(base, head);
  return { added, gone, byPlace };
}

// The same reading gives unmapped the old names of renamed files, so --compare reads the two trees only once.
function classify(base, head) {
  const added = [...head.named].filter(f => !base.named.has(f)), gone = [...base.named].filter(f => !head.named.has(f));
  const of = new Map([...added.map(f => [`+${f}`, linesOf(head.read(f))]), ...gone.map(f => [`-${f}`, linesOf(base.read(f))])]);
  // (a rename is told by sentences whose paths are read as their files' names alone, so that a file moved with others,
  // its text naming them where they now stand, is still a rename: #484, point 11)
  const bare = new Map();
  for (const f of added) bare.set(`+${f}`, linesOf(byName(head.read(f))));
  for (const f of gone) bare.set(`-${f}`, linesOf(byName(base.read(f))));
  const rename = (a, g) => bare.get(`+${a}`).size && standIn(bare.get(`+${a}`), bare.get(`-${g}`)).share >= CUT.rename && standIn(bare.get(`-${g}`), bare.get(`+${a}`)).share >= CUT.rename;
  // (a pair is tried only where the two share a sentence, found through an index of the gone files' sentences)
  const holders = new Map();
  for (const g of gone) for (const l of bare.get(`-${g}`)) { if (!holders.has(l)) holders.set(l, []); holders.get(l).push(g); }
  const sharing = a => [...new Set([...bare.get(`+${a}`)].flatMap(l => holders.get(l) ?? []))];
  const renamed = new Set(added.flatMap(a => sharing(a).filter(g => rename(a, g)).flatMap(g => [a, g])));
  const baseAll = allOf([...base.named].map(f => base.read(f))), headAll = allOf([...head.named].map(f => head.read(f)));
  const cut = added.filter(a => !renamed.has(a) && moved(standIn(of.get(`+${a}`), baseAll)));
  // (the base's file that held the most of an added file's sentences, the first by name where two hold as many: each
  // base file's sentences indexed once, so that many files added read the base once)
  const where = new Map();
  for (const f of [...base.named].sort()) for (const l of linesOf(base.read(f))) { if (!where.has(l)) where.set(l, []); where.get(l).push(f); }
  const from = a => { const n = new Map(); for (const l of of.get(`+${a}`)) for (const f of where.get(l) ?? []) n.set(f, (n.get(f) ?? 0) + 1); return [...n].reduce((m, x) => (x[1] > m[1] || (x[1] === m[1] && x[0] < m[0]) ? x : m), [null, 0])[0]; };
  return {
    added: cut,
    gone: gone.filter(g => !renamed.has(g) && moved(standIn(of.get(`-${g}`), headAll))),
    renames: gone.filter(g => renamed.has(g)),
    byPlace: cut.filter(a => { const f = from(a); return f !== null && f !== ENTRY && placeOf(f) !== placeOf(a); }),
  };
}

// The files a description's lines `Never needed:` name in backticks and say why of: a line that names files and holds
// no word beside them names none. Read line by line, so that no pattern runs over more than one line.
export function neverNeeded(body) {
  const out = new Set();
  for (const line of textOf(body).split("\n")) {
    const m = /^\s*Never needed:([^]*)$/u.exec(line);
    if (!m) continue;
    const names = [...m[1].matchAll(/`([^`]+)`/gu)].map(x => x[1]);
    if (/\p{L}{2,}/u.test(m[1].replace(/`[^`]*`/gu, ""))) names.forEach(n => out.add(n));
  }
  return out;
}

// The three conditions, as failures each with its mend: [] where they hold, or where the change is no cut or join. They
// weigh the two halves together, the core's and a project's; a split by place, where every file added is one and none
// is taken out, is held to the first and the third alone (core-changes/rules.md, "A file is taken or left whole").
export const both = t => t.sum + t.project.sum;

function splitRead(before, after) {
  const opensOf = t => [...t.readers.values(), ...t.project.readers.values()].reduce((sum, reader) => sum + reader.opens, 0);
  const opens = opensOf(after) - opensOf(before), estimate = both(after) - both(before);
  const bytes = estimate - opens * OPEN;
  const signed = n => n > 0 ? `+${n}` : String(n);
  const summary = `Split by place (combined change from base): bytes read ${signed(bytes)}, file opens ${signed(opens)}, estimated bytes ${signed(estimate)} at ${OPEN} bytes per open.`;
  if (bytes * opens >= 0) return summary;
  const weight = -bytes / opens;
  const exact = Number.isInteger(weight) ? weight : `${Math.abs(bytes)}/${Math.abs(opens)}`;
  return `${summary} Break-even at ${exact} bytes per open.`;
}

// The topics of the moves of the floor the owner agreed to, each move named with its issue in .github/read-total.json (#2141)
// A config of any other shape, or past its bounds, names none: every entry must be a list of topic paths, or none counts.
export function agreedTopics(text) {
  try {
    const { agreed } = parseBounded(text ?? "");
    const ok = Array.isArray(agreed) && agreed.length <= 20 && agreed.every(m => m && Array.isArray(m.topics) && m.topics.length <= 20 && m.topics.every(t => typeof t === "string" && /^floor\/topics\/[a-z0-9-]{1,60}\.md$/u.test(t)));
    return ok ? agreed.flatMap(m => m.topics) : [];
  } catch { return []; }
}
const AGREED = agreedTopics(ownText(path.join(ROOT, ".github/read-total.json"), { root: ROOT }));
const bytesOf = s => counted(Buffer.from(s));
const MERGED = / of [0-9a-f]{7}$/u, KIND = /^(?:in a project, )?a builder's task of the kind (.+)$/u;
// A topic's opening: its title and the paragraph after it, with the blank lines that end each.
const openingOf = text => textOf(text).split(/(\n[^\S\n]*\n\s*)/u).slice(0, 4).join("");
// A text's blocks, each paragraph and list item whole and its spacing set aside, so that a pointer wrapped anew is one.
const blocksOf = text => textOf(text).split(/\n[^\S\n]*\n|\n(?=[^\S\n]*(?:[-*+]|\d+\.)\s)/u).map(s => s.trim()).filter(Boolean);
const flat = s => s.replace(/\s+/gu, " ");
// The pointer to a topic: the blocks of a reader's other files on the head that name the topic and the base's same file
// did not hold.
function pointerTo(topic, files, base, head) {
  return files.reduce((sum, f) => {
    const was = new Set(blocksOf(base.read(f)).map(flat));
    return sum + blocksOf(head.read(f)).filter(p => p.includes(topic) && !was.has(flat(p))).reduce((s, p) => s + bytesOf(p), 0);
  }, 0);
}
// A reader reads more only by opening agreed topics that are new on the head (#2141, #2311). A merged pull request's
// reader, by no more than each opening costs, whole; a kind of task whose case each topic's opening names, by no more
// than each topic's opening and its pointer: the cases the agreed designs name, no rise of another kind.
function agreedRise(name, b, h, base, head, agreed) {
  const extra = h.files.filter(f => !b.files.includes(f));
  if (!extra.length || !extra.every(f => agreed.includes(f) && !base.named.has(f) && head.named.has(f))) return false;
  if (MERGED.test(name)) return h.cost - b.cost <= extra.reduce((s, f) => s + bytesOf(head.read(f) ?? "") + OPEN, 0);
  const kind = KIND.exec(name)?.[1], rest = h.files.filter(f => !extra.includes(f));
  return kind !== undefined && extra.every(f => (head.caseOf?.(f) ?? []).includes(kind))
    && h.cost - b.cost <= extra.reduce((s, f) => s + OPEN + bytesOf(openingOf(head.read(f))) + pointerTo(f, rest, base, head), 0);
}
const list = names => names.map(shown).join(", ");
// (what a cut or a join does, as its failure says it)
const howOf = (added, gone) => [added.length ? `adds ${list(added)}, holding text the base's files held` : "", gone.length ? `takes out ${list(gone)}, its text standing in another` : ""].filter(Boolean).join(", and ");
export function conditions(base, head, body = "", agreed = AGREED, changes = cuts(base, head)) {
  const { added, gone, byPlace } = changes;
  if (!added.length && !gone.length) return { cut: false, failures: [] };
  const never = neverNeeded(body), failures = [], how = howOf(added, gone);
  if (both(head) >= both(base)) failures.push(ownMend`this pull request ${how}, a cut or a join, and the total read does not go down, the core's half and a project's together: ${kb(both(base))} before, ${kb(both(head))} after. Mend: cut or join the files along a seam where some reader reads less (core-changes/cleaning.md, "A cut or a join lowers the total read"), or leave the text where it stood`);
  const none = { files: [], bytes: 0, opens: 0, cost: 0 }, split = !gone.length && byPlace.length === added.length;
  const pairs = [...base.readers, ...base.project.readers].map(([name, b]) => [name, b, head.readers.get(name) ?? head.project.readers.get(name) ?? none]);
  const admitted = new Set();
  for (const [name, b, h] of pairs) {
    if (h.cost > b.cost && !split) {
      if (agreedRise(name, b, h, base, head, agreed)) admitted.add(name);
      else failures.push(ownMend`${shown(name)} reads more after this cut or join: ${kb(b.bytes)} in ${b.opens} files before, ${kb(h.bytes)} in ${h.opens} after. Mend: move what it reads back where it read it, or cut along another seam, so that no reader reads more`);
    }
    const lost = b.files.filter(f => head.named.has(f) && !h.files.includes(f) && !never.has(f));
    if (lost.length) failures.push(ownMend`${shown(name)} no longer reads ${list(lost)}, which it read before and which still stands. Mend: have the reading script call it for that reader again, or, where that reader never needed it, add to the description a line \`Never needed:\` naming it in backticks and saying why: an edit of the description runs this check again`);
  }
  return { cut: true, split, failures: [...failures, ...noLess(pairs, admitted)], admitted: [...admitted] };
}
// The modules whose rules moved, each with no entry in the head's `scripts/moved.json`
// whose `to` stands, as a file the head's reading names or a folder that holds one: the paths a sync could not rewrite in
// a project (core-changes/rules.md, "The rules for a kind of project stand in a folder of their own"; #484, point 11).
export const unmapped = (base, head, map, { gone, renames } = classify(base, head)) => [...gone, ...renames].filter(f => MODULES.includes(path.posix.dirname(f)))
  .filter(f => { const to = Object.hasOwn(map, f) ? map[f].to : ""; return !to || !(head.named.has(to) || [...head.named].some(h => h.startsWith(to.endsWith("/") ? to : `${to}/`))); })
  .sort();

// In an agreed move, one where a reader reads more by an agreed topic, every role's start and every other kind of task
// reads less, not merely no more (#2311).
const noLess = (pairs, admitted) => (admitted.size ? pairs : []).filter(([name, b, h]) => !MERGED.test(name) && !admitted.has(name) && h.cost === b.cost)
  .map(([name, b]) => ownMend`${shown(name)} reads no less in this agreed move, which lets ${admitted.size} readers read more by an agreed topic: ${kb(b.bytes)} in ${b.opens} files before and after. Mend: cut along a seam where every role's start and every other kind of task reads less, or leave the text where it stood`);

// The files several kinds of task open, each with the kinds and the bytes all the readers read of it, most first: the
// candidates the core's audit's reader is shown, where a part of a file may be all that most of its readers need.
export function candidates(t, given = []) {
  const lib = gather(t.read, t.list), by = new Map(), now = total(t, given);
  for (const [kind, files] of kindsOf(lib)) for (const f of files) by.set(f, [...(by.get(f) ?? []), kind]);
  const readOf = f => [...now.readers.values()].filter(r => r.files.includes(f)).length * (t.size(f) ?? 0);
  return [...by].filter(([, kinds]) => kinds.length > 1).map(([f, kinds]) => [f, kinds, readOf(f)])
    .sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
}

// Whether this file stands in the core's own repository (its root git's top), not in a project's copy.
// (each folder in the one form the system gives, its links followed and, on Windows, a short name such as RUNNER~1 made
// long, so that git's top and the core's folder are compared alike; #2401, as #2394)
function own() {
  try { return fs.realpathSync.native(git(["rev-parse", "--show-toplevel"]).trim()) === fs.realpathSync.native(ROOT); } catch { return false; }
}

if (guard(import.meta.url)) {
  shownThrough(safe);
  const args = process.argv.slice(2), at = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const known = ["--compare", "--from", "--candidates", "--line"];
  const bad = args.find((a, i) => a.startsWith("--") ? !known.includes(a) : !["--compare", "--from"].includes(args[i - 1]));
  if (bad !== undefined || (args.includes("--compare") && !at("--compare")) || (args.includes("--from") && !at("--from"))) {
    console.error(safe(ownMend`FAIL: the total read does not know ${bad ?? "that call"}. Mend: run node scripts/read-total.mjs [--from <rev>] | --compare <base> | --candidates | --line`));
    process.exit(1);
  }
  if (!own()) {
    console.log("not run: the total read reads the core's own repository alone; here the files the reading script names stand in the copy of the core, which changes only by a sync of what the core's own check passed, so it decides nothing (the core's core-changes/cleaning.md, \"A cut or a join lowers the total read\")");
    process.exit(0);
  }
  const rev = at("--compare") ?? at("--from") ?? "HEAD";
  if (!REVISION.test(rev)) { console.error(safe(ownMend`FAIL: ${rev} is no revision's name. Mend: name the pull request's base, as a commit or a branch`)); process.exit(1); }
  try { git(["rev-parse", "--verify", "-q", `${rev}^{commit}`]); } catch { console.error(safe(ownMend`FAIL: ${rev} is not a commit here. Mend: fetch it (git fetch origin ${rev}), or name the pull request's base`)); process.exit(1); }
  const given = tasks(rev);
  // (rule files past what the total read reads: said with the mend, never a stack)
  process.on("uncaughtException", e => { console.error(safe(`FAIL: ${e?.message ?? e}`)); process.exit(1); });
  if (args.includes("--candidates")) {
    const list = candidates(tree(), given);
    for (const [f, kinds, read] of list) console.log(safe(`${f}: ${kb(read)} read of it in the total, opened by ${kinds.length} kinds of task (${kinds.join(", ")})`));
    if (!list.length) console.log("no file is opened by more than one kind of task");
    process.exit(0);
  }
  if (args.includes("--compare")) {
    const first = total(tree(rev), given), after = total(tree(), given, first), before = total(tree(rev), given, after);
    console.log(`the total read, each role's start, each kind of task and ${given.length} merged pull requests each read by its builder and its reviewer: ${kb(before.sum)} on the base, ${kb(after.sum)} here`);
    console.log(`a project's half, each role's start and each kind of task as a project's copy reads them: ${kb(before.project.sum)} on the base, ${kb(after.project.sum)} here; the two together ${kb(both(before))} on the base, ${kb(both(after))} here`);
    const changes = classify(before, after), lost = unmapped(before, after, movedMap(ROOT), changes);
    for (const f of lost) console.error(safe(ownMend`FAIL: ${shown(f)}, a module the base held, stands no more, and scripts/moved.json leads nowhere from it, so a sync cannot rewrite a project's mentions of it. Mend: give it an entry there whose "to" names the file or folder that holds its rules now (core-changes/rules.md, "The rules for a kind of project stand in a folder of their own")`));
    const { cut, split, failures, admitted } = conditions(before, after, process.env.PR_BODY, AGREED, changes);
    if (split) console.log(splitRead(before, after));
    if (!cut && lost.length) process.exit(1);
    if (!cut) { console.log("ok   no file the reading script names is added with text the base held, or taken out with its text standing in another: no cut or join to hold to the three conditions"); process.exit(0); }
    for (const f of failures) console.error(safe(`FAIL: ${f}`));
    if (failures.length || lost.length) process.exit(1);
    console.log(split
      ? "ok   a split by place: the two halves' sum goes down, and no reader loses a file it read"
      : admitted.length
        ? safe(`ok   an agreed move: the two halves' sum goes down, ${admitted.length} readers read more each only by opening the agreed topic (of the kinds of task, ${[...new Set(admitted.map(n => KIND.exec(n)?.[1]).filter(Boolean))].join(", ") || "none"}; the rest, merged pull requests'), every role's start and every other kind of task reads less, and none loses a file it read`)
        : "ok   a cut or a join: the two halves' sum goes down, no reader reads more, and none loses a file it read");
    process.exit(0);
  }
  const now = total(tree(), given);
  const opens = [...now.readers].filter(([n]) => / of [0-9a-f]{7}$/u.test(n)).reduce((s, [, c]) => s + c.opens, 0);
  if (args.includes("--line")) { console.log(`The total read: ${kb(now.sum)}, over each role's start, each kind of task and the last ${given.length} merged pull requests, each read by its builder and its reviewer in ${opens} files opened (scripts/read-total.mjs)`); process.exit(0); }
  console.log(`the total read: ${kb(now.sum)}, over each role's start, each kind of task and ${given.length} merged pull requests (theirs ${opens} files opened, each counted as ${OPEN} bytes beside its own)`);
  for (const [name, c] of now.readers) if (!/ of [0-9a-f]{7}$/u.test(name)) console.log(safe(`  ${name}: ${kb(c.bytes)} in ${c.opens} files`));
}
