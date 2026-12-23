// The copies job checks types (#1110) on the core's scripts and a project's own code. TypeScript with Node's
// types checks JavaScript as written. Pyright checks Python with separate settings. Both run as programs,
// emitting no files, from .packages/types/ (install.mjs types, locked, no install scripts, floor rules 7 and 15).
// As in lint.mjs, count errors by file and code, except for a package an import cannot find. types-hidden.mjs
// hides project packages so installs cannot change the count. It hides files outside the source tree and the
// compiler's own install so their values cannot reach its report (SECURITY.md).
// - never worse: a count above the baseline's, or a code in a file the baseline does not hold it in, fails, naming each
//   error and the mend, save where it moved with a file; `--write` lowers the baseline (refused where the errors stand
//   above it, so it only shrinks); and, where the workflow gives the branch a pull request merges into (TYPES_BASE), a
//   baseline that holds more than that branch's fails;
// - what would hide an error from the count fails: the files are given by name, with the options below, so no tsconfig,
//   exclude or ignore file changes what is read or how strictly; a file given that the compiler did not list as read
//   fails, and so does an error of the compiler's own setup (an option it refuses), and a comment that turns the checker
//   off for a line or a file (ts- then ignore, expect-error or nocheck), in a file it reads, naming each; and, in a
//   copy, a file of code git tracks outside the paths and the copy that the branch a pull request merges into does not
//   hold, since the paths, written at the sync, would leave new code unchecked (one that stands is named in a note);
// - a run that read nothing (no config at .github/types.json where none is named, the checker not installed, no file
//   read) says so and why; with no config named, each language's default is read in turn, Python's said only where it
//   stands or, in a copy, where git tracks Python of the project's own, and fails in the core, whose jobs name what
//   they install; in a copy it says the check did not run and passes ("nothing locks a project"), save where
//   TYPES_BASE's branch holds the config this one took out.
//
//   node core/scripts/types.mjs [<config>] [--write]       (in the core: node scripts/types.mjs .github/types.json)
//
// The config, .github/types.json where none is named: { "tool": the folder of the install (in a project, its copy's
// .packages/types), "baseline": the baseline's path (in a project, checks/types-baseline.json, as the sync's step
// writes it), "paths": the folders and files it reads (in a project, its own code's, never its copy's) }, each a path
// inside the project; .github/types-python.json, Python's, the same with "language": "python" (its baseline, as the
// sync's step 833 writes it, checks/types-python-baseline.json). Reads the project; writes the baseline where told.
// Node's own modules, git and the checkers.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RETRIED } from "./removal-retries.mjs";
import { atCommit } from "./choices-check.mjs";
import { inProject, leadsOut, logged, parseBounded } from "./guards.mjs";
import { above, baselineAt, baselineOf, counted, directives, Failed, fail, isCoreAt, paid, writeInside } from "./lint.mjs";
import { guard } from "./mend.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { readOwn } from "./own-read.mjs";
import { installStep } from "./packages.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess, SAFE } from "./revision.mjs";
import { started } from "./started.mjs";
import { stepOutput } from "./step-output.mjs";
guardProcess();

guard(import.meta.url); // (an error it does not catch fails with its mend: mend.mjs)

const isCore = isCoreAt(import.meta.url);
// (the compiler's install: the one beside this script, in the core or in the copy that runs it, so that no config, which
// a pull request may change, names a program for the check to run; a config's "tool" names this one or fails)
export const INSTALL = fileURLToPath(new URL("../.packages/types/", import.meta.url));
const HIDDEN = new URL("./types-hidden.mjs", import.meta.url).href;
const real_ = p => { const abs = path.resolve(p); try { return fs.realpathSync.native(abs); } catch { const up = path.dirname(abs); return up === abs ? abs : path.join(real_(up), path.basename(abs)); } }; // a path not there yet keeps its nearest existing folder's long name
const FIELDS = ["tool", "baseline", "paths"];
// (the endings the compiler reads where JavaScript is allowed, and the comments that turn it off, written so that this
// file holds none itself)
export const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/u;
const DIRECTIVE = /@ts-(?:ignore|expect-error|nocheck)/iu; // (in any case, as the compiler reads a pragma)
// (JavaScript checked as written with types, not strict, so that the scripts are held from where they stand; Node's
// types read from the install alone; no tsconfig of the project's read, which at its pin refuses files named beside one;
// each option one the compiler, at its pin, takes without a warning)
const OPTIONS = ["--noEmit", "--ignoreConfig", "--pretty", "false", "--listFiles", "--allowJs", "--checkJs", "--strict", "false",
  "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "es2024", "--skipLibCheck", "--types", "node"];

const AT = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/u, BARE = /^error (TS\d+): (.*)$/u;
// (a package imported by its name, not by a path, that the compiler cannot find: there where the project's packages are
// installed, missing where they are not, so never counted, its message and the lines under it left out)
const PACKAGE = /^Cannot find module '(?![./])/u;
export const DEFAULT = ".github/types.json";
// Python's checker (#1110, its third step): Pyright, from the same install, run as its own program on Node with a config
// of the check's own, written outside the project for the run and shown to it alone (types-hidden.mjs), so that no
// pyrightconfig.json or pyproject.toml of the project's changes what is read or how strictly; its Python version and
// system fixed, so that the count is the same whatever Python the runner or the project holds (it starts no
// interpreter, since types-hidden.mjs refuses every child process, and reads no installed package); a `# type: ignore`
// comment hides nothing (its errors counted), and a comment of Pyright's own that loosens it fails, as TypeScript's do.
export const PYTHON = /\.pyi?$/u;
// (an allow-list: a `# pyright:` comment passes only where each of its comma-separated settings tightens the check, a
// mode of `strict` or `standard` or a rule made an error; any other, `ignore`, `basic`, a rule lowered or any other
// setting turned off, fails; and so does `no_type_check` in any file the paths hold, which as a decorator, by any
// name it is imported as, hides every error of what it decorates; each line read as Python reads a name, after NFKC,
// so that one written in other forms of its letters is found too, and in its case, as Pyright reads both)
const TIGHT = String.raw`\s*(?:strict|standard|report\w+\s*=\s*(?:error|true))\s*`;
class Normalized extends RegExp { test(/** @type {string} */ line) { return super.test(String(line).normalize("NFKC")); } }
const PY_DIRECTIVE = new Normalized(String.raw`#\s*pyright\s*:(?!${TIGHT}(?:,${TIGHT})*$)|\bno_type_check`, "u");
export const PYTHON_DEFAULT = ".github/types-python.json";
// (Pyright's settings, the check's own: the newest Python the pinned Pyright knows, moved with its pin, and every
// platform, so that no valid code of a newer Python or of one platform counts as an error; an older Python's error of
// newer syntax is missed, which only fails less; tests/types-test.mjs holds the version to the pin's newest)
export const PYRIGHT = { typeCheckingMode: "standard", enableTypeIgnoreComments: false, pythonVersion: "3.15", pythonPlatform: "All" };
/** Each language's checker: its config where none is named, the endings it reads, the lines that turn it off, its
 *  name, the name of its settings here, the sync's step that writes its config, and those lines as its failure counts
 *  them. A config names its language ("language"; TypeScript where it
 *  names none). */
export const LANGUAGES = {
  typescript: { config: DEFAULT, code: CODE, directive: DIRECTIVE, name: "TypeScript's compiler", settings: "OPTIONS", step: "the project's own code has its types checked",
    off: n => (n === 1 ? "comment turns" : "comments turn") },
  python: { config: PYTHON_DEFAULT, code: PYTHON, directive: PY_DIRECTIVE, name: "Pyright", settings: "PYRIGHT", step: "the project's own Python has its types checked",
    off: n => `${n === 1 ? "line" : "lines"} (a \`# pyright:\` comment that does more than tighten it, or no_type_check) ${n === 1 ? "turns" : "turn"}` },
};
const languageOf = c => LANGUAGES[c.language ?? "typescript"];
// (the compiler's run bounded, so that code too large to check in the copies step's time is said not to be checked
// rather than failing every check of that step; SECURITY.md)
export const LIMIT = 180_000;

/** The compiler's output read: its errors as { file: { code: [{ line, message }] } }, each file's path from `root` with
 *  "/" between its parts, save a package it cannot find (PACKAGE); the errors of no file (its setup's); and the files it
 *  listed as read, as whole paths. A line indented under an error carries on its message. */
export function found(out, root) {
  const by = {}, bare = [], listed = new Set();
  let last = null;
  for (const line of out.split(/\r?\n/u)) {
    const at = AT.exec(line), none = BARE.exec(line);
    if (at && at[4] === "TS2307" && PACKAGE.test(at[5])) last = { message: "" };
    else if (at) ((by[shown(root, at[1])] ??= {})[at[4]] ??= []).push(last = { line: Number(at[2]), message: at[5] });
    else if (none) bare.push(last = { message: `${none[1]}: ${none[2]}` });
    else if (/^\s/u.test(line) && last) last.message += ` ${line.trim()}`;
    else if (line.trim()) { listed.add(path.resolve(root, line.trim())); last = null; }
  }
  return { by, bare, listed };
}
const shown = (root, file) => path.relative(root, path.resolve(root, file)).split(path.sep).join("/");

function configOf(root, file) {
  let c;
  try { c = parseBounded(readOwn(path.resolve(root, file), { root })); } catch (e) { if (e.code === "ENOTOWN") fail(e.message); fail(ownMend`${file} is no JSON config of the type check. Mend: write it as .github/types.json stands, with ${FIELDS.map(f => `"${f}"`).join(", ")}`); }
  const ok = c && (c.language === undefined || (typeof c.language === "string" && Object.hasOwn(LANGUAGES, c.language))) && FIELDS.every(f => f === "paths" ? Array.isArray(c.paths) && c.paths.length > 0 && c.paths.every(inProject) : typeof c[f] === "string" && inProject(c[f]));
  if (!ok) fail(ownMend`${file} does not name ${FIELDS.join(", ")} each as a path inside the project ("paths" a list of them), and "language", where it names one, as ${Object.keys(LANGUAGES).join(" or ")}. Mend: write it as .github/types.json stands`);
  return c;
}

/** One run of the compiler of `install` over the files `walked()` gives, from the project's root (its real path, from
 *  which the compiler names what it read): { result } as found() reads it, or { none } with why it read nothing. */
export function run(root, c, walked, install = INSTALL, limit = LIMIT) {
  return (c.language === "python" ? pyright : compiler)(root, c, walked, install, limit);
}

/** Pyright's JSON report read as found() reads the compiler's: each error by file and rule (a syntax error's, which
 *  names none, as "syntax"), a package it cannot import (an import with no dot before it) left out, as are its warnings;
 *  the files it read, all those given where it says it analysed as many. */
export function pyrightFound(text, root, given) {
  let report;
  try { report = parseBounded(text); } catch { return null; }
  if (!Array.isArray(report?.generalDiagnostics) || typeof report.summary?.filesAnalyzed !== "number") return null;
  const by = {};
  for (const d of report.generalDiagnostics) {
    const rule = typeof d?.rule === "string" ? d.rule : "syntax", message = String(d?.message ?? "").split("\n")[0];
    if (d?.severity !== "error" || typeof d.file !== "string" || (rule === "reportMissingImports" && /^Import "(?!\.)/u.test(message))) continue;
    ((by[shown(root, d.file)] ??= {})[rule] ??= []).push({ line: Number(d.range?.start?.line ?? 0) + 1, message });
  }
  return { by, bare: [], listed: new Set(report.summary.filesAnalyzed >= given.length ? given.map(f => path.resolve(root, f)) : []) };
}

function pyright(root, c, walked, install, limit) {
  const bin = path.join(install, "node_modules", "pyright", "index.js");
  if (!fs.existsSync(bin)) return { none: `Pyright is not installed in ${c.tool}/` };
  const { files } = walked();
  if (!files.length) return { none: "the paths the config names hold no file Pyright reads" };
  // (its config the check's own, in a folder made for the run outside the project, its root the project's)
  const own = fs.mkdtempSync(path.join(os.tmpdir(), "types-python-"));
  try {
    fs.writeFileSync(path.join(own, "pyrightconfig.json"), JSON.stringify({ ...PYRIGHT, executionEnvironments: [{ root }] }));
    const r = spawnSync(process.execPath, ["--import", HIDDEN, bin, "--outputjson", "-p", path.join(own, "pyrightconfig.json"), ...files.map(f => `./${f}`)],
      { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, timeout: limit, killSignal: "SIGKILL", env: { ...process.env, TYPES_INSTALL: install, TYPES_ROOT: root, TYPES_CONFIG: own } });
    if (/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code === "ETIMEDOUT") return { none: `Pyright ran past its ${limit / 1000} s over ${files.length} files` };
    // (its config or command refused: an error of its setup, said as one; any other end with no report, none)
    if ([3, 4].includes(r.status)) return { result: { by: {}, bare: [{ message: String(r.stderr || r.stdout).trim().split("\n")[0] || `status ${r.status}` }], listed: new Set() } };
    const result = [0, 1].includes(r.status) ? pyrightFound(String(r.stdout), root, files) : null;
    if (!result) return { none: `Pyright gave no report (${r.error?.message || String(r.stderr).trim().split("\n")[0] || `status ${r.status}`})` };
    return { result }; // (a file given and not analysed fails as unread: unhidden)
  } finally { fs.rmSync(own, { recursive: true, force: true, ...RETRIED }); }
}

function compiler(root, c, walked, install, limit) {
  const bin = path.join(install, "node_modules", "typescript", "bin", "tsc");
  if (!fs.existsSync(bin)) return { none: `TypeScript's compiler is not installed in ${c.tool}/` };
  const { files } = walked();
  if (!files.length) return { none: "the paths the config names hold no file the compiler reads" };
  // (each file by name, "./" before it so that none is taken as an option; every node_modules but the install's, and
  // every file outside the project and the install, hidden from it: types-hidden.mjs)
  const r = spawnSync(process.execPath, ["--import", HIDDEN, bin, ...OPTIONS, "--typeRoots", path.join(install, "node_modules", "@types"), ...files.map(f => `./${f}`)],
    { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, timeout: limit, killSignal: "SIGKILL", env: { ...process.env, TYPES_INSTALL: install, TYPES_ROOT: root } });
  if (/** @type {NodeJS.ErrnoException | undefined} */ (r.error)?.code === "ETIMEDOUT") return { none: `the compiler ran past its ${limit / 1000} s over ${files.length} files` };
  if (r.error || ![0, 1, 2].includes(r.status)) return { none: `the compiler gave no report (${r.error?.message || String(r.stderr).trim().split("\n")[0] || `status ${r.status}`})` };
  const result = found(String(r.stdout), root);
  // (an error of its setup read before an empty listing, so that a refusal is said as one)
  return result.listed.size || result.bare.length ? { result } : { none: "the compiler listed no file as read" };
}

function readNothing(own, ran) {
  if (own) fail(ownMend`the type check read nothing: ${ran.none}. Mend: run ${installStep("types")}, then this check again`);
  return [`the type check did not run, and decides nothing: ${ran.none} (nothing locks a project)`];
}

// The baseline names no file of the project by its path (#2388): a project's own check that counts a path written in a
// tracked file as a use of it would read the baseline as a use of every file with an error. Each file stands as the hash
// of its path, "sha256:" and 64 hex digits; a baseline of an earlier sync, keyed by path, is read as the same counts.
const KEYED = /^sha256:[0-9a-f]{64}$/u;
const keyOf = file => `sha256:${createHash("sha256").update(file).digest("hex")}`;
const keyed = counts => counts && Object.fromEntries(Object.entries(counts).map(([f, r]) => [KEYED.test(f) ? f : keyOf(f), r]).sort(([a], [b]) => (a < b ? -1 : 1)));
const named = (by, w, more = []) => ({ ...w, file: [...Object.keys(by), ...more].find(f => keyOf(f) === w.file) ?? w.file }); // (a count's file by its path where one is read, else by its key)

const lines = (by, worse) => worse.flatMap(w => by[w.file][w.rule].map(e => `  ${w.file}:${e.line} ${w.rule}: ${e.message}`));

// A Failed where something kept errors out of the count: an error of the checker's setup, a file it was given and did
// not list as read, or a line that turns it off.
function unhidden(real, { files, hits }, { bare, listed }, language) {
  if (bare.length) fail(ownMend`${language.name} refused its setup, so its count cannot be read: ${bare.map(b => b.message).join("; ")}. Mend: install it again, ${installStep("types")}; where it still refuses, mend ${language.settings} in scripts/types.mjs to what the pinned checker takes, in a pull request of its own`);
  const unread = files.filter(f => !listed.has(path.resolve(real, f)));
  if (unread.length) fail(ownMend`${language.name} did not read ${unread.length} of the ${files.length} files it was given, so its count is not the walk's: ${unread.join(", ")}. Mend: write each as UTF-8 text ${language.name} reads, in a pull request of its own`);
  if (hits.length) fail(ownMend`${hits.length} ${language.off(hits.length)} the type checker off, which keeps errors out of its count: ${hits.map(h => `${h.file}:${h.line}`).join(", ")}. Mend: take each out and mend the error it hid, in a pull request of its own`);
}

function written(real, c, by, then, output = stepOutput) {
  const now = keyed(counted(by)), worse = then ? above(now, keyed(then)).map(w => named(by, w)) : [];
  if (worse.length) fail(ownMend`${c.baseline} is not written: ${worse.length} counts stand above it. Mend: mend those errors first (run without --write), since the baseline only shrinks`, ...lines(by, worse));
  // (its folder made where none stands, as for a project's first in checks/, once its way is read as the project's own)
  const file = path.resolve(real, c.baseline);
  if (!leadsOut(real, file)) output.mkdirSync(path.dirname(file), { recursive: true });
  writeInside(real, file, c.baseline, now, output);
  return [`${c.baseline} written: ${total(now)} errors in ${Object.keys(now).length} files`];
}
const total = now => Object.values(now).reduce((s, codes) => s + Object.values(codes).reduce((a, n) => a + n, 0), 0);

function measure(source, c, install, limit) {
  let walked = { files: [], hits: [] };
  const ran = run(source, c, () => (walked = directives(source, c, languageOf(c))), install, limit);
  if (ran.none) return ran;
  unhidden(source, walked, ran.result, languageOf(c));
  // (errors counted in the files the walk gave alone: never in a file of the copy's, or outside the project, that the
  // code reaches by an import or a reference, whose errors the project may not mend)
  const given = new Set(walked.files.map(f => shown(source, f)));
  const by = Object.fromEntries(Object.entries(ran.result.by).filter(([f]) => given.has(f)));
  return { by, walked, readBaseline: ran.result.listed.has(path.resolve(source, c.baseline)) };
}

// TypeScript can import the new config or the baseline itself. Where it reads the latter,
// accept the first count only if it still holds with that exact baseline in place.
function firstCount(view, c, config, install, limit) {
  const source = fs.realpathSync.native(view.root);
  if (c.language === "python") return measure(source, c, install, limit);
  view.put(config, `${JSON.stringify(c, null, 2)}\n`);
  const empty = "{}\n";
  view.put(c.baseline, empty);
  const first = measure(source, c, install, limit);
  // On disk an import through a link can list the baseline under another name.
  if (first.none || (!view.disk && !first.readBaseline)) return first;
  const baseline = by => `${JSON.stringify(keyed(counted(by)), null, 2)}\n`;
  const text = baseline(first.by);
  if (text === empty) return first;
  view.put(c.baseline, text, true);
  const again = measure(source, c, install, limit);
  if (!again.none && baseline(again.by) !== text) fail(ownMend`the counts depend on ${c.baseline} itself. Mend: remove the import of that baseline before writing it`);
  return again;
}

/** Check against the baseline and the branch `from` that `at` reads. Only the starter supplies a separate
 *  source tree. The tool, config and baseline stay anchored to the project. */
export function check(root, c, { write = false, from = "", at = baselineAt, config = "the config", own = isCore, install = INSTALL, limit = LIMIT, view = undefined } = {}) {
  const real = fs.realpathSync.native(root);
  const ours = path.relative(real, real_(install)).split(path.sep).join("/");
  if (real_(path.resolve(real, c.tool)) !== real_(install)) fail(ownMend`${config}'s "tool" names ${c.tool}, not the install beside the script that runs the check (${ours}), the only compiler it runs. Mend: write "tool" as "${ours}"`);
  const measured = view ? firstCount(view, c, config, install, limit) : measure(real, c, install, limit);
  view?.discard?.(); // A disk-only preview must be gone before we read the project's baseline.
  if (measured.none) return readNothing(own, measured);
  const { by, walked } = measured, then = baselineOf(real, path.resolve(real, c.baseline));
  if (write) return written(real, c, by, then, view?.output);
  const now = keyed(counted(by));
  if (!then) fail(ownMend`${c.baseline} ${then === null ? "is not there" : "is no object of files to codes to whole counts of one or more"}. Mend: ${then === null ? "write it" : `take it back as main holds it (git checkout origin/main -- ${c.baseline}), or write it`} with node scripts/types.mjs ${config} --write`);
  const worse = above(now, keyed(then)).map(w => named(by, w));
  if (worse.length) fail(ownMend`${worse.length} counts of type errors stand above the baseline: ${worse.map(w => `${w.file} ${w.rule} ${w.n} (baseline ${w.was})`).join("; ")}. Mend: mend each error the lines below name (errors that moved with a file pass where the code's total does not rise); never raise ${c.baseline}`, ...lines(by, worse));
  const base = from ? at(real, c, from) : null, raised = base ? above(keyed(then), keyed(base)).map(w => named(by, w, Object.keys(then))) : [];
  if (raised.length) fail(ownMend`${c.baseline} holds more than ${from}'s: ${raised.map(w => `${w.file} ${w.rule} ${w.n} (was ${w.was})`).join("; ")}. Mend: take the baseline back as ${from} holds it (git checkout ${from} -- ${c.baseline}), then run node scripts/types.mjs ${config} --write to lower it`);
  const debt = paid(now, keyed(then)), left = own ? [] : unpathed(real, c, install, from, config);
  return [`${languageOf(c).name} read ${walked.files.length} files: ${total(now)} errors, none above the baseline`,
    ...(left.length ? [`the project's own code outside ${config}'s paths is not checked (${left.length} ${left.length === 1 ? "file" : "files"}): ${left.join(", ")}; add it to "paths" there`] : []),
    ...(debt ? [`the baseline stands ${debt} errors above what is left; node scripts/types.mjs ${config} --write lowers it`] : [])];
}

// The files of code of a language (`code`) that git tracks in a copy outside the copy (the folder two above the
// install); where git reads nothing, none.
function ownCode(real, install, code) {
  const copy = path.relative(real, path.resolve(real_(install), "..", "..")).split(path.sep).join("/");
  let tracked;
  try { tracked = gitExec([...SAFE, "ls-files", "-z"], { cwd: real, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).split("\0"); } catch { return []; }
  return tracked.filter(f => f && code.test(f) && !under(f, copy));
}
const under = (f, p) => { const q = p.replace(/\\/gu, "/").replace(/^(?:\.\/)+/u, "").replace(/(?<!\/)\/+$/u, ""); return !q || q === "." || f === q || f.startsWith(`${q}/`); };

// In a copy, the files of code git tracks outside the config's paths and outside the copy, which the paths written at the sync left out since they came later: a Failed where the branch a pull
// request merges into (`from`) does not hold one, so that new code is never left unchecked; else their names, for a
// note. Where git reads nothing, none.
function unpathed(real, c, install, from, config) {
  const left = ownCode(real, install, languageOf(c).code).filter(f => !c.paths.some(p => under(f, p)));
  const added = from ? left.filter(f => typeof atCommit(from, f, real) !== "string") : [];
  if (added.length) fail(ownMend`${added.length} ${added.length === 1 ? "file" : "files"} of code this branch adds ${added.length === 1 ? "stands" : "stand"} outside the type check's paths, so ${added.length === 1 ? "it is" : "they are"} not checked: ${added.join(", ")}. Mend: add each, or a folder that holds it, to "paths" in ${config}, and mend the type errors the check then finds there`);
  return left;
}

// Where no config is named and none stands at a language's default (`language.config`): in a copy, the check did not
// run, said for TypeScript's always and for Python's where git tracks Python of the project's own, save where the
// branch a pull request merges into (`from`) holds one, which no pull request takes out; in the core, a Failed for
// TypeScript's, and nothing for Python's, which it does not hold.
function unwritten(root, from, own, language, install) {
  const file = language.config;
  if (own && file !== DEFAULT) return [];
  if (own) fail(ownMend`there is no config at ${file}. Mend: take it back as main holds it (git checkout origin/main -- ${file})`);
  if (from && typeof atCommit(from, file, root) === "string") fail(ownMend`${file} is gone, and ${from} holds it: no pull request takes the type check's config out. Mend: take it back as ${from} holds it (git checkout ${from} -- ${file})`);
  if (file !== DEFAULT && !ownCode(fs.realpathSync.native(root), install, language.code).length) return [];
  return [`${file === DEFAULT ? "the type check" : `the type check of ${language.name}`} did not run, and decides nothing: the project holds no ${file} (the sync's step "${language.step}" writes it; nothing locks a project)`];
}

/** The script as a command: its arguments, the project's root and the environment; { code, out, err }, each a list of
 *  lines. With no config named, each language's default in turn (LANGUAGES), Python's only where it stands. */
export function types(argv, { root = process.cwd(), env = process.env, own = isCore, install = INSTALL, view = undefined } = {}) {
  const write = argv.includes("--write"), named = argv.find(a => !a.startsWith("--")), from = env.TYPES_BASE ?? "";
  try {
    if (named !== undefined && !inProject(named)) fail(ownMend`${named} is no path inside the project. Mend: name the config by its path from the project's root, as ${DEFAULT}`);
    const out = [];
    for (const language of named === undefined ? Object.values(LANGUAGES) : [null]) {
      const file = language?.config ?? named;
      if (language && !fs.existsSync(path.resolve(root, file))) out.push(...unwritten(root, from, own, language, install));
      else out.push(...check(root, configOf(root, file), { write, from, config: file, own, install, view }));
    }
    return { code: 0, out, err: [] };
  } catch (e) {
    if (!(e instanceof Failed)) throw e;
    return { code: 1, out: [], err: [`FAIL: ${e.message}`, ...e.details] };
  }
}

if (started(import.meta.url)) {
  const r = types(process.argv.slice(2));
  for (const l of r.out) console.log(logged(l));
  for (const l of r.err) console.error(logged(l));
  process.exit(r.code);
}
