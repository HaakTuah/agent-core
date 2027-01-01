// What every check of the core does with what a project's own files, or a pull request, shape before it uses it
// (floor rule 5, in floor/topics/input.md): a path a config or manifest names is read only inside the project, a file
// is read only where its real place, its links followed, lies inside the project, and a name or line from the project
// is printed to a workflow's log as one line of plain text, never as a command GitHub Actions acts on. Node's own
// modules only.
//
// A known limit: a file's real place is the system's answer (realpathSync.native); where the system cannot give one,
// as some drives on Windows cannot (a RAM disk, a virtual file system), every path there reads as leading out, so a
// check refuses what it would read rather than read it unchecked. And on Windows, which folds a `.` or `..` in a path by
// its spelling, a path whose `.` or `..` stands after a part that does not (`missing\.\x`) stays where its spelling says,
// yet reads here as neither inside nor outside: it is refused where a check asks either, never let through.
//
//   import { inProject, leadsOut, logged } from "./guards.mjs";
import fs from "node:fs";
import path from "node:path";
import { MARK, isFile, markOf, own, shownThrough } from "./own-mend.mjs";

/** Whether `p`, a path a project's file names, stays inside the project: a non-empty string with no control character,
 *  not rooted (no leading "/" or "\", no drive), and no ".." part that leads above where it starts. "./x" and "a/../b"
 *  stay inside. */
export function inProject(p) {
  if (typeof p !== "string" || p === "" || /[\u0000-\u001f\u007f]/u.test(p)) return false;
  const s = p.replace(/\\/gu, "/");
  if (s.startsWith("/") || /^[A-Za-z]:/u.test(s)) return false;
  const n = path.posix.normalize(s);
  return n !== ".." && !n.startsWith("../");
}

/** Whether a path named inside the folder it is run from leads out of it through a link; one named outside it is the
 *  caller's own choice, and reads as it is. */
export const linkedOut = at => {
  const rel = path.relative(process.cwd(), path.resolve(at));
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel) && leadsOut(".", at);
};

/** A path from the folder it is run from, as written: never folded as node folds it (path.resolve, path.join), which
 *  would take a `..` after a link as the folder before it where the system takes it as the one the link reached. A
 *  drive's path with no folder after the drive ("C:x", on Windows) is read from that drive's own folder. */
export const unfolded = at => {
  if (path.isAbsolute(at)) return at;
  const { root } = path.parse(at);
  return `${root ? path.resolve(root) : process.cwd()}${path.sep}${at.slice(root.length)}`;
};

/** Whether the file or folder at `at`, every link on its way followed, lies outside the folder `root` (its own real
 *  place): where `at` does not stand yet, the nearest folder above it that does is read, so a file about to be written
 *  under a linked folder leads out too; a link that leads nowhere counts as leading out, and so does a path whose `..`
 *  or `.` stands after a part that does not, which a write that makes its folders could follow anywhere. `at` is read
 *  as written (unfolded), so a `..` after a link leads where a read of `at` leads. */
export const leadsOut = (root, at) => placed(root, at) !== "in";

/** Whether `at` surely lies outside `root`, as leadsOut reads it: its real place, or that of the nearest folder above it
 *  that stands, is outside root's. Not leadsOut's opposite: a link that leads nowhere, a `.` or `..` after a part that
 *  does not stand, and a root with no real place are neither inside nor outside, so a check that allows only what lies
 *  outside the project asks this, and refuses them. */
export const liesOutside = (root, at) => placed(root, at) === "out";

// (where `at` lies against `root`: "in", "out", or "unsure" where it cannot be told)
function placed(root, at) {
  let top;
  // (the system's own realpath, which reads a `..` after a link from the folder the link reached, as a read does)
  try { top = fs.realpathSync.native(root); } catch { return "unsure"; }
  // (with no separator at its end, which would have a link that leads nowhere read as a folder that is not there)
  let p = unfolded(at);
  for (const { root: drive } = path.parse(p); p.length > drive.length && (p.endsWith(path.sep) || p.endsWith("/"));) p = p.slice(0, -1);
  for (;;) {
    let real;
    try { real = fs.realpathSync.native(p); } catch {
      let found;
      try { found = fs.lstatSync(p, { throwIfNoEntry: false }); } catch { found = undefined; }
      if (found?.isSymbolicLink() || [".", ".."].includes(path.basename(p))) return "unsure";
      const up = path.dirname(p);
      if (up === p) return "unsure";
      p = up;
      continue;
    }
    const rel = path.relative(top, real);
    return rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel) ? "out" : "in";
  }
}

/** The first link on the way to `at`, as written from the folder it is run from, `at` itself included; null where none
 *  stands there: for a refusal that names the link to mend. */
export const firstLink = at => {
  const parts = String(at).split(process.platform === "win32" ? /[\\/]/u : "/");
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join(path.sep);
    if (!p || p === "." || p === "..") continue;
    let found;
    try { found = fs.lstatSync(p, { throwIfNoEntry: false }); } catch { return null; }
    if (!found) return null;
    if (found.isSymbolicLink()) return p;
  }
  return null;
};

/** Text with every control character and line separator shown as "?": on one line, and, where it changes nothing,
 *  text that held none. */
export const oneLine = text => String(text).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]/gu, "?");

/** Text with each control character and format character written as an escape ("\u{AD}"), so what a line shows is
 *  what it holds. A tab is kept, and so are the two joiners some scripts spell words with (U+200C, U+200D: a Persian
 *  name's, an emoji's), which markers() reads through. */
export const visible = text => String(text).replace(/(?![\t\u200c\u200d])[\p{Cc}\p{Cf}]/gu, c => `\\u{${c.codePointAt(0).toString(16).toUpperCase()}}`);

/** Text for a line of a step's log, read there as text alone (#1348): on one line (oneLine), every other control and
 *  format character an escape (visible), each "::" and "##[" a workflow command opens broken as ": :" and "# #[", also
 *  with only characters beyond ASCII between their marks. */
export const asText = text => visible(oneLine(text)).replace(/:(?=[^\u0000-\u007f]*:)/gu, ": ").replace(/#(?=[^\u0000-\u007f]*#[^\u0000-\u007f]*\[)/gu, "# ");

// The mark the printer gives the program it runs (own-mend.mjs, where it stands with the check's own mend it marks, and
// what it proves): a script writes each of the core's own workflow commands behind it (opener); with no printer above
// it, there is none, and the command is written bare. No program a script that loads own-mend.mjs starts holds it unless
// handed it (withMark); where it does not hold, own-mend.mjs says.
export { MARK, markOf, withMark } from "./own-mend.mjs";
/** An environment without the mark, for a program that runs code the core did not write (a restore, an install), where
 *  the environment given is not this process's own, which never holds it. */
export const withoutMark = (env = process.env) => { const { [MARK]: _mark, ...rest } = env; return rest; };
/** The opener of one of the core's own workflow commands ("::warning::" and its like), behind this process's mark. */
export const opener = kind => `${markOf()}::${kind}::`;

// The local guard receives the same report directly. Conflicting reports give the full set.
export let localReport;

/** Once per failed run, give the printer the check's own rule keys. An empty list means no rule fired.
 *  Where any firing is unknown, leave the report out so the printer gives the check's full set. */
export function reportRules(keys) {
  const report = JSON.stringify([...new Set(keys)]);
  if (!markOf()) localReport = localReport === undefined ? report : null;
  else if (!isFile(2)) console.error(opener("rules") + report);
}

/** Text with the user and password of every address in it cut out, up to the last "@" before the address's path
 *  ("git+https://user:pass@host/x" as "git+https://host/x"), so a sign-in a project's file holds in an address is not
 *  printed (floor rule 1). Read as the URL standard reads an address's authority: after one of its special schemes
 *  (http, https, ws, wss, ftp; file) and any slashes, either way, none among them ("https:u@host", "https:\\u@host";
 *  file's one or more, since a file's address with none is a path, "file:../@scope/x"), up to a slash, a backslash but
 *  before a quote, "?" or "#"; after any other scheme and "//", up to a slash, "?" or "#", a backslash included; a tab or
 *  a line's break in the scheme or among the slashes dropped, as the standard drops it. So a sign-in may hold a quote (as JSON writes it
 *  too, '\\"'). In a line of text (noSignIn) it ends at a space, a tab or a line's break too, so the words after an
 *  address, a failure's mend among them, are never cut with it; a value printed on its own (noSignInWhole, quotedAlone,
 *  loggedAlone) is cut whole, its spaces and breaks included, and a value that runs from an address to a later "@"
 *  loses what lies between: only more is cut.
 *  Kept as they are: a user that is "git" alone, which signs in with nothing, and an image's digest, "sha256:" and
 *  32 hex digits or more, a letter among them, with no path after them ("docker://x@sha256:…"), never a host of that
 *  name and a port.
 *  Not cut: an address of another scheme with no "//" after it, which holds no sign-in ("npm:name@1", npm's alias, and
 *  a drive's path, "C:\\me@x", "C:/me@x"; "C://me@x" reads as one and loses "me@"); a sign-in holding what ends it
 *  ('https:\\"u:p@h' among them, read as no address); and, in a line
 *  of text, a sign-in holding a space, a tab or a line's break.
 *  A scheme is read back from each ":" to where its letters start, its slashes forward, and each authority's end and
 *  last "@" are found once, however many addresses start inside it: a long text is read in a few passes, by hand where
 *  a pattern would run deep. */
const SPECIAL = new Set(["http", "https", "ws", "wss", "ftp", "file"]);
const letter = c => (c >= 97 && c <= 122) || (c >= 65 && c <= 90);
const ofScheme = c => letter(c) || (c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46; // (a letter, digit, "+", "-" or ".")
const dropped = c => c === 9 || c === 10 || c === 13; // (a tab or a line's break, which the URL standard drops)
// (where the `count`th letter back from `colon` stands, breaks not counted, and where the part it stands in starts: after
// the nearest tab or line's break before it, or at `start`)
function partOf(text, start, colon, count) {
  let at = colon;
  for (; count > 0; at--) if (!dropped(text.charCodeAt(at - 1))) count--;
  let from = at;
  while (from > start && !dropped(text.charCodeAt(from - 1))) from--;
  return { at, from };
}
// (the schemes that end at the ":" at `colon`, tabs and line breaks in it dropped, as the URL standard drops them: a
// special one where its letters start their part of the run (the run, or the text after a break in it, since a word
// before a break is no part of an address in a line of text) or follow only signs that are no letter there ("1https",
// "-https", never "git+https" or "-ab-https"); and beside it one that is not special, read from the run's first letter,
// past any sign before it ("-ab-https" as "ab-https"), or from where a letter follows a break in it ("git+\nhttps",
// "h\nttps"), as the URL standard reads it from the word's start or a line's: "" where none is. Each name is the end of
// the run, so at most one is special, since no special scheme's name ends another's ("ws" is no ending of "wss"): one
// added to SPECIAL, and to specialIn's pattern, is checked for that first. Of the run whole, its first
// part after a break and its last, one is not wherever two of them are read; every scheme not special cuts the same)
function schemeBefore(text, colon) {
  let start = colon, first = -1, last = -1;
  for (let c; start > 0 && (ofScheme(c = text.charCodeAt(start - 1)) || dropped(c)); start--) {
    if (dropped(c) && letter(text.charCodeAt(start))) { first = start; if (last < 0) last = start; }
  }
  while (start < colon && dropped(text.charCodeAt(start))) start++;
  const named = from => text.slice(from, colon).replace(/[\t\n\r]/gu, "").toLowerCase();
  const special = specialIn(text, start, colon, named(start));
  let lead = start;
  while (lead < colon && !letter(text.charCodeAt(lead))) lead++;
  const other = [lead < colon ? lead : -1, first, last].filter(at => at >= 0).map(named)
    .find(name => name !== special) ?? "";
  return special && other ? [special, other] : [special || other];
}
// (the special scheme the run from `start` to `colon`, read as `name`, ends in, where no letter stands before its
// letters in their part of the run, only signs or nothing: "" where none does)
function specialIn(text, start, colon, name) {
  const special = /(https?|wss?|ftp|file)$/u.exec(name)?.[1] ?? "";
  if (!special) return "";
  const { at, from } = partOf(text, start, colon, special.length);
  return /[a-z]/iu.test(text.slice(from, at)) ? "" : special;
}
// (where the slashes after the ":" at `colon` end, and how many they are: a backslash counted for a special scheme alone,
// and never one before a quote)
function slashesAfter(text, colon, special) {
  let from = colon + 1, slashes = 0;
  for (; ; from++) {
    const c = text.charCodeAt(from);
    if (c === 47 || (special && c === 92 && text.charCodeAt(from + 1) !== 34)) slashes++;
    else if (!dropped(c)) return { from, slashes };
  }
}
// (the address a scheme `name` that ends at the ":" at `colon` starts: its kind and where its authority starts, or null)
function addressAt(text, colon, name) {
  const kind = SPECIAL.has(name) ? "special" : "other";
  if (!name) return null;
  const { from, slashes } = slashesAfter(text, colon, kind === "special");
  return slashes >= (kind === "other" ? 2 : name === "file" ? 1 : 0) ? { kind, from } : null;
}
const DIGEST = /sha\d+:(?=\d*[a-f])[a-f\d]{32,}(?![a-f\d/\\?#])/iuy; // (a hex letter in it, so no port of digits alone)
// (the last "@" in text from `floor` to `end` that is no image's digest's, or -1)
const lastSignInAt = (text, floor, end) => {
  for (let at = end - 1; at >= floor; at--) {
    if (text.charCodeAt(at) !== 64) continue;
    DIGEST.lastIndex = at + 1;
    if (!DIGEST.test(text)) return at;
  }
  return -1;
};
// (the "@" that ends the sign-in of an address of one kind whose authority starts at `from`, or -1: an authority not
// read yet is read once, where it ends and its last "@", and kept in `authority` for every address that starts in it)
function signInAt(text, { from }, authority, end) {
  if (from > authority.end) {
    end.lastIndex = from;
    authority.end = end.exec(text)?.index ?? text.length;
    authority.at = lastSignInAt(text, from, authority.end);
  }
  return authority.at < from ? -1 : authority.at;
}
// (a cut ending at `stops` too, `mark` written where each sign-in stood)
const cutBy = (stops, mark = "") => text => {
  text = String(text);
  const ends = { special: new RegExp(String.raw`[/?#${stops}]|\\(?!")`, "gu"), other: new RegExp(`[/?#${stops}]`, "gu") };
  const seen = { special: { end: -1, at: -1 }, other: { end: -1, at: -1 } };
  let out = "", copied = 0;
  for (let colon = text.indexOf(":"); colon !== -1; colon = text.indexOf(":", colon + 1)) {
    let cut = null; // (of the readings of the scheme, the one whose sign-in reaches furthest)
    for (const name of schemeBefore(text, colon)) {
      const address = addressAt(text, colon, name);
      const at = address ? signInAt(text, address, seen[address.kind], ends[address.kind]) : -1;
      if (at >= 0 && (!cut || at > cut.at)) cut = { from: address.from, at };
    }
    if (!cut) continue;
    if (text.slice(cut.from, cut.at) !== "git") { out += text.slice(copied, cut.from) + mark; copied = cut.at + 1; }
    colon = cut.at;
  }
  return out + text.slice(copied);
};
export const noSignIn = cutBy(String.raw`\s`);
export const noSignInWhole = cutBy("");

/** A value written as JSON with each of its texts and keys cut by noSignInWhole before it is quoted, so a sign-in JSON
 *  would write with an escape ("\\t", "\\n") is cut all the same: undefined where JSON writes nothing. */
export const quotedAlone = value => JSON.stringify(value, (key, part) => {
  if (typeof part === "string") return noSignInWhole(part);
  if (part === null || typeof part !== "object" || Array.isArray(part)) return part;
  return Object.fromEntries(Object.entries(part).map(([name, inner]) => [noSignInWhole(name), inner]));
});

/** Text from a project, made safe to print on one line of a workflow's log: any address's sign-in cut out (noSignIn),
 *  "%", a carriage return and a line feed escaped as GitHub documents a command's data is (%25, %0D, %0A), any other
 *  control character of ASCII or line separator shown as "?", every other control or format character as an escape, and
 *  a command's marks broken (asText). */
export const logged = text => asText(noSignIn(text).replace(/%/gu, "%25").replace(/\r/gu, "%0D").replace(/\n/gu, "%0A"));
// (each a form a caller shows a tagged text in, so its line keeps its own mend: own-mend.mjs, shownThrough)
shownThrough(oneLine, visible, asText, logged);
/** A value printed to the log on its own (a failure's message, a name), its sign-in cut whole (noSignInWhole), then as
 *  logged. A sign-in may hold a mend's marker (". Mend: "), as a password may, and the URL standard reads one from an
 *  address to a later "@" all the same where the words between are a message's mend ("https://example.invalid. Mend:
 *  install @scope/x"), so neither can be told from the other and both are cut. Where the cut took the mend so, "[cut]"
 *  stands where it cut and a mend of its own stands in for the one taken, saying what to do, then what was cut. */
const MEND = ". Mend: ", CUT = "[cut]", mends = text => text.split(MEND).length, marked = cutBy("", CUT);
const CUT_SAID = `the words from an address to a later "@" may hold a sign-in, so they were cut where "${CUT}" stands, \
the message's own mend with them`;
// (the value cut whole, with "[cut]" where it cut wherever the cut took a mend, and whether it did)
const cutAlone = value => {
  const text = String(value), cut = noSignInWhole(text);
  return mends(cut) === mends(text) ? { cut, took: false } : { cut: marked(text), took: true };
};
export const loggedAlone = value => {
  const { cut, took } = cutAlone(value);
  return logged(took ? own`${cut}. Mend: take any user or password out of each address cut at "${CUT}" where the \
project's files write it with one, and run the check again; where they write none, read this message's own mend in the \
check's script, found by its words before the address: ${CUT_SAID}` : cut);
};
/** Text that holds no mend's marker: each word "mend" in any case that something may show as a colon after, spaced or
 *  not, written with the word in quotes ('"Mend": '), again until none is left, so a failure's line that shows it holds
 *  one mend, the check's own (mend.mjs). The word is read as it shows (markers()), the text itself shown as written: a
 *  letter in its compatibility form (fullwidth or styled), what shows as nothing and combining marks left out, and in
 *  each letter's place any character beyond ASCII but a blank, a quote or a bracket, which may show as it in some
 *  script, style or font. What stands after the word, past the vowel's signs on its last letter, which are read with
 *  it, marks it, read as written, by its class, never by a list of the
 *  shapes a colon may take: ":"; after a word with a Latin letter, any character beyond ASCII but a quote or bracket;
 *  after any other, any of those but a letter that carries the word on, of the kind and the script of its last (with
 *  case or without, written left to right or right to left), save the few colons their scripts class as a letter or a
 *  vowel's sign, which no class tells apart, so named (DRAWN_AS_COLON). A word in letters written right to left alone is read past a number after
 *  it, which a line shows on its other side, and, where it ends a word, is marked as well by what stands before it, past
 *  blanks, where that stands in a run the line shows right to left, so shown on its right. A word of its own: one in its
 *  own letters where no ASCII letter, digit or "_" stands before it as written ("amend:" is none), nor the two letters
 *  that case folding reads as ASCII ones, "ſ" and the Kelvin sign, while any other character beyond ASCII there counts
 *  as none, a styled letter or digit too, and so does the last of an escape logged() writes (%0A, %0D, %25, in either
 *  case), since the log reads it as a line's break or a "%"; one with a letter beyond ASCII, where no letter, nonspacing
 *  mark or digit of any script stands before it either, so the tail of a longer word is none; and one right after a word
 *  quoted so. */
const LETTERS = [..."mend"].map(c => `(?:${c}|[^\\u0000-\\u007f\\s\\u2800\\p{Ps}\\p{Pe}\\p{Pi}\\p{Pf}])`).join("");
const WORDS = new RegExp(`(?=(${LETTERS}))`, "giu");
const ENDS_WORD = /[A-Za-z0-9_]$/iu, ESCAPE_ENDS = /(?:%0[AD]|%25)$/iu, OWN = /^mend$/iu, SHOWS_AS_NOTHING = /^\p{Default_Ignorable_Code_Point}$/u;
const ASCII_FORM = /^[A-Za-z0-9_:]$/u, COMBINING = /^\p{M}$/u, NONSPACING = /^[\p{Mn}\p{Me}]$/u, BLANK = /^[\s⠀]$/u;
const LETTER = /^[\p{Lu}\p{Ll}\p{Lt}\p{Lo}\p{N}]$/u, SPACING = /^\p{Mc}$/u, CASED = /^[\p{Lu}\p{Ll}\p{Lt}]$/u, ANY_LETTER = /^\p{L}$/u, LATIN = /^\p{Script=Latin}$/u;
// (the code points Unicode keeps for scripts written right to left, whose letters a line shows in the other order)
const RTL = /^[֐-ࣿיִ-﷿ﹰ-﻿\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]$/u;
// (the character of the text at `i`, and the one that ends at `i`, a pair of units each where it is one)
const charAt = (text, i) => (i < text.length ? String.fromCodePoint(text.codePointAt(i)) : "");
const charBefore = (text, i) => text.slice(i - (i > 1 && /[\uDC00-\uDFFF]/u.test(text[i - 1]) && /[\uD800-\uDBFF]/u.test(text[i - 2]) ? 2 : 1), i);
// (where the text runs on from `i` past what `skip` passes over, and back from it)
const forward = (text, i, skip) => { let c; while (i < text.length && skip.test(c = charAt(text, i))) i += c.length; return i; };
const backward = (text, i, skip) => { let c; while (i > 0 && skip.test(c = charBefore(text, i))) i -= c.length; return i; };
const ON_LETTER = { test: c => NONSPACING.test(c) || SHOWS_AS_NOTHING.test(c) }, PAST = { test: c => BLANK.test(c) || SHOWS_AS_NOTHING.test(c) };
// (whether `c`, after the letter `on`, carries a word written in it on: a letter (but a modifier letter, which may be drawn
// as a mark) or a digit of its kind (with case or without, written left to right or right to left) and of its script's
// range (the 256 code points it stands in, or the scripts of Chinese, Japanese and Korean, written together, as one), or a
// spacing mark of the block it stands in, as a vowel's sign is, but in those three; and whether `c`, beside a word whose
// letter next to it is `on`, may show as a colon there, a quote or bracket never: see unmarked())
const EAST_ASIAN = /^[\u1100-\u11FF\u2E80-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF\u{1AFF0}-\u{1B16F}\u{20000}-\u{3FFFF}]$/u;
const QUOTE = /^[\p{Ps}\p{Pe}\p{Pi}\p{Pf}]$/u;
const kind = c => (CASED.test(c) ? 1 : 0) + (RTL.test(c) ? 2 : 0);
const range = c => (EAST_ASIAN.test(c) ? -1 : c.codePointAt(0) >> 8);
// (the colons that their scripts class as a letter or a vowel's sign, which no class tells apart from one, so named:
// the visargas of the scripts of India and South-East Asia, Tibetan's rnam bcad and Tifinagh's yah)
const DRAWN_AS_COLON = new Set([0x0903, 0x0983, 0x0A03, 0x0A83, 0x0B03, 0x0C03, 0x0C83, 0x0D03, 0x0D83, 0x0F7F, 0x1038, 0x17C7, 0x2D42, 0xA881, 0xAAF5,
  0x11002, 0x11082, 0x11182, 0x11303, 0x11445, 0x114C1, 0x115BE, 0x1163E, 0x116AC, 0x11838, 0x119DF, 0x11A39, 0x11C3E, 0x11D96]);
const carries = (c, on) => !DRAWN_AS_COLON.has(c.codePointAt(0)) && (LETTER.test(c) ? kind(c) === kind(on) && range(c) === range(on)
  : SPACING.test(c) && !EAST_ASIAN.test(c) && c.codePointAt(0) >> 7 === on.codePointAt(0) >> 7);
const marks = (c, latin, on) => c === ":" || (c > "\u007f" && !QUOTE.test(c) && (latin || !carries(c, on)));
// (a word in letters written right to left alone, and what a line shows beside such a word: past blanks, digits and the
// signs that join a number (a sign, "%", "#", "$", and "," "." "/" before a digit), which a line shows on the word's
// other side, so the mark after them may show right beside it; for each position of the text, where that run from it
// ends, worked out once for the text, from its end, so no word costs a rescan)
const rightToLeft = word => [...word].filter(c => !COMBINING.test(c) && !SHOWS_AS_NOTHING.test(c)).every(c => RTL.test(c));
const NUMBER = /^[\p{N}#$%+-]$/u, JOINS = /^[,./]$/u, DIGIT = /^\p{N}$/u;
function numberRuns(text) {
  const ends = new Int32Array(text.length + 1).fill(text.length), starts = [];
  for (let i = 0; i < text.length; i += charAt(text, i).length) starts.push(i);
  for (let k = starts.length - 1; k >= 0; k--) {
    const i = starts[k], c = charAt(text, i), next = i + c.length;
    ends[i] = PAST.test(c) || NUMBER.test(c) || (JOINS.test(c) && DIGIT.test(charAt(text, next))) ? ends[next] : i;
  }
  return ends;
}
// (whether a word starts at `at` of the text as written: for the word in its own letters, where no ASCII letter, digit
// or "_" stands before it, save as the last of an escape; for one with a letter beyond ASCII, where no letter but a
// modifier letter, no digit, nor a spacing mark that carries the letter it stands on on, of any script, does either, save
// as the last of an escape too, what shows as nothing and nonspacing marks passed over to the character they stand on,
// so the tail of a longer word is none)
const wordStarts = (text, at, itsOwn) => {
  const before = text.slice(Math.max(0, at - 3), at);
  if (ENDS_WORD.test(before) && !ESCAPE_ENDS.test(before)) return false;
  if (itsOwn) return true;
  const i = backward(text, at, ON_LETTER), c = charBefore(text, i);
  if (i === 0 || ESCAPE_ENDS.test(text.slice(Math.max(0, i - 3), i))) return true;
  if (!SPACING.test(c)) return !LETTER.test(c);
  const on = backward(text, i - c.length, ON_LETTER);
  return on === 0 || !carries(c, charBefore(text, on));
};
// (whether the word from `start` to `end`, its letters all written right to left, ends a word and is marked by what
// stands before it, past blanks, in a run the line shows right to left: the first letter before that is one of such a
// script, digits and what is no letter passed over; at the text's start, where `ends`; `prior` gives, for a position,
// where the letter nearest before it stands, -1 for none, worked out once for the text, so each word costs no rescan)
function markedBefore(text, start, end, word, ends, prior) {
  const letters = [...word].filter(c => !COMBINING.test(c) && !SHOWS_AS_NOTHING.test(c));
  if (!rightToLeft(word) || /^[\p{L}\p{N}]$/u.test(charAt(text, end))) return false;
  let i = backward(text, start, PAST);
  if (i === 0) return ends;
  let c = charBefore(text, i);
  if (NONSPACING.test(c)) {
    const base = backward(text, i, ON_LETTER);
    if (base > 0 && !BLANK.test(charBefore(text, base))) { i = base; c = charBefore(text, i); }
  }
  if (!marks(c, false, letters[0])) return false;
  const at = prior()[i];
  return at >= 0 && RTL.test(charAt(text, at));
}
// (for each position of the text, where the letter nearest before it starts, -1 for none, in one pass)
function letterBefore(text) {
  const prior = new Int32Array(text.length + 1).fill(-1);
  for (let i = 0; i < text.length;) {
    const c = charAt(text, i), next = i + c.length;
    for (let k = i + 1; k <= next; k++) prior[k] = ANY_LETTER.test(c) ? i : prior[i];
    i = next;
  }
  return prior;
}
// (the text as the word reads when shown: each character whose compatibility form is one ASCII letter, digit, "_" or
// colon read as that one (a fullwidth or styled letter), each that shows as nothing, and each combining mark, left out,
// and where each unit of that reading stands in the text, `at`, one longer than the reading, its last the text's length)
function shadow(text) {
  if (!/[^\u0000-\u007f]/u.test(text)) return { read: text, at: null };
  let read = "", i = 0;
  const at = [];
  for (const c of text) {
    const form = c.normalize("NFKC");
    if (SHOWS_AS_NOTHING.test(c) || COMBINING.test(c)) { /* shows as nothing, or as part of the letter before it */ }
    else if (ASCII_FORM.test(form)) { read += form; at.push(i); }
    else for (let k = 0; k < c.length; k++) { read += c[k]; at.push(i + k); }
    i += c.length;
  }
  at.push(i);
  return { read, at };
}
// (where a word whose last letter as read stands at `last` ends: past its marks, what shows as nothing and the vowel's
// signs of its own block on that letter, which are read with it; and that letter, `on`)
function wordEnd(text, last) {
  const close = forward(text, last + (text.codePointAt(last) > 0xffff ? 2 : 1), ON_LETTER), on = charBefore(text, backward(text, close, ON_LETTER));
  return { on, end: forward(text, close, { test: c => ON_LETTER.test(c) || (SPACING.test(c) && carries(c, on)) }) };
}
/** Where the text holds a mend's marker as it reads when shown, each a [start, end] of the word as written, its marks
 *  (a vowel's sign among them) and what shows as nothing on its last letter included; with `ends`, a word that ends the text, or one in letters
 *  written right to left that starts it, too, which a colon the check writes beside it may mark (unmarkedEnd()). */
export function markers(text, ends = false) {
  const said = String(text), { read, at } = shadow(said), found = [];
  let past = -1, before = null, runs = null;
  const prior = () => (before ??= letterBefore(said)), numberEnd = i => (runs ??= numberRuns(said))[i];
  for (const m of read.matchAll(WORDS)) {
    const start = at ? at[m.index] : m.index, last = at ? at[m.index + m[1].length - 1] : m.index + 3;
    if (start < past || (start !== past && !wordStarts(said, start, OWN.test(m[1])))) continue;
    const { end, on } = wordEnd(said, last), word = said.slice(start, end);
    const latin = [...word].some(c => LATIN.test(c) || /^[A-Za-z]$/u.test(c.normalize("NFKC")));
    const next = rightToLeft(word) ? numberEnd(end) : forward(said, end, PAST), c = next < said.length ? charAt(said, next) : "";
    if (c ? marks(c, latin, on) : ends) found.push([start, end]);
    else if (markedBefore(said, start, end, word, ends, prior)) found.push([start, end]);
    else continue;
    past = end;
  }
  return found;
}
// (the text with each word markers() finds quoted, again until it finds none, since a quote may start a word anew)
function quoted(text, ends) {
  let said = String(text);
  for (let round = 0; round < 8; round++) {
    const found = markers(said, ends);
    if (!found.length) break;
    let out = "", from = 0;
    for (const [start, end] of found) { out += `${said.slice(from, start)}"${said.slice(start, end)}"`; from = end; }
    said = out + said.slice(from);
  }
  return said;
}
export const unmarked = text => quoted(text, false);
/** unmarked(), with a "mend" that ends the text quoted too, for a text shown where the check may write a colon next,
 *  and one in letters written right to left that starts it, which the check's colon before it may mark. */
export const unmarkedEnd = text => quoted(text, true);
/** A message printed inside a failure's line of the caller's, as its cause ("<what failed> (<the cause>). Mend: <the
 *  caller's mend>"): cut as loggedAlone cuts it, saying in words, never in a mend, where the cut took the message's own
 *  mend, and each marker in it written as unmarked() writes it, so the line holds one mend, the caller's. */
export const loggedCause = value => {
  const { cut, took } = cutAlone(value);
  return unmarked(logged(`${cut}${took ? `; ${CUT_SAID}` : ""}`));
};

/** How deep a value read from a project's JSON may nest, in objects and lists, before a check refuses it: far past any
 *  config, manifest or lock file, and short of where reading it, or printing it, would run out of stack. */
export const DEEPEST = 200;

/** Whether a value read from JSON nests deeper than `limit` objects and lists, counted without recursion. */
export function tooDeep(value, limit = DEEPEST) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [v, d] = stack.pop();
    if (!v || typeof v !== "object") continue;
    if (d >= limit) return true;
    for (const x of Object.values(v)) stack.push([x, d + 1]);
  }
  return false;
}

/** A message that may name the project's place on this machine (an error of Node's or git's), with that place written
 *  as "." in every spelling it may take there (as given, made real, with either slash), so the path is the project's. */
export function unrooted(text, root) {
  let real = root;
  try { real = fs.realpathSync(root); } catch { /* (as given) */ }
  const forms = new Set([root, real].filter(Boolean).flatMap(r => [r, r.replace(/\\/gu, "/"), r.replace(/\//gu, "\\")]));
  let out = String(text);
  for (const form of [...forms].sort((a, b) => b.length - a.length)) out = out.split(form).join(".");
  return out;
}

/** Whether `name` names a repository as GitHub writes one, "<owner>/<name>": letters, digits, "_", "." and "-" alone,
 *  and neither part dots alone, so a route built from it reaches that repository's routes and no other. */
export const aRepository = name => typeof name === "string" && /^[\w.-]+\/[\w.-]+$/u.test(name) && name.split("/").every(part => !/^\.+$/u.test(part));

/** Whether `login` is a person's GitHub login: a letter or digit, then up to 38 letters, digits or "-", so a route
 *  built from it reaches that account's routes and no other. */
export const aLogin = login => typeof login === "string" && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/u.test(login);

/** Logins in reports can also name managed accounts and bots. Use aLogin for personal account routes. */
export const recordLogin = s => typeof s === "string" && /^[a-z0-9_-]{1,39}(?:\[bot\])?$/iu.test(s);

/** Whether `sha` is a commit's whole name as GitHub gives it: forty hexadecimal digits, in lower case. */
export const aCommit = sha => typeof sha === "string" && /^[0-9a-f]{40}$/u.test(sha);

/** Whether `ref` is a Git branch name, checked without a subprocess. */
export function aBranch(ref) {
  if (typeof ref !== "string" || ref === "@" || ref.startsWith("-")) return false;
  if (/[\u0000-\u0020\u007f~^:?*\[\\]|\.\.|@\{|\.$/u.test(ref)) return false;
  return ref.split("/").every(part => part && !part.startsWith(".") && !part.endsWith(".lock"));
}

// The runs of backticks of a line, each { at, n, end }: where a code span it opens ends, after the next run of the same
// length, or, where none follows, the end of the run itself, which is then only text. Read once, from the line's end.
export function codeSpans(raw) {
  const runs = [...raw.matchAll(/`+/gu)].map(m => ({ at: m.index, n: m[0].length, end: 0 })), after = new Map();
  for (const run of runs.toReversed()) { run.end = (after.get(run.n) ?? run.at) + run.n; after.set(run.n, run.at); }
  return runs;
}

// For a possible raw HTML block (comments handled separately), the pattern that ends it, or null
// if the line starts no such block. Shared by the manifest and entry readers before package installation.
export function htmlEnd(line) {
  const block = /^ {0,3}<(pre|script|style|textarea)(?=[ \t/>]|$)/iu.exec(line);
  if (block) return new RegExp(`</${block[1]}>`, "iu");
  if (/^ {0,3}<\?/u.test(line)) return /\?>/u;
  if (/^ {0,3}<!\[CDATA\[/u.test(line)) return /\]\]>/u;
  if (/^ {0,3}<![A-Z]/iu.test(line)) return />/u;
  if (/^ {0,3}<\/?[A-Z][\w-]*(?=[ \t/>]|$)/iu.test(line)) return /^[ \t]*$/u;
  return null;
}

export function openingFence(line) {
  const open = /^ {0,3}(`{3,}|~{3,})/u.exec(line);
  if (open?.[1][0] === "`" && line.slice(open[0].length).includes("`")) return null;
  return open?.[1] ?? null;
}

/** The text of a comment or description in Markdown as a reader of it on GitHub sees it: what an HTML comment holds,
 *  and every block of code fenced by ``` or ~~~, left out (each to the end, where it is never closed), and the lines
 *  kept where they stood, so a line hidden from the reader is never read as one said. With `code`, the lines within a
 *  fenced block are kept as they stand, since the reader sees them as code, its fences still left out, so an empty block
 *  keeps nothing. With `comments`, the original comment text is kept on its source lines. */
export function seen(markdown, { code = false, comments = false } = {}) {
  const out = [];
  let fence = null, hidden = false;
  for (const line of String(markdown ?? "").replaceAll("\r\n", "\n").split("\n")) {
    if (fence) {
      const closes = new RegExp(`^ {0,3}${fence[0] === "`" ? "`" : "~"}{${fence.length},}[ \\t]*$`, "u").test(line);
      if (closes) fence = null;
      out.push(code && !closes ? line : "");
      continue;
    }
    const opens = hidden ? null : openingFence(line);
    if (opens) { fence = opens; out.push(""); continue; }
    let rest = line, kept = "";
    while (rest) {
      if (hidden) { const end = rest.indexOf("-->"); if (end < 0) break; rest = rest.slice(end + 3); hidden = false; }
      else { const start = rest.indexOf("<!--"); if (start < 0) { kept += rest; break; } kept += rest.slice(0, start); rest = rest.slice(start + 4); hidden = true; }
    }
    out.push(comments ? line : kept);
  }
  return out.join("\n");
}

/** A reader's refusal of a text, as every parse error the core prints is worded (#1333): the kind of fault and where it
 *  stands, "<kind> at line L, column C" (each from 1), and never a character of the text itself, so a session opens the
 *  file there and the printout holds nothing the file holds. `at` is the fault's offset in `text`, or { line, col }; a
 *  line ends at CRLF, CR or LF, as V8 counts them. */
export function parseFault(kind, text, at) {
  let place = at;
  if (typeof at === "number") {
    const lines = String(text).slice(0, Math.max(0, at)).split(/\r\n|\r|\n/u);
    place = { line: lines.length, col: lines.at(-1).length + 1 };
  }
  return new SyntaxError(place ? `${kind} at line ${place.line}, column ${place.col}` : kind);
}

// (V8's words for a fault of JSON that quote nothing of the text: words, and the marks of JSON's own grammar in quotes)
const JSON_KIND = /^(?:[A-Za-z -]|'[,:{}[\]]')+$/u;
// (V8's own offset, which ends its message where it gives one: a text quoted earlier in the message may hold the same
// words, so only the end is read)
const JSON_AT = /(?: in JSON)? at position (\d+)(?: \(line \d+ column \d+\))?$/u;
// (where V8 names the offending character, and not its offset, the offset is the shortest start of the text that already
// fails other than by ending early: each shorter one is the start of a JSON text, so it parses, or fails at its end;
// sought only in a text of SEEK characters at most, since each step parses a start of it again, about 20 parses of the
// text at SEEK, so a longer text answers in about the time of one parse, its fault's place not given)
export const SEEK = 1 << 20;
function jsonFaultAt(text) {
  const failsWithin = k => {
    try { JSON.parse(text.slice(0, k)); return false; } catch (e) {
      const m = String(e?.message), at = JSON_AT.exec(m);
      return !/^Unexpected end of JSON input/u.test(m) && (!at || Number(at[1]) < k);
    }
  };
  let lo = 1, hi = text.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (failsWithin(mid)) hi = mid; else lo = mid + 1; }
  return lo - 1;
}

/** The JSON value `text` gives, where it is text of at most `bound` characters: { value }, or { problem } saying what is
 *  wrong with `what` (how the script names what it was given: "the sessions given"), its `mend` after it. The fault it
 *  names is parseBounded's, which quotes nothing of the text. */
export function jsonWithin(text, { bound, what, mend }) {
  if (typeof text !== "string" || text.length > bound) return { problem: `${what} are no text, or past ${bound} bytes. ${mend}` };
  try { return { value: parseBounded(text) }; } catch (e) { return { problem: `${what} cannot be read as JSON (${asText(e.message).slice(0, 200)}). ${mend}` }; }
}

/** JSON's text parsed, as JSON.parse parses it, and refused, as text that is no JSON is, where it nests deeper than
 *  DEEPEST: what reads it after, by recursion or by printing it, then never runs out of stack. A text that is no JSON
 *  throws parseFault's form, never V8's own message, which quotes the text. */
export function parseBounded(text) {
  let value;
  try { value = JSON.parse(text); } catch (e) {
    if (!(e instanceof SyntaxError)) throw e;
    const s = String(text), m = String(e.message), at = JSON_AT.exec(m), words = at ? m.slice(0, at.index) : "";
    if (/^Unexpected end of JSON input/u.test(m)) throw parseFault("unexpected end of input", s, s.length);
    const kind = /^Unexpected token/u.test(m) ? "unexpected character" : JSON_KIND.test(words) ? words[0].toLowerCase() + words.slice(1) : "not valid JSON";
    if (!at && s.length > SEEK) throw parseFault(`${kind}, its place not sought in a text past ${SEEK} characters`, s, null);
    throw parseFault(kind, s, at ? Number(at[1]) : jsonFaultAt(s));
  }
  if (tooDeep(value)) throw new SyntaxError(`it nests deeper than ${DEEPEST} objects and lists`);
  return value;
}
