// One door in (tasks/tools.md; core archive 232; #249): the files every session reads at the start of every task are
// the ones the project's AGENTS.md names on its `@` lines, the one list; each agent tool's entry file that the starter
// kit writes, where the project holds it, pulls in every one of them in that tool's own form:
//   CLAUDE.md                 Claude Code: `@<path>`, from the root; `@AGENTS.md` pulls in all AGENTS.md names
//   .kiro/steering/core.md    Kiro: `#[[file:<path>]]`, from the root, a whole file (one with a line range counts for none)
//   .agents/rules/core.md     Antigravity: `@[<name>](<path>)`, from the rule's own folder
// It fails an entry file that pulls in less than AGENTS.md names, saying the line to add, and one its tool would not
// load at every session's start by its front matter (Kiro's `inclusion`, `always` where it is left out; Antigravity's
// `trigger: always_on`), or whose front matter it cannot read for certain. A line inside a fenced block or an HTML
// comment pulls in nothing. A tool that reads AGENTS.md alone (Codex) has no entry file, and an entry file the project
// does not hold is not looked for. It fails too a tool's folder of instructions, or a tool's file, that a submodule
// holds (rule-files.mjs, inSubmodule), where no check reads.
//
// Nothing locks a project (core-changes/projects.md of the core): with ENTRY_BASE set to the pull request's base (as
// the copies workflow sets it), what the base already lacked is noted and fails nothing, so only what the pull request
// itself leaves out fails; with no base, as on a push to main, everything is noted and nothing fails, so what a pull
// request was let through with never turns main red. In the core's own repository (`--core`) everything fails. Git and
// Node's own modules, and the YAML package the core installs, for front matter (parse-yaml.mjs).
//
//   node core/scripts/entry-files.mjs           from a project's root, as the copies workflow runs it
//   node scripts/entry-files.mjs --core         in the core's own repository
import fs from "node:fs";
import path from "node:path";
import { ownText } from "./own-read.mjs";
import { ENTRY_FILES, FOLDERS, TOOL_FILES, followLinks, inSubmodule as heldBySubmodule, isFolderHere, isLinkHere, linkTextHere, placeAt, readAt } from "./rule-files.mjs";
import { asText, leadsOut } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { didNotRun, installed, notInstalled, unreached } from "./packages.mjs";
import { parseYaml, yamlMark } from "./parse-yaml.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const AGENTS = "AGENTS.md";
// One key of a file's front matter (the lines between a first line "---" and the next "---"), read by the core's YAML
// reader (parse-yaml.mjs), as the tool reads it (#1584): { value, unsure, unread }, value undefined where the file has
// no front matter or it sets no such key; unsure, where what the tool reads cannot be told for certain, why (and mend,
// where it is not the key's own: past FRONT_MOST); unread, where the YAML package is not installed, why, with its mend.
// Only one plain form is read: a first line that is "---" alone, without even a byte-order mark before it, and a
// closing line that is "---" alone. Unsure: front matter that is not closed, or has something before its first "---" (a
// byte-order mark, which some readers skip and others do not, most likely) or after either "---" on its line, or a
// first line that holds "---" among other text, or "= yaml =", or starts with "+++", or is "{" or "}" (blank lines
// before it or not), which some readers start it at, or one that holds a NUL or a byte that is no UTF-8, which a reader
// of another encoding reads otherwise, or front matter with no line but blank ones, which some readers read on past, or
// a line among it that starts with "---" or is "..." (spaces before them or not), or starts with "...", which some
// readers end it at, or a character that is no printable text, plain space or tab (a control, a format mark, a line
// break but LF or CRLF, another space, a byte that is no UTF-8), at which some break a line, or which some trim or
// refuse, named with its line; one longer than FRONT_MOST; one that is no YAML the reader reads (a key given twice
// among it, a key of any mapping that is no text or is empty, an alias or one left out say, or a tag the core schema does not resolve), one with a tag, an anchor,
// an alias, a value "=" or "<<" alone, a tab outside quotes, or a value or key that reads otherwise as YAML 1.1 (a
// date, a number in another base, yes, no, on or off), which readers of YAML 1.1 refuse or read otherwise, no mapping
// (a list, or a typed collection such as an ordered map or a set, which other readers read as one), or one with a merge
// key, which some readers merge and the core's does not, or a key every object already has (__proto__, constructor and
// the like), which some take as no key of the mapping's own; a value that is no text; and the key that decides written
// otherwise than once as the line `key: word` (the key at the line's start, one space after its colon and none before
// it, a word of letters, digits and _ with nothing after it), or named at the start of any other line, in any case,
// indented under another key or not, or found by YAML on no such line, since a reader of lines and a reader of YAML
// read it alike in that form alone. And any line not of the plain form's (unplain: a comment, a flow collection, a
// nested mapping, an escape, a plain value run onto a second line, say), so that no form beyond these is left to read.
// The other keys are read as YAML reads them.
// (front matter is a few lines; the YAML reader's time grows faster than its length, so it is given at most this many
// characters, well within the 5 seconds of SECURITY.md's rule 5)
const FRONT_MOST = 4 * 1024;
const front = (text, key) => {
  const f = fenced(text);
  if (f.unsure || f.lines.length === 0) return { value: undefined, unsure: f.unsure ?? null, mend: f.mend };
  const yaml = f.lines.join("\n");
  if (yaml.length > FRONT_MOST) return { value: undefined, unsure: `it is longer than ${FRONT_MOST} characters, past what this check reads`, mend: `cut the front matter to under ${FRONT_MOST} characters, what it holds besides ${key} moved into the file's body` };
  if (!installed("yaml")) return { value: undefined, unread: notInstalled("yaml") };
  let read;
  try { read = parseYaml(yaml, { strict: true }); } catch (e) { return { value: undefined, unsure: String(e.message).split(". Mend: ")[0] }; }
  const odd = unmapped(read) ?? marked(yaml);
  if (odd) return { value: undefined, unsure: odd };
  const value = Object.hasOwn(read, key) ? read[key] : undefined;
  if (value !== undefined && typeof value !== "string") return { value: undefined, unsure: `its ${key} is no text` };
  if (!lined(f.lines, key, value)) return { value: undefined, unsure: `its ${key} is not written once as the line ${key}: <a word>, which readers of lines and readers of YAML read alike`, line: true };
  const stray = unplain(f.lines);
  if (stray >= 0) return { value: undefined, unsure: `the file's line ${stray + 2} is not of the plain form's lines: a key at the line's start, its value nothing, a plain word or words, a quoted text closed on its line or | or > alone; past the first, an item - <value> of a list under a key whose value is nothing, a line of a | or > block, or a blank line` };
  return { value, unsure: null };
};
// Why the YAML read is no plain mapping of keys of its own, or null where it is one (front).
const unmapped = read => {
  if (!read || Object.getPrototypeOf(read) !== Object.prototype) return "it is no mapping of keys";
  if (Object.hasOwn(read, "<<")) return "it has a merge key (<<), which some readers merge";
  const inherited = Object.keys(read).find(k => k in Object.prototype);
  return inherited ? `its key ${JSON.stringify(inherited)} is one every object already has, which some readers take as no key of its own` : null;
};
// The index of the first of the front matter's lines that is not of the plain form's, or -1 (front). A line is a key at
// its start, a word, quoted or not, then its colon and its value: nothing, a plain scalar, a quoted text closed on its
// line or a block's | or > alone. Past the first, a blank line; under a key whose value is nothing, an item "- <value>"
// of a list, each at one indent, its value plain or quoted; under a | or >, a line of the block. Nothing else: no
// nested mapping, comment, flow collection, escape or plain value run onto a second line, on which readers differ.
const KEY_LINE = /^(["']?)[A-Za-z_][\w-]*\1[ \t]*:(?:$|[ \t]+(?![ \t])(.*)$)/u;
// (a plain scalar starts with no YAML indicator, holds no " #", ": " or tab and ends in no ":"; a quoted text holds no
// quote but a single one doubled, and a double-quoted one no backslash, whose escapes readers read each their own way)
const SCALAR = /^(?:(?![-?:,[\]{}#&*!|>'"%@`])(?!.*(?: #|: |\t))(?!.*:[ ]*$)\S.*|'(?:[^']|'')*'[ ]*|"[^"\\]*"[ ]*)$/u;
const BLOCK = /^[|>][-+]?[ ]*$/u, ITEM = /^( +)- (.*)$/u;
const unplain = lines => {
  let under = null, indent = null;
  return lines.findIndex((l, i) => {
    if (/^[ \t]*$/u.test(l)) return i === 0;
    const key = KEY_LINE.exec(l);
    if (key) {
      const v = key[2] ?? "";
      under = v === "" ? "list" : BLOCK.test(v) ? "block" : SCALAR.test(v) ? null : "odd", indent = null;
      return under === "odd";
    }
    if (i === 0 || !l.startsWith(" ")) return true;
    if (under === "block") return false;
    const item = under === "list" && ITEM.exec(l);
    if (!item || !SCALAR.test(item[2]) || (indent ?? item[1]) !== item[1]) return true;
    indent = item[1];
    return false;
  });
};
// Why the front matter holds a mark readers resolve each their own way (parse-yaml.mjs, yamlMark), or null (front).
const marked = yaml => {
  const mark = yamlMark(yaml), kinds = { tag: "a tag", anchor: "an anchor", alias: "an alias" };
  if (!mark) return null;
  // (a token is the front matter's own text, so it is shown short)
  const shown = mark.token?.length > 40 ? `${mark.token.slice(0, 40)}…` : mark.token;
  if (kinds[mark.kind]) return `it holds ${kinds[mark.kind]} (${shown}), which readers resolve each their own way`;
  if (mark.kind === "tab") return "it holds a tab outside quotes, which some readers refuse";
  if (mark.kind === "value") return `it holds a value ${shown} alone, which readers of YAML 1.1 take for a type of their own and refuse`;
  return "a value or key among it reads otherwise to readers of YAML 1.1 (a date, a number in another base, yes, no, on or off, say)";
};
// Whether the key that decides stands in the one line form that a reader of lines and a reader of YAML read alike (front):
// no line names it but those of that form, and YAML's value is the word of the one such line, or there is none and
// YAML finds no value.
const lined = (lines, key, value) => {
  const sureLine = new RegExp(`^${key}: ([A-Za-z0-9_]+)$`, "u"), naming = new RegExp(`^[ \\t]*(?:[?:-][ \\t]*)?["']?${key}\\b`, "iu");
  const sure = lines.map(l => sureLine.exec(l)?.[1]).filter(Boolean);
  return lines.filter(l => naming.test(l)).length === sure.length && (value === undefined ? sure.length === 0 : sure.length === 1 && sure[0] === value);
};
// The lines between the front matter's two "---": { lines }, none where the file has no front matter, or { unsure }
// where they stand cannot be told (front).
const ODD = /(?![\t ])[\p{C}\p{Z}\uFFFD]/u;
// (a character's code point as U+ names it)
const hex = c => c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
const fenced = text => {
  const t = String(text), lines = t.split(/\r?\n/u);
  if (lines[0] !== "---") {
    if (/^\uFEFF[\p{C}\p{Z}\uFFFD]*---/u.test(t)) return { unsure: "a byte-order mark stands before its first ---, which some readers skip and others do not" };
    if (/^[\p{C}\p{Z}\uFFFD]+---/u.test(t)) return { unsure: `something stands before its first --- (U+${hex(t)})` };
    if (lines[0].startsWith("---")) return { unsure: "its first line is more than ---" };
    if (/[\0\uFFFD]/u.test(lines[0])) return { unsure: "its first line holds a NUL or a byte that is no UTF-8, so a reader of another encoding may read front matter where this check reads none", mend: "save the file as UTF-8, without a byte-order mark, and write any front matter it has plainly" };
    if (lines[0].includes("---")) return { unsure: "its first line holds --- among other text, which some readers take for the start of front matter" };
    if (lines[0].includes("= yaml =")) return { unsure: "its first line holds = yaml =, which some readers take for the start of front matter" };
    if (/^[\p{C}\p{Z}\uFFFD]*\+\+\+/u.test(t)) return { unsure: "its first line, past any blank ones, starts with +++, which some readers take for the start of front matter in TOML" };
    if (/^[\p{C}\p{Z}\uFFFD]*[{}][ \t]*(?:\r?\n|$)/u.test(t)) return { unsure: "its first line, past any blank ones, is { or }, which some readers take for the start of front matter in JSON" };
    return { lines: [] };
  }
  const end = lines.findIndex((l, i) => i > 0 && /^---[ \t]*$/u.test(l));
  if (end < 0) return { unsure: "it has no closing ---" };
  if (lines[end] !== "---") return { unsure: "its closing line is more than ---" };
  if (lines.slice(1, end).every(l => /^[ \t]*$/u.test(l))) return { unsure: "it is empty, which some readers do not end at its closing --- but read on into the file's body" };
  // (only printable text, the plain space and the tab: readers differ on where a line breaks, and on what they trim; a
  // byte that is no UTF-8, read as U+FFFD, some refuse)
  const odd = lines.slice(0, end + 1).findIndex(l => ODD.test(l));
  if (odd >= 0) {
    const c = hex(lines[odd].match(ODD)[0]);
    return { unsure: `a character among it that is no printable text, plain space or tab (U+${c}, on the file's line ${odd + 1}), which some readers break a line at, trim or refuse and others do not` };
  }
  if (lines.slice(1, end).some(l => /^(?:[ \t]*---|[ \t]*\.\.\.[ \t]*$|\.\.\.)/u.test(l))) return { unsure: "a line among it starts with --- or is ..., spaces before them or not, or starts with ..., which some readers take for its end" };
  return { lines: lines.slice(1, end) };
};
// Why a tool would not load an entry file at every session's start by its front matter's `key`, with the mend, or null
// where it would: `loads` says, of the key's value, whether it does.
const NOT_READ = "its front matter was not read: ";
export const UNSURE = "its front matter cannot be read for certain: ";
const PLAIN = "write its front matter plainly, a line --- above and below it with nothing else on either and nothing before the first, not even a byte-order mark (save the file as UTF-8 without one), between them lines of key: value, each key at its line's start, a word given once and none every object already has (constructor, __proto__ and the like), each value plain text that starts with a letter, a digit or a mark no YAML indicator (none of - ? : , [ ] { } # & * ! | > ' \" % @ `), text in quotes closed on its line, with no backslash inside double quotes, | or > alone with its block indented below, or nothing, with a list below it only as lines - <value> indented alike, and no comment, flow mapping or list, nested mapping, value run onto a second line, merge key or value = or << alone, a date, a number in another base, yes, no, on or off only in quotes, no line that starts with --- or ..., indented or not, and no character but printable text and plain spaces, tabs only inside quotes, lines broken by LF or CRLF alone";
const keyLine = key => `write ${key} once, as the line ${key}: <a word> at the line's start, one space after the colon and none before it, the word of letters, digits and _ alone with nothing after it (no quotes, comment, block or flow value), and start no other line with ${key}, not even one indented under another key`;
const loadsBy = (text, key, loads, mend) => {
  const { value, unsure, unread, mend: own, line } = front(text, key);
  // (where the YAML package is not installed, said as it stands, and weighed apart: verdict)
  if (unread) return `${NOT_READ}${unread}`;
  // (what makes a reading unsure is the front matter's form, so its mend writes it plainly, the key's own mend with it)
  if (unsure) return ownMend`${UNSURE}${unsure}. Mend: ${own ?? `${line ? keyLine(key) : PLAIN}, and ${mend}`}`;
  return loads(value) ? null : ownMend`its front matter's ${key} is ${value === undefined ? "not set" : JSON.stringify(value)}. Mend: ${mend}`;
};
// A file's text without its fenced blocks and HTML comments, which pull in nothing.
const live = text => String(text).replace(/<!--[\s\S]*?(?:-->|$)/gu, "").replace(/^[ \t]*(```|~~~)[^\n\r\u2028\u2029]*(?:\r\n|[\n\r\u2028\u2029])[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gmu, "");

// Each entry file: its tool, the paths it pulls in (each from the root), the line that pulls in one, and why its tool
// would not load it at every session's start, with the mend (null where it would).
export const ENTRY = [
  { file: ENTRY_FILES.claude, tool: "Claude Code", line: p => `@${p}`, pulls: text => [...live(text).matchAll(/^@(\S+)\s*$/gmu)].map(m => m[1]), off: () => null },
  { file: ENTRY_FILES.kiro, tool: "Kiro", line: p => `#[[file:${p}]]`, pulls: text => [...live(text).matchAll(/#\[\[file:([^\]:]+)\]\]/gu)].map(m => m[1].trim()), // (a line range pulls in part of a file, never the whole)
    off: text => loadsBy(text, "inclusion", v => v === undefined || v === "always", `set inclusion: always in its front matter, once, or, where it has none, open the file with ---, inclusion: always, --- on three lines`) },
  { file: ENTRY_FILES.antigravity, tool: "Antigravity", line: p => `@[${path.posix.basename(p)}](${path.posix.relative(path.posix.dirname(ENTRY_FILES.antigravity), p)})`,
    pulls: text => [...live(text).matchAll(/@\[[^[\]\n]*\]\(([^()\s]+)\)/gu)].map(m => path.posix.join(path.posix.dirname(ENTRY_FILES.antigravity), m[1])),
    off: text => loadsBy(text, "trigger", v => v === "always_on", `set trigger: always_on in its front matter, once, or, where it has none, open the file with ---, trigger: always_on, --- on three lines`) },
];

// The most bytes of an entry file or AGENTS.md read, here and at the base alike (SECURITY.md, the 1 MB of a tool's files).
const BOUND = 1 << 20;
// Whether anything stands at the path: a link that leads nowhere included, a folder on its way that is a link
// leading nowhere or out of the project, and a submodule at the path or on its way, behind which no check can see what
// stands.
const standsHere = file => {
  if (throughSubmodule(file)) return true;
  try { fs.lstatSync(file); return true; } catch { /* (then each folder on its way) */ }
  const parts = clean(file).split("/");
  return parts.slice(0, -1).some((_, i) => { const up = parts.slice(0, i + 1).join("/"); try { return fs.lstatSync(up).isSymbolicLink() && leadsOut(".", up); } catch { return false; } });
};

const clean = p => path.posix.normalize(String(p).replace(/\\/gu, "/")).replace(/^\.\//u, "");
// (the submodules git's index holds: a tool reads what is checked out there, another repository's files, which the
// base's tree holds no text of; none where git cannot be read)
let gitlinks = null;
const inSubmodule = file => {
  if (!gitlinks) {
    gitlinks = new Set();
    try { for (const e of gitExec(["ls-files", "-s", "-z"], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).split("\0")) { const m = /^160000 \S+ \d+\t([\s\S]+)$/u.exec(e); if (m) gitlinks.add(m[1]); } } catch { /* (none) */ }
  }
  const parts = clean(file).split("/");
  return parts.some((_, i) => gitlinks.has(parts.slice(0, i + 1).join("/")));
};
// (whether the path as written, a path its links' walk passes, or where it ends lies in a submodule: a link into one
// leads a tool to another repository's files as surely as the path itself)
const throughSubmodule = file => {
  let passed = inSubmodule(file);
  const at = followLinks(clean(file), p => { passed ||= inSubmodule(p); return isLinkHere(p); }, linkTextHere, isFolderHere);
  return passed || (at !== null && inSubmodule(at));
};
// (each agent tool's folder of instructions, and each of its files that is no entry file, that a submodule here holds,
// as rule-files.mjs's inSubmodule reads it: the checks list none of what a tool reads there)
const toolsInSubmodule = () => { inSubmodule(""); return [...FOLDERS, ...TOOL_FILES.filter(f => !ENTRY.some(e => e.file === f))].filter(f => heldBySubmodule(f, isLinkHere, linkTextHere, isFolderHere, gitlinks)); };
// Whether each link on the file's way is one rule-files.mjs's placeAt follows at a commit (followLinks): written
// relative, and inside the tree as written, every link followed, at most 40; so the work tree and the base read a link
// alike where a `..` is read as Linux and macOS read it (followLinks says what holds on Windows). (isFolderHere reads a
// part with lstat, which follows no link: it is asked only of a path whose every part the walk found to be no link, so
// on Linux and macOS it reads as the system does, and no case there reads otherwise.)
const asTheBaseReads = file => followLinks(clean(file), isLinkHere, linkTextHere, isFolderHere) !== null;
// (the links on the file's way, the file itself left out, as the walk meets them: those a failure names to mend)
const wayHere = file => { const passed = []; followLinks(clean(file), isLinkHere, linkTextHere, isFolderHere, passed); return passed.filter(p => p !== clean(file)); };

// What each entry file the project holds lacks of AGENTS.md's list: [{ file, tool, missing: [path], line, off }], `off`
// why its tool would not load it at all (every file is then missing), or null.
// `read(file)` gives a file's text, or null where it is not there. Each entry file is read though AGENTS.md is not, so
// that a reader that notes what stands unread meets each.
export function lacking(read) {
  const agents = read(AGENTS), texts = ENTRY.map(e => read(e.file));
  if (agents === null) return [];
  const list = ENTRY[0].pulls(agents).map(clean);
  const out = [];
  for (const [i, e] of ENTRY.entries()) {
    const text = texts[i];
    if (text === null) continue;
    const off = e.off(text);
    // (a front matter not read says nothing of whether the file loads: what it pulls in is still checked)
    if (off) out.push({ file: e.file, tool: e.tool, missing: [], line: e.line, off });
    if (off && !off.startsWith(NOT_READ)) continue;
    const pulled = new Set(e.pulls(text).map(clean));
    if (pulled.has(AGENTS) && e.file === ENTRY_FILES.claude) continue; // (Claude Code follows AGENTS.md's own @ lines)
    const missing = list.filter(p => !pulled.has(p));
    if (missing.length) out.push({ file: e.file, tool: e.tool, missing, line: e.line, off: null });
  }
  return out;
}

// The failures, each a line with its mend, and the notes: what `base` (a commit, or null) already lacked is a note.
// Where `base` carries `held` (placeAt's), an entry file or AGENTS.md it held but did not read, past the bound or
// behind a link it does not follow, may have lacked anything, so what the head lacks there is a note too. A front matter
// not read for want of the YAML package fails whatever the base held, save where the package could not be installed
// (packages.mjs, unreached): then its file is among `skipped`, which fails nothing (#654, point 4; #1093, point 1).
export function verdict(head, base = null) {
  const was = new Set((base ? lacking(base) : []).flatMap(l => [...l.missing.map(p => `${l.file}\0${p}`), ...(l.off ? [`${l.file}\0off`] : [])]));
  // (each file's reading at the base made once, however many imports the head lacks: each is a call to git)
  const seen = new Map(), unread = f => { if (!seen.has(f)) seen.set(f, Boolean(base?.held?.(f)) && base(f) === null); return seen.get(f); }, old = (file, key) => was.has(`${file}\0${key}`) || unread(AGENTS) || unread(file);
  const fails = [], notes = [], skipped = [], lacks = lacking(head);
  for (const l of lacks) {
    if (!l.off) continue;
    if (l.off.startsWith(NOT_READ)) { if (unreached("yaml")) skipped.push(l.file); else fails.push(`${l.file} (${l.tool}'s entry file): ${l.off}`); continue; }
    const said = `${l.file} (${l.tool}'s entry file) is not loaded at a session's start: ${l.off}`;
    (old(l.file, "off") ? notes : fails).push(said);
  }
  for (const l of lacks) for (const p of l.missing) {
    const said = ownMend`${l.file} (${l.tool}'s entry file) pulls in none of \`${p}\`, which ${AGENTS} names on an @ line, so a session of ${l.tool} would not read it at its start. Mend: add the line ${l.line(p)} to ${l.file}`;
    (old(l.file, p) ? notes : fails).push(said);
  }
  return { fails, notes, skipped };
}

if (guard(import.meta.url)) {
  const core = process.argv.includes("--core"), base = core ? "" : process.env.ENTRY_BASE ?? "";
  // (the work tree's files as ownText reads them, a link inside the project followed, and the base's as readAt reads
  // its tree, each link inside it followed the same way, so that a file the base held as a link reads as its target)
  // (a file that stands here but that ownText refuses, that lies in a submodule or is reached through a link into one, or that a link on its way written from
  // a root or climbing above the project's root reaches, is one no check can read: it fails where the base read it or held nothing there, as
  // the pull request's own doing, and is noted where the base held it unread too)
  const unread = new Set(), place = base ? placeAt(base) : null, was = place ? Object.assign(readAt(base, place, { bound: BOUND }), { held: place.held }) : null;
  const here = file => { const text = !throughSubmodule(file) && asTheBaseReads(file) ? ownText(file, { bound: BOUND }) : null; if (text === null && standsHere(file)) unread.add(file); return text; };
  const read = verdict(here, was);
  for (const f of unread) {
    // (the links on its way are named only where they are why it is not read, and only those that are: a link no read
    // follows, one into a submodule, or one the system does not follow as the walk reads it, such as one whose text holds
    // a backslash on Linux or macOS or one that leads nowhere; a link to a folder inside the project on the way is not)
    const why = p => throughSubmodule(p) || !asTheBaseReads(p) || leadsOut(".", p);
    const way = why(f) ? wayHere(f).filter(why).map(p => `\`${p}\``).join(", then ") : "";
    const said = ownMend`${f} stands here but is not read${way ? `, reached through the link ${way}` : ""}: it is no regular file of the project's own of at most 1 MB, outside any submodule, reached by no link written from a root or climbing above the project's root, so what it pulls in cannot be checked. Mend: make ${f} a regular file of the project's own, of at most 1 MB, with no submodule and no such link on its way${way ? ` (here ${way})` : ""}`;
    (core || (was && (was(f) !== null || !place.held(f))) ? read.fails : read.notes).push(said);
  }
  // (a tool's folder or file a submodule holds fails, where the base's submodules held none of it, as the pull request's
  // own doing, and is noted where they did)
  for (const f of toolsInSubmodule()) {
    const said = ownMend`${f}, where an agent tool takes its instructions from, lies in a submodule, or holds one, here or through a link, so no check can read what the tool reads there. Mend: keep the tool's files in the project's own tree, with no submodule at ${f}, inside it or on its way`;
    (core || (place && !place.submodule(f)) ? read.fails : read.notes).push(said);
  }
  // (in a project with no base to read against, nothing is new: each is a note)
  const { fails, notes } = core || base ? read : { fails: [], notes: [...read.notes, ...read.fails] };
  if (read.skipped.length) console.log(didNotRun(`Whether ${read.skipped.join(" and ")} loads at a session's start by its front matter was not checked`, "yaml"));
  for (const n of notes) console.log(asText(`note (it stood so before this pull request, so it fails nothing): ${n}`));
  for (const f of fails) console.error(asText(`FAIL: ${f}`));
  if (fails.length) process.exitCode = 1;
  else console.log(`each agent tool's entry file here pulls in every file ${AGENTS} names${read.skipped.length ? ", though whether each loads by its front matter was not checked (the warning above)" : ""}`);
}
