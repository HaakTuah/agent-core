// What a run of Stryker measures (#2425): the one place that says it, for stryker.mjs and its plug-in
// (stryker-plugin.mjs), both beside this file. Stryker reads each name it is told as a pattern, in which a character
// may mean more than itself (another file, every file but this one, lines of a file); so which file is measured, and on
// which lines, is never Stryker's to say:
// - Stryker is told each file's name only in an alphabet in which no character means more than itself, and no lines
//   (told);
// - the files and lines the run was told are written beside the run's config (linesOf), and the plug-in compares each
//   file and line with them, as written (chosen): it passes over a part of the code in a file not told, or that
//   touches no line told, and keeps a fault only where its place lies within lines told;
// - a run told lines of a file in which the lines told and the parser's are not counted alike is refused by
//   stryker.mjs before it starts (miscounted);
// - a run in which Stryker got as far as its plan, ended or stopped, without handing the plug-in a file it was told
//   is refused by stryker.mjs (untaken).
// Last line: yes, the plug-in's comparison (chosen) with the two refusals (miscounted, untaken); the names Stryker is
// told only bring each file told before that comparison.
// Done: a file told is measured as that file, on the lines told, or the run is refused; no other file is, and no name
// a project holds reaches Stryker with a character that means more than itself there.
// Node's own modules, and guards.mjs and own-read.mjs beside it.
import fs from "node:fs";
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";

// The parts named on the command line, the arguments split at their commas, each <file>[:<first>-<last>]: { part, file,
// first, last }, a part with no lines naming every line.
// A file told from "./", as strength.mjs tells it so that none reads as an option, is read as the file's own name: one
// leading "./" is taken off each part.
export const partsOf = args => args.flatMap(a => a.split(",")).filter(Boolean).map(told => {
  const part = told.replace(/^\.\//u, "");
  const m = /^(.+?)(?::(\d+)-(\d+))?$/su.exec(part); // (s: a name may hold a line break)
  return { part, file: m[1], first: Number(m[2] ?? 1), last: Number(m[3] ?? Infinity) };
});

// A file's name as Stryker is told it: the letters and digits of ASCII and . _ - / as they are, and each other
// character (each unit of one that takes two) as ?, which stands for any one. So told, a name can only be read as
// itself, or as itself and a file whose name differs where it holds the ?.
export const told = file => file.replace(/[^A-Za-z0-9._/-]/g, "?");

// The lines told of each file, as the plug-in reads them: { file: [[first, last], ...] }, from `parts`
// ([{ file, first, last }], partsOf) or, where no lines were named (null), each file whole: one run from
// line 1 on (a last line of Infinity is written as null).
export function linesOf(parts, files) {
  const out = new Map(files.map(f => [f, []]));
  for (const { file, first, last } of parts ?? files.map(f => ({ file: f, first: 1, last: Infinity }))) out.get(file)?.push([first, last]);
  return Object.fromEntries(out);
}

// The files told by lines whose lines cannot be compared as told. The lines a run is told are git's, which ends a line
// at LF alone; a place in the code is the parser's, which ends one at each line end the language names: LF, CRLF, a
// lone CR, U+2028 and U+2029. The two count alike in every text that holds none of the last three, and the comparison
// (chosen) is made of such a text alone: what stryker.mjs refuses the run with where `parts` ([{ file, first, last }],
// or null for no lines told) tell lines of a file whose text (`texts`, { file: text }) holds one, or null. A file
// told whole is compared on no line, so it is never refused.
const ODD = /\r(?!\n)|[\u2028\u2029]/u;
export function miscounted(parts, texts) {
  const odd = new Map();
  for (const { file, first, last } of parts ?? []) {
    const end = first > 1 || last !== Infinity ? ODD.exec(texts[file] ?? "") : null;
    if (end) odd.set(file, texts[file].slice(0, end.index).split("\n").length);
  }
  if (!odd.size) return null;
  return {
    what: `the lines told of ${[...odd].map(([f, line]) => `${JSON.stringify(f)} (its line ${line})`).join(", ")} cannot be measured as told: a line there is ended by a lone CR, U+2028 or U+2029, which Stryker counts as a line's end and git, whose lines the run is told, does not`,
    mend: "end each of its lines with LF or CRLF, and write those characters as escapes (\\r, \\u2028, \\u2029) where the code needs them; or tell the file whole, with no lines",
  };
}

// The run's choice, from the lines it was told ({ file: [[first, last], ...] }): whether a file was `told`, and whether
// a place in it (lines from 1, as Babel and the report count them) `touches` a line told or lies `within` them. Each
// file is found by its name as written, never by a property the object was born with.
export function chosen(lines) {
  const of = new Map(Object.entries(lines));
  const some = (file, fits) => of.get(file)?.some(([first, last]) => fits(first, last ?? Infinity)) ?? false;
  return {
    told: file => of.has(file),
    touches: (file, { start, end }) => some(file, (first, last) => start.line <= last && end.line >= first),
    within: (file, { start, end }) => some(file, (first, last) => start.line >= first && end.line <= last),
  };
}

// The files told that Stryker never handed the plug-in, by the names the plug-in wrote in `took`, a line each.
export function notTaken(files, took) {
  const taken = new Set(fs.existsSync(took) ? readOwn(took, { root: path.dirname(took), bound: 64 * MIB }).split("\n").filter(Boolean).map(l => parseBounded(l)) : []);
  return files.filter(f => !taken.has(f));
}

// What stryker.mjs refuses a run with where Stryker never handed the plug-in a file it was told, or null. Asked once
// Stryker has planned its faults, whether the run then ended or was stopped: by then it has read every file it reads.
export function untaken(files, took) {
  const missed = notTaken(files, took);
  if (!missed.length) return null;
  return {
    what: `Stryker read no file named ${missed.map(f => JSON.stringify(f)).join(", ")}, so nothing in ${missed.length > 1 ? "them" : "it"} was measured`,
    mend: "move each out of a folder Stryker never reads (node_modules, .git, .next, .nuxt, .svelte-kit), or name it in letters, digits and . _ - alone (a \\ in a name is never read); where it is so named already, run with the temporary folder (TMPDIR, or TEMP on Windows) at a path of those alone, which Stryker reads as it is written",
  };
}
