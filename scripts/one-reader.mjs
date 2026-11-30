// The check that holds the core's scripts to their one reader (#1579; own-read.mjs, beside this file): it fails each
// script of `scripts/` that reads a file's content in any other way, so that a link out of the project, a device, a pipe
// or a file past its bound is read nowhere past the reader's guards. The scripts are counted from the folder itself,
// each file under it of JavaScript (.mjs, .cjs, .js) at any depth, so a new one is held without being listed. A read is
// a name of Node's that reads a file's content (READS), written as code or as a string that names it (`fs["readFile"]`),
// a binding of `open`, `read` or `readv` taken from Node's file module, and that module's promises, by name or
// by path; comments are passed over, as is the reader itself. Node's own modules and the lexer of the measures
// (code-shape-lexer.mjs). This repository only: it reads the core's own scripts, which no project changes.
//
//   node scripts/one-reader.mjs [<folder>]     the folder of the scripts, scripts/ of the core where none is given
import fs from "node:fs";
import path from "node:path";
import { tokens } from "./code-shape-lexer.mjs";
import { asText as printed } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { CORE_ROOT, ownText } from "./own-read.mjs";

export const READER = "own-read.mjs";
// (the reader itself, and this check, which names the reads as strings and reads through the reader alone)
const PASSED = new Set([READER, "one-reader.mjs"]);
// (Node's names that read a file's content, whatever module object they are reached through)
export const READS = new Set(["readFileSync", "readFile", "openSync", "createReadStream", "readSync", "readvSync", "openAsBlob"]);
// (the bindings of Node's file module that read where taken by name, and its promises)
const TAKEN = new Set(["open", "read", "readv", "promises"]);
const MODULE = /^(?:node:)?fs(?:\/promises)?$/u, PROMISES = /^(?:node:)?fs\/promises$/u;
const CODE = /\.(?:mjs|cjs|js)$/u;
export const MEND = `Mend: read it by ownText or readOwn of scripts/${READER}, naming the folder the file is to lie in as root, or by coreText where it is a file of the core's own, or inputText for the standard input`;

/** The reads past the reader in one script's text: { line, how } each. */
export function readsIn(text) {
  const toks = tokens(text, false), found = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "id" && READS.has(t.v) && !(t.v === "openSync" && writes(toks, i))) found.push({ line: t.line, how: t.v });
    else if (t.t === "id" && t.v === "promises" && toks[i - 1]?.t === "punct" && toks[i - 1].v === ".") found.push({ line: t.line, how: "the promises of Node's file module" });
    else if (t.t === "str" && (READS.has(t.v) || PROMISES.test(t.v))) found.push({ line: t.line, how: `the name ${JSON.stringify(t.v)}` });
    else if (t.t === "str" && MODULE.test(t.v)) found.push(...taken(toks, i));
  }
  return found;
}
// (an openSync whose flags, its second argument, are written as a string that opens to write alone: "a", "w" and their
// kin, which read nothing)
const WRITE = new Set(["a", "ax", "as", "w", "wx"]);
function writes(toks, at) {
  if (!(toks[at + 1]?.t === "punct" && toks[at + 1].v === "(")) return false;
  for (let i = at + 2, depth = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "punct" && "([{".includes(t.v)) depth++;
    else if (t.t === "punct" && ")]}".includes(t.v)) { if (depth-- === 0) return false; }
    else if (depth === 0 && t.t === "punct" && t.v === ",") return toks[i + 1]?.t === "str" && WRITE.has(toks[i + 1].v) && toks[i + 2]?.t === "punct" && [",", ")"].includes(toks[i + 2].v);
  }
  return false;
}
// (the names a script takes from Node's file module that read: `import { open } from "node:fs"`, `const { read } =
// require("fs")`, whose braces stand just before the module's name, its `from` or `require(` between)
function taken(toks, at) {
  let i = at - 1;
  if (toks[i]?.t === "punct" && toks[i].v === "(") i--;
  if (toks[i]?.t === "id" && (toks[i].v === "from" || toks[i].v === "require")) i--;
  if (toks[i]?.t === "punct" && toks[i].v === "=") i--;
  if (!(toks[i]?.t === "punct" && toks[i].v === "}")) return [];
  const found = [];
  for (let depth = 0; i >= 0; i--) {
    const t = toks[i];
    if (t.t === "punct" && t.v === "}") depth++;
    else if (t.t === "punct" && t.v === "{" && --depth === 0) break;
    // (the name taken, not what it is renamed to: `{ open: o }` and `{ open as o }` take open)
    else if (t.t === "id" && TAKEN.has(t.v) && !(toks[i - 1]?.t === "punct" && toks[i - 1].v === ":") && toks[i - 1]?.v !== "as") found.push({ line: t.line, how: `${t.v}, taken from Node's file module` });
  }
  return found;
}

/** Each script of `folder` at any depth, its path from `folder` with "/" between its parts, in order. */
export function scriptsOf(folder) {
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile() && CODE.test(e.name))
    .map(e => path.relative(folder, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/"))
    .filter(f => !f.split("/").includes("node_modules"))
    .sort();
}

/** The scripts Claude Code's settings (`settings`, their text) run as text, `git show <rev>:scripts/<file>` given to
 *  `node --input-type=module -e`: having no file of their own, they import nothing, so read past the reader; each reads
 *  only what Claude Code gives its hook. */
export const asText = settings => new Set([...String(settings ?? "").matchAll(/ show \S+:scripts\/([\w./-]+\.mjs)\b[^"]*?node --input-type=module /gu)].map(m => m[1]));

/** The report on `folder`: { status, out, err }; `settings`, the text of Claude Code's settings, the core's own where
 *  none is given. */
export function report(folder = path.join(CORE_ROOT, "scripts"), settings = ownText(path.join(CORE_ROOT, ".claude/settings.json"), { root: CORE_ROOT })) {
  const err = [], files = scriptsOf(folder), hooks = asText(settings);
  for (const f of files) {
    if (PASSED.has(f) || hooks.has(f)) continue;
    // (a script of 8 MB or more is no script of the core's, and is failed as unread rather than passed)
    const text = ownText(path.join(folder, f), { root: folder, bound: 8 * (1 << 20) });
    const found = text === null ? [{ line: 1, how: "a file that could not be read as its own folder's regular file, so its reads cannot be told" }] : readsIn(text);
    for (const r of found) err.push(`FAIL: scripts/${f}:${r.line} reads past the one reader, by ${r.how}. ${MEND}`);
  }
  if (err.length) return { status: 1, out: [], err };
  return { status: 0, out: [`each of the ${files.length} scripts of scripts/ reads a file's content through scripts/${READER} alone`], err: [] };
}

function main(args) {
  const { status, out, err } = report(args[0] ? path.resolve(args[0]) : undefined);
  for (const line of err) console.error(printed(line));
  for (const line of out) console.log(printed(line));
  return status;
}

if (guard(import.meta.url)) process.exitCode = main(process.argv.slice(2));
