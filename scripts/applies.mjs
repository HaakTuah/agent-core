// When each line of what a session reads applies, and the bytes under each (#692, point 1): the measure of what a
// session reads that is not about its repository, by which points 2 to 6 of that issue are sized. A "line" is a block
// of a rule file's Markdown: a heading, a paragraph or a list item at any depth, with its continuation lines and the
// blank lines after it, so that a file's blocks add up to its bytes (file-size.mjs's count). Each is keyed by its file
// and a hash of its text, and a tags file gives each key one of:
//   always          wherever the file is read
//   core            in the core's own repository alone
//   project         in a project, not in the core
//   kind:<word>     in a kind of project alone (game, screen, repositories, team, sold)
//   fact:<word>     where a fact read from the host or the files holds (private, public, github, a language, a tool)
// A block tagged always that names a slot of the manifest (README.md, "Slots") counts as read through a placeholder.
// A repository's profile is the tags it meets (the tags file's "core" for the core; --is for a project, which meets
// `project`); of what a role reads at its start, of what each kind of task calls for, of each file and of all, it
// prints the bytes under each tag, the bytes that apply, behind a placeholder and not about the repository, and both
// counts: the blocks the files hold beside those the tags file tags. A block no tag covers fails, with its key, so the
// record cannot skip one. The tags file stands for the commit it read ("read"): run there, it gives the record's sums.
// It reads only. Node's own modules and reading.mjs beside it.
//
//   node scripts/applies.mjs <tags>                                  the core as it reads itself
//   node scripts/applies.mjs <tags> --manifest <file> --is <t>,...   a project, with the modules its manifest takes
//   node scripts/applies.mjs --blocks <file>...                      each block of the files: key, bytes, first words
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { counted } from "./file-size.mjs";
import { parseBounded } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { FLOOR, FLOOR_WHEN, kindsOf, leftOut, library, reading, taken } from "./reading.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TAG = /^(?:always|core|project|(?:kind|fact):[a-z][a-z0-9-]*)$/u;
const ITEM = /^(\s*)(?:[-*+]|\d+[.)])\s/u, HEADING = /^#{1,6}\s/u, FENCE = /^\s*(?:```|~~~)/u;

// A text's blocks, in order, each { key, text } with its trailing blank lines; their texts join to the whole.
export function blocks(text) {
  const lines = String(text).replace(/\r\n/gu, "\n").split(/(?<=\n)/u), out = [];
  let fenced = false;
  for (const line of lines) {
    const blank = !line.trim(), last = out.at(-1);
    const starts = !fenced && !blank && (HEADING.test(line) || ITEM.test(line) || !last || !last.text.trim() || /\n\s*\n$/u.test(last.text) || HEADING.test(last.text));
    if (starts) out.push({ text: line }); else if (last) last.text += line; else out.push({ text: line });
    if (FENCE.test(line)) fenced = !fenced;
  }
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
// (in single asterisks: a bold phrase of the same words names no slot)
const named = (text, names) => names.some(n => new RegExp(`(?<!\\*)\\*${n.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}\\*(?!\\*)`, "u").test(text));

// What a block counts as for a repository that meets `profile`: "applies", "placeholder" or "not about it".
export function verdict(tag, text, profile, names) {
  if (tag === "always") return named(text, names) ? "placeholder" : "applies";
  return profile.includes(tag) ? "applies" : "not about it";
}

// The sums for a list of files: { files, blocks, tagged, bytes, byTag, byVerdict, untagged: [file, key] }.
export function measure(files, read, tags, profile, names) {
  const sum = { files: files.length, blocks: 0, tagged: 0, bytes: 0, byTag: {}, byVerdict: { applies: 0, placeholder: 0, "not about it": 0 }, untagged: [] };
  for (const f of files) for (const b of blocks(read(f))) {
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

// The core's reading as a repository with that manifest takes it: each role's start, each kind of task's files, each
// file, then every file.
export function report({ tags, profile, manifest = null, tool = "claude", root = ROOT }) {
  const lib0 = library(root, ""), lib = manifest === null ? lib0 : taken(lib0, leftOut(manifest), "core/");
  const read = f => fs.readFileSync(path.join(root, f), "utf8"), names = slots(read("README.md")), out = [], untagged = new Map();
  const add = (name, files) => { const s = measure(files, read, tags, profile, names); out.push(line(name, s)); for (const [f, k] of s.untagged) untagged.set(`${f} ${k}`, true); };
  for (const r of Object.values(lib.roles).map(x => x.name).sort()) add(`start, ${r}`, reading(lib, { role: r, tools: [tool] }).start);
  for (const [k, files] of kindsOf(lib)) add(`kind ${k}`, files.filter(f => f in lib.modules || f in FLOOR_WHEN));
  const every = [...new Set([FLOOR, ...Object.keys(FLOOR_WHEN), ...Object.keys(lib.roles), ...Object.keys(lib.modules)])].sort();
  for (const f of every) add(`file ${f}`, [f]);
  add("every file", every);
  return { lines: out, untagged: [...untagged.keys()] };
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2), fail = (what, mend) => { console.error(`FAIL: ${what} Mend: ${mend}`); process.exit(1); };
  if (args[0] === "--blocks") {
    if (args.length < 2) fail("--blocks is given no file.", "name each rule file to list, by its path from the core's root.");
    for (const f of args.slice(1)) for (const b of blocks(fs.readFileSync(path.resolve(ROOT, f), "utf8"))) console.log(`${f} ${b.key} ${b.bytes} ${b.text.replace(/\s+/gu, " ").trim().slice(0, 100)}`);
    process.exit(0);
  }
  const at = (flag) => { const i = args.indexOf(flag); return i < 0 ? null : args[i + 1] ?? fail(`${flag} is given no value.`, `give ${flag} its value, as the usage at the top of scripts/applies.mjs shows.`); };
  if (!args[0] || args[0].startsWith("--")) fail("no tags file is given.", "give the tags file first: node scripts/applies.mjs <tags> (the record of #692's point 1 names it).");
  let data;
  let text;
  try { text = fs.readFileSync(args[0], "utf8"); } catch (e) { fail(`the tags file ${JSON.stringify(args[0])} could not be read (${e.code ?? "unreadable"}).`, "give the tags file the record names, as it stands on main."); }
  try { data = parseBounded(text); } catch (e) { fail(`the tags file ${JSON.stringify(args[0])} is no JSON (${e.message}).`, "give the tags file the record names, as it stands on main."); }
  const manifestFile = at("--manifest"), is = at("--is");
  if (Boolean(manifestFile) !== Boolean(is)) fail("--manifest and --is are given apart.", "give both for a project (its manifest, and the tags it meets, comma-separated), or neither for the core.");
  const profile = is ? ["project", ...is.split(",").map(t => t.trim()).filter(Boolean)] : data.core ?? [];
  for (const t of profile) if (!TAG.test(t)) fail(`"${t}" is no tag.`, "give tags as always, core, project, kind:<word> or fact:<word>.");
  const { lines, untagged } = report({ tags: data.tags ?? {}, profile, manifest: manifestFile ? fs.readFileSync(manifestFile, "utf8") : null });
  console.log(`Profile: ${profile.join(", ")}`);
  for (const l of lines) console.log(l);
  if (untagged.length) {
    console.log(`FAIL: ${untagged.length} blocks have no tag, so the measure skipped them. Mend: tag each in ${args[0]} (node scripts/applies.mjs --blocks <file> lists a file's keys), then run it again`);
    for (const u of untagged.slice(0, 20)) console.log(`  ${u}`);
    process.exit(1);
  }
}
