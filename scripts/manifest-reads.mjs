// The manifest against the modules, and the README's table against scripts/slots.json (#157, #481; core-changes/projects.md, "Nothing
// locks a project", and tasks/rules.md, "What can be read is never asked or declared"). A project's `core-manifest.md`
// takes the general modules and names its kinds, or, in the old form, names every
// module of the core in its "Modules:" line, where that is a list and not "all", takes or leaves out with a reason. It
// REPORTS and never fails in a project: a list that was missing before this check came is no breach of the project's
// own, and each note says the line to add. The copies workflow runs it, a step of a job that already runs, so no job
// is added. A slot asks the project for no row: each is read by a script or has a default, as its mark says, and a row
// only overrides it.
//
// A module a list leaves out is named in a line of the manifest, `Not taken: ` and each module as `<name>.md` in
// backticks followed by its reason in brackets, as: Not taken: `game-design.md` (the project is no game).
//
// In the core's own repository (`--core`) each slot of its README's table carries one mark in its third column:
// "read:" naming in backticks a reader that stands in the core, "choice:" with its default ("left out, ..."), or
// "cannot be read:" with its reason and then its default; a slot with none, or a mark short of its part, fails, saying
// the mend. Node's own modules and git only.
//
//   node core/scripts/manifest-reads.mjs    from a project: the notes, or that none is needed; exits 0
//   node scripts/manifest-reads.mjs --core  in the core's own repository: fails a slot's mark short of its part
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { logged, seen, unrooted } from "./guards.mjs";
import { slotChoice } from "./manifest-rows.mjs";
import { MODULES, PROJECT_KINDS, listOf, moduleOf, modulesOf, namesAt, namesIn, real, realFiles, regular } from "./reading.mjs";
import { FILES as KIT_FILES } from "./kit-files.mjs";
import { SKILLS } from "./core-owned.mjs";
import { copyOf, manifestRead, projectAt, readCore } from "./core-path.mjs";
import { ownText } from "./own-read.mjs";
import { slotDefinitions } from "./slots.mjs";
import { movedModules } from "./moved.mjs";
import { guard } from "./mend.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

const plain = s => s.toLowerCase().replace(/[‘’]/gu, "'").replace(/\s+/gu, " ").trim();
// (a phrase in italics may run over one line break, as a module's text wraps it: "*where the numbers\n  go*"; the
// wrapped part starts at its first character that is no blank, so a long blank line is read once, not tried each way)
const italics = (text, normalize = plain) => [...String(text).matchAll(/(?<![*\w])\*([^*\n]+?(?:\n[ \t]*[^*\s][^*\n]*?)?)\*(?![*\w])/gu)].map(m => normalize(m[1]));
const section = (lines, title) => {
  // Keep each row as written: stripping a comment must never create a value.
  const visible = seen(lines.join("\n")).split("\n");
  const at = lines.findIndex((l, i) => l.trimEnd() === title && l === visible[i]);
  if (at < 0) return [];
  const end = visible.findIndex((l, i) => i > at && /^#{1,2} /u.test(l));
  return lines.filter((l, i) => i > at && (end < 0 || i < end) && l === visible[i]);
};
// Tables with arbitrary columns, including Tools and the README's marks. Four spaces or a tab start code.
const rows = lines => lines.filter(l => /^ {0,3}\|/u.test(l)).map(l => l.replace(/\|[ \t]*$/u, "").split("|").slice(1).map(c => c.trim()))
  .filter(r => r.length >= 2 && !/^[-: ]+$/u.test(r[0]) && !/^slot$/iu.test(r[0]));
export const tableRows = (text, title) => rows(section(String(text ?? "").split(/\r?\n/u), title));

// Unlike ordinary choices, a declaration about spending must still start in column one. A second row,
// even one indented as a table row, cannot let a project treat billed minutes as free.
export function declaredChoice(manifest, slot) {
  if (slot === "billed minutes" && /^ {1,3}\|[ \t]*\*billed minutes\*[ \t]*\|/mu.test(seen(manifest))) return undefined;
  return slotChoice(manifest, slot, { closingPipe: slot === "shares its counts" });
}

// The README's "Slots" table: each slot's name, what a project fills in, and its mark, as the third column gives it.
export function slotTable(readme) {
  const out = new Map();
  for (const [first, what, mark = ""] of rows(section(String(readme).split(/\r?\n/u), "## Slots"))) {
    for (const name of italics(first, s => s.trim())) {
      if (out.has(name)) throw new Error(`repeated slot *${name}* in the README`);
      out.set(name, { what, mark });
    }
  }
  return out;
}

// What a mark lacks, or "" where it has each part: "read:" names a reader, in backticks, that `stands(path)` finds in
// the core; "choice:" gives its default, "left out, " and what; "cannot be read:" gives its reason, then its default.
export function markGap(mark, stands) {
  const kind = /^(read|choice|cannot be read):\s*(?!\s)(.*)$/su.exec(mark);
  if (!kind) return `carries none of the three marks ("read:", "choice:" or "cannot be read:")`;
  const [, what, rest] = kind;
  if (what === "read") {
    const named = [...rest.matchAll(/`([\w./-]+\.(?:mjs|js|sh|yml|json))`/gu)].map(m => m[1]);
    if (!named.length) return `is marked "read:" and names no reader, a script or workflow in backticks`;
    const gone = named.filter(f => !stands(f));
    return gone.length ? `is marked "read:" by ${gone.map(f => `\`${f}\``).join(", ")}, which the core does not hold` : "";
  }
  const at = rest.search(/\bleft out, \S/u);
  if (at < 0) return `is marked "${what}:" with no default ("left out, " and what stands in its place)`;
  return what === "cannot be read" && !/\w/u.test(rest.slice(0, at)) ? `is marked "cannot be read:" with no reason before its default` : "";
}

// The core's own: each slot of its README's table whose mark lacks a part or differs from the definition.
export function markGaps(readme, stands, definitions = null) {
  const slots = slotTable(readme);
  if (!slots.size) return [own`README.md has no "## Slots" table, which names each slot and its mark. Mend: write it back, a row a slot: its name in italics, what a project fills in, and its mark`];
  const out = [];
  for (const [name, { mark }] of slots) {
    const gap = markGap(mark, stands);
    if (gap) out.push(own`README.md, "Slots": *${name}* ${gap}. Mend: give its row's third column "read:" and its reader where a script reads it, else "choice:" or "cannot be read:" with the reason, each with its default ("left out, ..."), as tasks/rules.md, "What can be read is never asked or declared", says`);
  }
  if (definitions) for (const name of new Set([...definitions.keys(), ...slots.keys()])) {
    const expected = definitions.get(name)?.mark;
    if (expected === slots.get(name)?.mark) continue;
    const gap = expected && markGap(expected, stands);
    if (gap) out.push(own`scripts/slots.json: *${name}* ${gap}. Mend: correct its mark, reader or default in scripts/slots.json and update the README table`);
    else out.push(own`README.md, "Slots": *${name}* differs from scripts/slots.json. Mend: match the table's names and marks to scripts/slots.json`);
  }
  return out;
}

// The module that holds a moved module's text now (`to`, the path it went to), or null where it went to a file no
// project takes as a module, a role's (#1259, point 1).
export const heldIn = (to, known) => { const base = path.posix.basename(to); return MODULES.some(d => to === `${d}/${base}`) && known.includes(base) ? base : null; };
// The lines of the manifest's "Differences", each that holds more than space (steps.mjs and the description check,
// beside this file, read them here).
export const differencesOf = manifest => (/^## Differences\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/mu.exec(String(manifest ?? ""))?.[1] ?? "").split(/\r?\n/u).filter(l => l.trim());

// Where each module a list neither takes nor leaves out goes (#1094): where a fact of the project read exactly decides
// it, it is taken, or left out with that fact as its reason; where none does, its taking is the owner's choice: it is
// taken, as the starter kit takes it, and named on the manifest's line "Modules to confirm:", which asks the owner once
// (the steps of the sync notes 160, 470, 480 and 500 write them, step-writers.mjs's writeModules; that of 23 November
// 2026 asks the confirmation). A module the line "Not taken:" names, with a reason or without, is never taken.
//
// The facts (`factsOf`): `game`, the manifest's slots hold a game's row (one of `gameSlots`, the kit's rows for a game);
// `oneRepository`, its "Core:" line has the copy whole under core/ (false where a library carries it or it stands
// elsewhere, null where the line cannot be read); `screen`, the project holds a file a screen is made of (SCREEN_FILE);
// `tools`, the tool modules whose folder holds a file of the project's own, none the starter kit writes (TOOL_FOLDERS;
// #2265, point 2); `writers`, how many people the host lets write, where the caller read it, else null.
export const CONFIRM = "Modules to confirm:";
export const SCREEN_FILE = /\.(?:html?|jsx|tsx|vue|svelte|xaml|axaml|razor|cshtml|storyboard|xib)$/iu;
// A tool's module and the places its files stand in (a folder ends in "/"): a project that holds none of its own uses
// no such tool, and its sessions read nothing of it. The kit writes some of them in every project (kitWrites).
export const TOOL_FOLDERS = { "kiro.md": [".kiro/"], "antigravity.md": [".agents/", ".agent/", "GEMINI.md"], "copilot.md": [".github/copilot-instructions.md", ".github/instructions/", ".github/agents/", ".github/prompts/", ".github/skills/", ".github/hooks/"] };
const kitFiles = new Set(KIT_FILES.map(([, to]) => to));
const kitWrites = f => kitFiles.has(f) || SKILLS.test(f);
// Antigravity reads GEMINI.md and its folders in each folder up to the root (tools/antigravity.md), so they count at any
// depth, as path parts; the rest of the list stands at the root alone. The lists of other files naming tools' folders:
// rule-files.mjs (FOLDERS, TOOL_FILES) and agent-tools-entries.mjs (SKILL_FOLDERS).
const ANYWHERE = new Set(["antigravity.md"]);
const holds = (n, f) => TOOL_FOLDERS[n].some(t => {
  const at = ANYWHERE.has(n) ? ["", ...f.split("/").slice(0, -1).map((_, i, a) => `${a.slice(0, i + 1).join("/")}/`)] : [""];
  return at.some(dir => t.endsWith("/") ? f.startsWith(dir + t) : f === dir + t);
});
export function factsOf({ manifest, files = [], gameSlots = [], writers = null }) {
  const slots = new Set(tableRows(manifest, "## Slots").flatMap(([first]) => italics(first)));
  const core = readCore(manifest), ofOwn = ownFiles(manifest, files);
  return { game: gameSlots.some(s => slots.has(plain(s))), oneRepository: core.wrong ? null : core.form === "copied" && core.path === "core/", screen: files.some(f => SCREEN_FILE.test(f)),
    tools: new Set(Object.keys(TOOL_FOLDERS).filter(n => ofOwn[n])), writers };
}
// Read a project's kinds at setup, or to show the facts beside a legacy manifest at sync. The host's count
// is given by the session running the kit or sync, as for the old list (#2265). Only the project's own screens
// count. The starter kit writes its copy directly under core/, so a new project starts with one repository.
export function kindsOfProject({ manifest = "", files = [], game = false, writers = null }) {
  const core = readCore(manifest), copy = core.wrong ? "core/" : core.path.endsWith("/") ? core.path : `${core.path}/`;
  const facts = factsOf({ manifest, files: files.filter(f => !f.startsWith(copy) && !f.split("/").includes("node_modules")), writers });
  const kinds = new Set();
  if (facts.screen) kinds.add("screens");
  if (game) kinds.add("game");
  if (facts.oneRepository === false) kinds.add("repositories");
  if (facts.writers > 1) kinds.add("teams");
  return kinds;
}
// Each tool's first file of its own: in its folders, neither in the core's copy, which holds tools' files and no
// project's, nor one the kit writes; undefined where it holds none.
function ownFiles(manifest, files) {
  const core = readCore(manifest), copyAt = core.wrong ? "core/" : core.path.endsWith("/") ? core.path : `${core.path}/`;
  return Object.fromEntries(Object.keys(TOOL_FOLDERS).map(n => [n, files.find(f => !f.startsWith(copyAt) && !kitWrites(f) && holds(n, f))]));
}
// What says a project uses each tool TOOL_FOLDERS names (#2370), { [module]: { file, row } }: the first file of its own
// in the tool's folder, as `factsOf` reads it, and the first row of the manifest's "Tools" table that names it, by its
// module's name as a whole word in any case, a hyphen after it allowed ("Kiro", "kiro-cli"), which says so where no
// file does yet; each undefined where none does. Neither "Kinds:" nor the old "Modules:" says a tool is used.
// converge.mjs prints what it found where it takes a tool's parts out or leaves them.
export function toolSigns({ manifest = "", files = [] }) {
  const said = tableRows(manifest, "## Tools").map(r => r.join(" | ")), ofOwn = ownFiles(manifest, files);
  return Object.fromEntries(Object.keys(TOOL_FOLDERS).map(n => [n, { file: ofOwn[n], row: said.find(r => new RegExp(`(?<![\\w-])${n.replace(/\.md$/u, "")}(?!\\w)`, "iu").test(r)) }]));
}
// The tools a project uses, of those TOOL_FOLDERS names: each `toolSigns` gives a sign of. The kit writes a tool's own
// parts only where this names it (kit-files.mjs, `uses`).
export const toolsUsed = facts => new Set(Object.entries(toolSigns(facts)).filter(([, s]) => s.file || s.row).map(([n]) => n));
// One module's place from the facts: { take, why } where a fact decides it, { take: true, choice: true } where none does.
export function placeOf(name, facts) {
  if (name === "game-design.md") return facts.game ? { take: true, why: "a game's row in the manifest" } : { take: false, why: "the project is no game: its manifest holds no game's row" };
  if (name === "repositories.md" && facts.oneRepository !== null) return facts.oneRepository ? { take: false, why: "one repository, which no library carries the core into" } : { take: true, why: "its \"Core:\" line names a library or a path other than core/" };
  if (name === "screens.md" && facts.screen) return { take: true, why: "the project holds a file a screen is made of" };
  if (name in TOOL_FOLDERS && facts.tools) return facts.tools.has(name) ? { take: true, why: "a file of the tool's own folder" } : { take: false, why: `the project holds no file of ${name.replace(/\.md$/u, "")}'s own, in ${TOOL_FOLDERS[name][0]}` };
  if (name === "teams.md" && Number.isInteger(facts.writers)) return facts.writers > 1 ? { take: true, why: "the host lets more than one person write" } : { take: false, why: "the host lets one person write" };
  return { take: true, choice: true };
}
// The modules split from one a project already places, each with the one it came from (#913): a list that takes that
// one takes it, and one that leaves that one out leaves it out, so a split asks the owner nothing.
export const SPLIT_FROM = { "moves.md": "choices.md", "test-strength.md": "code-shape.md", "test-runs.md": "tests.md",
  "test-writing.md": "tests.md", "review-record.md": "reviews.md" };
// Each module of `names` (`only`: of those alone) the manifest's list neither takes nor names on its line "Not taken:",
// with its place: [{ name, take, why, choice }], in the order of the names; [] where the line says "all"; null where
// it cannot be read. `known`: the core's modules, by which a bare list is read (modulesOf).
export function toPlace(manifest, names, facts, only = null, known = names) {
  const { taken, notTaken } = modulesOf(manifest, known);
  if (taken === "all") return [];
  if (taken === null) return null;
  const fromSplit = name => { const from = SPLIT_FROM[name]; return !from ? null : taken.has(from) ? { take: true, why: `split from ${from}, which it takes` } : notTaken.has(from) ? { take: false, why: `split from ${from}, which it leaves out` } : null; };
  return [...names].sort().filter(n => (!only || only.includes(n)) && !taken.has(n) && !notTaken.has(n)).map(name => ({ name, ...(fromSplit(name) ?? placeOf(name, facts)) }));
}
// The modules the manifest's line "Modules to confirm:" names.
export const toConfirm = manifest => new Set(namesIn(new RegExp(`^${CONFIRM}\\s*(.*)$`, "mu").exec(String(manifest ?? ""))?.[1] ?? ""));
// The manifest with each module of `places` in its place: added to the "Modules:" list, or to the line "Not taken:" with
// its reason, and each taken by choice to the line "Modules to confirm:" too, a line made under the "Modules:" line
// where it is not yet; the rest of the text as it stood. A name added to the list takes the form the names there take,
// in backticks or bare, with ".md" or, where none has it, without (#1248, point 2). Throws where the "Modules:" line
// holds no list to add to.
export function placed(manifest, places) {
  const eol = /\r\n/u.test(manifest) ? "\r\n" : "\n", lines = String(manifest).split(/\r?\n/u);
  const at = lines.findIndex(l => /\bModules:/u.test(l)), list = at < 0 ? null : listOf(lines[at]);
  if (!list) throw new Error('its "Modules:" line names no module to add to');
  const named = list => list.map(p => `\`${p.name}\``).join(", ");
  const take = places.filter(p => p.take), out = places.filter(p => !p.take), chosen = places.filter(p => p.choice);
  // (a list in order, as the kit writes it, stays in order; any other gains the names at its end)
  if (take.length) {
    const { head, tail, ticks, items } = list, noExt = items.every(i => !/\.md$/u.test(i.raw.trim()));
    const shown = names => names.map(n => ticks ? `\`${n}\`` : n).join(", ");
    const raws = items.map(i => i.raw), added = take.map(p => noExt ? p.name.replace(/\.md$/u, "") : p.name);
    const inOrder = list.list === shown(raws) && raws.every((n, i) => !i || raws[i - 1] <= n);
    lines[at] = `${head}${inOrder ? shown([...raws, ...added].sort()) : `${list.list}, ${shown(added)}`}${tail}`;
  }
  // (a line added to, its last full stop moved after what it gains; "Not taken:" made under the last of the module
  // lines, and the line to confirm made a paragraph of its own after theirs, so the kit's paragraph stays as it writes it)
  const add = (head, what) => {
    const i = lines.findIndex(l => l.startsWith(head));
    if (i >= 0) { const t = lines[i].trimEnd(); lines[i] = `${t.endsWith(".") ? t.slice(0, -1) : t}, ${what}.`; return; }
    let after = at;
    if (head === CONFIRM) while ((lines[after + 1] ?? "").trim()) after++;
    else while (/^Not taken:/u.test(lines[after + 1] ?? "")) after++;
    lines.splice(after + 1, 0, ...(head === CONFIRM ? ["", `${head} ${what}.`] : [`${head} ${what}.`]));
  };
  if (out.length) add("Not taken:", out.map(p => `\`${p.name}\` (${p.why})`).join(", "));
  if (chosen.length) add(CONFIRM, named(chosen));
  return lines.join(eol);
}

// What a project's manifest lacks, one note each, with the mend: the modules of `moduleTexts` ({ name: text }) its list
// neither takes nor leaves out; a name the core moved (`movedTo`, as modulesOf takes it) says where its text went.
export function notes({ manifest, moduleTexts, where = {}, movedTo = {} }) {
  const out = [];
  // (a module's part, which goes with its module, is never asked of the list: reading.mjs, moduleOf)
  const names = Object.keys(moduleTexts).filter(n => moduleOf(n) === n).sort();
  const { taken, notTaken, line, kinds } = modulesOf(manifest, names, movedTo);
  if (kinds === null) return [`core-manifest.md: write one "Kinds:" line naming the project's kinds (${Object.keys(PROJECT_KINDS).join(", ")}, parted by commas, or none), as in the README's "The manifest's format"`];
  if (taken === null) out.push(`core-manifest.md: its "Modules:" line (${line ? `"${line}"` : "none found"}) is neither "all" nor a list of the core's modules, each as \`<name>.md\` in backticks or by its bare name, parted by commas, so the modules it takes cannot be read; write it as the README's "The manifest's format" has it ("Modules: all." or a list)`);
  if (taken instanceof Set) {
    for (const n of [...taken].filter(n => !names.includes(n)).sort()) {
      const to = Object.hasOwn(movedTo, n) ? movedTo[n] : null, module = to && heldIn(to, names);
      const now = to ? `; its text moved to core/${to}, ${module ? `so \`${module}\` takes its place there` : "which no project takes as a module"}` : "";
      out.push(`core-manifest.md: its "Modules:" line names ${n}, which is no module of the core (${MODULES.map(d => `core/${d}/`).join(", ")})${now}; take it out of the line${to ? " (`node core/scripts/steps.mjs --write` does so)" : ""}`);
    }
    for (const n of names.filter(n => !taken.has(n) && !notTaken.get(n))) {
      out.push(`core-manifest.md: core/${where[n] ?? "tasks"}/${n} is neither on the "Modules:" line nor left out with a reason; add \`${n}\` to the line where the project takes it, or add it to a line "Not taken: \`${n}\` (<why it does not apply here>)." under it`);
    }
  }
  return out;
}

// (the Markdown files of a folder of the copy at `home`, as reading.mjs reads them: each a regular file, no link at any
// depth followed, a folder, a device or a pipe passed over; it throws where the folder is no real one)
const mdIn = (home, dir) => {
  if (real(home, dir) !== "folder") throw new Error(`${dir}/ of the core's copy is no folder of its own`);
  return realFiles(home, dir, new Set());
};
const readDir = (home, dir) => Object.fromEntries(mdIn(home, dir).map(f => [f, regular(home, `${dir}/${f}`) ?? ""]));
// The names of the modules of the core, or of a copy of it, at `home`.
export { listOf, modulesOf };
export const moduleNames = home => { for (const d of MODULES) mdIn(home, d); return namesAt(home).sort(); };

// The notes of the project at `root` whose copy is at `home`, read against the copy's modules (attached.mjs reads them
// too); throws where either cannot be read.
export function projectNotes(root, home) {
  // (the modules, by name, from each folder that holds them)
  const where = Object.fromEntries(MODULES.flatMap(d => Object.keys(readDir(home, d)).map(n => [n, d])));
  const moduleTexts = Object.assign({}, ...MODULES.map(d => readDir(home, d)));
  const { text: manifest, unread } = manifestRead(path.join(root, "core-manifest.md"));
  if (manifest === null) throw new Error("core-manifest.md is not there");
  if (unread) throw new Error(unread); // (never read as a manifest that takes nothing)
  return notes({ manifest, moduleTexts, where, movedTo: movedModules(home) });
}

// The most bytes of the core's README.md read (82 KB on 28 November 2026).
const README_MOST = 1 << 20;

function main() {
  const core = process.argv.includes("--core");
  const here = path.dirname(fileURLToPath(import.meta.url));
  let root = path.resolve(here, core ? ".." : "../..");
  try {
    root = projectAt(here).root || gitExec(["rev-parse", "--show-toplevel"], { cwd: here, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const home = core ? root : path.join(root, copyOf(root));
    if (core) {
      // (a regular file of the core's own within a bound, as the core's other readers read one: anything else fails)
      const readme = ownText(path.join(home, "README.md"), { root: home, linked: false, bound: README_MOST });
      if (readme === null) { console.error(own`FAIL: the core's README.md is no regular file of at most ${README_MOST} bytes, or could not be read. Mend: run it from a clone of the core, where README.md stands as a file of its own`); return 1; }
      const found = markGaps(readme, f => !path.isAbsolute(f) && !f.split("/").includes("..") && fs.existsSync(path.join(home, f)), slotDefinitions(home));
      for (const f of found) console.error(`FAIL: ${logged(f)}`);
      if (found.length) return 1;
      console.log("each slot of the README's table carries its mark: read by a reader that stands here, or a default");
      return 0;
    }
    const found = projectNotes(root, home);
    // (a manifest's text is data: a control character, a lone carriage return too, would start a line of its own in the
    // log, and a line led by "::" is a command to the runner)
    for (const f of found) console.log(`note ${logged(f)}`);
    console.log(found.length ? `note ${found.length} lines of the manifest to add; nothing fails over them (core-changes/projects.md of the core, "Nothing locks a project")` : "ok   the manifest takes or leaves out each module");
  } catch (e) {
    // (a project that cannot be read this way is told so, never failed over it)
    // (the error is Node's, which names the file by its place on this machine: it is named from the project's root)
    const said = logged(unrooted(e.message, root));
    if (core) { console.error(own`FAIL: the core's slots could not be read (${said}). Mend: check scripts/slots.json and the README.md table in a clone of the core`); return 1; }
    console.log(`note the manifest could not be read against the modules (${said})`);
  }
  return 0;
}

if (guard(import.meta.url)) process.exitCode = main();
