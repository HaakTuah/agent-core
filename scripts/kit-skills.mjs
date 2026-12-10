// What the starter kit and the one process (converge.mjs) write for each agent tool to load a module of the core when a
// task needs it, and only then (#1116, point 1; #692): for each module of the core's copy read on need, never at a
// role's start, a small file in each tool's own form, whose description is the first sentence of the module's opening
// ("Read when ..."), its asides and the kinds and paths the reading script gives left out, and whose body points to the module in the copy, the rule text staying the core's own (#1116, point
// 3). Each tool reads the description ahead of the work and the module once a task matches it (tasks/tools.md, "Each
// tool loads what a task needs"). It reads the core's files only where `rendered` is asked and a project's only where
// `gone` is, and writes none.
import fs from "node:fs";
import path from "node:path";
import { SKILLS, SKILL_MARK, dropped } from "./core-owned.mjs";
import { atCopy } from "./core-path.mjs";
import { TOOL_PARTS } from "./kit-tool-parts.mjs";
import { own } from "./own-mend.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { HERE, THERE, UNITS, whenOf } from "./reading.mjs";

// Each tool's form, by the folder it reads (its documentation, read on 30 November 2026: tools/<its part>.md):
// Claude Code's skills; the shared skill format, which Codex, Copilot, Antigravity and Kiro's command line read; and
// Kiro's own skills, which its editor and command line read and which win over a shared one of the same name, so Kiro
// is offered each module once: a tool's own form (`tool`, its module), written only into a project that uses the tool
// (#2370). Kiro's steering and Antigravity's rules carry only what is read at the start: a module
// offered there and as a skill would be offered twice. The paths stand in core-owned.mjs (`SKILLS`) too, which takes
// each as the core's whole file.
export const FORMS = [
  { folder: ".claude/skills", to: name => `.claude/skills/${name}/SKILL.md` },
  { folder: ".agents/skills", to: name => `.agents/skills/${name}/SKILL.md` },
  { folder: ".kiro/skills", to: name => `.kiro/skills/${name}/SKILL.md`, tool: "kiro.md" },
];
// A part of a tool's own, by its path: one of kit-tool-parts.mjs, or a file under a tool's own form of the skills
// (`toolSkill`), whose deletion pure-sync.mjs never proves pure, a skill only where the kit still writes it (#2370).
export const toolSkill = f => FORMS.some(form => form.tool && f.startsWith(`${form.folder}/`));
export const toolPart = f => TOOL_PARTS.some(part => part.to === f) || toolSkill(f);

// The shared format's name: lowercase letters and digits in runs joined by one hyphen, at most 64 (agentskills.io);
// a module's is "core-" and its path in the core, the folders, and a part's name its module's (reading.mjs, moduleOf),
// joined by hyphens.
const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
export const nameOf = file => `core-${file.replace(/\.md$/u, "").replaceAll(/[/.]/gu, "-")}`;
export const named = name => NAME.test(name) && name.length <= 64;

// A module's description: what lets a session tell when to open it, listed at every start (#2265, point 1). It is the
// first sentence of the module's opening (the lines after its title up to a blank line or its first point), with no
// bracketed aside and none of the kinds and paths the reading script matches, cut at the end of its last sentence
// within 1024 characters, the shared format's bound.
const LIST = "`[^`\\n]+`(?:(?:,? (?:and|or) |, )`[^`\\n]+`)*";
const MATCHED = new RegExp(`(?:[:;,] )?(?:and )?the (?:kinds?|paths?) ${LIST}(?:, (?:which|whose) [^;.]*)?`, "gu");
// A text with each bracketed aside taken out, a space before it with it, nested asides within it, in one pass; a bracket
// left unclosed stays.
function unbracketed(text) {
  const open = [], edge = new Array(text.length + 1).fill(0);
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") open.push(i);
    else if (text[i] === ")" && open.length) { const at = open.pop(); edge[at > 0 && text[at - 1] === " " ? at - 1 : at]++; edge[i + 1]--; }
  }
  let depth = 0, kept = "";
  for (let i = 0; i < text.length; i++) { depth += edge[i]; if (!depth) kept += text[i]; }
  return kept;
}
export function describedBy(text) {
  const lines = String(text ?? "").replace(/\r\n/gu, "\n").split("\n");
  let i = lines.findIndex(l => /^# /u.test(l)) + 1;
  while (i < lines.length && !lines[i].trim()) i++;
  const said = [];
  for (; i < lines.length && lines[i].trim() && !/^\s*- /u.test(lines[i]); i++) said.push(lines[i].trim());
  let whole = said.join(" ").replace(/\s+/gu, " ");
  whole = unbracketed(whole);
  whole = whole.replace(MATCHED, "").split(/(?<=\.)\s+(?=[A-Z`*])/u)[0].replace(/\s+/gu, " ");
  let kept = whole.length;
  while (kept > 0 && " :;,.".includes(whole[kept - 1])) kept--;
  whole = whole.slice(0, kept).replace(/^[ :;,]+/u, "").replace(/ ([,;:])/gu, "$1");
  if (whole) whole += ".";
  if (whole.length <= 1024) return whole;
  const cut = whole.slice(0, 1024), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(": "));
  return end > 0 ? cut.slice(0, end + 1) : cut;
}

// The modules read on need, [{ file, name, description }]: of the core's units (reading.mjs, UNITS) each whose opening
// says when it is read and not at a role's start, nor in the core alone, nor among the core's own rules for a kind of
// change (core-changes/), nor a module the project leaves out by its name (`out`, reading.mjs `leftOut`), a topic of
// the floor never left out. `list(folder)` gives the Markdown files of a folder of the core by their paths in it,
// `read(file)` a file's text. A name the shared format does not take fails the kit (`fail`), saying the mend. `inCore`:
// rendered for the core's own repository, which leaves out the rules a project alone reads (THERE), as a project
// leaves out the core's (HERE).
export function onNeed(list, read, out = new Set(), fail = msg => { throw new Error(msg); }, inCore = false) {
  return UNITS.filter(u => u !== HERE && !(inCore && u === THERE)).flatMap(list).sort().flatMap(file => {
    if (!file.startsWith("floor/") && out.has(path.posix.basename(file))) return [];
    const text = read(file), when = whenOf(text);
    if (!when || when.start || when.core) return [];
    const name = nameOf(file);
    if (!named(name)) fail(own`the core's module ${file} gives the skill name ${name}, which the shared skill format does not take (lowercase letters and digits joined by single hyphens, at most 64). Mend: rename the module so`);
    return [{ file, name, description: describedBy(text) }];
  });
}

// One module's file in the shared format, which Claude Code's skills read too: its front matter (the description as a
// quoted string, which every tool's YAML reads), its title and the pointer to the module in the copy, from the
// project's root, as the kit writes the copy (core/; fresh.mjs writes it at the copy's own path).
const FROM = "from the project's root";
export const skillText = ({ file, name, description }) => ["---", `name: ${name}`, `description: ${JSON.stringify(description)}`, "---",
  `# The core's \`${file}\``, "", `Read \`core/${file}\` whole, ${FROM}, and follow it: the rule stands there alone, and this file only says when it is read.`, "", SKILL_MARK, ""].join("\n");

// Every file of each tool's form for these modules, as [path, text]: with `tools` (a project's, kit-files.mjs), a
// tool's own form only where they name the tool; with none, every form, as a file of the core's is known by.
export const skillFiles = (modules, tools = null) => FORMS.filter(f => !f.tool || !tools || tools.has(f.tool)).flatMap(f => modules.map(m => [f.to(m.name), skillText(m)]));

// A skill's text as a repository whose copy stands at `copy` holds it: its pointer at the copy (atCopy), its front matter
// as it stands, the description quoting the module's own words, which name the copy as core/ whatever its path. In the
// core's own repository ("") the pointer names the core's root, three folders above the skill's own, so that it reads
// true alike in a clone and in the copy Claude Code makes of the core's plugin (.claude-plugin/; #1116, point 2).
const AT_CORE = "from the core's root, three folders above the one this file stands in";
export const skillAt = (text, copy) => {
  const end = text.indexOf("\n---\n", 3), at = body => copy === "" ? atCopy(body, copy).replace(FROM, AT_CORE) : atCopy(body, copy);
  return end < 0 ? at(text) : text.slice(0, end + 5) + at(text.slice(end + 5));
};

// What the kit writes of these files in the repository at `root`, its copy of the core at `copy` ("core/" as a rule;
// "" in the core's own repository, whose own files they point to), as a Map from path to text, the modules `out` names
// (leftOut's file names) left out: the agent-tools check takes a skill as the core's, listed by it, only where it stands
// so, as it takes the kit's hooks, and own-skills.mjs holds the core's own to it. Empty where no floor stands at the copy.
// A module whose name the shared format does not take fails, with onNeed's mend.
export function rendered(root, copy, out = new Set()) {
  const core = coreFiles(path.join(root, copy), ownText);
  return core ? new Map(skillFiles(onNeed(core.list, core.read, out, undefined, copy === "")).map(([to, text]) => [to, skillAt(text, copy)])) : new Map();
}

// The core's folders these files are rendered from: the floor and the first folder of each unit onNeed reads.
export const FOLDERS = [...new Set(["floor", ...UNITS.filter(u => u !== HERE).map(u => u.split("/")[0])])];

// The core's files where its copy stands at `root`, as onNeed takes them: `list(folder)`, a folder's Markdown files by
// their paths in the core ([] where none stands), and `read(file)` by `reader` (own-read.mjs's readOwn, which throws
// where a file is not read, or ownText, null); null where no floor stands there.
export function coreFiles(root, reader = readOwn) {
  if (!fs.existsSync(path.join(root, "floor", "security.md"))) return null;
  const list = folder => { try { return fs.readdirSync(path.join(root, folder)).filter(n => n.endsWith(".md")).map(n => `${folder}/${n}`); } catch { return []; } };
  return { list, read: f => reader(path.join(root, f), { root }) };
}

// What the one process (converge.mjs) takes out of the project `p` (steps.mjs's), [{ to }]: each tool's file of the
// core's for a module this `kit` ([path, text]) no longer writes (a module gone, one the manifest now leaves out, or
// the form of a tool the project does not use: #2370),
// one of the core's form (SKILLS) that ends with the core's mark or is an earlier kit's text (`older`, its kits), and
// is neither one this kit writes nor named in "Differences" nor under a link (`linked(root, path)`, init.mjs's). Only
// where this kit writes such files at all, so that a kit rendered without the core's modules takes none out.
export function gone(p, kit, older, linked) {
  if (!kit.some(([to]) => SKILLS.test(to))) return [];
  const kept = new Set(kit.map(([to]) => to)), remove = [];
  for (const { folder } of FORMS) {
    if (linked(p.root, folder)) continue;
    let names = [];
    try { names = fs.readdirSync(path.join(p.root, folder)); } catch { /* (no such folder) */ }
    for (const to of names.map(n => `${folder}/${n}/SKILL.md`).filter(f => SKILLS.test(f) && !kept.has(f)).sort()) {
      if (p.differences.some(l => l.includes(`"${to}"`)) || linked(p.root, to)) continue;
      let file = false;
      try { file = fs.lstatSync(path.join(p.root, to)).isFile(); } catch { /* (not there) */ }
      const now = file ? p.read(to, true) : null;
      if (now !== null && dropped(to, now, older.map(k => k.find(([f]) => f === to)?.[1]).filter(t => t !== undefined))) remove.push({ to });
    }
  }
  return remove;
}
