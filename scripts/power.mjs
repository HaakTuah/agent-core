#!/usr/bin/env node
// What runs with power, and which later commits of a pull request touch none of it (#1134, points 1 and 4;
// tasks/reviews.md, "What a posted review stands for"). The set, as this script reads it from a tree of the repository,
// starts from its seeds:
//   - a workflow (.github/workflows/) with a write permission (its value on the line of its scope or the next, in any
//     letters), a secret (by its name, by an index, or the secrets whole, in any letters), or no top-level
//     `permissions:`, where the host's default token, which may write, is what it gets;
//   - an action (an action.yml or action.yaml in any folder);
//   - .claude/, and what runs-by-itself.mjs, beside this file, reads as running by itself beyond .github/ (RUNS_TOO: an
//     agent tool's own folder, hooks, the files that say what installs or builds);
//   - a script whose own text calls GitHub, the network or `git push` (CALLS), or loads a module by a plain name that is
//     no path and none of Node's own modules that reach nothing beyond the machine (LOCAL): a package (axios), or
//     https; or by a name it builds that does not start as a path (UNPLACED), which may be a package's; a file with no
//     extension whose text starts with `#!` among them; and a script that cannot be read.
// Where any seed stands, every file of the tree that may run joins it: every file but text, data and pictures (INERT:
// Markdown, JSON, YAML, a picture and the like), so a script, an action, a file of a compiled language's source and a
// file with no extension (an executable is often named so: `./deploy`) each join, whatever their language. No name is followed from one file to another, so no
// form of naming, building or hiding a name can leave a file out; a tree with no seed has an empty set. The copy of the
// core at the path the manifest names is left out. Code an agent changes is read as data alone: its text is matched,
// never run. A tree is read from a folder on disk (the default branch's checkout) or from a commit of a git clone
// (`git ls-tree`, `git cat-file`), never checked out.
//
// Run by the core's workflow security-review.yml from the default branch's copy, in the clone of the head's commits it
// fetches (which checks out nothing), it prints, as JSON:
//   { "power": [the paths of the pull request's files in the set, at the default branch or at the head],
//     "light": [the commits of the pull request, each with one parent among its commits, whose changed paths are in the
//     set neither at the parent nor at the commit] }
// which security-review.mjs reads (POWER): floor rule 3's two reviews where "power" holds a path, and a review carried
// across the light commits.
// A commit it could not read in the time it has (DEADLINE, the seconds since the epoch by which it stops; the newest
// commits first) is not light, so its review is asked as before. Git and Node's own modules only.
//
// Usage (in that clone):  node scripts/power.mjs <the pull request, as GitHub's API gives it> <its commits, the same>
//                           <its files, the same> <the default branch's checkout>
//         node scripts/power.mjs --list [<folder>]   prints the set of a folder on disk (the repository's root by
//                                                   default), a path a line with what brought it in (a seed's power,
//                                                   place, calls or unread; runs, a file that may run beside a seed)
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { MIB, ownText, readOwn } from "./own-read.mjs";
import { RUNS_TOO } from "./runs-by-itself.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

const SHA = /^[0-9a-f]{40}$/u;
// a file of text, data or a picture, which runs nothing by itself (an action's own action.yml aside)
const INERT = /\.(?:md|markdown|txt|rst|adoc|json|jsonc|ya?ml|csv|tsv|png|jpe?g|gif|svg|webp|ico|bmp|pdf)$/iu;
// a script or a compiled language's source, by its name: a file whose text is read for a call that makes it a seed
export const SCRIPT = /\.(?:[cm]?[jt]sx?|sh|bash|zsh|py|ps1|psm1|rb|pl|php|lua|bat|cmd|go|rs|java|kts?|scala|groovy|cs|fs|vb|swift|dart|exs?|r|jl|c|cc|cpp|h|hpp)$/iu;
export const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/u; // a workflow of the host's, by its path
const ACTION = /(?:^|\/)action\.ya?ml$/iu;
// what a workflow's line says of power, comment lines aside, in any letters: a write permission (`<scope>: write`, the
// scope quoted or not, the value after a tag or an anchor, or on the next line), write-all, or the secrets in any form
// (`secrets.NAME`, an index, `inherit`, a declared one, `toJSON(secrets)`) but the token the job's own permissions
// bound (secrets.GITHUB_TOKEN): each read past a line's first character, on a line that does not start with "#", as
//   /(?:^|\n)[^#\n][^\n]*?(?:\bwrite-all\b|\b[a-z-]+["']?[ \t]*:(?:[ \t]*#(?:[^\n]*?WRITE|[^\n]*\nVALUE)|VALUE)|
//   \bsecrets\b(?!\.GITHUB_TOKEN\b))/iu
// reads it, VALUE being \s*(?:[!&][^\s]*\s+)*["']?WRITE and WRITE write["']?[ \t]*(?:[,}#]|\n|$); read here in one
// pass (#2100), since that pattern, tried from each line, read each scope to its line's end and each value to its end
const NAMED = /\bwrite-all\b|\bsecrets\b(?!\.GITHUB_TOKEN\b)/giu; // write-all or the secrets
const SCOPE = /(?<![a-z-])([a-z-]+)["']?[ \t]*:/giu; // a scope's run of letters, to its colon
const WRITE = /write["']?[ \t]*(?:[,}#]|\n|$)/giu;
const BOUNDARY = /\b/iuy, COMMENTED = /[ \t]*#/uy, BLANKS = /\s*/uy, WORD = /\S*/uy, WRITTEN = /["']?write["']?[ \t]*(?:[,}#]|\n|$)/iuy;
// (where sticky `re` ends that matches `text` at `at`, or -1)
const stuck = (re, text, at) => { re.lastIndex = at; return re.test(text) ? re.lastIndex : -1; };
// (a reader of runs, each from a place of a text of `size` characters: `step(at)` gives the place the run goes on
// from, or { end } where it ends, -1 where it fails; each place a run passes keeps its end, so the text is read once
// however many runs start in it, as a pattern tried from each start would not)
function ends(size, step) {
  let known;
  return (from) => {
    known ??= new Int32Array(size + 2).fill(-2);
    const passed = [];
    let at = from;
    while (known[at] === -2) {
      const next = step(at);
      if (typeof next === "number") { passed.push(at); at = next; } else known[at] = next.end;
    }
    for (const place of passed) known[place] = known[at];
    return known[at];
  };
}
// (the first of ascending `sorted` at or after `at`)
function firstFrom(sorted, at) {
  let low = 0, high = sorted.length;
  while (low < high) { const mid = (low + high) >> 1; if (sorted[mid] < at) low = mid + 1; else high = mid; }
  return sorted[low] ?? Infinity;
}
function poweredText(text) {
  const starts = [0]; // where each line starts
  for (let at = text.indexOf("\n"); at >= 0; at = text.indexOf("\n", at + 1)) starts.push(at + 1);
  let line = 0;
  const lineAt = (at) => { while (line + 1 < starts.length && starts[line + 1] <= at) line++; return starts[line]; }; // (for places in order)
  for (const m of text.matchAll(NAMED)) { const start = lineAt(m.index); if (m.index > start && text[start] !== "#") return true; }
  line = 0;
  const writes = [...text.matchAll(WRITE)].map((m) => m.index);
  // (whether VALUE stands at a place: its blanks, then each tag or anchor with the blanks after it, then WRITE)
  const value = ends(text.length, (at) => {
    const word = stuck(BLANKS, text, at);
    if (text[word] !== "!" && text[word] !== "&") return { end: stuck(WRITTEN, text, word) >= 0 ? 1 : 0 };
    const blank = stuck(WORD, text, word + 1);
    return blank < text.length ? blank : { end: 0 };
  });
  for (const m of text.matchAll(SCOPE)) {
    const start = lineAt(m.index), run = m.index + m[1].length, colon = m.index + m[0].length;
    if (text[start] === "#") continue;
    let begins = false; // (a word's start in the run, past the line's first character)
    for (let at = Math.max(m.index, start + 1); at < run && !begins; at++) begins = stuck(BOUNDARY, text, at) >= 0;
    if (!begins) continue;
    if (value(colon) === 1) return true;
    const hash = stuck(COMMENTED, text, colon), end = line + 1 < starts.length ? starts[line + 1] - 1 : text.length;
    if (hash >= 0 && (firstFrom(writes, hash) < end || (end < text.length && value(end + 1) === 1))) return true;
  }
  return false;
}
const PERMISSIONS = /(?:^|\n)permissions[ \t]*:/u;
// a call to GitHub, the network or `git push`, as a script's text shows it
export const CALLS = /\bfetch[ \t]*\(|\bnode:(?:https?|http2|net|tls|dgram)\b|\b(?:require\([ \t]*|from[ \t]+|import[ \t]+)["'](?:https?|http2|net|tls|dgram)["']|\bXMLHttpRequest\b|\bWebSocket\b|\bcurl\b|\bwget\b|\bInvoke-(?:WebRequest|RestMethod)\b|\burllib\b|\bsocket\b|\bhttp\.client\b|\bhttpx\b|\baiohttp\b|\bNet::HTTP\b|["']net\/http["']|\bjava\.net\b|\bSystem\.Net\b|\bHttpClient\b|\breqwest\b|\bURLSession\b|\b(?:ssh|scp|rsync|nc)[ \t]+|\brequests\.(?:get|post|put|patch|delete|request)\b|\bgh[ \t]+(?:api|pr|issue|release|run|repo|workflow|auth|secret|label|search)\b|["']gh["']|api\.github\.com|\bGH_TOKEN\b|\bGITHUB_TOKEN\b|\bgit[ \t]+(?:push|fetch|clone|pull|ls-remote)\b|["'](?:push|fetch|clone|pull|ls-remote)["']/u;
// a module a script loads by a name written whole (`import x from "y"`, `import "y"`, `export * from "y"`, `import("y")`,
// `require("y")`, `module.require("y")`, `require 'y'`), the name a string of its own (one inside another string, a
// test's fixture, loads nothing), or by a name built at run time that does not start as a path; and Node's own modules
// that reach nothing beyond the machine: any other name that is no path (a package, `https`, `node:dns`, a URL), and
// any built one, may call out
const LOCAL = new Set(["assert", "async_hooks", "buffer", "child_process", "cluster", "console", "constants", "crypto", "diagnostics_channel", "events", "fs", "module", "os", "path", "perf_hooks", "process", "querystring", "readline", "stream", "string_decoder", "test", "timers", "tty", "url", "util", "v8", "vm", "worker_threads", "zlib"]);
function outward(text) {
  const strings = [], marked = joined(text, partsOf(text, "strings"), (found) => { strings.push(found.slice(1, -1)); return `\u0001${strings.length - 1}\u0001`; });
  return UNPLACED.test(bare(text)) || [...marked.matchAll(/(?:(?:^|[^\w$.])from|(?:^|[^\w$])(?:import|require))\s*(?:\(\s*)?\u0001(\d+)\u0001/gu)].map(([, at]) => strings[Number(at)])
    .some((name) => /^[^\s\\]+$/u.test(name) && !/^(?:\.{0,2}\/|#|file:)/u.test(name) && !LOCAL.has(name.replace(/^node:/u, "").split("/")[0]));
}
// a module loaded by a name built at run time that does not start as a path or a file's URL: an import( or require(
// whose argument is no plain string, and is not one
const LOADING = String.raw`(?:^|\n)[ \t]*(?!\/\/|\*|#)[^\n]*?\b(?:import|require)[ \t]*\([ \t]*(?!["'][^"'\n$]*["'][ \t]*[,)]`;
const UNPLACED = new RegExp(`${LOADING}|[\`"'](?:\\.{0,2}\\/)|[\\w.]*pathToFileURL\\()`, "u");
// a module's own code, whose comments run nothing
const MODULE = /\.(?:[cm]?[jt]sx?)$/iu;
// a module's code with its comments out (`code`), a `///` directive of TypeScript's, which may add a file, and each
// string and regular expression kept (so a `//` inside one is no comment); and with its strings left empty but for a
// path's start (`bare`); and each quoted string (`outward`)
const code = (text) => joined(text, partsOf(text, "code"), (found, comment) => (comment ? " " : found));
const bare = (text) => joined(text, partsOf(text, "bare"), (found, comment) => (comment ? " " : `"${found.slice(1).match(/^\.{0,2}\//u)?.[0] ?? ""}"`));
// (the text with each part put in its place by `put`, given the part's text and whether it is a comment)
function joined(text, parts, put) {
  let out = "", at = 0;
  for (const { from, to, comment } of parts) { out += text.slice(at, from) + put(text.slice(from, to), comment); at = to; }
  return out + text.slice(at);
}
// The comments, strings and regular expressions of a module's text, in order, each { from, to, comment }, as a global
// search for the pattern of `form` finds them, a regular expression's flags aside:
//   code     /(?<!\\)\/\*[\s\S]*?\*\/|(?<![/\\])\/\/(?!\/)[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|
//            (?<=(?:^|[(,=:[!&|?{};]|\breturn)[ \t]*)\/(?![/*])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/gmu
//   bare     /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\$]|\\.|\$(?!\{))*`/gu
//   strings  /`[^`]*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/gu
// read in one pass (#2100), since each of those, tried from each start, read on from each escaped quote, "/*" or
// "/" with no end after it to the end
function partsOf(text, form) {
  const parts = [], read = readersOf(text, form), starts = form === "strings" ? /["'`]/g : /[/"'`]/g;
  for (let at = 0; at < text.length;) {
    starts.lastIndex = at;
    if (!starts.test(text)) break;
    at = starts.lastIndex - 1;
    const end = text[at] === "/" ? null : read[text[at]](at + 1);
    const part = end === null ? slashed(text, at, form, read) : end < 0 ? null : { from: at, to: end + 1, comment: false };
    if (part) { parts.push(part); at = part.to; } else at++;
  }
  return parts;
}
// (the part a "/" starts in a search of `form`, a comment or a regular expression, or null)
function slashed(text, at, form, read) {
  const next = text[at + 1], before = text[at - 1], code = form === "code";
  if (next === "*") {
    const end = code && before === "\\" ? -1 : read["*"](at + 2);
    return end < 0 ? null : { from: at, to: end + 2, comment: true };
  }
  if (next === "/") {
    if (code && (before === "/" || before === "\\" || text[at + 2] === "/")) return null;
    const end = text.indexOf("\n", at);
    return { from: at, to: end < 0 ? text.length : end, comment: true };
  }
  const end = code && patternMayStart(text, at) ? read["/"](at + 1) : -1;
  return end < 0 ? null : { from: at, to: end + 1, comment: false }; // (its flags after it, as written, start nothing)
}
// (where each run of a search of `form` ends, by the character it starts after: a quote's, "/" for a regular
// expression's, and "*" for a block comment's, the first "*/" at or after where it starts, which reads the text once
// since one that stands nowhere after one start stands nowhere after a later one)
function readersOf(text, form) {
  const line = (at) => text[at] === "\n", never = () => false, inClass = quoted(text, "]", null, line);
  const backquoted = { strings: quoted(text, "`", /[^`]+/y, never, false), bare: quoted(text, "`", /[^`\\$]+/y, (at) => text[at] === "$" && text[at + 1] === "{") };
  let closing = -2;
  return { '"': quoted(text, '"', /[^"\\\n]+/y, line), "'": quoted(text, "'", /[^'\\\n]+/y, line), "`": backquoted[form] ?? quoted(text, "`", /[^`\\]+/y, never),
    "/": ends(text.length, (at) => patternStep(text, at, inClass)),
    "*": (from) => (closing === -1 || closing >= from ? closing : (closing = text.indexOf("*/", from))) };
}
// (where a run inside a quote ends, at `close`: a backslash takes the next character, a line's end aside, where it
// `escapes`; `stop` ends it unclosed; `plain`, sticky, reads on to what is none of those, or, where a run may start
// inside another's, as a class's may, each character is read alone)
const quoted = (text, close, plain, stop, escapes = true) => ends(text.length, (at) => {
  const c = text[at];
  if (c === close) return { end: at };
  if (c === undefined || stop(at)) return { end: -1 };
  if (c === "\\" && escapes) return escaped(text, at);
  return plain ? Math.max(stuck(plain, text, at), at + 1) : at + 1;
});
const escaped = (text, at) => (at + 1 < text.length && !BREAK.test(text[at + 1]) ? at + 2 : { end: -1 });
// (a step of a regular expression's run, its classes read by `inClass`)
function patternStep(text, at, inClass) {
  const c = text[at];
  if (c === "/") return { end: at };
  if (c === undefined || c === "\n") return { end: -1 };
  if (c === "\\") return escaped(text, at);
  if (c !== "[") return Math.max(stuck(PATTERN_PLAIN, text, at), at + 1);
  const end = inClass(at + 1);
  return end < 0 ? { end: -1 } : end + 1;
}
const BREAK = /[\n\r\u2028\u2029]/u; // a line's end, which no escape takes
const PATTERN_PLAIN = /[^/\\\n[]+/y; // a run of a regular expression's own characters, each read as written
// (whether a regular expression may start at a "/": after a line's start, one of (,=:[!&|?{}; or `return`, and blanks)
function patternMayStart(text, at) {
  let from = at;
  while (from > 0 && (text[from - 1] === " " || text[from - 1] === "\t")) from--;
  const before = text[from - 1];
  return from === 0 || BREAK.test(before) || "(,=:[!&|?{};".includes(before) || (from >= 6 && text.startsWith("return", from - 6) && !/\w/u.test(text[from - 7] ?? ""));
}
// the largest text read: a file past it is held in the set, unread
const LARGEST = 1 << 20;

// a text with its line ends as LF alone, so a file written with CRLF (as Windows may) reads as one written with LF
const lf = (text) => (text === null ? null : text.replace(/\r\n?/gu, "\n"));
// whether a workflow's text gives it power
export const powered = (text) => text === null || poweredText(lf(text)) || !PERMISSIONS.test(lf(text));
// whether a path has no extension: an executable named so (`deploy`, `bin/release`) is run as a script is
const unextended = (name) => path.posix.extname(name) === "";
// whether a path is in the set by where it stands alone
const placed = (name) => ACTION.test(name) || name.startsWith(".claude/") || RUNS_TOO.test(name);
// whether a path is one that may run: any but text, data and pictures
export const runnable = (name) => ACTION.test(name) || !INERT.test(name);
// whether a path may run with power, read by its name alone: where the set could not be read (review-two.mjs)
export const mayRun = (name) => placed(name) || runnable(name);

// The set of a tree: `paths`, every file's path; `read(path)`, its text, or null where it cannot be read or is too large;
// `links`, where given, the paths of its submodules, each code another repository holds, which may run;
// `copy`, the folder of the core's copy as the manifest names it, left out (only a sync changes it, its code reviewed in
// the core's own pull request; a repository whose manifest names none, the core's own among them, leaves out nothing).
// `why`, where given, is filled with what brought each path in.
export function setOf({ paths, read: raw, copy, links = new Set() }, why = new Map()) {
  const read = (name) => lf(raw(name));
  const own = paths.filter((name) => typeof name === "string" && !(typeof copy === "string" && copy !== "" && name.startsWith(copy)));
  const found = new Map();
  for (const name of own) { const seed = seedOf(name, read); if (seed) found.set(name, seed); }
  if (found.size) for (const name of own) if ((runnable(name) || links.has(name)) && !found.has(name)) found.set(name, "runs");
  for (const [name, from] of found) why.set(name, from);
  return new Set(found.keys());
}
// why a file is a seed (power, place, unread or calls), or null where it is not
function seedOf(name, read) {
  if (WORKFLOW.test(name)) return powered(read(name)) ? "power" : null;
  if (placed(name)) return "place";
  if (!SCRIPT.test(name)) { const text = unextended(name) ? read(name) : null; return text !== null && text.startsWith("#!") && calls(text) ? "calls" : null; }
  const text = read(name);
  if (text === null) return "unread";
  return calls(MODULE.test(name) ? code(text) : text) ? "calls" : null;
}
const calls = (text) => CALLS.test(text) || outward(text);

// A tree on disk: every file under `root`, .git and node_modules aside.
export function diskTree(root) {
  const paths = [];
  const walk = (at) => {
    for (const entry of readdirSync(path.join(root, at), { withFileTypes: true })) {
      const name = at ? `${at}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { if (entry.name !== ".git" && entry.name !== "node_modules") walk(name); }
      else if (entry.isFile() || entry.isSymbolicLink()) paths.push(name);
    }
  };
  walk("");
  const read = (name) => ownText(path.join(root, name), { root, bound: LARGEST });
  return { paths, read };
}

const git = (args, cwd, input) => gitExec(args, { cwd, input, encoding: "utf8", stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"], maxBuffer: 1 << 28 });
// A tree of a commit in the git repository at `cwd`, its texts read in one call of git's, never checked out; a
// submodule's pointer (a gitlink) is a path of it, among its `links`.
export function gitTree(commit, cwd) {
  const entries = git(["ls-tree", "-r", "-z", "--full-tree", "-l", commit], cwd).split("\0").filter(Boolean).map((line) => {
    const tab = line.indexOf("\t"), name = line.slice(tab + 1);
    const [, type, sha, size] = line.slice(0, tab).split(/ +/u);
    return { name, type, sha, size: Number(size) };
  });
  const links = new Set(entries.filter((entry) => entry.type === "commit").map((entry) => entry.name));
  const wanted = entries.filter((entry) => entry.type === "blob").filter((entry) => WORKFLOW.test(entry.name) || SCRIPT.test(entry.name) || unextended(entry.name) || placed(entry.name));
  const texts = new Map();
  const small = wanted.filter((entry) => entry.size <= LARGEST);
  if (small.length) {
    const out = gitExec(["cat-file", "--batch"], { cwd, input: small.map((entry) => entry.sha).join("\n") + "\n", maxBuffer: 1 << 28 });
    let at = 0;
    for (const entry of small) {
      const end = out.indexOf(10, at);
      const size = Number(out.subarray(at, end).toString("utf8").split(" ")[2]);
      texts.set(entry.name, out.subarray(end + 1, end + 1 + size).toString("utf8"));
      at = end + 1 + size + 1;
    }
  }
  return { paths: entries.filter((entry) => entry.type === "blob" || entry.type === "commit").map((entry) => entry.name), read: (name) => texts.get(name) ?? null, links };
}

// The paths of a pull request's files (`files`, as GitHub's API gives them, a moved file by both its names) in any of `sets`.
export const powerOf = (files, ...sets) => [...new Set(flat(files).flatMap((file) => [file.filename, file.previous_filename])
  .filter((name) => typeof name === "string" && sets.some((set) => set.has(name))))].sort();

const flat = (pages) => (Array.isArray(pages) ? pages.flat() : []).filter((entry) => entry !== null && typeof entry === "object");

// Of a pull request's commits (`commits`, as GitHub's API gives them), the light ones: one parent, that parent a commit
// of the pull request's, and no path it changes in the set at the parent or at the commit, read with `setAt(commit)`
// and `changed(parent, commit)`; the newest first, until `deadline` (a time in milliseconds) passes.
export function lightOf(commits, { setAt, changed, deadline = Infinity, now = Date.now }) {
  const list = flat(commits).filter((commit) => typeof commit.sha === "string" && SHA.test(commit.sha));
  const ours = new Set(list.map((commit) => commit.sha));
  const light = [];
  for (const commit of [...list].reverse()) {
    if (now() > deadline) break;
    const parents = commit.parents;
    if (!Array.isArray(parents) || parents.length !== 1 || !ours.has(parents[0]?.sha)) continue;
    try {
      const names = changed(parents[0].sha, commit.sha);
      const before = setAt(parents[0].sha), after = setAt(commit.sha);
      if (!names.some((name) => before.has(name) || after.has(name))) light.push(commit.sha);
    } catch { /* a commit not read is not light */ }
  }
  return light;
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2);
  const fail = (why, mend) => { console.error(ownMend`FAIL: scripts/power.mjs ${why}. Mend: ${mend}`); process.exit(1); };
  if (args[0] === "--list") {
    const root = args[1] ?? ".";
    if (!existsSync(root)) fail(`found no folder ${root}`, "give the folder of a repository's checkout, or none for the one you stand in");
    const copy = (await import("./core-path.mjs")).copyHeld(root) ?? undefined; // (none in the core's own repository: core-path.mjs)
    const why = new Map();
    for (const name of [...setOf({ ...diskTree(root), copy }, why)].sort()) console.log(`${name}\t${why.get(name)}`);
    process.exit(0);
  }
  const [pullFile, commitsFile, filesFile, baseDir] = args;
  if (!pullFile || !commitsFile || !filesFile || !baseDir) {
    console.error("usage: node scripts/power.mjs <the pull request, as JSON> <its commits, as JSON> <its files, as JSON> <the default branch's checkout>");
    process.exit(2);
  }
  const read = (file) => {
    // (a file the workflow wrote from GitHub's answer, read in its own folder, at most 256 mebibytes, since the pull
    // request's files with their patches can be large)
    try { return JSON.parse(readOwn(file, { root: path.dirname(file), bound: 256 * MIB })); }
    catch (e) { return fail(`could not read ${file} as JSON (${e.code ?? e.name})`, "write it again from the GitHub API, as the security-review workflow does, and run the check again"); }
  };
  const pull = read(pullFile), commits = read(commitsFile), files = read(filesFile);
  const head = pull?.head?.sha;
  if (typeof head !== "string" || !SHA.test(head)) fail("was given a pull request with no head commit", "give it the pull request as GitHub's API gives it");
  const copy = (await import("./core-path.mjs")).copyHeld(baseDir) ?? undefined;
  const sets = new Map();
  const setAt = (commit) => { if (!sets.has(commit)) sets.set(commit, setOf({ ...gitTree(commit, "."), copy })); return sets.get(commit); };
  const changed = (parent, commit) => git(["diff-tree", "-r", "-z", "--no-renames", "--name-only", parent, commit], ".").split("\0").filter(Boolean);
  const deadline = Number(process.env.DEADLINE) * 1000 || Infinity;
  let atHead;
  try { atHead = setAt(head); } catch (e) { fail(`could not read the head ${head} in this clone (${e.code ?? e.name})`, "run it in a clone that holds the head's commits, as the security-review workflow fetches them"); }
  const power = powerOf(files, setOf({ ...diskTree(baseDir), copy }), atHead);
  console.log(JSON.stringify({ power, light: lightOf(commits, { setAt, changed, deadline }) }));
}
