// The trial's record of taking the core (#1113; core-changes/releases.md, "Taking the core is measured at each release"):
// what release.mjs --trial takes of what adoption.mjs (beside this file) printed for the commit tried, the record's
// numbers, their form and what they say. A record of a day from ADOPTION_SINCE on holds them, so a trial cannot leave
// the measure out; one written before then holds none and is read as it stands. Node's own modules and own-read.mjs
// beside it.
// Last line: yes
// Done: refuse a missing or malformed adoption answer or one for another commit, and reject a trial record missing
// required adoption evidence or holding it in an invalid form.
import path from "node:path";
import { ANSWER, MEASURES, growthSaid, unmeasured } from "./adoption.mjs";
import { ownText } from "./own-read.mjs";
import { own as ownMend } from "./own-mend.mjs";

export const ADOPTION_SINCE = "2026-12-12";
const RUN = sha => `\`node scripts/adoption.mjs --at ${sha} > <a file outside every repository>\`, from a clone of the core`;

// The arguments of release.mjs --trial after the commit, with `--adoption <file>` taken out: { rest, file }, or { why }
// where it is given twice or with no file.
export function adoptionIn(args) {
  const rest = [];
  let file;
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== "--adoption") { rest.push(args[i]); continue; }
    if (file !== undefined || args[i + 1] === undefined) return { why: "--trial takes one `--adoption <the file adoption.mjs wrote>`" };
    file = args[++i];
  }
  return { rest, file };
}

const measuresFormed = list => Array.isArray(list) && new Set(list).size === list.length && list.every(m => MEASURES.includes(m));
const coverageFormed = a => a.uncompared === undefined || (measuresFormed(a.uncompared)
  && a.uncompared.every(m => !a.grew.includes(m)) && unmeasured(a).every(m => a.uncompared.includes(m)));
// Whether `a` holds the numbers in their form: the verdict (null where none was printed), the seconds, the bytes (null
// where uncounted), and what it stood beside with what grew past it. Legacy records omit comparison coverage.
const numbersFormed = a => a !== null && typeof a === "object" && !Array.isArray(a)
  && (a.verdict === null || (typeof a.verdict === "string" && a.verdict.startsWith("attached: ")))
  && typeof a.seconds === "number" && Number.isFinite(a.seconds) && a.seconds >= 0
  && (a.bytes === null || (Number.isInteger(a.bytes) && a.bytes > 0))
  && (a.beside === null ? a.grew === null && a.uncompared === undefined
    : typeof a.beside === "string" && a.beside !== "" && measuresFormed(a.grew) && coverageFormed(a));

// What adoption.mjs printed, `text`, read for the commit `sha`: its last line ANSWER's, as { adoption } (the record's
// numbers), or { why } it is none.
export function adoptionAnswerOf(text, sha) {
  const line = String(text).split("\n").map(l => l.trimEnd()).filter(l => l.startsWith(ANSWER)).at(-1);
  let a = null;
  try { a = JSON.parse(line.slice(ANSWER.length)); } catch { /* (none, or not read) */ }
  if (!numbersFormed(a) || typeof a.commit !== "string") return { why: `holds no line \`${ANSWER}\` as adoption.mjs prints it` };
  if (a.commit !== sha) return { why: `measures ${a.commit.slice(0, 7)}, not the commit tried, ${sha.slice(0, 7)}` };
  const { verdict, seconds, bytes, beside, grew, uncompared } = a;
  return { adoption: { verdict, seconds, bytes, beside, grew, ...(uncompared === undefined ? {} : { uncompared }) } };
}

// The record's numbers from the file given with --adoption: { adoption }, or { why } it is none, so no trial is recorded
// that never took the measure.
export function adoptionOf(file, sha) {
  if (file === undefined) return { why: ownMend`--trial was given no --adoption, so the trial would record no measure of taking the core. Mend: run ${RUN(sha)}, and give that file with \`--adoption <the file>\`` };
  const text = ownText(file, { root: path.dirname(file) });
  const got = text === null ? { why: "cannot be read" } : adoptionAnswerOf(text, sha);
  return got.why ? { why: ownMend`${file}, given with --adoption, ${got.why}. Mend: run ${RUN(sha)}, and give that file` } : got;
}

// Whether a record holds the numbers in their form, or, written before ADOPTION_SINCE, none.
export const adoptionFormed = r => (r.adoption === undefined ? String(r.day) < ADOPTION_SINCE : numbersFormed(r.adoption));

// What a record in its form says of taking the core, "" where it holds no numbers.
export function adoptionSaid(r) {
  const a = r.adoption;
  if (a === undefined) return "";
  const growth = names => `${a.uncompared === undefined ? `growth was recorded in ${names}` : `${names} grew`}, to be named to the owner with this release`;
  const stood = a.beside === null ? "with no release before it to stand beside" : `beside ${a.beside}, ${growthSaid(a, growth)}`;
  return `Taking the core at ${r.commit.slice(0, 7)}: ${a.verdict ?? "no verdict"} in ${a.seconds} s from an empty repository, a builder reading ${a.bytes ?? "an uncounted number of"} bytes at its start, ${stood}.`;
}
