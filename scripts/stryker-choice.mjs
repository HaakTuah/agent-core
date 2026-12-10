// What a run of Stryker measures (#2425): the one place that says it, for stryker.mjs and its plug-in
// (stryker-plugin.mjs), both beside this file. Stryker reads each name it is told as a pattern, in which a character
// may mean more than itself (another file, every file but this one, lines of a file); so which file is measured, and on
// which lines, is never Stryker's to say:
// - Stryker is told each file's name only in an alphabet in which no character means more than itself, and no lines
//   (told);
// - the files and lines the run was told are written beside the run's config (linesOf), and the plug-in compares each
//   file and line with them, as written (chosen): it passes over a part of the code in a file not told, or that
//   touches no line told, and keeps a fault only where its place lies within lines told;
// - a run that ended without Stryker handing the plug-in a file it was told is refused by stryker.mjs (notTaken).
// Last line: yes, the plug-in's comparison (chosen) with the refusal (notTaken); the names Stryker is told only bring
// each file told before that comparison.
// Done: a file told is measured as that file, on the lines told, or the run is refused; no other file is, and no name
// a project holds reaches Stryker with a character that means more than itself there.
// Node's own modules, and own-read.mjs beside it.
import fs from "node:fs";
import path from "node:path";
import { parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";

// A file's name as Stryker is told it: the letters and digits of ASCII and . _ - / as they are, and each other
// character (each unit of one that takes two) as ?, which stands for any one. So told, a name can only be read as
// itself, or as itself and a file whose name differs where it holds the ?.
export const told = file => file.replace(/[^A-Za-z0-9._/-]/g, "?");

// The lines told of each file, as the plug-in reads them: { file: [[first, last], ...] }, from `parts`
// ([{ file, first, last }], mutate.mjs's partsOf) or, where no lines were named (null), each file whole: one run from
// line 1 on (a last line of Infinity is written as null).
export function linesOf(parts, files) {
  const out = new Map(files.map(f => [f, []]));
  for (const { file, first, last } of parts ?? files.map(f => ({ file: f, first: 1, last: Infinity }))) out.get(file)?.push([first, last]);
  return Object.fromEntries(out);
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
