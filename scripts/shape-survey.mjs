// The shape check's survey, what stands: each kind of breach the files given hold (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { append, CODE, cycles, lyingUnder, nameTree, resolve } from "./code-shape.mjs";
import path from "node:path";
import { BUILTIN, isObject } from "./shape-config.mjs";
import { index, isCode, measured, linked, REACH, reachRuns, reading, shared } from "./shape-readers.mjs";
import { fileOf, pastLimit } from "./shape-baseline.mjs";
import { skipOf } from "./weakened.mjs";
import { NOT_RUN } from "./not-run.mjs";

// ---- what stands ----

const packageOf = spec => (spec.startsWith("@") ? spec.split("/").slice(0, 2) : spec.split("/").slice(0, 1)).join("/");
const isRelative = spec => /^\.\.?(\/|$)/u.test(spec);
const toCode = spec => !/\.[A-Za-z0-9]+$/u.test(spec) || CODE.includes(path.posix.extname(spec));
const add = (ctx, kind, key, group, n = true) => ctx.entries.set(`${kind}: ${key}`, { kind, group, n });
const NONE = "(no system)";

// The packages the project's own package.json files name: those it holds itself, by name; those it ships with; and all
// it declares, the ones of development too.
function manifests(texts) {
  const packages = new Map(), ships = new Set(), declared = new Set();
  for (const [file, text] of Object.entries(texts)) {
    if (path.posix.basename(file) !== "package.json") continue;
    let p = null;
    try { p = JSON.parse(text); } catch { /* not a package's */ }
    if (!isObject(p)) continue;
    if (typeof p.name === "string") packages.set(p.name, { dir: path.posix.dirname(file), main: typeof p.main === "string" ? p.main : null, exports: p.exports !== undefined || p.imports !== undefined });
    const names = k => Object.keys(isObject(p[k]) ? p[k] : {});
    for (const d of ["dependencies", "peerDependencies", "optionalDependencies"].flatMap(names)) { ships.add(d); declared.add(d); }
    for (const d of names("devDependencies")) declared.add(d);
  }
  return { packages, ships, declared };
}

// The system a file lies in: the one whose path reaches furthest into the file's own; null where none names it.
export function systemOf(config, file) {
  let best = null, length = -1;
  for (const [name, s] of Object.entries(config.systems)) for (const p of s.paths) {
    const holds = p.endsWith("/") ? file.startsWith(p) : file === p;
    if (holds && p.length > length) { best = name; length = p.length; }
  }
  return best;
}

// Count each name before filtering so an improvement cannot renumber a neighbour.
// Map the old order (only functions over any mark) to that same order in the source.
function markedFunctions(ctx, file, fns) {
  const marks = ctx.config.marks;
  ctx.read.functions += fns.length;
  for (const fn of fns) if (fn.lines > marks.lines) append(ctx.long, file, fn);
  for (const [name, methods] of Map.groupBy(fns, fn => fn.name)) {
    const stem = "function: " + file + "#" + name;
    // Use an explicit first ordinal for a literal numeric ending. Otherwise
    // the first "work#2" overwrites the second "work".
    const literal = /#\d+$/u.test(name);
    const key = i => file + "#" + name + (i || literal ? "#" + (i + 1) : "");
    const ids = [], marked = [];
    for (const [i, fn] of methods.entries()) {
      const id = "function: " + key(i);
      const held = pastLimit(fn, marks);
      ids.push(id);
      if (held || fn.lines > marks.lines) marked.push(id);
      if (held) add(ctx, "function", key(i), name, { lines: fn.lines, depth: fn.depth, branches: fn.branches, line: fn.line });
      else ctx.quiet.add(id);
    }
    const owners = methods.map(fn => fn.scope ?? fn.owner);
    const bindings = methods.some(fn => fn.scope) ? methods.map(fn => fn.owner) : null;
    ctx.slots.push({ ids, marked, stem, literal, owners, bindings });
  }
}

// The comments that mark a change, by the config's marks ("changes"): for each mark, how many lines of a file's
// comments hold it, a line counted under the first it holds; counted as each file is read, so that no file's comments
// are held past its reading.
function marksOf(config, comments) {
  const counts = new Map();
  for (const { text } of comments ?? []) {
    const mark = config.changes.find(([, re]) => re.test(text));
    if (mark) counts.set(mark[0], (counts.get(mark[0]) ?? 0) + 1);
  }
  return counts;
}
function changeMarks(ctx, file, counts) {
  for (const [mark, count] of counts ?? []) add(ctx, "change", `${file}: ${mark}`, mark, { count });
}

// The clock and randomness of a file's own, by the runs of tokens its reader names (`own`).
function ownClock(ctx, file, { toks, own }) {
  const at = (run, k) => run.every((v, j) => toks[k + j].v === v && toks[k + j].t !== "str") && !(toks[k - 1]?.t === "punct" && toks[k - 1].v === ".");
  for (const { run, what } of own) {
    let count = 0;
    for (let k = 0; k + run.length <= toks.length; k++) if (at(run, k)) count++;
    if (count) add(ctx, "clock", `${file}: ${what}`, what, { count });
  }
}

// An import that leads to no file of the project: what binds to a platform, a package the project ships with, or
// nowhere the check can tell.
function outside(ctx, from, spec, aliased) {
  const name = packageOf(spec), bound = [spec, name].find(s => ctx.config.platform.includes(s));
  opensScreen(ctx, from, [spec, name]);
  if (bound) { if (from.domain !== "platform") add(ctx, "platform", `${from.file} -> ${bound}`, bound); return; }
  if (BUILTIN.has(spec)) return;
  const known = !aliased && !isRelative(spec) && !ctx.packages.has(name) && ctx.declared.has(name);
  if (!known) ctx.unsure.add(from.file); // (it leads to a file the readers do not read, or nowhere they can tell)
  if (known && ctx.ships.has(name)) append(ctx.usedBy, name, from);
  else if (!known && (toCode(spec) || !isRelative(spec))) ctx.read.nowhere++;
}

// A test that imports what opens a screen, a window or a device: one of the config's "screens", by any of the names it
// is imported under (a name listed, or one that starts with it and a slash or a dot). A test of the display's own code
// is none: importing it opens nothing.
function opensScreen(ctx, from, names) {
  if (!ctx.tests.has(from.file)) return;
  const under = s => names.some(n => n === s || n.startsWith(`${s}/`) || n.startsWith(`${s}.`));
  const what = ctx.config.screens.find(under);
  if (what !== undefined) add(ctx, "screen", `${from.file} -> ${what}`, what);
  // (an import of types alone, which the program never loads, reaches nothing)
  if (!from.types) for (const kind of ["clock", "process"]) for (const name of [...IMPORTS[kind], ...ctx.config[LISTS[kind]]].filter(under)) reached(ctx, kind, from.file, name);
}
// A module of the project's own that the config names under "clocks" or "processes" (a helper that sleeps or starts
// a program), by its path or by the name the test imports it under.
function configuredReach(ctx, from, names) {
  if (!ctx.tests.has(from.file) || from.types) return;
  const under = s => names.some(n => n === s || n.startsWith(`${s}/`) || n.startsWith(`${s}.`));
  for (const kind of ["clock", "process"]) for (const name of ctx.config[LISTS[kind]].filter(under)) reached(ctx, kind, from.file, name);
}

// What a test reaches that costs the most time, by the names its reader knows and the config's (shape-readers.mjs,
// REACH): each test file is one entry of each kind it reaches, "timed: <test> -> <what>" or "process: <test> ->
// <what>", its first name in order; found by the readers "clocks" and "processes".
const KINDS = { clock: "timed", process: "process" }, LISTS = { clock: "clocks", process: "processes" };
const IMPORTS = Object.fromEntries(Object.keys(KINDS).map(kind => [kind, [...new Set(Object.values(REACH).flatMap(l => l[kind].imports))]]));
function reached(ctx, kind, file, name) {
  const of = ctx.reached.get(file) ?? { clock: new Set(), process: new Set() };
  ctx.reached.set(file, of);
  of[kind].add(name);
}
const isPunct = (t, v) => t?.t === "punct" && t.v === v;
// Whether a run of tokens is called or read at k: never one after a dot, a property's key before ":" or what "=" assigns.
function runAt(toks, run, k) {
  if (!run.every((v, j) => toks[k + j].v === v && toks[k + j].t !== "str") || isPunct(toks[k - 1], ".")) return false;
  const next = toks[k + run.length];
  return !isPunct(next, ":") && !(isPunct(next, "=") && !isPunct(toks[k + run.length + 1], "="));
}
function testReach(ctx, file, r) {
  if (!ctx.tests.has(file)) return;
  for (const kind of ["clock", "process"]) {
    const own = REACH[r.lang]?.[kind]?.runs ?? [], named = reachRuns(ctx.config[LISTS[kind]]);
    for (const { run, what } of [...own, ...named]) for (let k = 0; k + run.length <= r.toks.length; k++) if (runAt(r.toks, run, k)) { reached(ctx, kind, file, what); break; }
  }
}
function reachEntries(ctx) {
  for (const [file, of] of ctx.reached) for (const kind of ["clock", "process"]) {
    const what = [...of[kind]].sort()[0];
    if (what !== undefined) add(ctx, KINDS[kind], `${file} -> ${what}`, file);
  }
}

// The tests that may not run (tasks/test-writing.md, "A test that did not run is counted as not run"; #457, point 3): a test
// file that skips a case, by the marks the check of a weakened test reads (weakened.mjs, skipOf), read in its code
// alone, each line rebuilt from its tokens with every string and regular expression emptied and no comment, and a call
// of a test read with the CALL lines after it, up to its body's opening (BODY), so that options written over lines are
// seen and an object its body builds is not; or that holds a string
// opening "not run:", the line a test prints where it cannot find what it needs, read in the string's token alone (its
// text, or the text it opens with, past its prefix and quotes). A file its reader gave no tokens (its parser not
// installed) is read line by line as it stands. Each such file is one entry, "not run: <test> -> <what>", <what> the
// first mark of its lines, or "not run:"; found by the reader "skips".
const QUOTED = new RegExp(`["'\`]${NOT_RUN}`, "u"), OPENING = /^[A-Za-z$@]*(["'`])\1*\r?\n?/u, CALLS = /\b(?:it|test|describe|suite)\s*\(/u, CALL = 5;
const WORD = new Set(["id", "num"]), BODY = /^(?:=>|function\b)/u;
// A test's call read from its name to its body's opening, so that an object its body builds is not read as its options.
// The body's opening is the first arrow or `function` directly among the call's arguments, none inside its options
// object, where `retry: n => n` is no body (#2019, point 5).
const callOf = text => {
  const found = CALLS.exec(text);
  if (!found) return text;
  let depth = 0;
  for (let i = found.index + found[0].length - 1; i < text.length; i++) {
    const c = text[i];
    if ("({[".includes(c)) depth++;
    else if (")}]".includes(c)) { if (--depth < 1) return text.slice(0, i + 1); }
    else if (depth === 1 && BODY.test(text.slice(i, i + 8)) && (text[i] === "=" || !/\w/u.test(text[i - 1] ?? ""))) return text.slice(0, i);
  }
  return text;
};
// The text a string's token opens with: a quoted one's of JavaScript, its text; a template's first run, the text it
// opens with; one of C# or Python, its source past its prefix and quotes.
const textOf = tok => tok.head === undefined ? tok.v : tok.v === "`" ? tok.head : tok.head.replace(OPENING, "");
function codeLines(toks) {
  const lines = new Map();
  for (const [k, tok] of toks.entries()) {
    const at = lines.get(tok.line) ?? { code: "", said: false }, before = toks[k - 1];
    const blank = WORD.has(tok.t) && before?.line === tok.line && WORD.has(before.t) ? " " : "";
    at.code += blank + (tok.t === "str" || tok.t === "regex" ? '""' : tok.t === "jsx" ? "<>" : tok.v);
    if (tok.t === "str") at.said ||= textOf(tok).startsWith(NOT_RUN);
    lines.set(tok.line, at);
  }
  return lines;
}
const markOf = code => skipOf(code)?.replace(/\s+/gu, " ").trim().replace(/(?<!\s)\s*\($/u, "") || null;
function mayNotRun(ctx, file, r) {
  if (!ctx.tests.has(file)) return;
  const raw = String(ctx.texts[file] ?? "").split(/\r\n|\r|\n/u), code = r.toks.length ? codeLines(r.toks) : null;
  for (const [k, line] of raw.entries()) {
    const at = code ? code.get(k + 1) : { code: line, said: QUOTED.test(line) };
    if (!at) continue;
    const call = code && CALLS.test(at.code) ? callOf(Array.from({ length: CALL + 1 }, (_, d) => code.get(k + 1 + d)?.code ?? "").join("\n")) : null;
    const what = markOf(at.code) || (call && markOf(call)) || (at.said ? NOT_RUN : null);
    if (what) { add(ctx, "not run", `${file} -> ${what}`, file); return; }
  }
}

// An import from one file of the project to another: across a boundary nobody declared, or past an entrance.
function between(ctx, from, to) {
  const target = systemOf(ctx.config, to);
  if (!target || target === from.system) return;
  const pair = `${from.system ?? NONE} -> ${target}`, key = `${pair}: ${from.file} -> ${to}`, entrance = ctx.config.systems[target].entrance;
  if (from.system && !(ctx.config.systems[from.system].uses ?? []).includes(target)) add(ctx, "crossing", key, pair);
  else if (entrance && to !== entrance) add(ctx, "inside", key, pair);
}

function oneImport(ctx, from, imp) {
  ctx.read.imports++;
  const alias = Object.keys(ctx.config.aliases).filter(a => imp.spec.startsWith(a)).sort((a, b) => b.length - a.length)[0];
  const spec = alias === undefined ? imp.spec : `./${path.posix.relative(path.posix.dirname(from.file), path.posix.join(ctx.config.aliases[alias], imp.spec.slice(alias.length))) || "."}`;
  const to = resolve(from.file, spec, ctx.files, ctx.packages);
  if (!to) { outside(ctx, imp.types ? { ...from, types: true } : from, imp.spec, alias !== undefined); return; }
  configuredReach(ctx, imp.types ? { ...from, types: true } : from, [to, imp.spec]);
  // (a package of the project's own that maps its entrances, "exports" or "imports", may load another file than this)
  if (!isRelative(spec) && ctx.packages.get(packageOf(spec))?.exports) ctx.unsure.add(from.file);
  if (to !== from.file) ctx.reach.set(from.file, (ctx.reach.get(from.file) ?? new Set()).add(to));
  if (imp.kind !== "dynamic" && !imp.types && to !== from.file) ctx.graph.set(from.file, (ctx.graph.get(from.file) ?? new Set()).add(to));
  between(ctx, from, to);
}

// An import of C# or Python (shape-readers.mjs): to the project's own files, or outside it, as an import of
// JavaScript is.
function foreign(ctx, from, imp, r) {
  ctx.read.imports++;
  const l = linked(from.file, imp, r, ctx.idx, ctx.files, ctx.config.platform);
  for (const to of (l.to ?? []).filter(t => t !== from.file)) {
    configuredReach(ctx, from, [to, ...l.names ?? []]);
    ctx.reach.set(from.file, (ctx.reach.get(from.file) ?? new Set()).add(to));
    if (!imp.dynamic && !imp.types) ctx.graph.set(from.file, (ctx.graph.get(from.file) ?? new Set()).add(to));
    between(ctx, from, to);
  }
  if (l.to) return;
  opensScreen(ctx, from, l.names);
  // (the shortest name of the config's "platform" that the import is or lies under)
  const bound = lyingUnder(ctx.platformTree ??= nameTree(ctx.config.platform), l.outside)[0];
  if (bound) { if (from.domain !== "platform") add(ctx, "platform", `${from.file} -> ${bound}`, bound); return; }
  if (l.known && l.known !== "builtin" && ctx.ships.has(l.known)) append(ctx.usedBy, l.known, from);
  else if (!l.known) { ctx.read.nowhere++; ctx.unsure.add(from.file); }
}

// An import whose target only running the code tells: in JavaScript, by its tokens (a string or a regular expression
// is never code), a dynamic import or require of anything but one plain string, or a glob of files (import.meta.glob,
// require.context); in Python, outside a comment, an import by a name built at run time.
// (by any name, a plain string too: what it names is resolved against roots on Python's path the readers do not know)
const PY_COMPUTED = /\b(?:import_module|__import__)\s*\(/u;
const after = (toks, k, ...vs) => vs.every((v, j) => toks[k + 1 + j]?.v === v && toks[k + 1 + j].t !== "str");
const plainString = (toks, k) => toks[k]?.t === "str" && toks[k].v !== "`" && [")", ","].includes(toks[k + 1]?.v);
function computed(r, text) {
  if (r.lang === "python") return PY_COMPUTED.test(text.split("\n").filter(l => !/^\s*#/u.test(l)).join("\n"));
  if (r.lang !== "javascript") return false;
  const t = r.toks;
  return t.some((tok, k) => tok.t === "id" && t[k - 1]?.v !== "." && (((tok.v === "import" || tok.v === "require") && after(t, k, "(") && !plainString(t, k + 2))
    || (tok.v === "import" && after(t, k, ".", "meta", ".", "glob")) || (tok.v === "require" && after(t, k, ".", "context"))));
}

// Whether a file's imports are as ones the readers cannot follow: a reader could not read them, its parser not installed
// or the file past it; and in C# and Python, read on the parser alone, those of a file the grammar could not read whole,
// which may stand in the part it lost.
export const unfollowed = r => !r.imports || (!r.functions && ["csharp", "python"].includes(r.lang));

// A project's own module or type can provide an API of the same name. Without a
// compiler, decline even a possible collision across files.
function localInput(ctx, lang, call) {
  if (lang === "csharp") {
    ctx.localTypes ??= new Set([...ctx.idx.csharp.types.keys()].map(name => name.split(".").at(-1)));
    return ctx.localTypes.has("System") || ctx.localTypes.has(call.split(".").at(-2));
  }
  if (lang === "python") {
    if (!call.startsWith("urllib.")) return false;
    return ctx.localUrllib ??= [...ctx.files].some(f => /(?:^|\/)urllib(?:\.py|\/)/u.test(f));
  }
  if (!call.includes(".")) return false;
  const spec = call.split(".", 1)[0];
  return ctx.packages.has(packageOf(spec)) || Object.keys(ctx.config.aliases).some(a => spec.startsWith(a));
}

function checkInputs(ctx, file, { entrance, inputs, lang }) {
  if (!entrance) return;
  if (!inputs) { ctx.read.inputsMissed++; return; }
  ctx.read.inputs++;
  for (const [call, n] of inputs) {
    if (localInput(ctx, lang, call)) continue;
    const group = `${call} (entrance ${entrance})`;
    add(ctx, "input", `${file} -> ${group}`, group, n);
  }
}

function inspectTokens(ctx, file, r, domain) {
  if (r.lang === "rust") return;
  if (domain === "rules") ownClock(ctx, file, r);
  changeMarks(ctx, file, r.marks);
  checkInputs(ctx, file, r);
  testReach(ctx, file, r);
  mayNotRun(ctx, file, r);
}

function oneFile(ctx, file, r, watch) {
  const system = r.system, domain = system ? ctx.config.systems[system].domain ?? null : null, from = { file, system, domain };
  if (computed(r, ctx.texts[file] ?? "")) ctx.unsure.add(file);
  if (!system) ctx.unnamed.push(file);
  ctx.readers.set(file, r.reader);
  if (!r.functions) { ctx.read.jsx++; add(ctx, "lost", file, file); }
  else if (!ctx.tests.has(file)) markedFunctions(ctx, file, r.functions);
  // Selection needs the imports and names below, never these extra passes over the tokens of a test or rule.
  if (!watch) inspectTokens(ctx, file, r, domain);
  if (unfollowed(r)) ctx.unsure.add(file);
  for (const imp of r.imports ?? []) { if (r.lang === "javascript") oneImport(ctx, from, imp); else foreign(ctx, from, imp, r); }
  const names = ctx.tests.has(file) ? null : shared(file, r, ctx.idx);
  if (names) ctx.scripts.set(file, names);
}

// Scripts that share one global space: each name of a file that declares more than one there, and each name that more
// than one such file declares.
function sharedSpace(ctx) {
  const by = new Map();
  for (const [file, names] of ctx.scripts) for (const n of names) append(by, n, file);
  for (const [file, names] of ctx.scripts) for (const n of names) if (names.length > 1 || by.get(n).length > 1) add(ctx, "global", `${file}: ${n}`, n);
}

function onCycles(ctx) {
  for (const part of cycles(ctx.graph)) {
    const inside = new Set(part);
    for (const from of part) for (const to of ctx.graph.get(from) ?? []) if (inside.has(to)) add(ctx, "cycle", `${from} -> ${to}`, "cycle");
  }
}

// A package the project ships with is imported in one system: the one that wraps it, or, where none does, one alone.
function wrappedOnce(ctx) {
  for (const [name, by] of ctx.usedBy) {
    const home = ctx.config.wrapped.get(name) ?? null;
    const held = by.filter(u => u.domain !== "tools" && u.domain !== "tests" && (home ? u.system !== home : u.system));
    const breach = home ? held.length > 0 : new Set(held.map(u => u.system)).size > 1;
    if (breach) for (const u of held) add(ctx, "package", `${u.file} -> ${name}`, name);
  }
}

// The size limits apply even where the change settles selection without reading imports.
export function codeToRead(texts, watch) {
  const code = Object.keys(texts).filter(watch ? isCode : measured).sort();
  // (one file of JavaScript or TypeScript is lexed whole, whatever its size, and one of Python is read whole for its
  // computed imports and the names it holds; one of C# past `LARGEST` is read not at all, so it is held to no characters
  // of its own)
  watch?.size(texts, code.filter(file => path.posix.extname(file) !== ".cs"));
  return code;
}

// What the check finds in the files given ({ path: text }, the files that declare packages among them): `entries`, a
// Map of each breach's id to { kind, group, n }, n its numbers where it has any; `read`, the counts of what it read;
// `unnamed`, the files of code in no system; `readers`, the reader of each file (shape-readers.mjs); and `reach`, each
// file's imports of the project's own files, dynamic ones and those of types among them, and `scripts`, the files that
// share the global space, which import nothing, and `unsure`, the files with an import whose target the readers cannot
// follow, or whose imports they could not read (select.mjs). `tests` is the
// set of the files that are tests: read for their imports, not held to the marks nor to the shared space. `watch`, where
// given, is hurry.mjs's, the selection's: it fails the reading where the files a pull request changes, or the project's
// files all together, are too many to read in time; the changed files are read first, and of JavaScript no functions,
// which the selection does not use (#962). Only reach, scripts and unsure are complete under the watch.
export function survey(texts, config, tests = new Set(), watch = null) {
  const code = codeToRead(texts, watch);
  const read = { inputs: 0, inputsMissed: 0, files: code.length, functions: 0, imports: 0, jsx: 0, nowhere: 0, unnamed: 0, systems: Object.keys(config.systems).length, noEntrance: Object.values(config.systems).filter(s => !s.entrance).length };
  const timed = (file, read) => (watch ? watch.timed(file, read) : read());
  const readOne = file => {
    const system = systemOf(config, file), home = system && config.systems[system];
    const entrance = !watch && !tests.has(file) && home?.domain !== "tests" && home?.entrance !== file && home?.entrance;
    const r = reading(file, texts[file], { functions: !watch, inputs: Boolean(entrance) });
    if (r.lang === "rust") {
      const rust = read.rust ??= { measured: new Map(), files: 0, tests: 0, functions: 0, lost: new Set(), syntax: new Set(), skipped: new Set() };
      rust.files++;
      if (r.syntax) rust.syntax.add(file);
      if (r.skipped) rust.skipped.add(file);
      else if (!r.functions) rust.lost.add(file);
      else if (tests.has(file)) rust.tests++;
      else { rust.measured.set(file, r.source); rust.functions += r.functions.length; }
      if (r.failure && texts[file] !== null) rust.failure ??= r.failure;
    }
    if (!watch) r.marks = marksOf(config, r.comments);
    delete r.comments;
    return { ...r, system, entrance };
  };
  const byFile = new Map((watch ? watch.first(code) : code).map(file => [file, timed(file, () => readOne(file))]));
  const readings = code.map(file => [file, byFile.get(file)]);
  const idx = index(readings, texts), js = manifests(texts);
  const ctx = { config, tests, texts, unsure: new Set(), files: new Set(Object.keys(texts)), idx, packages: js.packages, ships: new Set([...js.ships, ...idx.ships]), declared: new Set([...js.declared, ...idx.declared]),
    quiet: new Set(), slots: [], long: new Map(), entries: new Map(), graph: new Map(), reach: new Map(), usedBy: new Map(), unnamed: [], read, readers: new Map(), scripts: new Map(), reached: new Map() };
  for (const [file, r] of readings) timed(file, () => oneFile(ctx, file, r, watch));
  reachEntries(ctx);
  sharedSpace(ctx);
  onCycles(ctx);
  wrappedOnce(ctx);
  read.unnamed = ctx.unnamed.length;
  read.tests = tests.size;
  for (const [k, kind] of [["screens", "screen"], ["timed", "timed"], ["processes", "process"], ["skips", "not run"]]) read[k] = new Set([...ctx.entries.keys()].filter(id => id.startsWith(`${kind}: `)).map(fileOf)).size;
  return { entries: ctx.entries, long: ctx.long, slots: ctx.slots, quiet: ctx.quiet, marks: config.marks, read, unnamed: ctx.unnamed, readers: ctx.readers, reach: ctx.reach, scripts: new Set(ctx.scripts.keys()), unsure: ctx.unsure, texts };
}
