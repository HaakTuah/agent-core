// A check's own mend as a field of its own (#1825; core-changes/projects.md, "A check that fails says the mend"): set
// by the check's code, never read back out of the words its failure's line shows. A check writes each literal that
// says a mend with the tag `own` (own`FAIL ${asShown(x)} is not listed. Mend: list it in y`): the tag alone knows which
// parts of the text are the check's own words and which are a value put in, so it records the mend from its own last
// literal "Mend: " to the text's end, each value put in there quoted as data (quotedValue), and returns the text as a
// plain template would, but that each line break a value holds is written as its escape. Under the printer, which gives
// its program a mark of its own each run (MARK, printer.mjs), each line the program writes to its output or its errors,
// where the printer reads them (no file it hands the program as its own), that ends with the whole last line of a text
// the tag wrote with a mend so recorded (as written, or in a form a caller shows it through: shownThrough) has that
// mend's words, then its field, written between marks ("<mark>Mend: <its words><mark><its field><mark>"), and the
// printer takes it apart: in a step's log the line shows "Mend: " and the words as written, and the field stands apart
// (printer.mjs, "Mend" annotations and the file CORE_MENDS names). A project's text the line shows before the check's
// own "Mend: ", whatever it holds, is never between the marks, since no text holds a mark it was not told and no value
// put into a template is the tag's own words; a value the check put after it is there quoted, so the field marks it
// as data, never as the check's words, and a field that holds a marker of its own is none (mend.mjs, asField). A failure that holds no mend so marked has no mend a session acts on: it finds the failure by its words in
// the check's script. Where no printer gave a mark (a test, a run by hand), nothing is marked and every line is
// written as it stands. A mend names a script of the core's as a project's session runs it, `node core/scripts/x.mjs`,
// and the tag writes it so where the folder the check runs in holds the copy; where that folder holds it as `scripts/x.mjs`
// and no copy, as the core's own does, the mend, the check's words and the values put in it alike, is written `node
// scripts/x.mjs`, the path from that folder (#1539; copied()). Node's own modules alone, so any script imports it with no cycle.
//
//   import { own } from "./own-mend.mjs";
//   console.error(own`FAIL ${asShown(file)} is not listed. Mend: list it in .github/copies.json`);
import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The mark the printer (printer.mjs) gives the program it runs, new each run: in a step's log only a line that opens
// with it stands as one of the core's own workflow commands, and only a mend between two of it as a check's own. It is
// read once, as this module loads, and taken out of the process's environment then, so no program a process that loads
// this module starts holds it unless handed it (withMark): only the printer and the scripts of the core it runs are,
// never a program that runs code the core did not write. A program the printer runs that does not load this module (a
// shell script of the core's among them) passes it on to the tools it starts, such as git, gh, curl, tar and pip,
// which run no project's code. What it proves: that a line's opener or mend was not made by text, a value a
// script shows or the output of a program that only passes text on. What it does not: that code which runs in the job, a project's or a package's,
// wrote no such line, since such code can reach the log by other ways too; so a marked line is trusted no further
// than the code the job runs.
export const MARK = "CORE_PRINTER_MARK";
/** The form of the mark, and of the opener of a workflow command a line opens with behind it (guards.mjs, opener). */
export const MARK_FORM = "[0-9a-f]{32}", OPENER_FORM = "::[a-z-]+::";
const GIVEN = new RegExp(`^${MARK_FORM}$`, "u").test(process.env[MARK] ?? "") ? process.env[MARK] : "";
delete process.env[MARK];
/** The mark this process was given as it started; "" where none of the printer's form. */
export const markOf = () => GIVEN;
/** An environment for a program of the core's own that writes for this process's printer: `env` with this process's
 *  mark, where it was given one; else without any. */
export const withMark = (env = process.env) => { const { [MARK]: _mark, ...rest } = env; return GIVEN ? { ...rest, [MARK]: GIVEN } : rest; };

/** The marker a mend's words follow, in a failure's line and between the marks alike. */
export const WORD = "Mend: ";
// (each mend the tag recorded, as an entry of an index (newIndex): its words, the last line of the text it returned, from
// the check's own last line break, and the mend's field there, the check's own words with each value put in among
// them quoted)
const recorded = newIndex();
// (a line's breaks in a value put into the text, each written as its escape, so only the check's own words break it)
const unbroken = value => value.replace(/[\n\r\u0085\u2028\u2029]/gu, c => `\\u{${c.codePointAt(0).toString(16).toUpperCase()}}`);
/** A value put into a mend, as the mend's field holds it: quoted as JSON writes a text, every character but printable
 *  ASCII written as JSON's escape of each of its UTF-16 units, so its only quote marks are the field's own and it reads
 *  as data, never as the check's own words, whatever it holds (a quote, a line's end, a quote mark or format character
 *  beyond ASCII); JSON.parse gives the value back. A mend a helper passes on as a value is quoted so whole, the
 *  check's words with it. */
export const quotedValue = value => JSON.stringify(String(value)).replace(/[^\x20-\x7e]/gu, c => Array.from({ length: c.length }, (_, i) => `\\u${c.charCodeAt(i).toString(16).padStart(4, "0")}`).join(""));

/** The tag a check writes a failure's text with: the text, as the template without the tag gives it but that each line
 *  break a value holds is written as its escape ("\u{A}"), so no value starts a line; its mend recorded where a literal
 *  part, the check's own words, holds "Mend: " (the last such, to the text's end), with its field, each value put in
 *  after it quoted (quotedValue), and with the text's last line, which a line must end with whole for the field to be
 *  its own. */
export function own(strings, ...values) {
  let text = "", at = -1, field = "";
  // (the mend's words, from the last "Mend: " on, the check's own and the values put in among them, name a script as the
  // folder the check runs in holds it: copied())
  const last = strings.reduce((found, part, i) => (part.includes(WORD) ? i : found), -1);
  strings.forEach((was, i) => {
    const word = was.lastIndexOf(WORD), from = i === last ? word + WORD.length : 0;
    const part = last >= 0 && i >= last ? was.slice(0, from) + copied(was.slice(from), text + was.slice(0, from)) : was;
    const put = i < values.length ? String(values[i]) : null;
    const value = put !== null && last >= 0 && i >= last ? copied(put, text + part) : put;
    if (word >= 0) { at = text.length + word + WORD.length; field = part.slice(word + WORD.length); } else field += part;
    text += part + (value === null ? "" : unbroken(value));
    if (value !== null) field += quotedValue(value);
  });
  // (a "Mend: " with nothing after it, as a separator a text is split by, records no mend; nor does one a line break of
  // the check's own words follows, which no line ends with whole)
  const line = text.lastIndexOf("\n") + 1;
  if (at >= 0 && at < text.length && line <= at - WORD.length) {
    // (an opener the text starts its line with, as guards.mjs's opener writes it, left out: marked() keeps it before the
    // line it reads)
    const entry = [text.slice(at), text.slice(line).replace(OPENED, ""), field];
    keep(recorded, ...entry);
    for (const [shape, index] of shaped) keepShaped(index, shape, entry);
    entries.push(entry);
  }
  return text;
}
// (a script a mend names in the copy's form, `core/scripts/x.mjs`, as the folder the check runs in holds it: where that
// folder holds the script as `scripts/x.mjs` and no copy's, as the core's own does, a path the mend names there, since the
// copy's names no file; a project's folder, which holds the copy's, any other and one where the process's folder cannot be
// read are left as written. Only a script the mend has run, by its whole path (`node`, `bash` or `sh` before it, or the
// test for it before the run, `[ -f ` or `Test-Path `), never a file of a project the mend says to edit that lies at
// that path in it; `before` is the text the words follow, of which its end is read)
const SCRIPTS = path.dirname(fileURLToPath(import.meta.url));
const COPIED = /(?<=[\s(`'"](?:node|bash|sh|\[\s+-f|Test-Path)\s+["'`]?)core\/scripts\/([\w.-]+\.(?:mjs|cjs|js|sh))(?![\w-])/gu;
function copied(words, before = "") {
  let folder;
  try { folder = process.cwd(); } catch { return words; }
  const there = (...names) => fs.existsSync(path.join(folder, ...names));
  // (the folder's `scripts` is the core running here, not a project's own folder of that name beside a copy kept elsewhere)
  const mine = file => { try { return fs.realpathSync(path.join(folder, "scripts", file)) === fs.realpathSync(path.join(SCRIPTS, file)); } catch { return false; } };
  const context = ` ${before.slice(-16)}`;
  return (context + words).replace(COPIED, (whole, file, at) => (at >= context.length && there("scripts", file) && !there("core", "scripts", file) && mine(file) ? `scripts/${file}` : whole)).slice(context.length);
}
// (an opener a line starts with, the mark before it or none; and the opener alone)
const OPENED = new RegExp(`^(?:${MARK_FORM})?${OPENER_FORM}`, "u"), OPENER = new RegExp(`^${OPENER_FORM}`, "u");

// (an index of entries, each a mend's words, the last line a text ends with whole for its field, and the field, found by
// that line: `lines`, by the line's length and a hash of it read from its end (fromEnd), the lines of that key, each
// with its words and fields; `lengths`, the lines' lengths; `longest`, the longest. A text is read once from its end,
// up to the longest line, so a lookup costs that at most, however many entries share a mend's words)
function newIndex() { return { lines: new Map(), lengths: new Set(), longest: 0 }; }
// (a polynomial hash of each end of `text` up to `most` characters, read from its last character, its base drawn each
// run so that no text is made to share a line's hash; each passed to `each` with its length, until one returns a value)
const PRIME = 2147483647, BASE = 65537 + randomInt(1 << 20);
function fromEnd(text, most, each) {
  for (let length = 1, hash = 0, pow = 1; length <= most; length++, pow = (pow * BASE) % PRIME) {
    hash = (hash + text.charCodeAt(text.length - length) * pow) % PRIME;
    const found = each(length, hash);
    if (found !== undefined) return found;
  }
  return undefined;
}
function keep(index, words, line, field) {
  const key = fromEnd(line, line.length, (length, hash) => (length === line.length ? `${length} ${hash}` : undefined)) ?? "0 0";
  if (!index.lines.has(key)) index.lines.set(key, new Map());
  const same = index.lines.get(key);
  if (!same.has(line)) same.set(line, new Map());
  same.get(line).set(words, field);
  index.lengths.add(line.length);
  index.longest = Math.max(index.longest, line.length);
}
// (the entry of `index` whose line `said` ends with whole, a "Mend: " right before its words there, the one with the
// longest words, as read from the "Mend: " nearest the text's start; else null)
function find(index, said) {
  let best = null;
  const better = (words, field) => {
    if ((best === null || words.length > best.words.length) && said.startsWith(WORD, said.length - words.length - WORD.length)) best = { words, field };
  };
  fromEnd(said, Math.min(said.length, index.longest), (length, hash) => {
    if (!index.lengths.has(length)) return;
    for (const [line, mends] of index.lines.get(`${length} ${hash}`) ?? []) if (said.endsWith(line)) mends.forEach((field, words) => better(words, field));
  });
  return best;
}

// (the forms a caller may show a tagged text in, each a function of the text that shapes each character by itself or by
// what follows it, so the form of a text ends with the form of its last line: guards.mjs registers its own, asText and
// logged among them; each with its own index of the entries that form changes, in that form, kept as they are recorded)
const shaped = new Map(), entries = [];
/** Registers functions a caller shows a tagged text through (guards.mjs's asText, logged and their like), so a line
 *  shown so still ends with its last line whole, in that form. */
export const shownThrough = (...shapes) => {
  for (const shape of shapes) {
    if (shaped.has(shape)) continue;
    const index = newIndex();
    for (const entry of entries) keepShaped(index, shape, entry);
    shaped.set(shape, index);
  }
};
// (an entry kept in a form's index only where the form changes its words or its line: one it leaves as it stands, the
// index of the text as written finds first (ownEnd), so it would be found there before this index was read)
function keepShaped(index, shape, [words, line, field]) {
  const inForm = [shape(words), shape(line)];
  if (inForm[0] !== words || inForm[1] !== line) keep(index, ...inForm, field);
}

// (the mend a text ends with, its words and its field, where the tag recorded its words after a "Mend: " and the text
// ends with the whole last line of a text the tag wrote with them, read from the "Mend: " nearest the text's start that
// leads to one; else, where it ends with such a line in a form registered (shownThrough), that line's words in that
// form; else null)
function ownEnd(text) {
  const said = String(text ?? "");
  if (!said.includes(WORD)) return null;
  for (const index of [recorded, ...shaped.values()]) {
    const found = find(index, said);
    if (found) return found;
  }
  return null;
}
/** The field of the check's own mend a text ends with (own: its words, each value in it quoted), where the text ends
 *  with the whole last line of a text the tag wrote with that mend, as written or in a form registered
 *  (shownThrough); else null. What stands before that line (a prefix another script adds) is never read, so a
 *  project's text there changes nothing, and whatever words a text ends with, the field is one the check's own code
 *  wrote. */
export function ownMendOf(text) {
  return ownEnd(text)?.field ?? null;
}

/** A caught message the tag wrote, taken apart where a caller passes its mend on as its own: `what`, its words before
 *  the check's own mend, the "." or " " before that mend's "Mend: " left off, and `mend`, that mend's words as the text
 *  shows them (passed on as a value, its field quotes them whole); where it ends with none, the whole text and null.
 *  Never a split of the words at a "Mend: ", which a value they show may hold. */
export function ownParts(text) {
  const said = String(text ?? ""), mend = ownEnd(said)?.words ?? null;
  return mend === null ? { what: said, mend } : { what: said.slice(0, said.length - mend.length - WORD.length).replace(/\.? ?$/u, ""), mend };
}

/** A line as this process writes it under the printer: where it ends with a mend the tag recorded, that mend's words
 *  and then its field (own) each closed by one of the process's marks, a mark before them; any other line, or any line
 *  where there is no mark, as it stands. */
export function marked(line, mark = markOf()) {
  if (!mark) return line;
  // (the mark and the workflow command a line opens with, as opener() of guards.mjs writes them, stay before it)
  const head = line.startsWith(mark) ? mark + (OPENER.exec(line.slice(mark.length))?.[0] ?? "") : "";
  const end = line.endsWith("\r") ? "\r" : "", text = line.slice(head.length, line.length - end.length);
  const said = text.includes(mark) ? null : ownEnd(text);
  return said === null ? line : `${head}${text.slice(0, text.length - said.words.length - WORD.length)}${mark}${WORD}${said.words}${mark}${said.field}${mark}${end}`;
}

/** Each mend's field a line holds as marked() writes it, in order, and the line with the marks and fields taken off,
 *  each mend's words left as written; `parts`, each field with the text before it and its mend's words, and `rest`,
 *  what follows the last, for a printer below another that passes each field on as it stands (printer.mjs). */
export function fields(line, mark) {
  if (!mark) return { mends: [], text: line, parts: [], rest: line };
  const mends = [], parts = [], open = `${mark}${WORD}`;
  let text = "", rest = line;
  for (let at = rest.indexOf(open); at >= 0; at = rest.indexOf(open)) {
    const end = rest.indexOf(mark, at + open.length), close = end < 0 ? -1 : rest.indexOf(mark, end + mark.length);
    if (close < 0) break;
    const before = rest.slice(0, at), words = rest.slice(at + open.length, end), field = rest.slice(end + mark.length, close);
    mends.push(field);
    parts.push({ before, words, field });
    text += before + WORD + words;
    rest = rest.slice(close + mark.length);
  }
  return { mends, text: text + rest, parts, rest };
}

// Under the printer, each line this process writes to its output or its errors goes as marked() writes it, save to a
// stream that is a file: the printer hands a file to its program as the program's own and reads nothing written there,
// so no mark is taken off it, and the line goes as written.
/** Whether the stream `fd` names is a regular file (a step's "> file", $GITHUB_ENV), which the printer never reads. */
export const isFile = fd => { try { return fs.fstatSync(fd).isFile(); } catch { return false; } };
const mark = markOf();
if (mark) {
  for (const stream of [process.stdout, process.stderr]) {
    if (isFile(stream.fd)) continue;
    const write = stream.write.bind(stream);
    stream.write = (chunk, ...rest) => write(typeof chunk === "string" || Buffer.isBuffer(chunk)
      ? String(chunk).split("\n").map(l => marked(l, mark)).join("\n") : chunk, ...rest);
  }
}
