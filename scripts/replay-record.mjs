// A replay's record, replay.json (#1121), and a blind key: the record written by replay.mjs's --setup or --line into
// the copy's folder (a queue line's, from its issues and a commit, has no pull request and no merge), the key by replay-read.mjs beside the blind packets, both read by replay-read.mjs. Those folders are the
// rebuilding session's or the judge's to write in, so the reader takes either only where each field it reads has its
// shape, and treats any other as not read: the shape is checked here, once, where it enters. Node's own modules alone.
// Last line: yes
// Done: reject invalid issue lists and ids, grouped records with a part, wrong first issue or no SHA-256, and merged labels on queue lines.
import crypto from "node:crypto";

/** A setup's name: its letter, A to D, or A2, the noise's build, A built a second time by fresh sessions (the plan's
 *  A', "The decision rule and the noise"). */
export const SETUPS = /^(?:[A-D]|A2)$/u;
/** Accepted names depend on the trial the caller selected, never on the folder or its contents. */
export const setupNames = revised => revised ? /^(?:A2?|R)$/u : SETUPS;
/** The noise's build's name. */
export const NOISE = "A2";
/** A tool's, a model's or an effort's name. */
export const WORD = /^[A-Za-z][\w.-]{0,39}$/u;
const DIGITS = String.raw`[1-9]\d{0,8}`;
const NUMBER = new RegExp(`^${DIGITS}$`, "u");
// Even with nine digits each, 24 issues leave room for "line-" and ".json" in a 255-byte file name.
export const MAX_ISSUES = 24;
const distinct = ns => ns.length <= MAX_ISSUES && new Set(ns).size === ns.length;
/** One queue line, in order. Check the spelling before converting so empty fields and leading zeros fail. */
export const lineNumbers = fields => fields.length && distinct(fields) && fields.every(s => NUMBER.test(s)) ? fields.map(Number) : null;
const SHA = /^[0-9a-f]{40}$/u;
/** The part of its issue a queue line takes, as the queue names it, in whatever words ("step 2", "items 1 to 3, 5 to
 *  7", "its note's row"), so that line is built alone and read apart from the issue's other lines: one line of at most
 *  160 characters, no control character, line or paragraph separator, character of format (a mark that turns a
 *  text's direction, a tag) or one ignored by default (a variation selector, a filler), no space at either end, not opening with "-" (an option), holding a letter or a digit. */
export const partFit = p => typeof p === "string" && p.length <= 160 && /[A-Za-z0-9]/u.test(p)
  && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(p) && p === p.trim() && !p.startsWith("-");
// (a part as it stands in an id, a branch and a folder: its words, lower case, a hyphen for the rest, cut at 40, and
// the first 8 of its SHA-256, so two parts never share one: "items-1-to-3-5-to-7-0c1f2a9e")
const slug = part => `${part.toLowerCase().replace(/[^a-z0-9]+/gu, "-").slice(0, 40).replace(/^-|-$/gu, "") || "part"}-${sha256(part).slice(0, 8)}`;
/** The SHA-256 of a text, as a record names its brief by. */
export const sha256 = text => crypto.createHash("sha256").update(text).digest("hex");
const SHA256 = /^[0-9a-f]{64}$/u;

const waveOf = r => Object.hasOwn(r, "wave") ? { wave: r.wave } : {};

/** replay.json: what the reading of a replay or a queue line's build needs; `start` the copy's start, its setup's list
 *  of changes committed on the base (replay-start.mjs's applySetup), the base itself where it changes nothing. */
export const recordOf = r => ({ pr: r.pr ?? null, line: r.line ?? null, part: r.part ?? null, brief: r.brief ?? null, issue: r.issue, kind: r.kind ?? null, base: r.base, start: r.start ?? r.base,
  ...waveOf(r), merged: r.merged ?? null, setup: r.setup, tool: r.tool, model: r.model, effort: r.effort ?? null, made: r.made });

/** What names a record's build in its folder, its blind packet and its key: the pull request's number for a replay,
 *  "line-<issue>" for a queue line, with its part after it where it takes one ("line-1758-step-2-<8 of its hash>").
 *  Whole issues are joined by "+", which a part's slug can never hold. */
export const idOf = r => r.pr !== null ? String(r.pr) : `line-${lineOf(r)}`;
/** The branch a build is made on in its copy. */
export const branchOf = r => r.pr !== null ? `replay/${r.pr}` : `line/${lineOf(r)}`;
const lineOf = r => Array.isArray(r.line) ? r.line.join("+") : `${r.line}${r.part ? `-${slug(r.part)}` : ""}`;
const ID_FORM = new RegExp(String.raw`^(?:${DIGITS}|line-${DIGITS}(?:(?:-[a-z0-9]{1,40}){0,41}|(?:\+${DIGITS}){1,${MAX_ISSUES - 1}}))$`, "u");
/** Keys and later faults use the same distinct issue numbers as the record. */
export const ID = { test: id => typeof id === "string" && ID_FORM.test(id) && (!id.includes("+") || distinct(id.slice("line-".length).split("+"))) };

const is = (shape, v) => typeof v === "string" && shape.test(v);

/** The fields of a parsed replay.json the reader reads, or null where one has another shape: a replay's `pr` a pull
 *  request's number and `merged` a whole commit name, its `line` and `part` none; a queue line's `line` an issue's
 *  number and optional `part`, or a list of whole issues with `issue` the first, its `pr` and `merged` none;
 *  `brief` the SHA-256 of its brief (optional only for older numeric forms); `base` a whole commit name (so git can never read one as an option), and `start` one or
 *  none (then the base), `setup` a setup's name (A to D, or A and R with a wave SHA, plus A2 in either trial), `tool` and `model` words, `effort` a word or none. No command is read
 *  from it: replay-run.mjs. */
export function recordFrom(raw, revised = false) {
  const r = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const kind = kindOf(r);
  if (!kind || !builtBy(r, revised) || !marked(r) || !waveFits(r, revised)) return null;
  const replay = kind === "replay";
  return { pr: replay ? r.pr : null, line: replay ? null : r.line, part: replay ? null : r.part ?? null, brief: r.brief ?? null, base: r.base, start: r.start ?? r.base,
    ...waveOf(r), merged: replay ? r.merged : null, setup: r.setup, tool: r.tool, model: r.model, effort: r.effort ?? null };
}
// (groups never predate brief digests, so two missing values cannot establish the same text)
const marked = r => (none(r.start) || is(SHA, r.start)) && (none(r.brief) ? !Array.isArray(r.line) : is(SHA256, r.brief));
const number = n => Number.isSafeInteger(n) && NUMBER.test(String(n));
const none = v => v === null || v === undefined;
const queueLine = r => Array.isArray(r.line)
  ? none(r.part) && r.line.length > 1 && distinct(r.line) && r.line.every(number) && r.line[0] === r.issue
  : number(r.line) && (none(r.part) || partFit(r.part));
// (a record's kind: "replay", "line", or null where it is neither whole)
const kindOf = r => number(r.pr) && is(SHA, r.merged) && none(r.line) && none(r.part) ? "replay"
  : queueLine(r) && none(r.pr) && none(r.merged) ? "line" : null;
// (its base, setup, tool, model and effort each of its shape)
const builtBy = (r, revised) => is(SHA, r.base) && is(setupNames(revised), r.setup) && is(WORD, r.tool) && is(WORD, r.model) && (none(r.effort) || is(WORD, r.effort));

// Revised copies always record the wave, the actual copy start and the brief digest.
const waveFits = (r, revised) => revised
  ? is(SHA, r.wave) && is(SHA, r.start) && is(SHA256, r.brief) && (!none(r.pr) || r.wave === r.base)
  : !Object.hasOwn(r, "wave");

const LETTER = /^[U-Z]$/u;

/** A blind key, blind-key/<id>.json, as writeBlind writes it: each letter U to Z mapped to "merged" (a first-trial replay only) or a setup, no
 *  label twice; null where it has another shape, so its verdict is not read. */
export function keyFrom(raw, id = "", revised = false) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  const fine = entries.length > 0 && entries.every(([l, label]) => LETTER.test(l) && (label === "merged" ? !revised && !id.startsWith("line-") : is(setupNames(revised), label)))
    && new Set(entries.map(([, label]) => label)).size === entries.length;
  return fine ? Object.fromEntries(entries) : null;
}
