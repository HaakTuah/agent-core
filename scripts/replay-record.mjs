// A replay's record, replay.json (#1121), and a blind key: the record written by replay.mjs's --setup or --line into
// the copy's folder (a queue line's, from an issue and a commit, has no pull request and no merge), the key by replay-read.mjs beside the blind packets, both read by replay-read.mjs. Those folders are the
// rebuilding session's or the judge's to write in, so the reader takes either only where each field it reads has its
// shape, and treats any other as not read: the shape is checked here, once, where it enters. Node's own modules alone.

/** A setup's letter. */
export const SETUPS = /^[A-D]$/u;
/** A tool's, a model's or an effort's name. */
export const WORD = /^[A-Za-z][\w.-]{0,39}$/u;
const NUMBER = /^[1-9]\d{0,8}$/u;
const SHA = /^[0-9a-f]{40}$/u;

/** replay.json: what the reading of a replay or a queue line's build needs; `start` the copy's start, its setup's list
 *  committed on the base (replay.mjs's applySetup), the base itself where it has none. */
export const recordOf = r => ({ pr: r.pr ?? null, line: r.line ?? null, issue: r.issue, kind: r.kind ?? null, base: r.base, start: r.start ?? r.base,
  merged: r.merged ?? null, setup: r.setup, tool: r.tool, model: r.model, effort: r.effort ?? null, made: r.made });

/** What names a record's build in its folder, its blind packet and its key: the pull request's number for a replay,
 *  "line-<issue>" for a queue line. */
export const idOf = r => r.pr !== null ? String(r.pr) : `line-${r.line}`;
/** The branch a build is made on in its copy. */
export const branchOf = r => r.pr !== null ? `replay/${r.pr}` : `line/${r.line}`;
/** An id as idOf gives it. */
export const ID = /^(?:line-)?[1-9]\d{0,8}$/u;

const is = (shape, v) => typeof v === "string" && shape.test(v);

/** The fields of a parsed replay.json the reader reads, or null where one has another shape: a replay's `pr` a pull
 *  request's number and `merged` a whole commit name, its `line` none; a queue line's `line` an issue's number, its
 *  `pr` and `merged` none; `base` a whole commit name (so git can never read one as an option), and `start` one or
 *  none (then the base), `setup` a letter A to D, `tool` and `model` words, `effort` a word or none. No command is read
 *  from it: replay-run.mjs. */
export function recordFrom(raw) {
  const r = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const kind = kindOf(r);
  if (!kind || !builtBy(r) || !(none(r.start) || is(SHA, r.start))) return null;
  return { pr: kind === "replay" ? r.pr : null, line: kind === "line" ? r.line : null, base: r.base, start: r.start ?? r.base,
    merged: kind === "replay" ? r.merged : null, setup: r.setup, tool: r.tool, model: r.model, effort: r.effort ?? null };
}
const number = n => Number.isSafeInteger(n) && NUMBER.test(String(n));
const none = v => v === null || v === undefined;
// (a record's kind: "replay", "line", or null where it is neither whole)
const kindOf = r => number(r.pr) && is(SHA, r.merged) && none(r.line) ? "replay" : number(r.line) && none(r.pr) && none(r.merged) ? "line" : null;
// (its base, setup, tool, model and effort each of its shape)
const builtBy = r => is(SHA, r.base) && is(SETUPS, r.setup) && is(WORD, r.tool) && is(WORD, r.model) && (none(r.effort) || is(WORD, r.effort));

const LETTER = /^[V-Z]$/u;

/** A blind key, blind-key/<id>.json, as writeBlind writes it: each letter V to Z mapped to "merged" or a setup, no
 *  label twice; null where it has another shape, so its verdict is not read. */
export function keyFrom(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  const fine = entries.length > 0 && entries.every(([l, label]) => LETTER.test(l) && (label === "merged" || is(SETUPS, label)))
    && new Set(entries.map(([, label]) => label)).size === entries.length;
  return fine ? Object.fromEntries(entries) : null;
}
