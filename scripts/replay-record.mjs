// A replay's record, replay.json (#1121), and a blind key: the record written by replay.mjs's --setup into the replay's
// folder, the key by replay-read.mjs beside the blind packets, both read by replay-read.mjs. Those folders are the
// rebuilding session's or the judge's to write in, so the reader takes either only where each field it reads has its
// shape, and treats any other as not read: the shape is checked here, once, where it enters. Node's own modules alone.

/** A setup's letter. */
export const SETUPS = /^[A-D]$/u;
/** A tool's, a model's or an effort's name. */
export const WORD = /^[A-Za-z][\w.-]{0,39}$/u;
const NUMBER = /^[1-9]\d{0,8}$/u;
const SHA = /^[0-9a-f]{40}$/u;

/** replay.json: what the reading of a replay needs. */
export const recordOf = r => ({ pr: r.pr, issue: r.issue, kind: r.kind, base: r.base, merged: r.merged, setup: r.setup,
  tool: r.tool, model: r.model, effort: r.effort ?? null, made: r.made });

const is = (shape, v) => typeof v === "string" && shape.test(v);

/** The fields of a parsed replay.json the reader reads, or null where one has another shape: `pr` a pull request's
 *  number, `base` and `merged` whole commit names (so git can never read one as an option), `setup` a letter A to D,
 *  `tool` and `model` words, `effort` a word or none. No command is read from it: replay-run.mjs. */
export function recordFrom(raw) {
  const r = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const fine = Number.isSafeInteger(r.pr) && NUMBER.test(String(r.pr)) && is(SHA, r.base) && is(SHA, r.merged) && is(SETUPS, r.setup)
    && is(WORD, r.tool) && is(WORD, r.model) && (r.effort === null || r.effort === undefined || is(WORD, r.effort));
  return fine ? { pr: r.pr, base: r.base, merged: r.merged, setup: r.setup, tool: r.tool, model: r.model, effort: r.effort ?? null } : null;
}

const LETTER = /^[V-Z]$/u;

/** A blind key, blind-key/<pr>.json, as writeBlind writes it: each letter V to Z mapped to "merged" or a setup, no
 *  label twice; null where it has another shape, so its verdict is not read. */
export function keyFrom(raw) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  const fine = entries.length > 0 && entries.every(([l, label]) => LETTER.test(l) && (label === "merged" || is(SETUPS, label)))
    && new Set(entries.map(([, label]) => label)).size === entries.length;
  return fine ? Object.fromEntries(entries) : null;
}
