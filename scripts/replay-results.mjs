// The results of #692's point 13 trial that no build writes (reports/2026-12-05-the-reading-trial-plan.md, "The
// measures"): the folder the reading's --results names, which the trial's runner fills, outside the replays' folder.
// For each build, a folder <setup>-<id> holding the records of its sessions as Claude Code keeps them (its builder's,
// its helpers' and its fix round's, *.jsonl, in it or one folder below), from which its cost (measure 7, its answers
// each priced at its model family's prices the reading is given, a million tokens each: in, cache written, cache read,
// out) and what it read (measure 9: the bytes, at the copy's start, of the rule files its session opened) are read;
// or a single native Codex launcher snapshot (session-cost.mjs --usage envelope, up to 1 MiB, one .jsonl file), reported
// separately in tokens only. A snapshot is never added to other sessions or a dollar estimate.
// staged.json, each staged case's counted verdict in each setup (measure 6); and faults.json, for each replay whose
// merged change brought a later fault, whether each setup's rebuild repeats it (measure 5). Each is read only where it
// has its shape and lies within LIMITS, else it is not read, never taken as none. Node's own modules, and
// the same counter order and price families as session-cost.mjs.
//
//   import { costOf, faultsFrom, openedIn, pricesFrom, readBytes, recordsIn, stagedFrom } from "./replay-results.mjs";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { MIB, ownText } from "./own-read.mjs";
import { claudeFamilyOf, FAMILIES, FIELDS, parseTranscriptRow } from "./session-cost.mjs";
import { parseBounded, tooDeep } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { usageLine } from "./usage.mjs";
import { ID, setupNames, WORD } from "./replay-record.mjs";

/** The rule files measure 9 counts, as the plan's setups name them at *S*: the files of floor/, roles/, tasks/, tools/, kinds/
 *  and core-changes/, AGENTS.md and CLAUDE.md. */
export const RULE_FILES = /^(?:(?:floor|roles|tasks|tools|kinds|core-changes)\/[\w./-]+\.md|AGENTS\.md|CLAUDE\.md)$/u;
/** The bounds of what is read: records a build, each record's size, the depth of imports from the entry file. */
export const LIMITS = { records: 64, bytes: 64 * MIB, imports: 5 };
// (the tools whose input names a file the session opened)
const OPENS = new Set(["Read", "Edit", "MultiEdit", "NotebookEdit"]);
// (whether a part of a shell command, as its words, reads the folders it names through: grep with a recursive flag, or
// rg, ag or ack, recursive by default)
const reads = (/** @type {string[]} */ words) => ["rg", "ag", "ack"].includes(words[0])
  || ["grep", "egrep", "fgrep"].includes(words[0]) && words.slice(1).some(w => w === "--recursive" || /^-[a-zA-Z]+$/u.test(w) && /[rR]/u.test(w));

/** The records of one build's sessions in `dir`: the text of each file ending .jsonl in it or a folder in it, at most
 *  LIMITS.records, each of at most LIMITS.bytes and lying inside `dir` (a link out of it read as none); null where
 *  `dir` holds none, or more than the bound. */
export function recordsIn(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return null;
  const files = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && e.name.endsWith(".jsonl")) files.push(path.join(dir, e.name));
    else if (e.isDirectory()) for (const f of fs.readdirSync(path.join(dir, e.name))) if (f.endsWith(".jsonl")) files.push(path.join(dir, e.name, f));
  }
  if (!files.length || files.length > LIMITS.records) return null;
  const texts = files.sort().map(f => ownText(f, { root: dir, bound: LIMITS.bytes }));
  return texts.every(t => t !== null) ? texts : null;
}

// (one family's four prices, each of at most six digits before and after the point)
const PRICE = String.raw`\d{1,6}(?:\.\d{1,6})?`, PRICED = new RegExp(String.raw`^(${FAMILIES.join("|")}):(${PRICE}(?:,${PRICE}){3})$`, "u");

/** The prices --prices gives, as `opus:4,5,0.2,20/sonnet:2.4,3,0.12,12`: for each model family session-cost.mjs names
 *  (lower case), the dollars a million tokens in, written to the cache, read from it and out, as a Map; null where any
 *  part has another shape or a family is given twice. */
export function pricesFrom(text) {
  if (typeof text !== "string" || !text) return null;
  const prices = new Map();
  for (const part of text.split("/")) {
    const m = PRICED.exec(part);
    if (!m || prices.has(m[1])) return null;
    prices.set(m[1], m[2].split(",").map(Number));
  }
  return prices;
}

// The Claude context reader skips damaged rows and zero-fills missing counters. A replay comparison needs
// all four counters in each supplied file. Only rows within a file have an established order.
const metadata = new Set(["user", "system", "progress", "summary", "file-history-snapshot", "queue-operation",
  "attachment", "permission-mode", "last-prompt", "custom-title", "agent-name", "ai-title", "pr-link"]);

function validUse({ name, input }, cwd) {
  if (typeof cwd !== "string" || !path.isAbsolute(cwd) || !isObject(input) || typeof name !== "string") return false;
  if (name === "Bash") return typeof input.command === "string";
  if (OPENS.has(name) || name === "Grep") return namedBy({ name, input }).length === 1;
  return true;
}

function entryOf(row) {
  try {
    const parsed = parseTranscriptRow(row), entry = parsed.value;
    if (!isObject(entry) || tooDeep(entry) || duplicateKeys(row).length || "usage" in entry) return null;
    return parsed;
  } catch { return null; }
}

function contentOf(message, cwd) {
  const { content } = message;
  if (!Array.isArray(content)) return { present: false, readable: !("content" in message), toolOnly: false };
  const present = content.length > 0;
  const readable = content.every(c => typeof c?.type === "string" && (c.type !== "tool_use" || validUse(c, cwd)));
  // Older transcripts can carry the tool invocation separately from the answer's counts.
  const toolOnly = present && !("usage" in message) && !("model" in message) && content.every(c => c?.type === "tool_use");
  return { present, readable, toolOnly };
}

function recordAnswer({ id, model, usage }, answers, invalid) {
  if (!isObject(usage) || typeof model !== "string" || invalid?.get(usage)?.size) return false;
  const tokens = FIELDS.map(f => usage[f]);
  if (!tokens.every(n => Number.isSafeInteger(n) && n >= 0)) return false;
  if (model === "<synthetic>" && tokens.every(n => n === 0)) return true;
  const family = claudeFamilyOf(model);
  if (!family || answers.has(id) && answers.get(id).model !== model) return false;
  answers.set(id, { model, family, tokens });
  return true;
}

function assistantEntry(entry) {
  const id = entry?.message?.id;
  return entry?.type === "assistant" && typeof id === "string" && id.length > 0 && !id.startsWith("#");
}

// A rejected counter disqualifies the transcript. An identifiable answer still matters to other builds.
function transcript(text, answers, observed) {
  let complete = true, content = false, readable = true;
  for (const row of text.split("\n")) {
    if (!row.trim()) continue;
    const parsed = entryOf(row), entry = parsed?.value;
    if (metadata.has(entry?.type) && entry.message?.usage === undefined) continue;
    if (!assistantEntry(entry)) { complete = false; continue; }
    const { message } = entry, parts = contentOf(message, entry.cwd);
    content ||= parts.present;
    readable &&= parts.readable;
    if (parts.toolOnly) continue;
    if (observed && message.model !== "<synthetic>" && !observed.has(message.id)) observed.set(message.id, null);
    if (!recordAnswer(message, answers, parsed.invalid)) complete = false;
  }
  return complete && answers.size ? { readable: content && readable } : null;
}

// Within a file recordAnswer keeps the last count. Separate copies must agree on that final observation.
function claudeUsage(records, prices, observed) {
  const answers = new Map();
  let consistent = true;
  const sessions = records.map(text => {
    const file = new Map(), session = transcript(text, file, observed);
    for (const [id, answer] of file) {
      if (answers.has(id) && !isDeepStrictEqual(answers.get(id), answer)) consistent = false;
      answers.set(id, answer);
      observed?.set(id, answer);
    }
    return session;
  });
  const complete = sessions.every(Boolean);
  return { cost: complete && consistent ? estimate(answers, prices) : null,
    readable: complete && sessions.every(s => s.readable) };
}

/** Estimated dollars for the supplied complete Claude records, or null. Reading needs tool content
 *  as well, but does not need prices. A native Codex snapshot can give only a session observation.
 *  The caller can collect answer IDs in `observed`, with null where an answer has no usable counts. */
export function measurements(records, prices, tool = "claude", snapshots = new Map(), observed = undefined) {
  const unknown = { cost: null, readable: false };
  if (!records?.length || records.some(text => typeof text !== "string")) return unknown;
  if (records.length === 1 && Buffer.byteLength(records[0]) <= MIB) {
    const line = usageLine(records[0]);
    if (line) {
      const { expectedId: id, source } = parseBounded(records[0]);
      if (!["codex-thread", "codex-account"].includes(source) || tool.toLowerCase() !== "codex") return unknown;
      const prior = snapshots.get(id), snapshot = { line: prior ? null : line };
      if (prior) prior.line = null;
      snapshots.set(id, snapshot);
      return { ...unknown, snapshot };
    }
  }
  if (tool.toLowerCase() !== "claude") return unknown;
  return claudeUsage(records, prices, observed);
}

export const costOf = (records, prices) => measurements(records, prices).cost;

function estimate(answers, prices) {
  let dollars = 0;
  for (const { family, tokens } of answers.values()) {
    if (!prices?.has(family)) return null;
    dollars += tokens.reduce((s, n, i) => s + n * prices.get(family)[i], 0) / 1e6;
  }
  return dollars;
}

// (a relative path, with forward slashes, where it stays inside the folder it is relative to; null where it leaves it)
function inside(rel) {
  const n = path.posix.normalize(rel.replaceAll("\\", "/"));
  return n && !n.startsWith("../") && n !== ".." && !path.posix.isAbsolute(n) ? n.replace(/^\.\//u, "") : null;
}

/** The files a session opened, from its records, each a path inside the copy, whose root the session's tools saw as
 *  one of `roots` (the copy's folder, and that folder with its links resolved): the file each Read, Edit, MultiEdit
 *  and NotebookEdit names, and each whole word of a shell command (Bash) that names a path there, as a read through
 *  the shell (cat, sed, grep) names it, a relative one from the folder the record says the tool ran in. A folder a
 *  tool read through is named too, with a trailing "/" ("./" for the copy's root): the one Grep searches (its `path`,
 *  the session's folder where it has none) and each a recursive shell search names. */
export function openedIn(records, roots) {
  const out = new Set();
  for (const text of records) for (const row of text.split("\n")) {
    const { cwd, uses } = usesIn(row);
    for (const [n, folder] of uses.flatMap(namedBy)) {
      const at = path.resolve(cwd, n), rel = roots.map(root => inside(path.relative(root, at))).find(Boolean);
      if (rel) { out.add(rel); if (folder) out.add(rel === "." ? "./" : `${rel}/`); }
    }
  }
  return out;
}

// (a record's line as the session's folder and the tools it used there; none where the line does not read or names
// no whole folder)
function usesIn(row) {
  let entry;
  try { entry = JSON.parse(row); } catch { return { cwd: null, uses: [] }; }
  const cwd = typeof entry?.cwd === "string" && path.isAbsolute(entry.cwd) ? entry.cwd : null, content = entry?.message?.content;
  return entry?.type === "assistant" && cwd && Array.isArray(content) ? { cwd, uses: content.filter(c => c?.type === "tool_use" && c.input && typeof c.input === "object") } : { cwd: null, uses: [] };
}

// (a shell command as its parts, each the words of one command: a part ends at `;`, `&`, `|` or a line break, a word at
// a space or a redirect's mark, none inside quotes, and a backslash outside single quotes keeps the next character; the
// quotes themselves are dropped. Written by hand: the core has no package that reads shell, and this reads only which
// words a command names, in one pass.)
function partsOf(command) {
  const parts = [[]];
  let word = "", open = false, quote = null;
  const endWord = () => { if (open) parts.at(-1).push(word); word = ""; open = false; };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) { if (c === quote) quote = null; else if (c === "\\" && quote === '"' && i + 1 < command.length) word += command[++i]; else word += c; }
    else if (c === "'" || c === '"') { quote = c; open = true; }
    else if (c === "\\" && i + 1 < command.length) { word += command[++i]; open = true; }
    else if (";&|\n".includes(c)) { endWord(); parts.push([]); }
    else if (/[\s<>()`]/u.test(c)) endWord();
    else { word += c; open = true; }
  }
  endWord();
  return parts;
}

// (the paths a tool's use names, each with whether it may be a folder read through: the file a tool that opens one
// names, the path Grep searches, or each word of a shell command)
const namedBy = use => {
  const { input } = use, shell = use.name === "Bash" && typeof input.command === "string";
  if (shell) return partsOf(input.command).flatMap(words => {
    const through = reads(words);
    // (a recursive search's folders are its path words: not the command, a flag, nor the first other word, its pattern)
    const pattern = through ? words.findIndex((w, i) => i > 0 && !w.startsWith("-")) : -1;
    return words.map((w, i) => [w, through && i > 0 && i !== pattern && !w.startsWith("-")]);
  });
  const names = OPENS.has(use.name) ? [input.file_path ?? input.notebook_path] : use.name === "Grep" ? [input.path ?? "."] : [];
  return names.filter(n => typeof n === "string" && n).map(n => [n, use.name === "Grep"]);
};

/** The rule files a session reads at its start: CLAUDE.md, and each file it imports (a line "@<path>", from the
 *  importing file's folder), and theirs, at most LIMITS.imports deep, as `textAt(path)` gives each file's text at the
 *  copy's start (null where none stands). */
export function startReading(textAt) {
  const out = new Set(), walk = (file, depth) => {
    const text = out.has(file) || depth > LIMITS.imports ? null : textAt(file);
    if (text === null) return;
    out.add(file);
    for (const m of text.matchAll(/^@(\S+)\s*$/gmu)) { const next = inside(path.posix.join(path.posix.dirname(file), m[1])); if (next) walk(next, depth + 1); }
  };
  walk("CLAUDE.md", 0);
  return out;
}

/** Measure 9: the bytes, at the copy's start (`sizes`, a path's size there), of the rule files read at the start
 *  (`start`) and opened after (`opened`, a name ending "/" a folder read through, every file below it), each counted
 *  once. */
export function readBytes(start, opened, sizes) {
  const folders = [...opened].filter(f => f.endsWith("/")), through = f => folders.some(d => d === "./" || f.startsWith(d));
  return [...sizes.keys()].filter(f => RULE_FILES.test(f) && (start.has(f) || opened.has(f) || through(f))).reduce((s, f) => s + sizes.get(f), 0);
}

const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);

/** staged.json, as the trial's runner writes it: { case: { setup: "pass" | "fail" } }, each case's name a word and each
 *  setup a setup's name, the verdict the one measure 6 counts (the most of its three, where it ran three times); null
 *  where any part has another shape. */
export function stagedFrom(raw, revised = false) {
  const fine = isObject(raw) && Object.entries(raw).every(([name, c]) => WORD.test(name) && isObject(c)
    && Object.entries(c).every(([setup, v]) => setupNames(revised).test(setup) && (v === "pass" || v === "fail")));
  return fine ? raw : null;
}

/** faults.json, as the trial's runner writes it: { id: { setup: true | false } }, for each replay whose merged change
 *  brought a later fault, whether each setup's rebuild repeats it, as a fresh session judged; null where any part has
 *  another shape. */
export function faultsFrom(raw, revised = false) {
  const fine = isObject(raw) && Object.entries(raw).every(([id, f]) => ID.test(id) && isObject(f)
    && Object.entries(f).every(([setup, v]) => setupNames(revised).test(setup) && typeof v === "boolean"));
  return fine ? raw : null;
}
