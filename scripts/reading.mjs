// What a session reads, by its role and its task (tasks/roles.md, "A file for each role"; tasks/tools.md, "One
// script says what to read"; core archive 234; #304). Given a role and a task (its issue, its kinds, or the paths
// changed so far), it prints the files to read: at the start the floor (floor/security.md, whole, whatever the role),
// the role's own file under roles/ and the files that file names on its line "Reads at its start:" (a role's file
// named there brings what it names too), with the part of each tool given; then, of the other modules, those the task
// calls for. A module says when it is read in its opening paragraph, which begins "Read", in words matched here:
//   the kind `screen`, the kinds `screen` and `polish`       a kind of task: given with --kind, by a label of that
//                                                              name on the task's issue, or under its "What to read"
//   the path `.github/workflows/`, the paths `a`, `b`         a changed path: a folder (ending in /), a file's name
//                                                              wherever it lies (no /), or a path from the root (* and **)
//   the tool `claude`, every tool but `claude`                the agent tool a session runs in or hands work to
//   (for `claude` sessions)                                   limits a tool guide's kinds only, never a path or request
//   at the start, at its start                                read at a role's start: a role's file names it
// A role's file opens "Read ... by the role `<its file's name>`". A project gives its own paths a kind in a config of
// its own, checks/reading.json (or .github/reading.json): { "paths": { "src/screens/": "screen" } }. A test path gives
// the kind test by the shape check's "tests", else by its folder or name (#2127). The paths of the
// core's copy are no change of the project's, and call for nothing. A project's task calls for neither a module its
// manifest leaves out nor a file of core-changes/, the core's own rules for one kind of change (#1202).
// It needs only that a tool can run a command and read a file: no tool's own import or hook. A hook may call it:
// work-saved.sh, beside this file, does at a session's start, handing node the copy merged into main, so this file
// stands alone (Node's own modules, git and gh only, nothing beside it), and with --hook it reads the roles, the
// modules and the config from main's own tree, never from the checked-out branch, so that nothing a branch holds
// reaches a session's start by this line but the fact that a path changed. It reads only, with the git settings that
// run commands turned off, and what it reads of an issue is data: a label or a word there picks among the core's own
// files and can name no other.
// Last line: yes
// Done: Reject invalid reading declarations and role starts in --check. Refuse a checkout plan with uncertain project selection or unreadable required modules, roles, suite settings or path maps.
//
//   node core/scripts/reading.mjs <role> [--tool <t>]... [--kind <k>]... [--issue <n or an inbox file>] [--path <p>]...
//   node core/scripts/reading.mjs <role> --changed [<base>]   for the paths changed since <base> (where the branch
//                                                             left origin/main by default). The systems
//                                                             report always starts at the merge base.
//                                                             With --issue, compare its Systems: line.
//                                                             With --line, only the line
//                                                             "Read for it:" for the pull request's description.
//                                                             Explicit issues and kinds add their guides.
//                                                             Incomplete requests give a note on stderr.
//                                                             An unreadable comparison fails without a line.
//                                                             A damaged map marks known choices incomplete.
//                                                             Only damage still in the checkout fails the plan.
//   node core/scripts/reading.mjs --kinds                     each kind, with the files it calls for
//   node scripts/reading.mjs --check                          in the core: every module and role says when it is read
//   ... | node --input-type=module - --hook                   the start hook's line: what the branch's changed paths
//                                                             call for, noting an incomplete map on main
// From a project's root (the core's copy under core/), or the core's own.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const FLOOR = "floor/security.md";
export const START = "Reads at its start:";
// The line of a pull request's description that lists what its changed paths called for (pr-description.mjs asks it).
export const READ_LINE = "Read for it:";
// A description as text: one that is none (left out, or of another type) is read as empty, never as its String().
export const textOf = body => (typeof body === "string" ? body : "");
// The folders of the units a task calls for or a role's file names, each file saying when it is read: who (a role's
// shared files, a tool's part) or when (a kind of task, a topic of the floor, a kind of project: kinds/, its games in
// kinds/game/; #484, point 11).
export const UNITS = ["roles/shared", "tasks", "tools", "kinds", "kinds/game", "floor/topics", "core-changes", "setup/rules"];
// Of those, the folder of the core's own rules for one kind of change, read in the core's own repository alone: a
// project's copy carries them as the core's text until none holds a line a project reads, and a project's session is
// never called to them (#1202; #692, point 2).
export const HERE = "core-changes";
// Of those, the folder of the core's lines that a project reads and the core does not, read in a project alone, as HERE
// is in the core alone: a file there holds a module's lines for a project and shares its name, so that a project that
// leaves the module out leaves it out too (core-changes/rules.md, "Where a file stands says whom it is for"; #692,
// points 2 and 5).
export const THERE = "setup/rules";
// Of those, the folders of the modules: the units a project takes or leaves out by name, each name standing once.
export const MODULES = ["roles/shared", "tasks", "tools", "kinds", "kinds/game"];
// What a path any project may hold is of, whatever its folders: a lock file of any package manager is an update, pip's by its name: a hashed `requirements.txt` or PEP 751's `pylock.toml` and `pylock.<name>.toml`, not a `requirements-*.txt` a hand writes; Gradle's `gradle.lockfile` and SwiftPM's `Package.resolved`, each by its whole name, and Gradle's `settings-` and `buildscript-` ones by their ending `-gradle.lockfile`. The
// patterns stand here once, and each file an update calls names the kind alone.
export const KINDS_BY_PATH = ["*.lock", "*.lockb", "*.lock.json", "*-lock.json", "*-lock.yaml", "*-shrinkwrap.json", "go.sum", "requirements.txt", "pylock.toml", "pylock.*.toml", "gradle.lockfile", "*-gradle.lockfile", "Package.resolved"].map(pattern => ({ path: pattern, kind: "update" }));
// The floor's threat model, read with a security review, whose words are not changed to say so.
export const FLOOR_WHEN = { "floor/threat-model.md": { kinds: ["security-review"], paths: [] } };
const WORD = /^[a-z][a-z0-9-]{0,39}$/u;
const ticks = text => [...String(text).matchAll(/`([^`\n]+)`/gu)].map(m => m[1]);
const LIST = "((?:`[^`\\n]+`(?:,? (?:and |or )?)?)+)";
const clause = (said, lead) => [...said.matchAll(new RegExp(`\\b${lead} ${LIST}`, "gu"))].flatMap(m => ticks(m[1]));

// A file's opening paragraph: the first after its title, ending at a blank line or the first point.
export function opening(text) {
  const lines = String(text ?? "").replace(/\r\n/gu, "\n").split("\n");
  let i = lines.findIndex(l => /^# /u.test(l)) + 1;
  while (i < lines.length && !lines[i].trim()) i++;
  const para = [];
  for (; i < lines.length && lines[i].trim() && !/^\s*- /u.test(lines[i]); i++) para.push(lines[i].trim());
  return para.join(" ");
}

// When a file says it is read: { start, kinds, paths, tools, others (every tool but these), roles, core (read in the
// core alone, its opening "Read in the core by") }, or null where its opening paragraph does not begin "Read".
export function whenOf(text) {
  const said = opening(text);
  if (!/^Read\b/u.test(said)) return null;
  const [audience, another] = said.matchAll(/\(for `([a-z][a-z0-9-]{0,39})` sessions\)/gu);
  return { ...(audience && !another && { session: audience[1] }), start: /\bat (?:the|its) start\b/u.test(said), kinds: clause(said, "the kinds?"), paths: clause(said, "the paths?"),
    tools: clause(said, "the tools?"), others: clause(said, "every tool but"), roles: clause(said, "the roles?"), core: /^Read in the core by\b/u.test(said) };
}

// The files a role's file names after a lead ("Reads at its start:"), up to the first stop or semicolon.
export function readsOf(text, lead) {
  const lines = String(text ?? "").replace(/\r\n/gu, "\n").split("\n");
  const at = lines.findIndex(l => l.startsWith(`**${lead}**`));
  if (at < 0) return null;
  let end = at;
  while (end + 1 < lines.length && lines[end + 1].trim()) end++;
  const said = lines.slice(at, end + 1).join(" ").slice(lead.length + 4);
  return ticks(said.split(/[;.](?:\s|$)/u)[0]).filter(f => f.endsWith(".md"));
}

// Whether a changed path matches a pattern of a module's line.
// A pattern as its parts: each character a literal, `*` any run of characters but "/", `**` (with a "/" after it, which
// it takes) any run at all, a line's end included. Matched by walking the path once for each part, never by a regular
// expression, whose backtracking takes time that grows exponentially with the stars a pattern a branch writes holds side
// by side; stars side by side are one part (`**` where either is), so a run of them costs one walk.
const partsOf = p => {
  const out = [], wild = part => { const last = out[out.length - 1]; if (last === STAR || last === ANY) out[out.length - 1] = last === ANY || part === ANY ? ANY : STAR; else out.push(part); };
  for (let i = 0; i < p.length; i++) { if (p[i] !== "*") out.push(p[i]); else if (p[i + 1] === "*") { wild(ANY); i += p[i + 2] === "/" ? 2 : 1; } else wild(STAR); }
  return out;
};
const STAR = Symbol("*"), ANY = Symbol("**");
// What one reading's tries may take, in steps (#673). A reading (a run of this script, a pull request's description, a
// tree the total read sums) is given a budget of its own and makes its patterns ready in it, never in one another
// reading spent, so that no answer hangs on what was read before it. Making a pattern ready costs MAKE and TRY for each
// of its characters, and making the parts for its walk TRY for each again, each once a reading; a try, TRY and what it
// compares, at most the path's length and the pattern's; and a walk, two for each part for each character of the
// path. Once a step cannot be paid, that try and every try after it in the reading match, which calls for more
// reading, never less: beyond reading its patterns and its paths once, a reading's tries then take at most STEPS, some
// tens of milliseconds, whatever their count and length, and each of the core's own readings takes under a tenth.
export const STEPS = 1 << 24, TRY = 16, MAKE = 1024;
export const budget = (steps = STEPS) => ({ left: steps, over: false, made: new Map() });
const paid = (within, steps) => {
  if (!within.over && steps <= within.left) { within.left -= steps; return true; }
  within.over = true;
  within.left = 0;
  return false;
};
// A pattern made ready for the reading `within`, or null where that cannot be paid: a folder (ending in /), which holds
// every path under it; one with no star, which is the path, or its name, exactly; any other, its literal runs (the text
// between its stars, as partsOf reads them), which must stand in the path in their order (a check in one pass that
// turns away nearly every path before the walk), the first at its start and the last at its end; and its parts, made
// for its first walk.
const WILD = /\*\*\/|\*\*|\*/u;
function patternOf(given, within) {
  if (!within.made.has(given)) {
    if (!paid(within, MAKE + TRY * given.length)) return null;
    const p = given.startsWith("./") ? given.slice(2) : given, runs = p.split(WILD), whole = p.includes("/");
    within.made.set(given, p.endsWith("/") ? { folder: p } : runs.length === 1 ? { whole, exact: p }
      : { p, whole, exact: null, runs: runs.filter(Boolean), first: runs[0], last: runs[runs.length - 1], parts: null });
  }
  return within.made.get(given);
}
// A changed path as a pattern reads it: its separators "/", a leading "./" taken off, and its name, what follows its
// last "/".
const pathOf = file => {
  const f = String(file), slashed = f.includes("\\") ? f.replaceAll("\\", "/") : f, whole = slashed.startsWith("./") ? slashed.slice(2) : slashed;
  return { whole, name: whole.slice(whole.lastIndexOf("/") + 1) };
};
function inOrder(runs, s) { let from = 0; for (const r of runs) { const at = s.indexOf(r, from); if (at < 0) return false; from = at + r.length; } return true; }
function globbed(parts, s) {
  let at = new Uint8Array(s.length + 1);
  at[0] = 1;
  for (const part of parts) {
    const next = new Uint8Array(s.length + 1);
    if (typeof part === "string") { for (let j = 0; j < s.length; j++) if (at[j] && s[j] === part) next[j + 1] = 1; }
    else for (let j = 0; j <= s.length; j++) next[j] = at[j] || (j > 0 && next[j - 1] && (part === ANY || s[j - 1] !== "/")) ? 1 : 0;
    at = next;
  }
  return at[s.length] === 1;
}
// One try of a pattern on a path, both made ready, its steps paid from `within`: whether it matches, true where they
// cannot be paid.
function tried(g, n, within) {
  if (g.folder !== undefined) return !paid(within, TRY + Math.min(g.folder.length, n.whole.length)) || n.whole.startsWith(g.folder);
  const s = g.whole ? n.whole : n.name;
  if (g.exact !== null) return !paid(within, TRY + (s.length === g.exact.length ? s.length : 0)) || s === g.exact;
  if (!paid(within, TRY + Math.min(s.length, g.first.length + g.last.length))) return true;
  if (!s.startsWith(g.first) || !s.endsWith(g.last)) return false;
  if (!paid(within, s.length + g.p.length)) return true;
  if (!inOrder(g.runs, s)) return false;
  if (g.parts === null) { if (!paid(within, TRY * g.p.length)) return true; g.parts = partsOf(g.p); }
  return !paid(within, 2 * g.parts.length * (s.length + 1)) || globbed(g.parts, s);
}
// Whether a changed path matches a pattern, the steps paid from `within`, the reading's budget, which every caller gives
// (none given is refused, so no caller tries patterns outside a reading's bound), or true where they cannot be paid.
export function matches(pattern, file, within) {
  if (!within || typeof within.left !== "number" || !(within.made instanceof Map)) throw new TypeError(ownMend`matches(): no reading's budget given. Mend: pass the reading's budget(), as calledByPaths does`);
  const g = patternOf(String(pattern), within), name = String(file);
  return g === null || !paid(within, name.length) || tried(g, pathOf(name), within);
}

// The core's roles and modules as they say when they are read: `read(file)` gives a file's text or null, `list(folder)`
// the Markdown files of a folder of the core, by their paths in it.
export function gather(read, list) {
  const roles = {}, modules = {};
  for (const f of list("roles")) { const text = read(f); roles[f] = { name: path.posix.basename(f, ".md"), when: whenOf(text), start: readsOf(text, START) }; }
  for (const f of UNITS.flatMap(list)) modules[f] = whenOf(read(f));
  return { roles, modules };
}

// The path of the core a manifest's text names, "core/" where its "Core:" line names none: core-path.mjs reads the line
// whole, and this its path alone, since the start hook runs this file from git with no file beside it to import
// (core-path-test.mjs holds the two to each other).
export const pathIn = manifest => /^Core: \S+(?: at [0-9a-f]{40}, copied whole|, carried by (?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)+) under ((?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)+)(?= |$)/mu.exec(String(manifest ?? ""))?.[1] ?? "core/";
// Where the core lies under `dir`: the manifest's path in a project (core/ as a rule), "" in the core's own repository,
// null where neither holds its roles and floor.
export const coreAt = dir => coreLocation(dir).prefix;
const declaresCopy = manifest => /^Core: /mu.test(manifest ?? "");
// Keep the manifest for selection. A root matching the same layout cannot settle a failed
// lookup of the copy. Keep that failure for the checkout plan, even when listing other faults.
function coreLocation(dir, { plan = false } = {}) {
  const entry = checkoutEntry(dir, "core-manifest.md");
  const manifest = entry && regularAt(dir, entry);
  let uncertain = entry !== null && manifest === null;
  // A link or wrong file type is a finding, even when it also prevents selection.
  let wrongType = entry !== null && !entry.error && entry.kind !== "file";
  const holds = (file, kind) => {
    const found = checkoutEntry(dir, file);
    if (!found) return false;
    if (found.kind === kind) return true;
    uncertain = true;
    if (!found.error) wrongType = true;
    return false;
  };
  // Installed description checks also inspect the root. A plan needs the copy a project names.
  const candidates = manifest === null ? [] : [pathIn(manifest)];
  if (!plan || !declaresCopy(manifest)) candidates.push("");
  const prefix = candidates.find(p => holds(`${p}roles`, "folder") && holds(`${p}${FLOOR}`, "file")) ?? null;
  return { prefix, manifest: prefix ? manifest : null, uncertain, wrongType };
}
// What stands at the path `rel` under `dir`: "file" or "folder" where it and each folder on the way to it is a real one,
// "link" where any of them is a symbolic link, null where one is missing, a pipe or a device. Each part is read with
// lstat, so no link is followed at any depth, as a fork's branch may make any of them one (#848); `dir` itself is the
// caller's. A path that leaves `dir` is null. Its parts are split where the system splits a path, "/" alone where a
// backslash is a letter of a name, and `at` is the path the walk read, which is the one a reader opens.
function walk(dir, rel) {
  let at = dir, kind = "folder";
  for (const part of String(rel).split(path.sep === "\\" ? /[\\/]+/u : /\/+/u).filter(p => p && p !== ".")) {
    if (kind !== "folder" || part === "..") return { kind: null, at };
    at = path.join(at, part);
    let s;
    try { s = fs.lstatSync(at); } catch (error) { return { kind: null, at, error }; }
    if (s.isSymbolicLink()) return { kind: "link", at };
    kind = s.isDirectory() ? "folder" : s.isFile() ? "file" : null;
  }
  return { kind, at };
}
export const real = (dir, rel) => walk(dir, rel).kind;
// Only a missing component establishes absence. Preserve links and lookup errors for the caller.
export function checkoutEntry(dir, file) {
  const entry = walk(dir, file);
  return entry.error?.code === "ENOENT" ? null : entry;
}
// The one reader (own-read.mjs), imported late as guards.mjs is, and only where this file is run or imported from its
// own folder: handed to node on its input, as the start hook hands it, nothing stands beside it (a file of that name in
// the folder it is run from is the branch's, never read as code), and that mode reads from git alone.
const own = import.meta.url.endsWith("/reading.mjs") ? await import("./own-read.mjs") : null;
// The tag a failure's mend is written with (own-mend.mjs), from its own folder alike, so that under the printer, as a
// workflow runs this check, the mend is a field of its own; handed to node on its input, under no printer, a plain
// template.
const { own: ownMend } = import.meta.url.endsWith("/reading.mjs") ? await import("./own-mend.mjs")
  : { own: (strings, ...values) => strings.reduce((text, part, i) => text + part + (i < values.length ? String(values[i]) : ""), "") };
// A file's text where it is a regular file of the checkout's own, else null: a link (to a pipe, which never answers, to
// an endless device or to a file outside the checkout), at its own place or on the way to it, a device, a pipe, a
// folder or a file past 64 mebibytes reads as no file (#848): so a manifest is read whole where pr-reads.mjs holds its
// lines to core.yml's reading of them.
const regularAt = (dir, { kind, at }, bound = 64 << 20) => kind === "file" ? own?.ownText(at, { root: dir, linked: false, bound }) ?? null : null;
export const regular = (dir, rel) => regularAt(dir, walk(dir, rel));
// git's answer to a read, `r` as spawnSync gives it: its output where git ended well, null where git ended saying it
// holds no such thing. A read that did not finish (past its buffer, past its time, stopped by a signal, never started)
// is neither, and is thrown as a failure with its mend, which a check's guard (mend.mjs) prints as it stands, so that
// no check takes it for nothing to ask.
export function whole(r, what = "git's answer") {
  if (r.error || r.status === null) throw new Error(ownMend`FAIL: ${what} could not be read whole (${r.error?.code ?? r.signal ?? "unfinished"}), so it is read neither as there nor as not. Mend: make what it reads smaller (split the pull request, or take out a file past its bound), and run the check again`);
  return r.status === 0 ? r.stdout : null;
}
function unlisted(group) {
  throw new UnreadPaths(ownMend`FAIL: cannot list the core's ${group}/. Mend: restore read access to that folder and run again`);
}
// Only the library supplies a public rule group. Its listing must distinguish absence from failure.
export function realFiles(dir, folder, links, group) {
  const { kind, at, error } = walk(dir, folder);
  if (group && error && error.code !== "ENOENT") unlisted(group);
  if (kind === "link") links.add(folder);
  if (kind !== "folder") return [];
  let entries;
  try { entries = fs.readdirSync(at, { withFileTypes: true }); }
  catch { if (group) unlisted(group); return []; }
  for (const e of entries) if (e.isSymbolicLink()) links.add(path.posix.join(folder, e.name));
  return entries.filter(e => e.isFile() && e.name.endsWith(".md")).map(e => e.name).sort();
}
// The core's roles and modules under `dir` and `prefix`, and `links`: each symbolic link met where they stand, by its
// path under `dir`, read as nothing and refused by the reader (main, below).
export function library(dir, prefix) {
  const links = new Set(), unread = [];
  const read = f => {
    const text = regular(dir, `${prefix}${f}`);
    if (text === null) unread.push(f);
    return text;
  };
  const list = folder => realFiles(dir, `${prefix}${folder}`, links, folder).map(f => `${folder}/${f}`);
  const lib = gather(read, list);
  // (the floor's own folder and the core's AGENTS.md hold rules too, which rules.mjs reads: a link there is refused as well)
  realFiles(dir, `${prefix}floor`, links, "floor");
  if (real(dir, `${prefix}AGENTS.md`) === "link") links.add(`${prefix}AGENTS.md`);
  return { ...lib, links: [...links].sort(), ...(unread.length && { unread }) };
}

// The checkout and its base can leave out different modules. Check each selection independently.
function readable(lib, required = null) {
  const file = lib.unread?.find(f => Object.hasOwn(lib.roles, f) || Object.hasOwn(lib.modules, f) || required?.has(f));
  if (file) throw new UnreadPaths(ownMend`FAIL: cannot read a Markdown file in the core's ${path.posix.dirname(file)}/. Mend: restore readable regular files of at most 64 MiB each and run again`);
  return lib;
}

// How a manifest's lines "Kinds:", "Modules:" and "Not taken:" are read, here because this script stands alone (it imports no
// script of the core: a check runs it from a copy it does not trust), and manifest-reads.mjs and the sync's steps read
// the lines through these (#2264). The sync's proof relies on "all" and backtick lists reading here as the core's
// process read them at any pin (pure-sync.mjs, the gate before its proofs, `bareModules`, #2370).
// The modules a text names in backticks, as `<name>.md`.
export const namesIn = text => [...text.matchAll(/`(?:[\w-]+\/)*([\w.-]+?)(?:\.md)?`/gu)].map(m => `${m[1]}.md`);
// The modules the manifest's line "Not taken:" leaves out, each with its reason ("" where it names none).
function notTakenOf(manifest) {
  const notTaken = new Map(), nt = /^Not taken:\s*(?!\s)(.*)$/mu.exec(String(manifest))?.[1] ?? "";
  for (const m of nt.matchAll(/`(?:[\w-]+\/)*([\w.-]+?)(?:\.md)?`(?:\s*\(([^)]*)\))?/gu)) notTaken.set(`${m[1]}.md`, (m[2] ?? "").trim());
  return notTaken;
}

// The project's kinds (#484.11), apart from the kinds of a task. A new manifest names the ones it takes. Each
// general module, even one added since the line was written, comes with the floor. An unreadable line excludes
// nothing. Read only the header, never a mention of a kind in the project's notes.
export const PROJECT_KINDS = { screens: "screens.md", game: "game-design.md", repositories: "repositories.md", teams: "teams.md" };
export function projectKinds(manifest) {
  const header = String(manifest).split(/^## /mu, 1)[0];
  if (/\bModules:/u.test(header)) return undefined;
  const lines = [...header.matchAll(/^(?:Floor: whole\. )?Kinds:(.*)$/gmu)];
  if (!lines.length) return undefined;
  const line = lines[0][1].trim().replace(/\.$/u, "");
  const names = line === "none" ? [] : line.split(",").map(n => n.trim());
  return lines.length === 1 && names.every(k => Object.hasOwn(PROJECT_KINDS, k)) ? new Set(names) : null;
}
export const kindsLine = kinds => Object.keys(PROJECT_KINDS).filter(k => kinds.has(k)).join(", ") || "none";
function byKind(kinds, known) {
  const notTaken = new Map();
  if (kinds) for (const [k, name] of Object.entries(PROJECT_KINDS)) if (!kinds.has(k)) notTaken.set(name, `the project does not name ${k}`);
  const taken = kinds && new Set((known ?? namesAt(CORE_HOME)).filter(n => !notTaken.has(moduleOf(n))));
  return { taken, notTaken, kinds, line: kinds ? kindsLine(kinds) : "", unknown: [] };
}

// What the manifest's "Modules:" line takes: "all", the names of a list, or null where it is neither. And the modules
// it leaves out, each with its reason ("" where it names none), and the names its list holds, as written, that are
// neither in `known` nor in `movedTo` (`unknown`). A list names its modules in backticks, with or without their folder
// and ".md"; or bare, parted by commas, read only where each name is in `known` (the core's modules, as `<name>.md`) or
// `movedTo` (the modules the core moved, by their old name: step-checks-moved.mjs, `movedModules`), so that a line of
// words is never read as a list (#1248, point 1); in either form a name the core moved is read as one, and an empty
// list as taking no module (#1259, point 1).
export function modulesOf(manifest, known = null, movedTo = {}) {
  const at = /\bModules:\s*([^\n]*)/u.exec(String(manifest)), line = at?.[1].trim() ?? "";
  // (an existing "Modules:" declaration keeps its meaning, even where the project mentions kinds elsewhere)
  const kinds = projectKinds(manifest);
  if (kinds !== undefined) return byKind(kinds, known);
  const list = at ? listOf(`Modules: ${line}`) : null, items = list?.items ?? [], read = n => known?.includes(n) || Object.hasOwn(movedTo, n);
  const bare = !line.includes("`") && known && list ? items.map(i => i.name) : null;
  const taken = /^all\b/iu.test(line) ? "all" : namesIn(line).length ? new Set(namesIn(line))
    : bare && bare.every(read) ? new Set(bare) : null;
  return { taken, notTaken: notTakenOf(manifest), line, unknown: known ? items.filter(i => i.name && !read(i.name)).map(i => i.raw.trim()) : [] };
}
// A "Modules:" line's list as it is written: the line's text before it (`head`) and after it (`tail`), and each name, as
// written (`raw`) and as a module's file (`name`), with whether they stand in backticks; an empty list where the line
// names nothing, as one a moved name's move empties (#1259, point 1); null where it holds no such list ("all", or a
// bare name that is no plain name).
const MODULE_NAME = /^(?:[\w-]+\/)*([\w.-]+?)(?:\.md)?$/u;
export function listOf(line) {
  const [, head, body] = /^(.*?\bModules:\s*)(?!\s)(.*)$/u.exec(line) ?? [];
  if (body === undefined || /^all\b/iu.test(body)) return null;
  if (/^\.?\s*$/u.test(body)) return { head, list: "", tail: body, ticks: false, items: [] };
  const ticks = body.includes("`");
  // (the tail is a full stop and the blanks after the list, or the blanks alone; each blank read once)
  const [, list, tail] = (ticks ? /^(.*`)([^`\n\r\u2028\u2029]*)$/u : /^((?:[^\S\n\r\u2028\u2029]*[^\s.]|[^\S\n\r\u2028\u2029]*\.(?!\s*$))*(?:[^\S\n\r\u2028\u2029]+(?=\.\s*$))?)(\.?\s*)$/u).exec(body);
  const raws = ticks ? [...list.matchAll(/`([^`\n]*)`/gu)].map(m => m[1]) : list.split(/(?:(?<!\s)\s+)?,\s*(?:and\s+)?|(?<!\s)\s+and\s+/u);
  const items = raws.map(raw => ({ raw, name: (m => m && `${m[1]}.md`)(MODULE_NAME.exec(raw.trim())) }));
  return items.length && (ticks || items.every(i => i.name)) ? { head, list, tail, ticks, items } : null;
}

// A module's part: a file `<module>.<part>.md` beside its module `<module>.md`, which no manifest need name: a project
// takes it and leaves it out with its module, and leaves it out alone where its line "Not taken:" names it (#441; #484,
// point 6). moduleOf gives the module a file's name is of: its own name where it is no part.
export const moduleOf = name => String(name).replace(/^([\w-]+)\.[\w-]+\.md$/u, "$1.md");
const unparted = name => moduleOf(name) === name;
// The names of the core's modules in the copy at `home`, as `<name>.md`, their parts not among them.
export const namesAt = home => MODULES.flatMap(d => realFiles(home, d, new Set())).filter(unparted);
// The names of the core's modules in a library `lib` (gather's), the known set of a caller that has read the core already:
// the start hook runs this file from stdin, where no folder beside it stands to be read.
export const knownOf = lib => Object.keys(lib.modules).filter(f => MODULES.some(d => f.startsWith(`${d}/`))).map(f => path.posix.basename(f)).filter(unparted);
const CORE_HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The modules a project's manifest leaves out, by their names: a kind that its "Kinds:" line does not name, or in the
// old form, its "Modules:" line is a list that does not name the
// module, and its "Not taken:" line does. Where the line says "all", or cannot be read, none is left out: in doubt a
// module is taken. `known`: the core's modules, by which a bare list is read (modulesOf), by default those of the copy
// this script stands in (never the default where the script runs from node's input, as the start hook's does). The set
// it gives holds a module's part too where it holds the module: `has` answers for the part, which it does not list.
class LeftOut extends Set { has(name) { return super.has(name) || super.has(moduleOf(name)); } }
export const outSet = (names = []) => new LeftOut(names);
export function leftOut(manifest, known = namesAt(CORE_HOME)) {
  const { taken, notTaken, kinds } = modulesOf(manifest ?? "", known);
  if (kinds) return outSet([...notTaken.keys()]);
  return outSet(taken instanceof Set && taken.size ? [...notTaken.keys()].filter(n => !taken.has(n)) : []);
}
// Whether the manifest uses "Kinds:" or a bare "Modules:" list. Older pins read neither as excluding modules.
// The core's process has read such a line otherwise at one pin than at another (before #2264, as naming no module), so
// what it leaves out is not the same at every pin (pure-sync.mjs, the gate before its proofs; #2370).
export const bareModules = manifest => (({ line, kinds }) => kinds !== undefined || line !== "" && !/^all\b/iu.test(line) && !line.includes("`"))(modulesOf(manifest ?? "", []));
// The core's roles and units without the modules a project leaves out; a topic of the floor is never left out. In a
// project (`prefix`, the path of its copy), the core's own rules (HERE) are left out too, and in the core a project's
// (THERE).
export function taken(lib, out, prefix = "") {
  const entries = Object.entries(lib.modules).filter(([f]) => !f.startsWith(`${prefix ? HERE : THERE}/`) && (f.startsWith("floor/") || f.startsWith(`${HERE}/`) || !out.has(path.posix.basename(f))));
  // A role can still require a guide that the task leaves out. Keep the failure until we know the role.
  return readable({ roles: lib.roles, modules: Object.fromEntries(entries), ...(lib.unread && { unread: lib.unread }) });
}

// The kinds a project gives its own paths, [{ path, kind }], from its config's text ({ "paths": { "<path>": "<kind>" } }).
export const OWN = ["checks/reading.json", ".github/reading.json"];
export function ownPaths(text) { return pathMap(text).own; }

// Keep every usable entry, including project-defined kinds. A bad kind matters only
// where its pattern matches. An unreadable map cannot narrow that uncertainty.
function pathMap(text, paths = [], within = null) {
  let config;
  try { config = JSON.parse(String(text)); } catch { /* report the file, never the parser's excerpt */ }
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  if (!object(config) || (config.paths !== undefined && !object(config.paths))) return { own: [], incomplete: true };
  const own = [];
  let incomplete = false;
  for (const [path, kind] of Object.entries(config.paths ?? {})) {
    if (!path) continue;
    if (typeof kind === "string" && WORD.test(kind)) own.push({ path, kind });
    else incomplete ||= paths.some(file => matches(path, file, within));
  }
  return { own, incomplete };
}

export function pathConfig(read, paths, within) {
  for (const file of OWN) {
    const text = read(file);
    if (text === null) continue;
    if (text === undefined) return { own: [], unread: file, damaged: null };
    const { own, incomplete } = pathMap(text, paths, within);
    return { own, unread: null, damaged: incomplete ? file : null };
  }
  return null;
}

// The shared shape manifest reader lives here so the start hook can use it on stdin.
// A manifest row's first text in backticks after its name `label`: { said } (trimmed) and { reason }, where `said` is
// `none`, what follows that token as it stands (padded or not), "" where it holds no letter or digit, which gives no
// reason; null where the row or the token is not there. The rows *shape check* and *mutation tool* (strength.mjs) read
// it so.
export function rowToken(text, label) {
  const row = String(text ?? "").split(/\r?\n/u).find(l => l.includes(label));
  if (row === undefined) return null;
  const rest = row.slice(row.indexOf(label) + label.length), token = /`([^`]*)`/u.exec(rest);
  if (!token) return null;
  const after = trimTail(rest.slice(token.index + token[0].length).replace(/^[\s:|,;-]+/u, ""));
  return { said: token[1].trim(), reason: /[\p{L}\p{N}]/u.test(after) ? after : "" };
}

// `text` with its trailing spaces and table bars taken off, in one pass from its end (a pattern anchored at the end
// alone would try each start in turn).
const trimTail = text => {
  let end = text.length;
  while (end > 0 && /[\s|]/u.test(text[end - 1])) end -= 1;
  return text.slice(0, end);
};

// Whether the manifest's *shape check* row turns the check off (tasks/code-shape.md, "Only the owner turns the shape
// check off"; #1107, point 3): the reason given after a `none` that is the row's first text in backticks, "" where it
// gives none, which turns nothing off; null where the row says no `none`.
export function offBy(manifest) {
  const token = rowToken(manifest, "*shape check*");
  if (token?.said !== "none") return null;
  const reason = withoutConfig(token.reason);
  return /[\p{L}\p{N}]/u.test(reason) ? reason : "";
}

// The config's path a `none` row's reason ends with (`; config \`<path>\``): { path, before }, the reason before it
// with the separators between taken off, which is all of the reason; null where it ends with none. Found from the end,
// in one pass (a pattern that started at each place would not), and read so by rowNames and offBy alike.
const configTail = reason => {
  const at = reason.lastIndexOf("config `"), tail = /^config `([^`]*)`$/u.exec(reason.slice(at));
  if (at < 0 || /\w/u.test(reason[at - 1] ?? "") || !tail) return null;
  let end = at;
  while (end > 0 && /[\s;,]/u.test(reason[end - 1])) end -= 1;
  return { path: tail[1], before: reason.slice(0, end) };
};
const withoutConfig = reason => configTail(reason)?.before ?? reason;

// The config the manifest's *shape check* row names: its first path to a .json file, in backticks; in a row that says
// `none`, the one after "config" that ends the reason (configTail), which offBy takes off it, so that the config's
// other readers keep reading it while the check is off and a path the reason quotes is not taken for it. Else the kit's.
export const rowNames = manifest => {
  const token = rowToken(manifest, "*shape check*");
  if (token?.said === "none") return /^[\w./-]+\.json$/u.exec(configTail(token.reason)?.path ?? "")?.[0] ?? null;
  const row = /^.*\*shape check\*.*$/mu.exec(String(manifest ?? ""))?.[0] ?? "";
  return /`([\w./-]+\.json)`/u.exec(row)?.[1] ?? null;
};
export const SHAPE_KIT = "checks/shape.json";
export const where = manifest => rowNames(manifest) ?? SHAPE_KIT;

const UNREAD_SUITE = Symbol("test suite exceeds the reading limit");
export const TEST_CONFIG_BYTES = 1 << 20;
// Just the shape check's "tests" pathspecs. An oversized config was unread, rather than missing or malformed.
export function testSpecs(manifest, read, size = null) {
  const at = where(manifest ?? read("AGENTS.md"));
  if (at.startsWith("/") || at.split("/").includes("..")) return null;
  const file = path.posix.normalize(at);
  if ((size?.(file) ?? 0) > TEST_CONFIG_BYTES) return UNREAD_SUITE;
  const text = read(file);
  if (!text) return null;
  if (Buffer.byteLength(text) > TEST_CONFIG_BYTES) return UNREAD_SUITE;
  try {
    const { tests } = JSON.parse(text);
    return Array.isArray(tests) && tests.length && tests.every(s => typeof s === "string" && s && !s.includes("\0")) ? tests : null;
  } catch { return null; }
}

const usualTest = file => {
  const { whole, name } = pathOf(file);
  return /(?:^|\/)tests?\//u.test(whole) || /(?:[-._]test|\.spec)\./u.test(name);
};

const usesAttributes = specs => Array.isArray(specs) && specs.some(spec => spec.startsWith(":(") && spec.slice(2, spec.indexOf(")")).split(",").some(magic => magic.startsWith("attr:")));
// A configured attribute pathspec reads from the same tree as the configuration, where that tree is committed.
export const attributeArgs = (specs, revision) => revision && usesAttributes(specs) ? ["--no-replace-objects", `--attr-source=${revision}`] : [];
// A guarded Git call checks settings before the requested command. Detect an unsupported option before that check.
export const attributeSourceAvailable = (dir, attrs) => !attrs.length || git(dir, ...attrs, "--version") !== null;

class UnreadPaths extends Error {}

/** @returns {never} */
function unreadSuite(specs) {
  const what = "the configured test suite could not be matched, so its reading is unknown";
  if (specs === UNREAD_SUITE) throw new UnreadPaths(ownMend`FAIL: ${what}. Mend: keep the shape configuration within ${TEST_CONFIG_BYTES / (1 << 20)} MiB and run again`);
  if (usesAttributes(specs)) throw new UnreadPaths(ownMend`FAIL: ${what}. Mend: check the shape configuration's tests pathspecs, use Git with --attr-source support for committed attributes, and run again`);
  throw new UnreadPaths(ownMend`FAIL: ${what}. Mend: check the shape configuration's tests pathspecs and that Git can finish matching them within its time and argument limits, then run again`);
}

// An available suite that matches nothing is an empty list. Only an unavailable suite uses the usual test names.
function testCases(paths, specs, list) {
  if (!paths.length) return new Set();
  const matched = specs === UNREAD_SUITE ? null : specs ? list(specs) : paths.filter(usualTest);
  return matched ? new Set(matched) : null;
}
export function testsByPath(paths, specs, list) {
  const tests = testCases(paths, specs, list);
  if (!tests) unreadSuite(specs);
  return file => tests.has(file);
}

// Every kind the modules name, each with the files it calls for.
export function kindsOf(lib) {
  readable(lib);
  const out = new Map();
  const put = (kind, file) => out.set(kind, [...(out.get(kind) ?? []), file]);
  for (const [f, w] of Object.entries(FLOOR_WHEN)) for (const k of w.kinds) put(k, f);
  for (const [f, w] of Object.entries(lib.modules)) for (const k of w?.kinds ?? []) put(k, f);
  return new Map([...out].sort(([a], [b]) => a.localeCompare(b)));
}

// Keep the existing JSON quoting rule (#1382). In reports also write out direction marks and invisible
// characters, including the joiners that are meaningful in prose (#1414). Never use this spelling to open a file.
const QUOTED = /[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u;
const WRITTEN_OUT = new RegExp(String.raw`${QUOTED.source}|[\u061c\u200b-\u200f\u2060\ufeff]`, "gu");
export const writtenOut = text => text.replace(WRITTEN_OUT, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
export const shown = p => QUOTED.test(p) ? writtenOut(JSON.stringify(p)) : p;
export const displayedPath = p => writtenOut(shown(p));

// What the changed paths call for, whatever the role: [{ file, why }], each file once, by the first path that called it.
// Its tries spend `within`, the reading's budget (a budget of its own where none is given); a file called once it is
// spent says so, as PAST.
export const PAST = "the changed paths, past the steps a reading tries them for, where each pattern left counts as matching";
export function calledByPaths(lib, paths, own = [], within = budget(), isTest = usualTest) {
  return pathReading(lib, paths, own, within, isTest).calls;
}

// Keep the matched kinds for the scope decision even when several select the same
// module or the project has left it out. Spend the path budget only once.
function pathReading(lib, paths, own, within, isTest) {
  readable(lib);
  const out = new Map(), kinds = new Map(), ready = paths.map(pathOf);
  // (the first path some of the patterns match: each kind's patterns, and each module's, are tried together, so that
  // past the budget, where every try matches, each answers at once, with the first path)
  const first = patterns => {
    if (!patterns.length || !paths.length) return undefined;
    const made = [];
    for (const p of patterns) { const g = within.over ? null : patternOf(String(p), within); if (g === null) return paths[0]; made.push(g); }
    return paths[ready.findIndex(n => made.some(g => tried(g, n, within)))];
  };
  const why = (hit, rest = "") => `${within.over ? PAST : `the path ${displayedPath(hit)}`}${rest}`;
  const byKind = (rules, rest) => {
    const of = new Map();
    for (const r of rules) if (!kinds.has(r.kind)) { if (!of.has(r.kind)) of.set(r.kind, []); of.get(r.kind).push(r.path); }
    for (const [kind, patterns] of of) { const hit = first(patterns); if (hit !== undefined) kinds.set(kind, why(hit, rest(kind))); }
  };
  byKind(KINDS_BY_PATH, () => "");
  // Rule 5 can name only this file at the root. A pattern without a slash would match in every folder.
  const list = ready.findIndex(n => !paid(within, TRY + n.whole.length) || n.whole === "SECURITY.inputs.md");
  if (list >= 0) for (const kind of ["input", "rule"]) kinds.set(kind, why(paths[list]));
  const test = ready.findIndex((n, i) => !paid(within, TRY + n.whole.length) || isTest(paths[i]));
  if (test >= 0) kinds.set("test", why(paths[test]));
  byKind(own, kind => `, of the kind ${kind} by the project's reading config`);
  for (const [f, w] of [...Object.entries(FLOOR_WHEN), ...Object.entries(lib.modules)]) {
    if (!w) continue;
    const hit = first(w.paths), kind = w.kinds.find(k => kinds.has(k));
    if (hit !== undefined) out.set(f, why(hit)); else if (kind) out.set(f, kinds.get(kind));
  }
  const calls = [...out].map(([file, why]) => ({ file, why }));
  const setup = within.over || [...kinds.keys()].some(setupKind) || ready.some(p => p.whole.startsWith("setup/")) ||
    calls.some(c => c.file.startsWith("floor/") || ["tasks/tools.md", "tasks/rules.md", "tasks/ways.md"].includes(c.file));
  return { calls, setup };
}

// What the kinds given call for ([{ kind, why }]): [{ file, why }], the floor's topics among them.
function calledByKinds(lib, given, tool) {
  return [...Object.entries(FLOOR_WHEN), ...Object.entries(lib.modules)].flatMap(([file, w]) => {
    const hit = given.find(g => w?.kinds.includes(g.kind));
    if (!hit?.why) return [];
    const session = lib.modules[file]?.session;
    if (tool && session && tool !== session && file.startsWith(`tools/${session}-`)) return [];
    return [{ file, why: hit.why }];
  });
}

// A session may be working on another tool's permissions. Keep the full reading
// for setup, transfers and protection changes, and whenever the tool is uncertain.
const setupKind = kind => ["tool", "way", "hook", "settings", "hand-off", "orchestrator", "rule", "security-review"].includes(kind);
function sessionTool(lib, tools, given, named) {
  const [tool] = tools;
  if (tools.length !== 1 || !lib.modules[`tools/${tool}.md`]?.tools.includes(tool) || named.length) return;
  if (given.some(g => setupKind(g.kind))) return;
  return tool;
}

// Explicit requests use the same session filter in the plan and on the description line.
// The line needs no role or startup files, and path obligations always stand on their own.
function requested(lib, tools, kinds, named, keepGuides) {
  const calls = named.map(file => ({ file, why: "the issue names it" }));
  if (!kinds.length) return calls;
  const given = kinds.map(k => (typeof k === "string" ? { kind: k, why: `the kind ${k}` } : k));
  const tool = keepGuides ? undefined : sessionTool(lib, tools, given, named);
  return calls.concat(calledByKinds(lib, given, tool));
}
// The part of each tool given: the modules that name it, or name every tool but others, as { start: [file], task: [{ file, why }] }.
function toolParts(lib, tools) {
  const start = [], task = [];
  for (const [file, w] of Object.entries(lib.modules)) {
    const tool = w ? tools.find(t => w.tools.includes(t) || (w.others.length && !w.others.includes(t))) : undefined;
    if (tool !== undefined) (w.start ? start : task).push(w.start ? file : { file, why: `the tool ${tool}` });
  }
  return { start, task };
}

// What a session reads: { start: [file], task: [{ file, why }] }, or { error, invalidRole } where the role has no file. `tools`,
// `kinds` ([{ kind, why }] or names), `paths` and `named` (files an issue names) are the task; `within`, the budget its
// paths' tries spend, a fresh one where none is given.
// (only a session of Claude alone expands CLAUDE.md's imports: another tool beside it does not)
const lone = tools => tools.length === 1 && tools[0] === "claude";
// `loaded`: files the tool's session already holds (Claude's imports, `importedBy`); the start leaves them out and names them.
export function reading(lib, { role, tools = [], kinds = [], paths = [], named = [], own = [], within = budget(), isTest = usualTest, loaded = [], keepGuides = false }) {
  const file = Object.keys(lib.roles).find(f => lib.roles[f].name === role);
  if (!file) return { invalidRole: true, error: ownMend`"${role}" is no role the core has a file for. Mend: give one of ${Object.values(lib.roles).map(r => writtenOut(r.name)).join(", ")} (the builder, where your brief names none)` };
  const start = [FLOOR], task = new Map(), parts = toolParts(lib, tools);
  // (a role's file named on another's line brings what it names too)
  const take = f => { if (start.includes(f)) return; start.push(f); for (const g of lib.roles[f]?.start ?? []) take(g); };
  take(file);
  for (const f of parts.start) take(f);
  if (lib.unread) readable(lib, new Set([...start, ...named]));
  const call = c => { if (!start.includes(c.file) && !task.has(c.file)) task.set(c.file, c.why); };
  parts.task.forEach(call);
  const { calls, setup } = pathReading(lib, paths, own, within, isTest);
  requested(lib, tools, kinds, named, keepGuides || setup).forEach(call);
  calls.forEach(call);
  const held = lone(tools) ? loaded : [];
  const got = { start: start.filter(f => !held.includes(f)), task: [...task].map(([f, why]) => ({ file: f, why })) };
  return start.some(f => held.includes(f)) ? { ...got, loaded: start.filter(f => held.includes(f)) } : got;
}

// The `@path` lines of a text that Claude Code follows, read plainly so that no decoy marks a file loaded that Claude
// does not load: an import counts only in a paragraph made up of import lines alone (so no code span, link definition
// or sentence holds it), the text is read up to its first line that starts a fence, an HTML block or holds "<!--", and
// a file that opens with front matter ("---") gives none. A file read less so stays listed to read.
function liveImports(text) {
  const found = []; let para = [];
  const flush = () => { if (para.length && para.every(l => IMPORT.test(l))) found.push(...para.map(l => IMPORT.exec(l)[1])); para = []; };
  const lines = text.split(/\r\n|\r|\n/u);
  if (/^\uFEFF?---/u.test(lines[0])) return found;
  for (const line of lines) {
    if (/^\s*(`{3}|~{3})|^ {0,3}<|<!--/u.test(line)) break;
    if (/^\s*$/u.test(line)) flush(); else para.push(line);
  }
  flush();
  return found;
}
const IMPORT = /^@([^\s`]+)\s*$/u;

// The files an entry file imports with `@path` lines, and what those import in turn, as paths from `base` (a file read
// through `read`, which gives null where there is none): what Claude Code loads into a session from CLAUDE.md.
export function importedBy(read, entry, base = "") {
  // (breadth first, so a file counts at its fewest hops; past Claude Code's four hops an import is not followed, and an
  // absolute or home path names no file of the checkout)
  const seen = new Set(); let level = [entry];
  for (let hop = 0; hop < IMPORT_HOPS && level.length; hop++) {
    const next = [];
    for (const f of level) {
      const text = read(f); if (text === null) continue;
      for (const m of liveImports(text)) {
        if (/^[/~]/u.test(m)) continue;
        const g = path.posix.normalize(path.posix.join(path.posix.dirname(f), m));
        if (g.startsWith("..") || seen.has(g) || read(g) === null) continue; // (a file not there is loaded by no one)
        seen.add(g); next.push(g);
      }
    }
    level = next;
  }
  return [...seen].filter(f => f.startsWith(base)).map(f => f.slice(base.length));
}
const IMPORT_HOPS = 4;

// What is wrong, one line each with its mend, with how the core's roles and modules say when they are read.
const FORM = "the kind `<a word>`, the path `<a path>` or the tool `<its name>`";
function roleFaults(file, r, exists) {
  const f = displayedPath(file), found = [];
  if (!WORD.test(r.name)) found.push(ownMend`${f}: its name is no word a session can give as its role. Mend: name the file in small letters, digits and hyphens`);
  if (!r.when?.roles.includes(r.name)) found.push(ownMend`${f} does not say when it is read. Mend: open it, under its title, with a paragraph that begins "Read" and holds "the role \`${writtenOut(r.name)}\`"`);
  if (!r.start) found.push(ownMend`${f} names no file its role reads at its start. Mend: give it a paragraph that opens "**${START}**" and names each shared file in backticks, by its path in the core`);
  for (const g of r.start ?? []) {
    if (!exists(g)) found.push(ownMend`${f} names ${displayedPath(g)}, which is no file of the core. Mend: name the file as it now stands, or take it out`);
    if (g === FLOOR) found.push(ownMend`${f} names ${FLOOR}, which every role reads whatever its file names. Mend: take it out of the line`);
  }
  return found;
}
export const OPENING_RULE = "tasks/tools.md: One script says what to read";
function moduleFaults(file, w, named, keys) {
  const f = displayedPath(file);
  if (!w) {
    // A role start or a missing opening in either guidance file needs the broader response.
    if (!named && file.startsWith("tasks/") && !["tasks/tools.md", "tasks/tests.md"].includes(file)) keys?.push(OPENING_RULE);
    return [ownMend`${f} does not say when it is read. Mend: open it, under its title, with a paragraph that begins "Read" ("Read in the core by" only in ${HERE}/). Say when with ${FORM}. For a role that always needs it, say "at the start" instead and use the exact core-relative path ${f}. In the role's file under ${START} put only the path value between backticks, without surrounding quotes`];
  }
  const found = w.kinds.filter(k => !WORD.test(k)).map(k => ownMend`${f}: \`${writtenOut(k)}\` is no kind the script can match. Mend: write the kind as one word of small letters, digits and hyphens`);
  const tool = w.tools.length + w.others.length;
  if (!(w.kinds.length + w.paths.length + tool) && !named) found.push(ownMend`${f} says "Read" but not when in words the reading script matches, and no role's file names it. Mend: add to its opening paragraph ${FORM}, or name it on a role's line "${START}"`);
  if (w.start && !named && !tool) found.push(ownMend`${f} says it is read at the start, and no role's file names it. Mend: name it on the line "${START}" of each role that reads it then (roles/), or say when a task calls for it`);
  // where a file stands says whom it is for (core-changes/rules.md, "Where a file stands says whom it is for"): the core's own folder holds what the core alone reads, and no other what it alone reads
  const own = file.startsWith(`${HERE}/`);
  if (own && !w.core) found.push(ownMend`${f} stands in ${HERE}/, which holds what the core alone reads, and its opening does not say it is read in the core alone. Mend: where only the core reads it, open it "Read in the core by" whom and when; where a project reads it too, move it to the folder of those who read it (roles/shared/, tasks/ or tools/), its pointers with it`);
  if (!own && w.core) found.push(file.startsWith(`${THERE}/`) ? ownMend`${f} says it is read in the core alone, and stands in ${THERE}/, which a project alone reads. Mend: move it to ${HERE}/, its pointers with it; or, where a project reads it, say when without "in the core"` : ownMend`${f} says it is read in the core alone, and stands where every project reads it. Mend: move it to ${HERE}/, its pointers with it; or, where a project reads it too, say when without "in the core"`);
  return found;
}
export function faults(lib, exists, keys = []) {
  const named = new Set(Object.values(lib.roles).flatMap(r => r.start ?? []));
  readable(lib, named);
  // A path can exist under another spelling. Keep exact matching for validation,
  // but narrow the guidance only when we recognise every role entry.
  const report = [...named].every(f => Object.hasOwn(lib.roles, f) || Object.hasOwn(lib.modules, f)) ? keys : null;
  return [...Object.entries(lib.roles).flatMap(([f, r]) => roleFaults(f, r, exists)), ...Object.entries(lib.modules).flatMap(([f, w]) => moduleFaults(f, w, named.has(f), report))];
}

// The files a description's line lists: its last line that starts "Read for it:", or null where there is none.
export function listed(body) {
  const line = textOf(body).split(/\r\n|\r|\n/u).map(l => l.trim()).filter(l => l.startsWith(READ_LINE)).at(-1);
  return line === undefined ? null : ticks(line);
}
// What a description's line lacks of what the changed paths called for, as the failure with its mend; null where
// nothing: the paths called for nothing, or the line lists each file.
export function lineMend(body, called, command) {
  const has = listed(body) ?? [], lacks = called.filter(c => !has.includes(c.file));
  if (!lacks.length) return null;
  return ownMend`the description's line "${READ_LINE}" ${listed(body) ? "does not list" : "is missing; it must list"} ${lacks.map(c => `\`${displayedPath(c.file)}\` (${c.why})`).join(", ")}, which the changed paths call for. Mend: Read each file in full unless you're sure you've done so for this task and still have its complete, current text in context. Check the change against each file, then add it in backticks to a line "${READ_LINE} ..." of the description (${command} prints the line)`;
}

// git, read only: its output, or null where it fails. The settings that run commands (fsmonitor, hooks) are turned
// off, and git's variables that point it at another repository than the folder it runs in are dropped (revision.mjs's
// SAFE and `elsewhere`, written out, since this file stands alone: tests/revision-test.mjs holds them alike); it
// never asks for a sign-in, never fetches what a clone made without its files lacks, and is given ten seconds a call,
// the hook's line eight for all of them, so that a session's start is held no longer than that.
const QUIET = { GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1", GCM_INTERACTIVE: "never" };
const ELSEWHERE = /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|NAMESPACE)$/i;
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !ELSEWHERE.test(name) && name.toUpperCase() !== "GIT_ATTR_SOURCE"));
let until = Infinity; // (the hook's line has eight seconds for all its calls together: past them each call fails at once)
const git = (dir, ...args) => gitOutput(dir, args);
function gitOutput(dir, args, { requireQuiet = false } = {}) {
  const left = until - Date.now();
  if (left <= 0) return null;
  const env = args[0] === "--literal-pathspecs" ? literalEnv(gitEnv) : { ...gitEnv, ...QUIET };
  const r = spawnSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "submodule.recurse=false", ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", requireQuiet ? "pipe" : "ignore"], timeout: Math.min(10000, left), env });
  if (requireQuiet && r.stderr !== "") return null;
  return r.status === 0 && !r.error && !r.signal ? r.stdout : null;
}
// The project's main as its remote holds it, by its whole name: a tag or a branch named origin/main stands for nothing.
const MAIN = "refs/remotes/origin/main";
const startOf = (dir, base = MAIN) => git(dir, "merge-base", "--end-of-options", base, "HEAD")?.trim();
// The paths of a change that are the project's own: in a project, not those of the core's copy, which a sync moves and
// the core's own pull request held to its reading.
export const ownOf = (paths, prefix) => (prefix ? paths.filter(p => !p.startsWith(prefix)) : paths);
// The paths changed since `base` (a commit; left out, where the branch left the remote's main): committed or not, new
// files too, a renamed file by both its names, each as it is spelled (-z: git quotes none of them).
export function changed(dir, base, specs = [], attrs = []) {
  const from = base || startOf(dir);
  if (!from) return null;
  const diff = git(dir, ...attrs, "diff", "--name-only", "--no-renames", "-z", "--end-of-options", from, "--", ...specs);
  // ls-files can skip a directory with only a warning. Keep it private. Diff can warn about line endings alone.
  const fresh = gitOutput(dir, [...attrs, "ls-files", "--others", "--exclude-standard", "-z", "--", ...specs], { requireQuiet: true });
  if (fresh === null || diff === null || (fresh && !fresh.endsWith("\0")) || (diff && !diff.endsWith("\0"))) return null;
  return [...new Set(`${diff}\0${fresh}`.split("\0").filter(Boolean))];
}

// The section "What to read" of an issue's text (a heading, or a line in bold as the issue forms write it): its words
// in backticks, up to the next heading or line in bold.
export function asked(body) {
  const lines = String(body ?? "").split(/\r\n|\r|\n/u), head = l => /^\s*(?:#{1,6}\s+\S|\*\*[^*]+\*\*\s*$)/u.test(l);
  const at = lines.findIndex(l => head(l) && /^\s*(?:#{1,6}\s+|\*\*)What to read\b/iu.test(l));
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && head(l));
  return ticks(lines.slice(at + 1, end < 0 ? lines.length : end).join("\n"));
}
// An issue as the task: its labels and its text, by gh for a number, from the file for an item of the inbox's folder.
async function issue(dir, which, prefix, manifest, owners) {
  // (an item of the inbox's folder: a regular file of the checkout, as the rule files are, else none)
  if (!/^\d{1,9}$/u.test(which)) { const body = regular(dir, path.relative(dir, path.resolve(dir, which))); return body === null ? null : { labels: [], body }; }
  const origin = process.env.GITHUB_REPOSITORY ? "" : git(dir, "remote", "get-url", "origin")?.trim() ?? "";
  const repo = process.env.GITHUB_REPOSITORY || /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/u.exec(origin)?.[1] || /\/git\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/u.exec(origin)?.[1];
  if (!repo || !/^[\w.-]+\/[\w.-]+$/u.test(repo) || repo.split("/").some(part => /^\.+$/u.test(part))) return null;
  // Only a numbered task needs the issue reader. The start hook runs this file alone from stdin.
  if (!fromFile) return null;
  try {
    const { itemOwner, readIssue } = await import("./done-when.mjs");
    if (!owners.has(repo)) owners.set(repo, itemOwner(manifest, prefix, repo, dir));
    const got = readIssue(repo, which, dir, owners.get(repo), { partial: true });
    return got && "body" in got ? got : null;
  } catch { return null; }
}

// Only --changed has an optional value. Preserve an explicit empty base for Git's comparison diagnostic.
function valueAfter(argv, i) {
  const value = argv[i + 1];
  if (value?.startsWith("--") || (value === "" && argv[i] !== "--changed")) return;
  return value;
}
const many = (argv, flag) => argv.flatMap((arg, i) => arg === flag ? valueAfter(argv, i) ?? [] : []);

function requestStatus(argv, issues, notes, flags) {
  const missing = ["--issue", "--kind", "--tool", "--path"].filter(flag =>
    argv.some((arg, i) => arg === flag && valueAfter(argv, i) === undefined));
  const lostText = issues.some(body => typeof body !== "string");
  const partial = missing.length > 0 || lostText || flags.lostLabels;
  if (!partial && !notes.length) return {};
  const warning = requestRepair(argv, missing, lostText, flags);
  if (partial || flags.unknownEntry) notes.unshift(warning);
  return { partial, warning };
}

// The line cannot carry individual notes. Keep its repair independent of argument and issue text.
function requestRepair(argv, missing, lostText, { invalidKind, unknownEntry, lostLabels }) {
  const repair = ["Reading incomplete."];
  if (missing.length) repair.push(`Supply a value for ${missing.join(", ")} and rerun.`);
  if (lostText) repair.push("Issue text unavailable.");
  if (lostLabels) repair.push("Issue labels incomplete. Check the labels and supply missing kinds with --kind.");
  if (lostText || missing.includes("--issue")) {
    repair.push("Use --issue with the number of an accessible issue or a readable regular file inside the checkout (at most 64 MiB, no symbolic links in its path).",
      "Keep the full issue text, including file names under What to read.",
      "Check --kind values against --kinds and supply each matching label with --kind for local files.");
  } else if (invalidKind || missing.includes("--kind")) repair.push("Choose each --kind from --kinds.");
  if (unknownEntry) {
    if (argv.includes("--line")) repair.push("Rerun without --line to identify the entries.");
    repair.push("Correct each unknown entry under What to read to a kind from --kinds or the exact path of a guide the project takes, then rerun.");
  }
  return repair.join(" ");
}

// A copy may itself be under tasks/ or core/. Try its printed name first, then both short forms.
function namedGuide(lib, prefix, word) {
  for (const base of [prefix, "core/", ""]) {
    if (!word.startsWith(base)) continue;
    const file = word.slice(base.length);
    if ([lib.modules, lib.roles, FLOOR_WHEN].some(of => Object.hasOwn(of, file))) return file;
  }
}
// The task the arguments give: its kinds ([{ kind, why }]), the files its issue names, its paths, and what to note.
async function taskOf(argv, dir, lib, self, prefix, manifest) {
  const kinds = kindsOf(lib), notes = [], issues = [], given = many(argv, "--kind").map(k => ({ kind: k, why: `the kind ${k}` })), named = [];
  const sources = new Set(many(argv, "--issue")), owners = new Map();
  for (const k of given) if (!kinds.has(k.kind)) notes.push(`no module is read for the kind "${writtenOut(k.kind)}" (${self} --kinds lists them)`);
  const invalidKind = notes.length > 0;
  let unknownEntry = false, lostLabels = false;
  for (const which of sources) {
    const got = await issue(dir, which, prefix, manifest, owners);
    issues.push(got?.body);
    if (!got) { notes.push(`the issue ${displayedPath(which)} could not be read: give its kinds with --kind for a partial plan only`); continue; }
    if ("labelsIncomplete" in got && got.labelsIncomplete) lostLabels = true;
    given.push(...got.labels.filter(l => kinds.has(l)).map(l => ({ kind: l, why: `the kind ${l}, the issue's label` })));
    for (const word of asked(got.body)) {
      const f = namedGuide(lib, prefix, word);
      if (f) named.push(f);
      else if (kinds.has(word)) given.push({ kind: word, why: `the kind ${word}, which the issue names` });
      else if (WORD.test(word)) {
        unknownEntry = true;
        notes.push(`the issue names "${word}" under "What to read", which is no kind or file of the core`);
      }
    }
  }
  return { kinds: given, named, notes, issues, ...requestStatus(argv, issues, notes, { invalidKind, unknownEntry, lostLabels }) };
}

// Only a missing entry permits the checkout to fall back. A file lost after lookup was not read.
function checkoutSetting(dir, file, { suite = false } = {}) {
  const entry = checkoutEntry(dir, file);
  if (!entry) return null;
  const text = regularAt(dir, entry, suite && file !== "AGENTS.md" ? TEST_CONFIG_BYTES : undefined);
  if (text !== null) return text;
  if (!suite) throw new UnreadPaths(ownMend`FAIL: the project's path kinds are unknown. Mend: restore read access to ${file} as a regular file within 64 MiB, without links, and run again`);
  throw new UnreadPaths(ownMend`FAIL: the configured test suite could not be read, so its reading is unknown. Mend: restore read access to the rules and shape configuration, use regular files without links, keep the configuration within ${TEST_CONFIG_BYTES / (1 << 20)} MiB and run again`);
}

export const checkoutSpecs = (dir, manifest) => testSpecs(manifest, f => checkoutSetting(dir, f, { suite: true }));

// Read hand-given paths and Git's path list separately. An explicit path may not exist yet. Changed paths also
// keep any obligations from the base, even when a suite or its last test is removed by this branch.
async function taskPaths(argv, dir, prefix, manifest, all) {
  const explicit = ownOf(many(argv, "--path").map(file => path.posix.normalize(file.replaceAll("\\", "/"))), prefix);
  const target = many(argv, "--changed")[0];
  const base = argv.includes("--changed") ? target ?? startOf(dir) : null;
  const diff = base ? changed(dir, base) : null, paths = ownOf(diff ?? [], prefix);
  if (diff === null && argv.includes("--changed") && argv.includes("--line")) {
    throw new UnreadPaths(ownMend`FAIL: Git could not list the changed paths, so the required reading is unknown. Mend: check the checkout and rerun --changed with a readable base`);
  }
  const specs = explicit.length || paths.length ? checkoutSpecs(dir, manifest) : null;
  const nowTest = testsByPath(paths, specs, wanted => changed(dir, base, wanted));
  const virtual = explicit.length && Array.isArray(specs) ? (await import("./reading-pathspec.mjs")).matchTestPaths : null;
  const handTest = testsByPath(explicit, specs, wanted => virtual?.(dir, explicit, wanted) ?? null);
  const previous = paths.length ? baseRequired(dir, { base, paths, prefix, all, specs, nowTest }) : { calls: [], setup: false, damaged: null };
  return { paths: [...new Set([...explicit, ...paths])], isTest: file => handTest(file) || nowTest(file),
    previous, diff, target };
}

// Inherited pathspec modes conflict with literal lookups. Keep them for suite matching.
export function literalEnv(source) {
  const env = { ...source, ...QUIET };
  for (const key of Object.keys(env)) if (/^GIT_(?:GLOB|NOGLOB|ICASE)_PATHSPECS$/iu.test(key)) delete env[key];
  return env;
}

// Only a successful empty listing establishes absence (null). Anything short of
// the exact regular blob is unread (undefined). Each caller supplies its guarded Git.
export function committedFile(query, base, file) {
  const entry = query("--literal-pathspecs", "--no-replace-objects", "ls-tree", "-lz", "--full-tree", "--end-of-options", base, "--", file);
  if (entry === "") return null;
  const blob = /^100(?:644|755) blob ([0-9a-f]{40}|[0-9a-f]{64}) +(\d+)\t([^\0]+)\0$/u.exec(entry ?? "");
  if (blob && blob[3] === file) {
    const text = query("--no-replace-objects", "cat-file", "blob", blob[1]);
    if (text !== null && Buffer.byteLength(text) === Number(blob[2])) return text;
  }
  return undefined;
}

function baseFile(dir, base, file) {
  const text = committedFile((...args) => git(dir, ...args), base, file);
  if (text !== undefined) return text;
  throw new UnreadPaths(ownMend`FAIL: the base reading configuration could not be read in full. Mend: check that Git can read the regular files on the base, then rerun --changed`);
}

function baseRequired(dir, { base, paths, prefix, all, specs, nowTest }) {
  const from = f => baseFile(dir, base, f);
  const manifest = prefix ? from("core-manifest.md") : null;
  const baseSpecs = testSpecs(manifest, from);
  const attrs = attributeArgs(baseSpecs, base);
  const isTest = !attrs.length && JSON.stringify(baseSpecs) === JSON.stringify(specs) ? nowTest : testsByPath(paths, baseSpecs, wanted => changed(dir, base, wanted, attrs));
  const lib = taken(all, leftOut(manifest, knownOf(all)), prefix);
  const within = budget(), config = prefix ? pathConfig(from, paths, within) : null;
  return { ...pathReading(lib, paths, config?.own ?? [], within, isTest), damaged: config?.damaged };
}
// The start hook's line: what the paths changed on the checked-out branch call for, by the roles, modules and config
// of main's own tree (the copy at the manifest's path where main holds one), named by main's files alone.
// How the start hook reads a file or folder of the core: git's `command` ("show", or "ls-tree" with `flag`) on `f`, a
// path within the core, from main's tree, or, where the manifest says a library carries the core and main holds it as
// a submodule, from the library's commit main pins, in the submodule's own repository, both with no replaced objects.
function treeOf(dir, manifest, prefix) {
  const library = /^Core: \S+, carried by ((?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)+) under /mu.exec(String(manifest ?? ""))?.[1] ?? "";
  const ask = (at, rev, command, flag, f) => git(at, "--no-replace-objects", command, ...(flag ? [flag] : []), `${rev}:${f}`);
  let pin; // (the library's commit main pins, looked up once)
  return (command, flag, f) => {
    const own = ask(dir, MAIN, command, flag, `${prefix}${f}`);
    if (own !== null || !library) return own;
    pin ??= git(dir, "--no-replace-objects", "rev-parse", `${MAIN}:${library.slice(0, -1)}`)?.trim() ?? "";
    return /^[0-9a-f]{40}$/u.test(pin ?? "") ? ask(path.join(dir, library), pin, command, flag, `${prefix.slice(library.length)}${f}`) : null;
  };
}
function hookReading(dir, lib, paths, prefix, tests) {
  if (!paths.length || !tests) return null;
  const within = budget();
  let config;
  try {
    config = prefix ? pathConfig(file => baseFile(dir, MAIN, file), paths, within) : null;
  } catch (error) {
    // A failed Git read cannot establish absence or justify using the alternate.
    if (error instanceof UnreadPaths) return null;
    throw error;
  }
  const called = calledByPaths(lib, paths, config?.own, within, file => tests.has(file));
  const warning = config?.damaged ? `Reading list incomplete. Check \`${config.damaged}\` on main and propose a fix for its JSON or path kinds.` : null;
  const said = called.length ? `What this branch has changed calls for ${called.map(c => `\`${prefix}${c.file}\``).join(", ")}: read each whole before going on (\`node ${prefix}scripts/reading.mjs <your role> --changed\` says why).` : null;
  return [warning, said].filter(Boolean).join(" ");
}
export function hookLine(dir, ms = 8000) {
  until = Date.now() + ms;
  const read = f => git(dir, "--no-replace-objects", "show", `${MAIN}:${f}`);
  // (the core's own repository is told by the script it tracks, as core-path.mjs's coreItself tells it, whatever manifest stands at its root, #1842; this file imports none)
  const own = read("scripts/core-path.mjs") !== null, manifest = own ? null : read("core-manifest.md"), prefix = manifest === null ? "" : pathIn(manifest);
  // (main tracking both the core's script and a manifest with a "Core:" line is said, never read as the core in silence: core-both.mjs, #1843)
  const both = own && declaresCopy(read("core-manifest.md")) ? ownMend`Note: main tracks scripts/core-path.mjs, which marks the core's own repository, and core-manifest.md with a "Core:" line, which marks a project, so this branch is read as the core. Mend: take scripts/core-path.mjs out of the project's own files (core-both.mjs).` : null;
  // (the core's files from main's tree, or, where a library's submodule carries the core, from the library's commit main
  // pins, in the submodule's own repository: kinds/repositories.md)
  const inCore = treeOf(dir, manifest, prefix);
  const list = folder => (inCore("ls-tree", "--name-only", folder) ?? "").split("\n").filter(f => /^[a-z0-9-]+\.md$/u.test(f)).map(f => `${folder}/${f}`);
  const core = gather(f => inCore("show", null, f), list);
  const lib = taken(core, leftOut(manifest ?? "", knownOf(core)), prefix), paths = ownOf(changed(dir) ?? [], prefix);
  const tests = testCases(paths, paths.length ? testSpecs(manifest, read) : null, specs => changed(dir, undefined, specs, attributeArgs(specs, MAIN)));
  const said = hookReading(dir, lib, paths, prefix, tests);
  const late = Date.now() >= until;
  until = Infinity;
  return [both, late ? null : said].filter(Boolean).join("\n") || null;
}
// The modes that print of the core alone: the check, the kinds. Null where the arguments ask neither.
// The check, run in the core alone, reads both places, the project's (THERE) among them, which taken() leaves out here.
function alone(argv, dir, prefix, lib, all) {
  if (argv.includes("--check")) {
    const checked = prefix ? lib : all, keys = [];
    const found = faults(checked, f => real(dir, `${prefix}${f}`) === "file", keys);
    failed(found.map(f => `FAIL: ${f}`), keys);
    if (!found.length) console.log(`each of the ${Object.keys(checked.modules).length} modules and ${Object.keys(checked.roles).length} roles says when it is read, in words the reading script matches`);
    return found.length ? 1 : 0;
  }
  if (!argv.includes("--kinds")) return null;
  for (const [k, files] of kindsOf(lib)) console.log(`${writtenOut(k).padEnd(16)} ${files.map(f => displayedPath(`${prefix}${f}`)).join(", ")}`);
  return 0;
}

// Failures printed, each as text alone, a name in it being the pull request's (#1348): guards.mjs imported late, as the
// start hook hands this file to node on its input, where none beside it can be imported at its top
async function failed(lines, keys = []) {
  if (!lines.length) return;
  const { asText, reportRules } = await import("./guards.mjs");
  lines.forEach(l => console.error(asText(l)));
  if (fromFile && keys.length === lines.length) reportRules(keys);
}

// Where the core lies under `dir`, its roles and modules, and the project's manifest; the exit code, said, where the
// core is not there or a link stands where its rules do.
async function located(dir, check) {
  const { prefix, manifest, uncertain, wrongType } = coreLocation(dir, { plan: true });
  if (!check && !wrongType && (uncertain || prefix === null)) await noRuleFired();
  if (uncertain) {
    console.error(ownMend`FAIL: cannot determine the core's location from core-manifest.md, roles/ and floor/security.md. Mend: restore read access to the manifest (at most 64 MiB) and the core's folders and files, without links, and run again`);
    // --check also reports links wherever it finds the rules.
    if (!check || prefix === null) return 1;
  }
  if (prefix === null) { console.error(ownMend`FAIL: cannot find the core's roles/ and floor/security.md. Mend: run it from the project's root or the core's own root and restore the complete core at the path core-manifest.md names, without links`); return 1; }
  const all = library(dir, prefix);
  failed(all.links.map(l => ownMend`FAIL: ${displayedPath(l)} is a symbolic link where the core's rules stand, and is read as nothing. Mend: put the file or folder itself in its place, or take the link out`));
  if (uncertain || all.links.length) return 1;
  return { prefix, all, manifest };
}

// Keep all tools' guides for setup on the base, a damaged map, missing task input or a failed comparison.
function keepAllGuides(argv, task, diff, warning, previous) {
  return Boolean(warning) || previous.setup || task.partial || (argv.includes("--changed") && diff === null);
}

function checkoutMap(dir, prefix, paths, within, baseDamage) {
  const config = prefix && paths.length ? pathConfig(f => checkoutSetting(dir, f), paths, within) : undefined;
  const damaged = config?.damaged;
  const warning = damaged ? `incomplete mapping in ${damaged}`
    : baseDamage ? `incomplete mapping in ${baseDamage} on the base` : "";
  return { own: config?.own, damaged, warning, missingMap: config === null };
}

async function main(argv) {
  const dir = process.cwd();
  if (argv.includes("--hook")) { const line = hookLine(dir); if (line) console.log(line); return 0; }
  const core = await located(dir, argv.includes("--check"));
  if (typeof core === "number") return core;
  const { prefix, all, manifest } = core;
  const lib = taken(all, leftOut(manifest, knownOf(all)), prefix), at = f => `${prefix}${f}`, self = `node ${prefix}scripts/reading.mjs`;
  const mode = alone(argv, dir, prefix, lib, all);
  if (mode !== null) return mode;
  const role = argv[0] && !argv[0].startsWith("--") ? argv[0] : "", tools = many(argv, "--tool"), task = await taskOf(argv, dir, lib, self, prefix, manifest);
  const { paths, isTest, previous, diff, target } = await taskPaths(argv, dir, prefix, manifest, all);
  const within = budget();
  const { own = [], damaged, warning, missingMap } = checkoutMap(dir, prefix, paths, within, previous.damaged);
  const keepGuides = keepAllGuides(argv, task, diff, warning, previous);
  if (argv.includes("--line")) {
    const { calls, setup } = pathReading(lib, paths, own, within, isTest);
    const extra = requested(lib, tools, task.kinds, task.named, keepGuides || setup);
    line([...calls, ...previous.calls, ...extra], at, warning, task.warning);
    return mapStatus(damaged);
  }
  const loaded = lone(tools) ? importedBy(f => regular(dir, f), "CLAUDE.md", prefix) : [];
  const got = reading(lib, { role, tools, kinds: task.kinds, paths, named: task.named, own, within, isTest, loaded, keepGuides });
  // An invalid role argument stops the plan before a rule can fire.
  if (got.invalidRole) await noRuleFired();
  if (got.error) { console.error(`FAIL: ${got.error}`); return 1; }
  const held = new Set([...got.start, ...(got.loaded ?? []), ...got.task.map(c => c.file)]);
  got.task.push(...previous.calls.filter(c => !held.has(c.file)));
  print(role, got, f => displayedPath(at(f)), tools.length > 0, changedNotes(argv, { diff, missingMap, self }, task.notes), warning);
  if (argv.includes("--changed")) await reportSystems(dir, core, diff, target, task.issues);
  return mapStatus(damaged);
}

function mapStatus(file) {
  if (file) throw new UnreadPaths(ownMend`FAIL: ${file} cannot supply all path kinds. Mend: use a JSON object with "paths" mapping patterns to kinds like "test" (a lowercase letter followed by up to 39 lowercase letters, digits or hyphens), then run again`);
  return 0;
}
// A missing report never blocks the reading or changes the machine-readable description line.
async function reportSystems(dir, { manifest, prefix }, diff, target, issues) {
  try {
    // Only the default reading already starts at the merge base. Comparing endpoints can both
    // include changes on the target alone and hide identical edits on the two branches.
    if (target !== undefined) {
      const start = startOf(dir, target);
      if (!start) return console.log("Changed systems: unknown. Git merge base unavailable.");
      if (start !== target) diff = changed(dir, start);
      console.log("The reading above compares endpoints. Systems below use the merge base and include local changes.");
    }
    const { systemReport } = await import("./system-coverage.mjs");
    const at = where(manifest ?? regular(dir, "AGENTS.md"));
    const text = at.startsWith("/") ? null : regular(dir, at);
    console.log(systemReport(text, diff && ownOf(diff, prefix), issues));
  } catch { console.log("Changed systems: report unavailable. Review the shape config, changed paths and issue together."); }
}

function changedNotes(argv, { diff, missingMap, self }, notes) {
  if (argv.includes("--changed") && diff === null) notes.push("the changed paths could not be read from git: give each with --path for current rules only. Resolve any Git warnings and rerun --changed to include rules from the base.");
  if (argv.includes("--changed") && missingMap) notes.push(`no path of this project's own has a kind: to have a changed screen or the like call its module, name each folder in ${OWN[0]} as { "paths": { "<folder>/": "<kind>" } } (${self} --kinds lists the kinds)`);
  return notes;
}
function line(called, at, warning, incomplete) {
  const files = [...new Set(called.map(c => c.file))];
  const known = files.map(f => `\`${at(f)}\``).join(", ");
  console.log(`${READ_LINE} ${[known, warning].filter(Boolean).join(" — ") || "nothing its paths call for"}`);
  if (incomplete) console.error(incomplete);
}
// What a session reads, printed: the start, then what the task calls for with why, then the notes.
function print(role, got, at, tool, notes, warning) {
  console.log(`Read at the start, in the role ${role} (each whole):`);
  for (const f of got.start) console.log(`  ${at(f)}`);
  if (got.loaded?.length) console.log(`Already in your context, imported by CLAUDE.md (if your context holds them, do not read them again): ${got.loaded.map(at).join(", ")}`);
  if (!tool) console.log("  and your tool's part: give --tool <its name> (a module names its tool in its opening line)");
  console.log(warning ? `Read for this task (${warning}):` : got.task.length ? "Read for this task:" : "Nothing more is called for by this task as given.");
  for (const t of got.task) console.log(`  ${at(t.file).padEnd(34)} ${t.why}`);
  for (const n of notes) console.log(`note ${n}`);
}

// (started by its own file, as started.mjs beside it tells, or handed to node on its input, as the start hook hands it:
// node then names it "[eval1]" and its first argument is "-"; imported, or named in a `node -e`, it runs nothing)
const direct = () => { try { return process.argv[1] === "-" ? import.meta.url.endsWith("/[eval1]") : Boolean(process.argv[1]) && [process.argv[1], fs.realpathSync(process.argv[1])].some(p => import.meta.url === pathToFileURL(p).href); } catch { return false; } };
const fromFile = process.argv[1] !== "-";
async function noRuleFired() {
  if (fromFile) (await import("./guards.mjs")).reportRules([]);
}
if (direct()) {
  // (an error it does not catch fails with its mend, mend.mjs imported late as guards.mjs is: from stdin, as the start
  // hook runs it, nothing stands beside it)
  if (fromFile) (await import("./mend.mjs")).guard(import.meta.url);
  // The optional report loads the shape reader, which imports this module. Let this module finish loading first.
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }, async error => {
    if (error instanceof UnreadPaths) await noRuleFired();
    throw error;
  });
}
