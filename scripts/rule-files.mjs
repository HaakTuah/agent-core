// The project's rule files, so the list stands in one place: those floor rule 3 names (`AGENTS.md`, `CLAUDE.md`,
// `SECURITY.md`, its named input list and the core manifest, where they exist), and those its SECURITY.md adds in
// rule 3 (its "the rule files:" line, ended by ";"). With `{ tools: true }` it adds the files a tool takes instructions from
// (floor rule 3; tasks/tools.md; `toolFiles`): GEMINI.md, the entry files the starter kit writes for Kiro and
// Antigravity (ENTRY_FILES, which entry-files.mjs beside this file reads), and every file git tracks under a tool's
// folders of instructions (FOLDERS). The copies and pointer checks (copies.mjs, pointers.mjs), the code-review wait and
// the state report read them all; what a project held in a tool's files before the two checks read them is kept as a
// baseline there (core-changes/projects.md of the core, "Nothing locks a project"; #405). Run from the project's root. Node's own
// modules and git only. `read` gives a file's text, or null where it is not there, and `list` the files git tracks
// under a folder: by default the work tree's, each a file of the project's own that no link leads out of (guards.mjs),
// and a check passes a `read` and a `list` that read a commit's tree, to hold the base's list. A reader may carry
// `where`, the path a path leads to, its links followed (followLinks), so that a tool's folder that is a link is
// listed where it leads, and `links`, each link on a path's way, so that a link on the way to a tool's or a floor file,
// or between the links of a chain, is listed with it, and one on the way to a tool's folder is named (wayLinks):
// readHere, linksIn's and readAt's readers carry both. A tool's folder that a submodule holds, which no check here can
// read, entry-files.mjs fails.
// Not hardened here, each needing a link the project already holds on its default branch: a file its SECURITY.md names
// among the rule files is listed by that name alone, so where it is a link, or a link stands on its way, neither the
// link nor what it leads to is listed with it, and the same holds of a link on the way to .github/, .claude/ or the
// copy of the core; and a link inside a tool's folder that leads to a folder lists the files there as no tool's file.
import fs from "node:fs";
import path from "node:path";
import { leadsOut } from "./guards.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { AGENT_FOLDERS, SHORT_NAME } from "./runs-by-itself.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();
// Each agent tool's entry file, as the starter kit writes it (tasks/tools.md, "One door in").
export const ENTRY_FILES = Object.freeze({ claude: "CLAUDE.md", kiro: ".kiro/steering/core.md", antigravity: ".agents/rules/core.md" });
// The folders a tool takes its instructions from (floor rule 3; tools/kiro.md and antigravity.md): every file in them.
export const FOLDERS = Object.freeze([".kiro/steering", ".kiro/agents", ".agents/rules", ".agent/rules"]);
// (a file of the work tree is read only where, every link on its way followed, it lies inside the project and is a
// file: one that leads out, or to a folder, reads as not there)
const inside = f => !leadsOut(process.cwd(), f);
const tracked = dir => { try { return gitExec(["ls-files", "-z", "--", `:(literal)${dir}`], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(f => f && inside(f)); } catch { return []; } };
// (the work tree's links, as followLinks reads them, from the folder it is run from)
export const isLinkHere = p => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };
export const linkTextHere = p => { try { return fs.readlinkSync(p); } catch { return null; } };
export const isFolderHere = p => { try { return fs.lstatSync(p).isDirectory(); } catch { return false; } };
// Where a path of the work tree under `root` leads and the links on its way, as followLinks reads them, for a reader
// of a project's files that is not run from its root: { where, links }, as readHere carries them.
export const linksIn = (root = ".") => {
  const at = p => (root === "." ? p : path.join(root, p)), walk = (f, passed) => followLinks(f, p => isLinkHere(at(p)), p => linkTextHere(at(p)), p => isFolderHere(at(p)), passed);
  return { where: f => walk(f), links: f => { const passed = []; walk(f, passed); return passed; } };
};
// (a file of up to 64 MiB is read, so that a file past a reader's own smaller bound is still listed and that reader names
// it: pointers.mjs, at a mebibyte)
export const readHere = Object.assign(f => ownText(f, { root: process.cwd(), bound: 64 * MIB }), linksIn("."));
export const FLOOR = Object.freeze(["AGENTS.md", "CLAUDE.md", "SECURITY.md", "core-manifest.md"]);
export const TOOL_FILES = Object.freeze(["GEMINI.md", ...Object.values(ENTRY_FILES)]);
// A reader of the files of a commit's tree, as the work tree's reader reads them, for a check that holds a pull request
// to its base: every link on a path followed, the file's own and a folder's on its way, while it leads inside that tree,
// at most 40 in all; null where one leads out of it or nowhere, and for what is no file (a folder, a submodule). Run
// from the project's root. `place`, where given, is placeAt(commit)'s, so that the tree is listed once; `bound`, where
// given, the most bytes a file it reads may hold, a larger one read as none.
export function readAt(commit, place = placeAt(commit), { bound } = {}) {
  return Object.assign(f => { const at = place(f); return at === null || (bound !== undefined && !(place.size(at) <= bound)) ? null : place.show(at); }, { where: place.follow, links: place.links });
}
// (a link's text that leads out of any tree: none read, or one written from a root)
const outward = to => to === null || /^([\\/]|[A-Za-z]:)/u.test(to);
// Where a path leads, from the root, read part by part as Linux and macOS read it: each part that `isLink` says is a
// link has its text (`text`, null where none is read) put in its place, read from the link's own folder, a `..` steps
// back from the folder reached, and a part with more after it must be a folder (`isFolder`), while it leads inside the
// tree, at most 40 links; the path it ends at, or null where a link leads out, the links run past 40 or a part with
// more after it is no folder; `passed`, where given, has each link it meets pushed to it, by its path from the root.
// placeAt reads a commit's tree through it and readHere and entry-files.mjs the work tree,
// so the two read a link alike there. Windows reads a `..` in a link's text by its spelling, so there the work tree
// may read another file than this walk names: the reader's own check (ownText's, guards.mjs's leadsOut) still keeps
// what is read inside the project, and the checks that gate a merge run on Linux.
export function followLinks(f, isLink, text, isFolder, passed = null) {
  if (String(f).startsWith("/")) return null;
  let todo = String(f).split("/");
  const cur = [];
  for (let hops = 0; todo.length;) {
    const p = todo.shift();
    if (cur.length && !isFolder(cur.join("/"))) return null;
    if (p === "" || p === ".") continue;
    if (p === "..") { if (!cur.length) return null; cur.pop(); continue; }
    const next = [...cur, p].join("/");
    if (!isLink(next)) { cur.push(p); continue; }
    passed?.push(next);
    const to = ++hops > 40 ? null : text(next);
    if (outward(to)) return null;
    todo = to.replace(/\\/gu, "/").split("/").concat(todo);
  }
  return cur.join("/");
}
// Whether a submodule (`gitlinks`, their paths) holds what a path names, read as followLinks reads it, a submodule, the
// folders above it and the paths inside it read as folders: the path as written, a link its walk passes, or where it ends lies in one, or one lies under where it
// ends; behind a submodule no check here can see what a tool reads.
export function inSubmodule(f, isLink, text, isFolder, gitlinks) {
  const subs = new Set(gitlinks), under = p => p.split("/").some((_, i, a) => subs.has(a.slice(0, i + 1).join("/"))), passed = [];
  if (!subs.size) return false;
  // (a submodule, each folder above one and each path inside one, read as a folder though no checkout holds it)
  const at = followLinks(f, isLink, text, p => under(p) || [...subs].some(g => g.startsWith(`${p}/`)) || isFolder(p), passed);
  return under(path.posix.normalize(f)) || passed.some(under) || (at !== null && (at === "" || under(at) || [...subs].some(g => g.startsWith(`${at}/`))));
}
// For repository-relative paths, a known folder already has every ancestor in the index.
// Only the copy reader lists parents first. Buffer just the new part of that path for it.
export function parentFolders(files, { trailingSlash = false, parentsFirst = false } = {}) {
  const folders = new Set(), pending = [];
  for (const file of files) {
    for (let cut = file.lastIndexOf("/"); cut > 0; cut = file.lastIndexOf("/", cut - 1)) {
      const folder = file.slice(0, trailingSlash ? cut + 1 : cut);
      if (folders.has(folder)) break;
      if (parentsFirst) pending.push(folder);
      else folders.add(folder);
    }
    while (pending.length) folders.add(pending.pop());
  }
  return folders;
}
// Where readAt(commit) reads a path from: the path, from the root, of the file it leads to, every link on its way
// followed as readAt follows it, or null where readAt reads nothing there; `follow` gives where any path leads, a
// folder too (followLinks), and `links` the links on a path's way; `gitlinks` the submodules the tree holds, by their
// paths, and `submodule` whether one holds what a path names (inSubmodule); `show` reads a file of the tree by its path, `size` gives its bytes, and `held` says
// whether the tree holds anything at a path: a link on its way it cannot follow,
// one that leads to nothing in the tree, and what it does not read (a folder, a submodule) included.
// `run`, where given, runs git with its arguments and gives what it prints, throwing where it fails: for a tree another
// repository than the one it is run from holds.
export function placeAt(commit, run = args => gitExec(args, { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })) {
  let modes = null;
  const sizes = new Map();
  const mode = f => {
    if (!modes) {
      modes = new Map();
      try { for (const e of run(["ls-tree", "-r", "-l", "-z", commit]).split("\0")) { const m = /^(\d+) \S+ \S+ +(\S+)\t([\s\S]+)$/u.exec(e); if (m) { modes.set(m[3], m[1]); sizes.set(m[3], Number(m[2])); } } } catch { /* (no such commit: nothing there) */ }
    }
    return modes.get(f);
  };
  const show = at => { try { return run(["show", `${commit}:${at}`]); } catch { return null; } };
  const size = at => (mode(at) === undefined ? undefined : sizes.get(at));
  // Test the entry itself without reading a link or resolving its target.
  const regular = file => /^100(?:644|755)$/u.test(mode(file) ?? "");
  let folders = null;
  const isFolder = at => {
    if (!folders) { mode(""); folders = parentFolders(modes.keys()); }
    return folders.has(at);
  };
  // (a link's text, read only where it is at most 4096 bytes, as a system's paths are; a longer one is none)
  const linkText = at => (size(at) <= 4096 ? show(at) : null);
  const follow = (f, passed) => followLinks(f, p => mode(p) === "120000", linkText, isFolder, passed);
  const links = f => { const passed = []; follow(f, passed); return passed; };
  const gitlinks = () => { mode(""); return [...modes].filter(([, m]) => m === "160000").map(([k]) => k); };
  const submodule = f => inSubmodule(f, p => mode(p) === "120000", linkText, isFolder, gitlinks());
  const place = f => { const at = follow(f); return at !== null && /^100/u.test(mode(at) ?? "") ? at : null; };
  // (whether the tree holds anything at a path, read part by part as followLinks reads a path: each link's text put in its
  // place and read from the link's own folder; a part a link's text brings that the tree lacks makes it a link that
  // leads nowhere, held, while a part of the path's own that the tree lacks, past every link, holds nothing; a link
  // that leads out of the tree, one past 4096 bytes, a submodule on the way and more than 40 links are held)
  const held = f => {
    // (the path as written folded first, a `..` in it read by its spelling: a caller names a path as git names a file,
    // with none; only a `..` that a link's text brings is read from the folder the link reached, below)
    const todo = path.posix.normalize(f).split("/").map(p => ({ p, linked: false }));
    for (let cur = "", hops = 0; todo.length;) {
      const { p, linked } = todo.shift();
      if (p === "" || p === ".") continue;
      if (mode(cur) === "160000") return true;
      if (p === "..") { if (!isFolder(cur)) return true; cur = cur.includes("/") ? cur.slice(0, cur.lastIndexOf("/")) : ""; continue; }
      const next = cur ? `${cur}/${p}` : p, m = mode(next);
      if (m === "120000") {
        const to = ++hops > 40 ? null : linkText(next);
        if (outward(to)) return true;
        todo.unshift(...to.replace(/\\/gu, "/").split("/").map(q => ({ p: q, linked: true })));
        continue;
      }
      if (m === undefined && !isFolder(next)) return linked;
      cur = next;
    }
    return true;
  };
  return Object.assign(place, { follow: f => follow(f), links, gitlinks, submodule, show, size, regular, held });
}
// The files an agent tool takes its instructions from, as `read` and `list` find them: those of TOOL_FILES, then those
// git tracks under FOLDERS, each that `read` reads (so a link that leads out of the project is none, at a commit too).
// Where `read` carries `where`, each folder is listed where its links lead (none where one leads out), and a file
// there that is a link, and an entry file that is one, is listed with the file it leads to and each link of the chain
// between (`links`, those that read as a file), so that a change to any is a change to a tool's file;
// a folder that leads to the project's root holds every file the tree holds, its lister asked for "."; a folder in a
// submodule is listed as none, since no check here can read it (entry-files.mjs fails it), while an entry file there
// is listed where `read` reads it. `list` is given a path to read literally, never as a pattern.
const chained = read => f => [f, ...(read.links ?? (() => []))(f), (read.where ?? (g => g))(f)];
export const toolFiles = (read = readHere, list = tracked) => {
  const listed = toolFolders(read).flatMap(at => list(at === "" ? "." : at).filter(f => at === "" || f === at || f.startsWith(`${at}/`)));
  return [...new Set(TOOL_FILES.concat(listed).flatMap(chained(read)))].filter(f => f && read(f) !== null);
};
// Each link on the way to a tool's folder or file, or to a floor file, as `read` names them (none where it carries no
// `links`), those that lead to a folder among them, which no list of files holds: a pull request that points one
// elsewhere changes what a tool reads.
export const wayLinks = (read = readHere) => [...new Set([...FOLDERS, ...TOOL_FILES, ...FLOOR].flatMap(f => (read.links ?? (() => []))(f)))];
// The folders of FOLDERS where `read` says they lead ("" the project's root), each where none leads out; and whether a
// path lies in one of them, so that a file a pull request adds there is a tool's file before any list holds it.
export const toolFolders = (read = readHere) => [...new Set(FOLDERS.map(read.where ?? (f => f)).filter(at => at !== null))];
// (each folded, since a host that reads names so puts a file there in the folder)
export const inToolFolder = (name, folders) => {
  const at = folded(name);
  return folders.some(f => f === "" || at === folded(f) || at.startsWith(`${folded(f)}/`));
};
// A path as the loosest host may read it, so that two paths one of them reads as one compare equal: its compatibility
// form (NFKC: macOS reads a name's composed and decomposed forms as one, and the compatibility form folds wider still),
// with no character some hosts ignore in a name (a default-ignorable one), no dot or space at a part's end (Windows
// drops them), and its case folded lower, upper, then lower, as Windows' file systems compare names (ı and ſ meet i and
// s there, where a pattern's own folding misses ı and toLowerCase misses both; the first lower step makes ẞ meet ß). It
// folds wider than any one host, which only reads more paths as rule files.
export const folded = name => String(name).normalize("NFKC").replace(/\p{Default_Ignorable_Code_Point}/gu, "")
  .split("/").map(part => part.replace(/(?<![. ])[. ]+$/u, "")).join("/").toLowerCase().toUpperCase().toLowerCase();
// A rule file or protected folder by its name alone (floor rule 3): what a tool takes its instructions from, wherever
// it lies, the threat model, the manifest, the copy of the core, and the folders of what runs by itself, each agent
// tool's own as runs-by-itself.mjs names them (AGENT_FOLDERS), and a name Windows can read as one of those by its
// short name (SHORT_NAME).
export const RULES = new RegExp(String.raw`(?:^|\/)(?:AGENTS|CLAUDE|SECURITY|GEMINI|REVIEW)(?:\.[\w-]+)?\.md$|threat-model|^core-manifest\.md$|^core\/|(?:^|\/)\.(?:github|claude|${AGENT_FOLDERS.source})\/|${SHORT_NAME.source}`, "iu");
// Whether a path a pull request names is a rule file by its name, as written or as the loosest host reads it (folded).
export const ruleByName = name => RULES.test(name) || RULES.test(folded(name));

// Rule 5 ends at the next rule or heading. Only the exact declaration selects the other file.
export const INPUTS = "SECURITY.inputs.md";
export const INPUT_POINTER = `Inputs in \`${INPUTS}\`.`;
export function inputRule(text) {
  const lines = text?.split("\n") ?? [], at = lines.findIndex(l => /^5\.\s/.test(l));
  if (at < 0) return null;
  const end = lines.findIndex((l, i) => i > at && /^(\d+\.\s|#)/.test(l));
  // Keep the numbered line for inline answers. A declaration must stand below it,
  // independent of how the project styles or punctuates its title.
  const first = lines[at].replace(/^5\.\s*(\*\*[^*]*\*\*)?:?/, "");
  const body = lines.slice(at + 1, end < 0 ? undefined : end);
  const separate = body.some(l => l.trim() === INPUT_POINTER);
  const inline = /^\s*(?:[-*]\s|None\b|FILL IN\b)/i.test(first) || first.trim() === INPUT_POINTER;
  return { block: [first, ...body], separate, mixed: separate && (inline || body.join("\n").trim() !== INPUT_POINTER) };
}

// SECURITY.md's mark before its list of the project's own rule files, which runs to the first ";" after it (read with
// indexOf, since a pattern tried from each mark reads on to the end of a text with none)
const RULE_MARK = "**the rule files:**";
export function ruleFiles(read = readHere, list = tracked, { tools = false } = {}) {
  const security = read("SECURITY.md");
  if (security === null) throw new Error(ownMend`the project has no SECURITY.md yet, where the checks read its rule files. Mend: write it from the starter kit\'s template (core/setup/template/SECURITY.md.tmpl), its rule 3 with the line "**the rule files:** ...;"`);
  const at = security.indexOf(RULE_MARK), end = at < 0 ? -1 : security.indexOf(";", at + RULE_MARK.length);
  if (end < 0) throw new Error(ownMend`SECURITY.md, rule 3, has no "the rule files:" line, where the checks read the project\'s own. Mend: add to rule 3 the line "**the rule files:** \`<each file>\`, ...;" as the starter kit\'s template (core/setup/template/SECURITY.md.tmpl) writes it`);
  // (with the tools' files, a floor file that is a link is listed with the file it leads to and the links between, as a
  // tool's file is)
  const files = [...FLOOR];
  if (security.includes(INPUT_POINTER) && inputRule(security)?.separate) files.push(INPUTS);
  const own = tools ? toolFiles(read, list).concat(files.flatMap(chained(read))).filter(f => f && read(f) !== null) : [];
  return [...new Set(files.filter(f => f === INPUTS || read(f) !== null).concat(own, [...security.slice(at + RULE_MARK.length, end).matchAll(/`([^`]+)`/g)].map(m => m[1])))];
}
