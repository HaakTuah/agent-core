// A description can carry one launcher observation (#534). No report means no line, exit 0.
// Reading an arbitrary checkout or subtracting cumulative totals cannot price a pull request.
// No private tally is read, written or removed. Claude context and marked helper readings remain
// separate opt-in operations. They have no equivalent in a selected session aggregate.
//
//   node core/scripts/session-cost.mjs
//        current native thread report from the launcher (current-usage.mjs)
//   node core/scripts/session-cost.mjs --usage
//        one selected report on stdin (usage.mjs)
//   node core/scripts/session-cost.mjs --helper <mark>
//        a helper's own line, from the one record whose brief holds the whole mark (a reviewer's: #2463), with
//        complete and consistent counts; no tally kept
//   node core/scripts/session-cost.mjs --context [--condenses <tokens>]
//        the tokens of context the newest main-thread answer was given: against the point the project sets for Claude
//        Code to condense at (`setPoint`), where it sets one and --condenses gives no higher one, or the point
//        --condenses gives where the variable CLAUDE_CODE_AUTO_COMPACT_WINDOW sets the session's, a context past it
//        asking a hand-over; else against the hand-over mark (`markOf`): given where the session's tool shows it
//        condenses (in a cloud session of Claude Code, the session tool's record gives it as
//        `autocompact_state.threshold`), the mark sits MARGIN below that where it is lower than MARK
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MIB, inputText, ownText } from "./own-read.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { currentUsage } from "./current-usage.mjs";
import { SESSION, observationLine, parseWireCounts, tokenCount, usageLine } from "./usage.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const FIELDS = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"];
export const FAMILIES = ["fable", "mythos", "opus", "sonnet", "haiku"];
const transcriptCounters = new Set(FIELDS);
export const parseTranscriptRow = row => parseWireCounts(row, transcriptCounters);

const CLAUDE_MODEL = new RegExp(`^claude-(?:[0-9]+-)*(${FAMILIES.join("|")})(?:-[a-z0-9.]+)*$`, "iu");
export const claudeFamilyOf = model => CLAUDE_MODEL.exec(model)?.[1].toLowerCase();
const familyOf = model => {
  const family = claudeFamilyOf(model);
  return family ? family[0].toUpperCase() + family.slice(1) : "";
};

// Undefined skips an entry. Null means the counters of a candidate answer cannot be read.
function answerOf({ value: entry, invalid }, mainOnly, complete) {
  if (mainOnly && entry?.isSidechain === true) return;
  const message = entry?.message, usage = message?.usage, id = message?.id;
  if (complete && entry?.type !== "assistant") return usage === undefined && entry?.usage === undefined ? undefined : null;
  if (typeof id === "string" && id.startsWith("#")) return;
  if (typeof id !== "string" || !usage || typeof usage !== "object") return null;
  const model = typeof message.model === "string" ? message.model : "";
  const rejected = invalid?.get(usage);
  return { id, tokens: FIELDS.map(f => rejected?.has(f) ? undefined : usage[f]), model };
}

function completeSnapshot({ id, tokens, model }, prior) {
  if (!id || !tokens.every(tokenCount)) return null;
  const priorModel = prior?.[5];
  const observed = model || priorModel || "";
  if (prior && (tokens.slice(0, 3).some((count, i) => count !== prior[i]) || tokens[3] < prior[3] ||
    priorModel && priorModel !== observed)) return null;
  // Keep the observed identity for the next snapshot. Only its family appears in the total.
  return [...tokens, familyOf(observed), observed];
}

/** The last counts by answer id. Sidechains use separate contexts and reserved ids do not count.
 *  A helper total requires every answer's counters. An answer's input counts stay fixed across
 *  repeated snapshots and its cumulative output can grow. */
export function answersIn(records, { mainOnly = false, complete = false } = {}) {
  const answers = new Map();
  for (const text of records) {
    for (const row of text.split("\n")) {
      if (complete ? !row.trim() : !row.includes('"usage"')) continue;
      let entry;
      try {
        entry = parseTranscriptRow(row);
        if (complete && duplicateKeys(row).length) return null;
      } catch {
        if (complete) return null;
        continue;
      }
      const answer = answerOf(entry, mainOnly, complete);
      if (!answer) {
        if (complete && answer === null) return null;
        continue;
      }
      const { id, tokens, model } = answer;
      const snapshot = complete ? completeSnapshot(answer, answers.get(id)) :
        [...tokens.map(count => tokenCount(count) && count > 0 ? count : 0), familyOf(model)];
      if (!snapshot) return null;
      answers.set(id, snapshot);
    }
  }
  return answers;
}

/** A marked helper's own counts. */
export function cost(records) {
  const counts = answersIn(records, { complete: true });
  if (!counts) return null;
  const sum = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  const families = new Set();
  let allUsageAttributed = true;
  for (const c of counts.values()) {
    FIELDS.forEach((f, i) => { sum[f] += c[i]; });
    if (c[4]) families.add(c[4]);
    else if (c.slice(0, FIELDS.length).some(Boolean)) allUsageAttributed = false;
  }
  return Object.values(sum).every(tokenCount) ? { answers: counts.size, sum, families: allUsageAttributed ? [...families].sort() : [] } : null;
}

const n = (value) => value.toLocaleString("en-US");
const counts = ({ answers, sum, families }) => `${n(answers)} answers${families.length ? ` (${families.join(", ")})` : ""}; tokens in ${n(sum.input_tokens)}, ` +
  `cache written ${n(sum.cache_creation_input_tokens)}, cache read ${n(sum.cache_read_input_tokens)}, out ${n(sum.output_tokens)}.`;

/** The existing helper line. Old descriptions with a branch share are still read by core-cost. */
export const line = whole => whole?.answers ? `Session so far: ${counts(whole)}` : "";

// (the most bytes of a session's record read, each kept under Claude Code's folder: a long session's runs to tens of
// megabytes)
const RECORD = 256 * MIB;

/** The records of a session under Claude Code's folder: its own, and those of the helpers it started. */
export function records(home, session) {
  if (!SESSION.test(session ?? "")) return [];
  const projects = path.join(home, "projects");
  const found = [];
  const walk = (dir, depth) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isDirectory() && depth < 3) walk(at, depth + 1);
      // (a helper's record the reader refuses is passed over, as the session's own is, so the helpers after it still count)
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) { const text = ownText(at, { root: projects, bound: RECORD }); if (text !== null) found.push(text); }
    }
  };
  let folders = [];
  try { folders = fs.readdirSync(projects, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch { return []; }
  for (const folder of folders) {
    const own = path.join(projects, folder.name, `${session}.jsonl`);
    const text = ownText(own, { root: projects, bound: RECORD }); // (null: not this project's)
    if (text !== null) found.push(text);
    try { walk(path.join(projects, folder.name, session), 0); } catch { /* (no helpers) */ }
  }
  return found;
}

/** The tokens of context the newest main-thread answer was given (its input, cache written and cache
 *  read), which "A session condenses and goes on" reads (roles/shared/work-flow.md, "Sessions"); 0 where it holds
 *  none. */
export function context(text) {
  let last = 0;
  for (const [, counts] of answersIn([text], { mainOnly: true })) last = counts[0] + counts[1] + counts[2];
  return last;
}

/** The hand-over mark of "A session condenses and goes on" (roles/shared/work-flow.md; #1505, point 2), where the
 *  project sets no point to condense at: MARK, or
 *  MARGIN below `condenses`, where the session's tool shows it condenses and that is lower, but never under MIN_MARK, since a fresh builder's first answer stood at about 64,000 tokens (27 November 2026) and its first gates come after, a lower mark would have each fresh one hand over again at its first gate; MARK where it shows none (the command refuses a `condenses` that would give less than MIN_MARK). */
export const MARK = 200_000, MARGIN = 20_000, MIN_MARK = 100_000;
export const markOf = (condenses) => (Number.isSafeInteger(condenses) && condenses >= MIN_MARK + MARGIN ? Math.min(MARK, condenses - MARGIN) : MARK);

/** The line --context prints: the context now, against the point the project sets to condense at, where it sets one
 *  (a session within it condenses there and goes on, handing nothing over; one past it shows its tool does not condense
 *  there, as an older build or a setting that overrides the project's, and hands over: #2147, point 3), else against
 *  the mark. */
export function contextLine(now, mark, point = 0) {
  if (point && now <= point) return `Context now: ${n(now)} tokens; the session condenses at about ${n(point)}, as its project sets, and goes on: no hand-over.`;
  if (point) return `Context now: ${n(now)} tokens, past the point of ${n(point)} its project sets, so its tool does not condense there: hand over at the next passed gate.`;
  return now > mark ? `Context now: ${n(now)} tokens, past the hand-over mark of ${n(mark)}: hand over at the next passed gate.`
    : `Context now: ${n(now)} tokens, under the hand-over mark of ${n(mark)}.`;
}

/** A whole number of tokens of 100,000 or more, as Claude Code takes a context window, else 0. */
const tokensOf = (v) => {
  const m = /^([1-9]\d{0,8})$/u.exec(typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "");
  const t = m ? Number(m[1]) : 0;
  return t >= MIN_MARK ? t : 0;
};

/** Where Claude Code condenses for a context window set by `autoCompactWindow`: the window less its 20,000 reserve,
 *  times `pct`, the whole percentage of CLAUDE_AUTOCOMPACT_PCT_OVERRIDE, but never past the window less 33,000, which
 *  is the point where the percentage is unset (its documentation; the readings and the sources:
 *  tools/claude-sessions.md, "Condenses at:"; #2159). */
export const pointOf = (window, pct = 100) => Math.min(Math.floor((window - 20_000) * pct / 100), window - 33_000);

/** The point the project sets for Claude Code to condense at (#2147): `autoCompactWindow` in the project's
 *  .claude/settings.json as the checkout holds it, at git's top level (or `cwd` outside git), a whole number of tokens,
 *  100,000 or more as Claude Code takes it, given as the point it makes (`pointOf`), since that setting is the context
 *  window, not the point (#2159), under the percentage `env` gives in CLAUDE_AUTOCOMPACT_PCT_OVERRIDE (Claude's cloud
 *  sets 80); 0 where it sets none, as where it is "auto" or cannot be read, where the percentage is no whole number of 1
 *  to 100, and where the variable CLAUDE_CODE_AUTO_COMPACT_WINDOW is set to a number of tokens: Claude Code reads it
 *  first, so `--condenses` carries that session's own point. A local or user setting that overrides the project's is
 *  not read: a context past the point says so (contextLine). */
export function setPoint(env = process.env, cwd = process.cwd()) {
  if (tokensOf(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW)) return 0;
  const raw = typeof env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE === "string" ? env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE.trim() : "";
  if (raw && !/^(?:[1-9]\d?|100)$/u.test(raw)) return 0;
  let top = "";
  try { top = gitExec(["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* (outside git: cwd) */ }
  const root = top || cwd;
  try {
    const window = tokensOf(JSON.parse(ownText(path.join(root, ".claude", "settings.json"), { root, bound: MIB }) ?? "null")?.autoCompactWindow);
    return window ? pointOf(window, raw ? Number(raw) : 100) : 0;
  } catch { return 0; }
}

/** The point of a session the variable CLAUDE_CODE_AUTO_COMPACT_WINDOW sets, which no formula of ours gives: the
 *  `--condenses` its tool shows, where `env` sets the variable and the point is given; else 0. */
export const variablePoint = (env, shown) => (tokensOf(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW) && shown ? shown : 0);

/** A session's own record under Claude Code's folder, without its helpers', or "". */
export function ownRecord(home, session) {
  if (!SESSION.test(session ?? "")) return "";
  const projects = path.join(home, "projects");
  let folders = [];
  try { folders = fs.readdirSync(projects, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch { return ""; }
  for (const folder of folders) {
    const text = ownText(path.join(projects, folder.name, `${session}.jsonl`), { root: projects, bound: RECORD }); // (null: not this project's)
    if (text !== null) return text;
  }
  return "";
}

/** A helper's brief from its opening message, or "" for other openings. Duplicate keys leave the opening ambiguous. */
export function briefOf(text) {
  const opening = String(text).split("\n", 1)[0];
  let first;
  try { first = JSON.parse(opening); } catch { return ""; }
  if (duplicateKeys(opening).length) return null;
  if (first?.isSidechain !== true || first.type !== "user") return "";
  const said = first.message?.content;
  return typeof said === "string" ? said : Array.isArray(said) ? said.map((part) => (typeof part?.text === "string" ? part.text : "")).join("\n") : "";
}

export const MARK_SHAPE = /^[A-Za-z0-9][\w.-]{5,79}$/u;
// A bare token may end a sentence. Quote a mark ending in a literal period to keep it.
const BRIEF_TOKENS = /(["'`])([\w.-]+)\1|[\w.-]+/gu;
function holdsMark(brief, mark) {
  for (const [token, , quoted] of brief.matchAll(BRIEF_TOKENS)) {
    if ((quoted ?? token.replace(/\.$/u, "")) === mark) return true;
  }
  return false;
}

/** Select one helper by the whole mark in its opening brief (#2463). An ambiguous opening cannot establish uniqueness. */
export function helperRecord(home, session, mark) {
  if (!MARK_SHAPE.test(mark ?? "")) return "";
  let found = "";
  for (const text of records(home, session)) {
    const brief = briefOf(text);
    if (brief === null) return "";
    if (!holdsMark(brief, mark)) continue;
    if (found) return "";
    found = text;
  }
  return found;
}

if (started(import.meta.url)) {
  try {
    // The explicit context reader can start git. It never needs a launcher snapshot.
    if (process.argv.length !== 2) delete process.env.AGENT_CORE_USAGE;
    const home = () => process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
    const at = process.argv.indexOf("--condenses"), given = process.argv[at + 1] ?? "", helper = process.argv.indexOf("--helper");
    if (process.argv.length === 2) {
      const out = observationLine(currentUsage());
      if (out) console.log(out);
    } else if (process.argv.includes("--usage")) {
      const out = process.argv.length === 3 && usageLine(inputText({ bound: MIB }));
      if (out) console.log(out);
    } else if (helper >= 0) {
      const mark = process.argv[helper + 1] ?? "";
      if (!MARK_SHAPE.test(mark)) {
        console.error(ownMend`FAIL: --helper needs the mark its brief gave it after it, 6 to 80 letters, digits, dots, dashes or underscores. Mend: give that mark, as review-2481-c4ddc68`);
        process.exitCode = 2;
      } else {
        const out = line(cost([helperRecord(home(), process.env.CLAUDE_CODE_SESSION_ID, mark)]));
        if (out) console.log(out);
      }
    } else if (at >= 0 && !process.argv.includes("--context")) {
      console.error(ownMend`FAIL: --condenses is read only with --context. Mend: add --context, or leave --condenses out`);
      process.exitCode = 2;
    } else if (process.argv.includes("--context")) {
      if (at >= 0 && !/^[1-9]\d{0,8}$/u.test(given)) {
        console.error(ownMend`FAIL: --condenses needs a whole number of tokens after it. Mend: give where the session's tool shows it condenses, or leave --condenses out for the mark of ` + n(MARK));
        process.exitCode = 2;
      } else if (at >= 0 && Number(given) < MIN_MARK + MARGIN) {
        console.error(ownMend`FAIL: --condenses ${given} leaves too little room for the hand-over mark, which sits ${n(MARGIN)} below it and may not fall under ${n(MIN_MARK)}. Mend: give where the session's tool shows it condenses, at ${n(MIN_MARK + MARGIN)} or more, or leave --condenses out for the mark of ${n(MARK)}`);
        process.exitCode = 2;
      } else {
        const now = context(ownRecord(home(), process.env.CLAUDE_CODE_SESSION_ID));
        const shown = at >= 0 ? Number(given) : 0, viaVariable = variablePoint(process.env, shown), point = setPoint() || viaVariable;
        // (the settings' point is set aside where the session's tool shows it condenses past it: it does not condense there)
        if (now) console.log(contextLine(now, markOf(at >= 0 ? shown : undefined), shown > point && !viaVariable ? 0 : point));
      }
    }
  } catch { /* (nothing to say) */ }
}
