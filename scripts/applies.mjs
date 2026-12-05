// When each line of what a session reads applies, and the bytes under each (#692, point 1): the measure of what a
// session reads that is not about its repository, by which points 2 to 6 of that issue are sized. A "line" is a block
// of a rule file's Markdown as the lexer of `marked` reads it (markdown.mjs): a heading, a paragraph, a list item at
// any depth, a table or a code block, each from the line it starts on to the next block's, so that a file's blocks add
// up to its bytes (file-size.mjs's count). Each is keyed by its file
// and a hash of its text, and a tags file gives each key one of:
//   always          wherever the file is read
//   core            in the core's own repository alone
//   project         in a project, not in the core
//   kind:<word>     in a kind of project alone (game, screen, repositories, team, sold)
//   fact:<word>     where a fact read from the host or the files holds (private, public, github, a language, a tool)
// A block that applies and names a slot of the manifest (README.md, "Slots") counts as read through a placeholder.
// A repository's profile is the tags it meets (the tags file's "core" for the core; --is for a project, which meets
// `project`); of what a role reads at its start, of what each kind of task calls for, of each file and of all, it
// prints the bytes under each tag, the bytes that apply, behind a placeholder and not about the repository, and both
// counts: the blocks the files hold beside those the tags file tags; then, for each kind and fact, its lines outside a
// file of its own and whether they earn a module (#692, point 3); each file whose lines are for two of the places of
// #692's point 2, to be split (point 5); and, in a project, whether a builder's start passes the mark past which its
// rules are rendered (#692, point 4). A block no tag covers fails, with its key, so the
// record cannot skip one; so does a tag no block of the core's files has, a block moved, reworded or gone (#2118). The tags file stands for the commit it read ("read"): run there, it gives the record's sums.
// It reads files and writes none of its own; in a copy, loading `marked` may run the copy's installer once
// (packages.mjs). It imports Node's own modules, `marked` through markdown.mjs, and the scripts beside it:
// file-size.mjs, guards.mjs, markdown.mjs, mend.mjs, own-read.mjs, owner-yes.mjs (for `asks` alone) and reading.mjs.
// Through those two last it loads code that calls `git` and `gh`, which runs nothing on import and none of which it calls.
//
//   node scripts/applies.mjs <tags>                                  the core as it reads itself
//   node scripts/applies.mjs <tags> --manifest <file> --is <t>,...   a project, with the modules its manifest takes
//   node scripts/applies.mjs --blocks <file>...                      each block of the files: key, bytes, first words
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { counted } from "./file-size.mjs";
import { parseBounded } from "./guards.mjs";
import { markdownReader } from "./markdown.mjs";
import { guard } from "./mend.mjs";
import { readOwn } from "./own-read.mjs";
import { asks } from "./owner-yes.mjs";
import { FLOOR, FLOOR_WHEN, kindsOf, leftOut, library, reading, taken } from "./reading.mjs";
import { own } from "./own-mend.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TAG = /^(?:always|core|project|(?:kind|fact):[a-z][a-z0-9-]*)$/u;

// A text's blocks, in order, each { key, text, bytes } with its trailing blank lines; their texts join to the whole.
// `md` is markdown.mjs's reader: a block starts on each line it gives a block (a table's rows past its first left out)
// or a code block.
export function blocks(text, md) {
  const src = String(text).replace(/\r\n/gu, "\n"), lines = src.split(/(?<=\n)/u), read = md(src), out = [];
  const inTable = new Set(read.tables.flatMap(({ i, n }) => Array.from({ length: n - 1 }, (_, k) => i + 1 + k)));
  const starts = new Set([...read.blocks.map(b => b.i).filter(i => !inTable.has(i)), ...read.codes.map(c => c.i)]);
  lines.forEach((line, i) => { if (starts.has(i) || !out.length) out.push({ text: line }); else out.at(-1).text += line; });
  const seen = new Map();
  return out.map(b => {
    const hash = createHash("sha256").update(b.text.replace(/\s+/gu, " ").trim()).digest("hex").slice(0, 10);
    const n = (seen.get(hash) ?? 0) + 1;
    seen.set(hash, n);
    return { key: n > 1 ? `${hash}-${n}` : hash, text: b.text, bytes: counted(Buffer.from(b.text)) };
  });
}

// The slots of the manifest, from README.md's table under "Slots": each italic name in a row's first cell.
export function slots(readme) {
  const part = String(readme).split(/^## Slots\s*$/mu)[1]?.split(/^## /mu)[0] ?? "";
  return [...new Set(part.split("\n").filter(l => /^\|\s*\*/u.test(l)).flatMap(l => [...l.split("|")[1].matchAll(/\*([^*]+)\*/gu)].map(m => m[1].trim())))];
}
// (in single asterisks, a name wrapped across lines too: a bold phrase of the same words names no slot)
const escaped = s => s.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const named = (text, names) => names.some(n => new RegExp(`(?<!\\*)\\*${n.trim().split(/\s+/u).map(escaped).join("\\s+")}\\*(?!\\*)`, "u").test(text));

// What a block counts as for a repository that meets `profile`: "applies", "placeholder" or "not about it".
export function verdict(tag, text, profile, names) {
  if (tag !== "always" && !profile.includes(tag)) return "not about it";
  return named(text, names) ? "placeholder" : "applies";
}

// The sums for a list of files: { files, blocks, tagged, bytes, byTag, byVerdict, untagged: [file, key] }.
export function measure(files, read, tags, profile, names, md) {
  const sum = { files: files.length, blocks: 0, tagged: 0, bytes: 0, byTag: {}, byVerdict: { applies: 0, placeholder: 0, "not about it": 0 }, untagged: [] };
  for (const f of files) for (const b of blocks(read(f), md)) {
    sum.blocks++; sum.bytes += b.bytes;
    const tag = tags[f]?.[b.key];
    if (!TAG.test(tag ?? "")) { sum.untagged.push([f, b.key]); continue; }
    sum.tagged++;
    sum.byTag[tag] = (sum.byTag[tag] ?? 0) + b.bytes;
    sum.byVerdict[verdict(tag, b.text, profile, names)] += b.bytes;
  }
  return sum;
}

const kb = n => `${(n / 1024).toFixed(1)} KB`;
const share = (n, of) => (of ? `${Math.round((100 * n) / of)}%` : "0%");
export function line(name, s) {
  const v = s.byVerdict, tagsSaid = Object.entries(s.byTag).sort(([a], [b]) => a.localeCompare(b)).map(([t, n]) => `${t} ${kb(n)}`).join(", ");
  return `${name}: ${kb(s.bytes)} in ${s.files} files; blocks ${s.blocks}, tagged ${s.tagged}; applies ${kb(v.applies)}, ` +
    `placeholder ${kb(v.placeholder)}, not about it ${kb(v["not about it"])} (${share(v.placeholder + v["not about it"], s.bytes)} of it either); ${tagsSaid}`;
}

// A fact or a kind of project earns a module of its own where its lines outside a file of its own come to this many
// bytes (#692, point 3; the core's `core-changes/rules.md`, "A fact earns a module of its own by the measure").
export const MODULE_MARK = 4096;
// Each case a `kind:` or `fact:` tag names, over the files: the files of its own (where its blocks are half a file's
// bytes or more) and the bytes and files of its blocks elsewhere, sorted by those bytes, the most first.
export function cases(files, read, tags, md) {
  const of = new Map(), at = t => of.get(t) ?? of.set(t, { tag: t, own: [], bytes: 0, in: [] }).get(t);
  for (const f of files) {
    const bs = blocks(read(f), md), whole = bs.reduce((n, b) => n + b.bytes, 0), byTag = new Map();
    for (const b of bs) { const t = tags[f]?.[b.key]; if (/^(?:kind|fact):/u.test(t ?? "") && TAG.test(t)) byTag.set(t, (byTag.get(t) ?? 0) + b.bytes); }
    for (const [t, n] of byTag) { const c = at(t); if (2 * n >= whole) c.own.push(f); else { c.bytes += n; c.in.push(f); } }
  }
  return [...of.values()].sort((a, b) => b.bytes - a.bytes || a.tag.localeCompare(b.tag));
}
export const caseLine = c => `case ${c.tag}: ${kb(c.bytes)} outside a file of its own, in ${c.in.length} files; ` +
  (c.own.length ? `its own: ${c.own.join(", ")}` : c.bytes >= MODULE_MARK ? `none of its own, and it earns one: ${kb(c.bytes)} reach the mark, ${kb(MODULE_MARK)} (#692, point 3)` : `none of its own, under the mark, ${kb(MODULE_MARK)}`);

// The place a tag's lines stand in, by the core's `core-changes/rules.md`, "Where a file stands says whom it is for"
// (#692, point 2): the core alone, a project alone, or every project and the core, a kind's or a fact's lines among
// them, which point 3's mark moves.
const PLACES = { core: "the core alone", project: "a project alone" };
export const placeOf = tag => PLACES[tag] ?? "every project and the core";
// Each file whose lines are for two places or more, with the bytes for each place, the most first (#692, point 5; the
// core's `core-changes/rules.md`, "A file is taken or left whole").
export function splits(files, read, tags, md) {
  const out = [];
  for (const f of files) {
    const by = new Map();
    for (const b of blocks(read(f), md)) { const t = tags[f]?.[b.key]; if (TAG.test(t ?? "")) by.set(placeOf(t), (by.get(placeOf(t)) ?? 0) + b.bytes); }
    if (by.size > 1) out.push({ file: f, places: [...by].sort(([a, m], [b, n]) => n - m || a.localeCompare(b)) });
  }
  return out;
}
export const splitLine = s => `split ${s.file}: lines for ${s.places.map(([p, n]) => `${p} ${kb(n)}`).join(", ")}; ` +
  (asks(s.file) ? "split only on the owner's yes, as a change to it (floor rule 3; #692, points 6 and 11)" : "split, each place's lines into a file of its folder (#692, point 5)");

// In a project, the rules are rendered for it only where more than this share of a builder's start is not about it or
// behind a placeholder (#692, point 4; the core's `core-changes/rules.md`, "Rules are rendered for a project only where
// the layout is not enough").
export const RENDER_MARK = 0.2;
export const renderLine = s => {
  const off = s.byVerdict.placeholder + s.byVerdict["not about it"], tenths = s.bytes ? Math.round((1000 * off) / s.bytes) / 10 : 0;
  // The verdict is read from the share as printed, so a line never says "20.0%" and "past the mark" together.
  return `rendering: a builder's start is ${tenths.toFixed(1)}% not about this project or behind a placeholder (${kb(off)} of ${kb(s.bytes)}); ` +
    (tenths > 100 * RENDER_MARK ? "past the mark, a fifth: the rules are rendered for it (#692, point 4)" : "under the mark, a fifth: its copy is read as it stands (#692, point 4)");
};

// The core's reading as a repository with that manifest takes it: each role's start, each kind of task's files, each
// file, every file, then each case a tag names and whether it earns a module, each file to be split, and, in a project,
// whether its rules are rendered.
export function report({ tags, profile, md, manifest = null, tool = "claude", root = ROOT }) {
  const lib0 = library(root, ""), lib = manifest === null ? lib0 : taken(lib0, leftOut(manifest), "core/");
  const read = f => readOwn(path.join(root, f), { root }), names = slots(read("README.md")), out = [], untagged = new Map();
  const add = (name, files) => { const s = measure(files, read, tags, profile, names, md); out.push(line(name, s)); for (const [f, k] of s.untagged) untagged.set(`${f} ${k}`, true); return s; };
  const starts = new Map(Object.values(lib.roles).map(x => x.name).sort().map(r => [r, add(`start, ${r}`, reading(lib, { role: r, tools: [tool] }).start)]));
  for (const [k, files] of kindsOf(lib)) add(`kind ${k}`, files.filter(f => f in lib.modules || f in FLOOR_WHEN));
  const every = [...new Set([FLOOR, ...Object.keys(FLOOR_WHEN), ...Object.keys(lib.roles), ...Object.keys(lib.modules)])].sort();
  for (const f of every) add(`file ${f}`, [f]);
  add("every file", every);
  // The cases over every file of the core's, a module a manifest leaves out among them: a file of a case's own counts
  // as its own wherever it is taken.
  const all = [...new Set([FLOOR, ...Object.keys(FLOOR_WHEN), ...Object.keys(lib0.roles), ...Object.keys(lib0.modules)])].sort();
  for (const c of cases(all, read, tags, md)) out.push(caseLine(c));
  for (const s of splits(all, read, tags, md)) out.push(splitLine(s));
  const stale = staleTags(tags, all, read, md);
  // The same sum as the line "start, builder" above, so the two cannot disagree.
  if (manifest !== null) out.push(renderLine(starts.get("builder")));
  return { lines: out, untagged: [...untagged.keys()], stale };
}

// Each key the tags file gives that names no block of the files measured, by file and key (#2118): a tag left behind by a
// block moved, reworded or gone, which counts in no sum and would say the record read a block it did not.
export function staleTags(tags, files, read, md) {
  const have = new Set(files), out = [];
  for (const [f, keys] of Object.entries(tags)) {
    const now = new Set(have.has(f) ? blocks(read(f), md).map(b => b.key) : []);
    for (const k of Object.keys(keys !== null && typeof keys === "object" ? keys : {})) if (!now.has(k)) out.push(`${f} ${k}`);
  }
  return out;
}

// The command line, run in the process that calls it: what it prints goes to `say`, and it returns the exit code.
const fail = (what, mend) => { throw Object.assign(new Error(own`FAIL: ${what} Mend: ${mend}`), { told: true }); };
const USAGE = "as the usage at the top of scripts/applies.mjs shows";

function listBlocks(files, md, say) {
  if (!files.length) fail("--blocks is given no file.", "name each rule file to list, by its path from the core's root.");
  for (const f of files) for (const b of blocks(readOwn(path.resolve(ROOT, f), { root: ROOT }), md)) say.log(`${f} ${b.key} ${b.bytes} ${b.text.replace(/\s+/gu, " ").trim().slice(0, 100)}`);
  return 0;
}

function readTags(file) {
  const mend = "give the tags file the record names, as it stands on main.";
  if (!file || file.startsWith("--")) fail("no tags file is given.", "give the tags file first: node scripts/applies.mjs <tags> (the record of #692's point 1 names it).");
  let text;
  try { text = readOwn(file, { root: path.dirname(file) }); } catch (e) { fail(`the tags file ${JSON.stringify(file)} could not be read (${e.code ?? "unreadable"}).`, mend); }
  try { return parseBounded(text); } catch (e) { return fail(`the tags file ${JSON.stringify(file)} is no JSON (${e.message}).`, mend); }
}

// The repository's profile and its manifest's text: the tags file's "core", or a project's from --manifest and --is.
function profileOf(args, data) {
  const at = flag => { const i = args.indexOf(flag); return i < 0 ? null : args[i + 1] ?? fail(`${flag} is given no value.`, `give ${flag} its value, ${USAGE}.`); };
  const manifestFile = at("--manifest"), is = at("--is");
  if (Boolean(manifestFile) !== Boolean(is)) fail("--manifest and --is are given apart.", "give both for a project (its manifest, and the tags it meets, comma-separated), or neither for the core.");
  const profile = is ? ["project", ...is.split(",").map(t => t.trim()).filter(Boolean)] : data.core ?? [];
  for (const t of profile) if (!TAG.test(t)) fail(`"${t}" is no tag.`, "give tags as always, core, project, kind:<word> or fact:<word>.");
  return { profile, manifest: manifestFile ? readOwn(manifestFile, { root: path.dirname(manifestFile) }) : null };
}

function printMeasure(file, data, { profile, manifest }, md, say) {
  const { lines, untagged, stale } = report({ tags: data.tags ?? {}, profile, md, manifest });
  say.log(`Profile: ${profile.join(", ")}`);
  for (const l of lines) say.log(l);
  if (untagged.length) {
    say.log(own`FAIL: ${untagged.length} blocks have no tag, so the measure skipped them. Mend: tag each in ${file} (node scripts/applies.mjs --blocks <file> lists a file's keys), then run it again`);
    for (const u of untagged.slice(0, 20)) say.log(`  ${u}`);
  }
  if (stale.length) {
    say.log(own`FAIL: ${stale.length} tags name no block of the files read, a block moved, reworded or gone. Mend: take each out of ${file} (node scripts/applies.mjs --blocks <file> lists a file's keys), then run it again`);
    for (const u of stale.slice(0, 20)) say.log(`  ${u}`);
  }
  return untagged.length || stale.length ? 1 : 0;
}

export function main(args, md, say = { log: console.log, error: console.error }) {
  try {
    if (args[0] === "--blocks") return listBlocks(args.slice(1), md, say);
    const data = readTags(args[0]);
    return printMeasure(args[0], data, profileOf(args, data), md, say);
  } catch (e) {
    if (!e.told) throw e;
    say.error(e.message);
    return 1;
  }
}

if (guard(import.meta.url)) process.exit(main(process.argv.slice(2), await markdownReader()));
