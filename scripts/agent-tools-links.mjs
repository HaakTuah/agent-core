// No link is followed, since what a tool reaches through one differs by the system that resolves it: a link (git's mode
// 120000) where a tool reads its files, at a tool's file or folder, on the way to one or below a tool's folder, in
// whatever case, fails where the pull request adds or changes it, whatever it leads to; one the base held, the same link
// to the same target, is noted, and fails only where the pull request changes what stands at the path its text names,
// read as a string (sortBehind(), in agent-tools-base.mjs), and one into what an install fills is reported; one replaced
// with the very files it named is its mend, what they configure standing as the base's. A tool's file, or a folder on its way, in another
// letter case, as the commit holds it, fails, as the tool may read it, save one the base held while what the tool reads
// through it stands; so does a submodule in any folder, save one the base held at that commit and the library that
// carries the core, which is said not read. So does a
// variable a tool's settings set (Claude Code's "env", Codex's shell environment policy) but those KEPT lists, in
// agent-tools-codex.mjs, any other of which may change how the programs a hook runs start, save one the base held while
// its entry stands.
import path from "node:path";
import { copyHeld, coreItself, readCore, MANIFEST } from "./core-path.mjs";
import { textAt } from "./git-objects.mjs";
import { fold, show, SKILL_FOLDERS } from "./agent-tools-entries.mjs";
import { listing, commitReader } from "./agent-tools-listing.mjs";
import { own } from "./own-mend.mjs";

// The problems read from the commit `rev` itself, each as [its problem, what holds it]: a link where a tool reads its
// files, a tool's file in another case, a submodule in any folder, a tool's folder below the root, and a skill
// within a skill's folder.
export const commitProblems = (root, rev) => [...linkProblems(root, rev), ...caseProblems(root, rev), ...serverCase(root, rev), ...submodules(root, rev), ...nestedFolders(root, rev), ...nestedSkills(root, rev)];
// Whether a path, in whatever case, is where an agent tool reads its files: a tool's file or folder, a step on the way to
// one, or anything below a tool's folder; in any folder, a .mcp.json, a .github folder and its mcp.json, which Copilot
// reads in each folder up to the root (#2250).
export const whereToolsRead = at => { const low = fold(at); return WAYS.has(low) || TOOL_FOLDERS.some(d => low.startsWith(d)) || SERVER_WAY.test(low); };
// The tool-server files Copilot reads in any folder, as the commit names them (SERVER_FILE), and each, or the .github
// folder on its way, folded (SERVER_WAY).
export const SERVER_FILE = /(?:^|\/)(?:\.mcp\.json|\.github\/mcp\.json)$/u, SERVER_WAY = /(?:^|\/)(?:\.mcp\.json|\.github(?:\/mcp\.json)?)$/u;
// Each link where an agent tool reads its files, as [its problem, the link and its target]. Git's own record says what
// is a link (its mode 120000), and nothing is followed: a tool reaches through a link whatever the system it runs on
// resolves (Linux, Windows, a file system that ignores case or folds Unicode's forms, an install that fills
// node_modules), which no reading here can match. So a link the pull request adds or changes fails, whatever it leads to;
// one the base held, at the same path to the same target, is noted while it stands (heldBefore()), what it leads to unread;
// and in the core's own repository none may stand.
function linkProblems(root, rev) {
  const l = listing(root, rev);
  return l.links.filter(whereToolsRead).map(at => [own`${show(at)} is a link where an agent tool reads its files, and this check follows no link, so nothing it leads to is read. Mend: replace the link with the file or folder it leads to, committed in the project, in this pull request`, `${at}\0${l.ids.get(at)}`]);
}
// Each path on the way to a tool's file that stands in another case at the commit `rev`, as [its problem, what the tool
// reads through it], so one the base held is noted only while that stands letter for letter.
function caseProblems(root, rev) {
  const { resolve, names, holds } = commitReader(root, rev), typeOf = f => resolve(f)?.type;
  const below = p => belowDir(root, rev, p);
  return misnamed(toolPaths(names, typeOf, below)).map(([at, want]) =>
    [own`${at} is ${want} in another case, which an agent tool reads in its place where the file system ignores case, as macOS's and Windows' do, while this check reads ${want} alone. Mend: rename it to ${want}, in this pull request`, through(at, want, holds, names, typeOf, below)]);
}
// Each .mcp.json or .github/mcp.json below the root that the commit `rev` holds in another case, as [its problem, its
// entry]: Copilot reads it where the file system ignores case, while this check reads the name as Copilot writes it
// alone (SERVER_FILE). The root's are caseProblems()'s.
function serverCase(root, rev) {
  const l = listing(root, rev), out = [];
  for (const [at, id] of l.ids) {
    const low = fold(at), tail = /\/(\.mcp\.json|\.github\/mcp\.json)$/u.exec(low)?.[1];
    if (!tail || SERVER_FILE.test(at)) continue;
    const want = `${at.slice(0, at.length - tail.length)}${tail}`;
    out.push([own`${at} is ${want} in another case, which an agent tool reads in its place where the file system ignores case, as macOS's and Windows' do, while this check reads ${want} alone. Mend: rename it to ${want}, in this pull request`, `${at}\0${id}`]);
  }
  return out;
}
// Each submodule, in any folder, as [its problem, the commit it names]: git gives this check none of what it holds, a
// clone that brings in its submodules gives a tool all of it, and a tool reads its files in each folder from the one it
// works in up to the root (Copilot's tool servers, Claude Code's and the skill format's folders, the entry files), so no
// folder is none of the tools'. One the base held is noted while it names that commit. The library the commit's manifest
// names as carrying the core is left out (carriedLibrary()), said not read instead.
function submodules(root, rev) {
  const library = carriedLibrary(root, rev);
  return [...listing(root, rev).gitlinks].filter(([at]) => at !== library).map(([at, id]) => [own`${at} is a submodule, whose files this check reads none of, while an agent tool reads them where it works in that folder or below it. Mend: put those files in the project itself, or take the submodule out, in this pull request`, `${at}\0${id}`]);
}
// The submodule that carries the core where the manifest the commit `rev` holds names one (its "Core:" line's second
// form), as its path; else null. core.yml fetches it at the commit pinned and holds the core it carries to the library's
// own pin; what else it holds is its own repository's to check. In the core's own repository, which carries no core,
// none is.
function carriedLibrary(root, rev) {
  if (coreItself(root)) return null;
  const line = readCore(textAt(root, rev, MANIFEST) ?? "");
  const at = line.form === "carried" ? line.library.slice(0, -1) : null;
  return at && listing(root, rev).gitlinks.has(at) ? at : null;
}
// The note that the library carrying the core is not read, where the commit `rev` holds one (carriedLibrary()), as a list
// of none or one.
export const libraryUnread = (root, rev) => [carriedLibrary(root, rev)].filter(Boolean).map(at => `${at} is the submodule that carries the core, as the manifest names it, and this check reads none of what it holds beside the core's hooks' scripts: core.yml holds the core it carries to the library's own pin, and the library's own repository checks the rest`);
// Each folder of Claude Code's below the project's root, in whatever case, a folder, a link or a submodule, as [its
// problem, all it holds]: Claude Code reads its settings, agents, skills and commands where it works in that folder, and
// this check reads only the root's, so one the base held is noted while all it holds stands, each entry the commit lists
// there by its object.
// The core's copy, where the manifest names one, is left out: core.yml holds it to the core's own commit, whose .claude is
// the core's. In the core's own repository, which holds no copy whatever a manifest at its root says (core-path.mjs's
// copyHeld), and with no manifest, nothing is left out.
// So too a folder of the shared skill format's, .agents or Antigravity's older .agent, whose skills Codex and Antigravity
// read in each folder from the one they work in up to the root (tools/codex.md, tools/antigravity.md; #1888).
const NESTED = { ".claude": ["Claude Code's", "settings, agents, skills and commands it reads where it works"], ".agents": ["the shared skill format's", "skills Codex and Antigravity read where they work"], ".agent": ["Antigravity's", "skills it reads where it works"] };
function nestedFolders(root, rev) {
  const l = listing(root, rev), found = new Map(), copy = copyHeld(root);
  for (const at of l.ids.keys()) {
    if (copy && at.startsWith(copy)) continue;
    // (found a name at a time, so a name in any normal form is cut where it stands)
    const parts = at.split("/"), i = parts.findIndex((n, k) => k > 0 && Object.hasOwn(NESTED, fold(n)));
    if (i > 0) found.set(parts.slice(0, i + 1).join("/"), fold(parts[i]));
  }
  const holds = at => [at, l.ids.get(at) ?? "", ...entriesBelow(l, at).map(p => `${p}\0${l.ids.get(p)}`)].join("\0");
  return [...found].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([at, name]) => [own`${at} is a folder of ${NESTED[name][0]} below the project's root, whose ${NESTED[name][1]} in that folder, while this check reads only the project root's. Mend: move what it holds into the root's ${name} folder, or take it out, in this pull request`, holds(at)]);
}
// A skill deeper in a folder of skills than the one folder a skill is: a SKILL.md, a .claude-plugin or an
// agents/openai.yaml (or .yml) in a folder of a skill's folder, in whatever case. This check reads a skill one folder deep
// alone (agent-tools-skills.mjs), and no tool's page says whether its tool reads deeper, so it fails where the pull request
// adds or changes it, held by all its folder holds, as a tool's folder below the root is.
function nestedSkills(root, rev) {
  const l = listing(root, rev), found = new Set();
  for (const at of l.ids.keys()) {
    const inner = nestedSkill(at);
    if (inner) found.add(inner);
  }
  const holds = at => [at, ...entriesBelow(l, at).map(p => `${p}\0${l.ids.get(p)}`)].join("\0");
  return [...found].sort().map(at => [own`${at} is a skill's folder within another in a folder of skills, which this check does not read, while a tool may. Mend: move it up into the folder of skills, a folder of its own there, or take it out, in this pull request`, holds(at)]);
}
// The skill's folder within another in a folder of skills that the path `at` stands in or names, in whatever case: the
// folder of the first SKILL.md, .claude-plugin or agents/openai.yaml (or .yml) past a skill's folder; else null. Read
// also behind a link the base held (agent-tools-base.mjs, sortBehind()).
export function nestedSkill(at) {
  const parts = at.split("/");
  if (parts.length < 5 || !SKILL_FOLDERS.includes(fold(parts.slice(0, 2).join("/")))) return null;
  const k = parts.findIndex((n, i) => i > 3 && (["skill.md", ".claude-plugin"].includes(fold(n)) || (fold(n) === "agents" && ["openai.yaml", "openai.yml"].includes(fold(parts[i + 1] ?? "")))));
  return k > 0 ? parts.slice(0, k).join("/") : null;
}
// Each entry a listing holds below the folder `dir` ("" the root), from the listing's names sorted once.
function entriesBelow(l, dir) {
  l.sorted ??= [...l.ids.keys()].sort();
  return startingWith(l.sorted, dir ? `${dir}/` : "");
}
// Each name of the sorted list `sorted` that starts with `start`, by a binary search for where they begin, so they cost
// what they are, not the whole list.
export function startingWith(sorted, start) {
  const out = [];
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < start) lo = mid + 1; else hi = mid; }
  for (let i = lo; i < sorted.length && sorted[i].startsWith(start); i++) out.push(sorted[i]);
  return out;
}
// What the commit holds below the folder `p`, each entry but a folder, from its one listing, where `p` is a folder the
// commit holds; else null.
function belowDir(root, rev, p) {
  const l = listing(root, rev);
  return l.dirs.has(p) ? entriesBelow(l, p) : null;
}
// The tools' files this check reads, and their folders, as each tool names them.
export const TOOL_FILES = [".claude/settings.json", ".claude/settings.local.json", ".mcp.json", ".kiro/settings/mcp.json", ".codex/hooks.json", ".codex/config.toml", ".github/copilot/settings.json", ".github/copilot/settings.local.json", ".github/mcp.json", ".agents/hooks.json", ".agent/hooks.json"];
const TOOL_FOLDERS = [...SKILL_FOLDERS.map(d => `${d}/`), ".claude/agents/", ".claude/commands/", ".kiro/hooks/", ".github/hooks/"];
// (the folders of hook files a tool reads each JSON file directly under: Kiro's and Copilot's)
const HOOK_DIRS = [".kiro/hooks", ".github/hooks"];
const skillFolder = d => SKILL_FOLDERS.includes(d.replace(/\/$/u, ""));
// Each step on the way to a tool's file or folder (.codex, .kiro/settings, .claude/skills and the files themselves).
const WAYS = new Set([...TOOL_FILES, ...TOOL_FOLDERS.map(d => d.slice(0, -1))].flatMap(f => f.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))));
// Each path of `paths`, or step on its way, a folder or a link among them, that names one of those in another case, and
// each hook file of Kiro's or Copilot's whose ".json" is, and each skill's SKILL.md, as [the path, the name the check reads]: a file
// system that ignores case gives the tool what this check passes by.
function misnamed(paths) {
  const out = new Map();
  for (const at of paths) {
    const parts = at.split("/");
    for (let i = 1; i <= parts.length; i++) {
      const step = parts.slice(0, i).join("/"), low = fold(step);
      if (WAYS.has(low) && step !== low) { out.set(step, low); break; }
    }
    if (HOOK_DIRS.includes(path.posix.dirname(at)) && /\.json$/iu.test(at) && !at.endsWith(".json")) out.set(at, at.replace(/\.json$/iu, ".json"));
    if (/^\.claude\/(?:agents|commands)\//u.test(at) && /\.md$/iu.test(at) && !at.endsWith(".md")) out.set(at, at.replace(/\.md$/iu, ".md"));
    if (parts.length === 4 && skillFolder(parts.slice(0, 2).join("/")) && fold(parts[3]) === "skill.md" && parts[3] !== "SKILL.md") out.set(at, `${parts.slice(0, 3).join("/")}/SKILL.md`);
  }
  return [...out];
}
// What a tool reads through `at`, a path in another case that stands for `want`: each tool file under it, and each entry
// of a tool folder under it with its text (and a skill's SKILL.md), so one the base held is noted only while that stands.
// Each step below `at` is found among its folder's own names, in whatever case they stand, as a file system that
// ignores case finds it, every one that matches.
/** @param {(p: string) => string[] | null} [below] */
function through(at, want, holds, names, typeOf, below = () => null) {
  const under = f => f === want || f.startsWith(`${want}/`);
  // (an entry on the way that is neither a folder nor a file, a link out or a submodule's among them, stops the walk
  // there and is held by what stands there, as a tool's file is)
  const stops = new Set(), plain = new Set();
  const found = (from, rest) => rest.split("/").filter(Boolean).reduce((dirs, step, i, steps) => dirs.flatMap(d => names(d).filter(n => fold(n) === fold(step)).sort().map(n => `${d}/${n}`)).filter(p => {
    // (a plain file on the way gives the tool nothing to read there, so it is held by standing there alone, not by its
    // text)
    const type = typeOf(p);
    if (i === steps.length - 1 || type === "tree") return true;
    (type === "blob" ? plain : stops).add(p);
    return false;
  }), [from]);
  // (each entry by what it holds, a file's text or what else stands there, so one added, taken out or changed is seen)
  const text = (name, a) => [`${name}\0${a}\0${holds(a)}`];
  const files = TOOL_FILES.filter(under).flatMap(f => found(at, f.slice(want.length)).flatMap(a => text(f, a)));
  // (of a tool folder's entries, only what the tool reads there: a hook file of Kiro's or Copilot's, a skill's SKILL.md, and the
  // skill's folder itself where it is neither a file nor a folder, by what stands there, a link's target or a
  // submodule's commit)
  const folders = TOOL_FOLDERS.filter(d => under(d.slice(0, -1))).flatMap(d => found(at, d.slice(want.length, -1)).flatMap(dir => typeOf(dir) !== "tree" ? text(d, dir) : names(dir).sort().flatMap(n => {
    // (a Markdown file of Claude Code's agents or commands at any depth, as it finds them)
    // (below agents or commands, each Markdown file and link a folder the commit holds holds, from its listing, a link
    // being held by what stands there; a folder reached otherwise, by what stands there)
    const md = p => (typeOf(p) !== "tree" ? (/\.md$/iu.test(p) ? [p] : []) : (below(p) ?? [p]).filter(q => q === p || /\.md$/iu.test(q) || typeOf(q) !== "blob"));
    // (of a skill, all its folder holds, which a tool may read or run as the skill's, its SKILL.md, a Codex skill's
    // agents/openai.yaml or what a plug-in's folder loads: agent-tools-skills.mjs)
    const skill = p => (typeOf(p) === "tree" ? below(p) ?? [...found(p, "SKILL.md")] : typeOf(p) === "blob" ? [] : [p]);
    const reads = HOOK_DIRS.includes(d.slice(0, -1)) ? (/\.json$/iu.test(n) ? [`${dir}/${n}`] : []) : !skillFolder(d) ? md(`${dir}/${n}`) : skill(`${dir}/${n}`);
    return reads.flatMap(a => text(`${d}${n}`, a));
  })));
  return [at, holds(at), ...files, ...folders, ...[...stops].sort().flatMap(a => text("on the way", a)), ...[...plain].sort().map(a => `a file on the way\0${a}`)].join("\0\0");
}
// The entries on the way to a tool's file, in whatever case they stand: each one the walk reaches as no folder, whose
// name folded is a step of WAYS or lies in a tool folder, a few deep, found through `names`, so a link inside the
// checkout is followed as the rest of the check follows it.
const MD_DIR = /^\.claude\/(?:agents|commands)\//u;
const SKILLS_AT = `(?:${SKILL_FOLDERS.map(d => d.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&")).join("|")})`;
export const READS = new RegExp(`^(?:\\.(?:kiro|github)/hooks/[^/]+\\.json|\\.claude/(?:agents|commands)/(?:[^/]+/)*[^/]+\\.md|${SKILLS_AT}/[^/]+/skill\\.md)$`, "u"), SKILL_DIR = new RegExp(`^${SKILLS_AT}/[^/]+$`, "u");
// What agent-tools-skills.mjs reads below a skill's folder beside its SKILL.md, folded: a Codex skill's agents/openai.yaml
// (or .yml), and, of a skill's folder that holds a .claude-plugin (PLUGIN_AT, the skill's folder its first group), all
// that folder holds, so a link the base held is read for them where the pull request changes what stands behind it
// (agent-tools-base.mjs, sortBehind()).
export const OPENAI = new RegExp(`^${SKILLS_AT}/[^/]+/agents/openai\\.ya?ml$`, "u"), PLUGIN_AT = new RegExp(`^(${SKILLS_AT}/[^/]+)/\\.claude-plugin(?:/|$)`, "u");
// Whether a path, folded, is looked at: a step of WAYS, and, in a tool folder, only what the tool reads there, a skill's
// folder on its way, or a folder of agents or commands at any depth.
const looked = (low, inFolder) => (inFolder ? READS.test(low) || SKILL_DIR.test(low) || MD_DIR.test(low) : WAYS.has(low));
/** @param {(p: string) => string[] | null} [below] */
function toolPaths(names, typeOf, below = () => null) {
  const out = [], folders = TOOL_FOLDERS.map(d => d.slice(0, -1));
  const visit = (at, depth) => {
    for (const n of names(at || ".")) {
      const p = at ? `${at}/${n}` : n, low = fold(p), inFolder = folders.some(d => low.startsWith(`${d}/`));
      if (!looked(low, inFolder)) continue;
      // (whatever the walk reaches that is no folder is named, a file, a link that leads nowhere or out, a submodule's
      // entry; in a tool folder, only what the tool reads there, a hook file, a skill's SKILL.md, and a skill's folder
      // that is neither a folder nor a file, through which the tool may read a SKILL.md this check cannot)
      const type = typeOf(p), folder = type === "tree";
      if (!folder && (!inFolder || READS.test(low) || (SKILL_DIR.test(low) && type !== "blob"))) out.push(p);
      // (below a folder of agents or commands, each Markdown file a folder the commit holds holds, at any depth, from its
      // listing, a link there failing of its own (mdLinks()); any other way a few deep)
      if (folder && MD_DIR.test(low)) out.push(...(below(p) ?? []).filter(q => READS.test(fold(q))));
      else if (folder && depth < 10) visit(p, depth + 1);
    }
  };
  visit("", 0);
  return out;
}
