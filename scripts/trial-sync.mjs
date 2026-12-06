// The sync's reading in a release's trial on a real project (#1261; core-changes/releases.md, "A release is cut on the owner's word"):
// what pure-sync.mjs --trial printed of each project's sync, against the commit tried, counted in the trial's record
// (release-trial.mjs, beside this file) with the copy each run before the update started from. A reading: it holds no
// cut, since floor rule 8 proves a sync pure only against a release. Node's own modules and own-read.mjs beside it.
import path from "node:path";
import { ownText } from "./own-read.mjs";

// A copy, by the core's release at its pin, `main` for a commit of the core's main that is no release, `unknown` where
// neither could be read: the core's names alone, never a project's.
const FROM = /^(release-\d+|main|unknown)$/;
// The project's main a sync was read against: fetched from its `origin`, the `clone`'s own branch main where the clone
// has no origin, or `unknown` for an answer written before #1394 or none at all.
const MAIN = /^(origin|clone|unknown)$/;
const LINE = "trial answer: ";

// What pure-sync.mjs --trial printed, `text`, read for the commit `sha`: its last line `trial answer: ` and its JSON, as
// { answer: { pure, from, main } }, or { why } it is none, with `none` where the text holds no answer in its form at all.
export function answerOf(text, sha) {
  const line = String(text)
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.startsWith(LINE))
    .at(-1);
  let a = null;
  try {
    a = JSON.parse(line.slice(LINE.length));
  } catch {
    /* (none, or not read) */
  }
  // (an answer that names another commit is refused whatever its form, never counted not proved; one that names none
  // is no answer in its form)
  if (a !== null && typeof a === "object" && Object.hasOwn(a, "commit") && a.commit !== sha)
    return {
      why: `answers for ${String(a.commit).slice(0, 7)}, not the commit tried, ${sha.slice(0, 7)}`,
    };
  if (!formed(a, sha))
    return { none: true, why: `holds no line \`${LINE}\` as pure-sync.mjs --trial prints it` };
  return { answer: { pure: a.pure, from: a.from, main: a.main ?? "unknown" } };
}

// Whether an answer is in its form for the commit `sha`: a verdict, the copy named by the core, and the main read
// against, which an answer written before #1394 leaves out, `origin` or `clone` where it names one.
const formed = (a, sha) =>
  a !== null &&
  typeof a === "object" &&
  a.commit === sha &&
  typeof a.pure === "boolean" &&
  typeof a.from === "string" &&
  FROM.test(a.from) &&
  (!Object.hasOwn(a, "main") ||
    (typeof a.main === "string" && a.main !== "unknown" && MAIN.test(a.main)));

// The arguments of release.mjs --trial after the commit: the runs' files, and the file given with `--sync` after each
// pair, by the pair's index; `files` left odd, so the caller refuses them, where a `--sync` follows no pair, a pair holds
// two, or none is named.
export function syncsIn(args) {
  const files = [],
    syncs = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== "--sync") {
      files.push(args[i]);
      continue;
    }
    const at = files.length / 2 - 1;
    if (!files.length || files.length % 2 || syncs[at] !== undefined || args[i + 1] === undefined)
      return { files: [args[0]], syncs: [] };
    syncs[at] = args[++i];
  }
  return { files, syncs };
}

// Each project's answer, from the files `syncs` names, one for each pair, with `unproved`, why each that holds no
// answer was counted not proved; or `why` the first is none: a pair with no --sync, a file that cannot be read and an
// answer for another commit are refused, so no trial is recorded that never asked the reading; a file that holds no
// answer in its form, as a run that crashed or stopped before its answer leaves it, is counted not proved, so the
// record still stands (#1361, point 18).
export function answersOf(syncs, sha, pairs) {
  const answers = [],
    unproved = [];
  for (let n = 0; n < pairs; n++) {
    const f = syncs[n];
    if (f === undefined)
      return {
        why: `project ${n + 1}'s runs are given with no --sync after them: run \`node <a clone of the core at ${sha.slice(0, 7)}>/scripts/pure-sync.mjs --trial ${sha} > <a file outside every repository>\` in that project's clone with its sync's branch checked out, and give that file with --sync after its pair`,
      };
    const text = ownText(f, { root: path.dirname(f) });
    const got = text === null ? { why: "cannot be read" } : answerOf(text, sha);
    if (got.none) {
      answers.push({ pure: false, from: "unknown", main: "unknown", unproved: true });
      unproved.push(`project ${n + 1}'s sync, counted not proved: ${f} ${got.why}`);
      continue;
    }
    if (!got.answer)
      return {
        why: `${f}, given with --sync for project ${n + 1}, ${got.why}: give the file pure-sync.mjs --trial ${sha} wrote, run from a clone of the core at that commit, in that project's clone with its sync's branch checked out`,
      };
    answers.push(got.answer);
  }
  return { answers, unproved };
}

// The record's counts of the answers: the syncs pure and not, of those not the ones not proved, whose file held no
// answer, the copies the runs before started from, and the project's main each sync was read against (#1394).
export function syncCounts(answers) {
  const copiesFrom = {},
    mainsRead = {};
  for (const { from, main = "unknown" } of answers) {
    copiesFrom[from] = (copiesFrom[from] ?? 0) + 1;
    mainsRead[main] = (mainsRead[main] ?? 0) + 1;
  }
  return {
    syncPure: answers.filter((a) => a.pure).length,
    syncNotPure: answers.filter((a) => !a.pure).length,
    syncUnproved: answers.filter((a) => a.unproved).length,
    copiesFrom,
    mainsRead,
  };
}

// Whether a record's counts of the syncs are in their form: counts, one for each project; the copies and the mains read
// against, each data a record written before it came may leave out, adding up to them where it holds them, each named
// as FROM or MAIN says; the syncs not proved, which a record written before #1361's point 18 leaves out, no more than
// those not pure.
export function syncFormed(r) {
  const counts =
    [r.syncPure, r.syncNotPure].every((n) => Number.isInteger(n) && n >= 0) &&
    r.syncPure + r.syncNotPure === r.projects &&
    (r.syncUnproved === undefined ||
      (Number.isInteger(r.syncUnproved) && r.syncUnproved >= 0 && r.syncUnproved <= r.syncNotPure));
  const tallied = (t, names) =>
    t === undefined ||
    (t !== null &&
      typeof t === "object" &&
      !Array.isArray(t) &&
      Object.entries(t).every(([k, n]) => names.test(k) && Number.isInteger(n) && n > 0) &&
      Object.values(t).reduce((sum, n) => sum + n, 0) === r.syncPure + r.syncNotPure);
  return counts && tallied(r.copiesFrom, FROM) && tallied(r.mainsRead, MAIN);
}

// What a record says of them.
export function syncSaid(r) {
  const from = Object.entries(r.copiesFrom ?? {}).map(
    ([k, n]) =>
      `${n} from ${k === "main" ? "a commit of the core's main that is no release" : k === "unknown" ? "a copy not read" : k}`,
  );
  const main = Object.entries(r.mainsRead ?? {}).map(
    ([k, n]) =>
      `${n} against ${k === "origin" ? "the project's main fetched from the clone's origin" : k === "clone" ? "a clone's own branch main, the clone having no origin" : "a main their reading does not name"}`,
  );
  return `Against the commit tried, as pure-sync.mjs --trial reads it, holding no cut: ${r.syncPure} of the syncs pure, ${r.syncNotPure} not${r.syncUnproved ? `, ${r.syncUnproved} of them not proved, their reading holding no answer` : ""}${from.length ? `; the runs before the update started from the copies their main held, ${from.join(", ")}` : ""}${main.length ? `; the syncs read ${main.join(", ")}` : ""}.`;
}
