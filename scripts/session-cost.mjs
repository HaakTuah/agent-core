// What this session has spent so far, as the one line a PR's description ends with ("Work from main" in
// roles/shared/work-flow.md): the tokens of every answer in Claude Code's own record of the session and of the helpers it
// started, each answer counted once, and beside it what the pull request took itself (#1051). That record can lose
// answers while the session goes on, so the script keeps a tally of its own beside it, `session-cost/<the session's
// id>.json` in Claude Code's folder: every answer it has counted, by its id, with its four counts and its model's
// family, and which pull request's branch each was given to. Each run adds what the record holds now, and the line is
// the tally's, so it never drops within a session while the tally stands (a tally lost, or answers that came and went
// between two runs, and it is a floor again). A pull request's own share: the answers no run had given to one yet go
// to the branch the record says each was made on where a line was given for it before, else to the branch the script
// is run on where that is a pull request's (any but the default branch and a detached head), so its first takes what
// came before it. Where it is run on no such branch, or its tally was begun before it kept the split, the line says it gives the session's whole. Where
// it cannot tell (another tool, no session id, no record and no tally), it prints nothing and exits 0, so no session
// works this out by hand: the description says "No cost line: the script printed none." in its place
// (pr-description.mjs, beside this file; #302). A --condenses it cannot read, one that leaves a mark under MIN_MARK, or
// one given without --context fails, saying the mend. It reads the record and the branch git has checked out, and
// writes the tally, nothing else: no prompt, answer or path leaves it, only ids, counts, the models' families and the
// branches' names; a tally no run has touched for 90 days is removed. Node's own modules and git.
//
//   node core/scripts/session-cost.mjs
//   node core/scripts/session-cost.mjs --usage
//        one launcher snapshot on stdin instead of any local record or branch (usage.mjs, #534)
//   node core/scripts/session-cost.mjs --helper <mark>
//        a helper's own line, of the one helper record that holds the mark its brief gave it (a reviewer's: #2463), no
//        tally kept; nothing where no record or more than one holds it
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
import { usageLine } from "./usage.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

export const FIELDS = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"];
export const FAMILIES = ["fable", "mythos", "opus", "sonnet", "haiku"];

const SESSION = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u;
const NAMES = FAMILIES.map((name) => name[0].toUpperCase() + name.slice(1));
const DAYS_KEPT = 90;

/** Every answer in the records given (each a transcript's text, one JSON object a line), by its id, its last count
 *  kept: its four counts, and its model's family or "". Into `made`, where given, the branch the record says each was
 *  made on. An id that begins with "#" is none: the tally keeps its split under such keys. Only context needs
 *  `mainOnly`: sidechains have separate contexts but count towards the session's cost. */
export function answersIn(records, made = new Map(), { mainOnly = false } = {}) {
  const answers = new Map();
  for (const text of records) {
    for (const row of text.split("\n")) {
      if (!row.includes('"usage"')) continue;
      let entry;
      try { entry = JSON.parse(row); } catch { continue; }
      if (mainOnly && entry?.isSidechain === true) continue;
      const message = entry?.message, usage = message?.usage;
      if (typeof message?.id !== "string" || message.id.startsWith("#") || !usage || typeof usage !== "object") continue;
      if (typeof entry.gitBranch === "string") made.set(message.id, entry.gitBranch);
      const model = typeof message.model === "string" ? message.model.toLowerCase() : "";
      answers.set(message.id, [...FIELDS.map((f) => (Number.isSafeInteger(usage[f]) && usage[f] > 0 ? usage[f] : 0)), NAMES[FAMILIES.findIndex((name) => model.includes(name))] ?? ""]);
    }
  }
  return answers;
}

/** A tally's answers, read back from its text: only what has the shape this script writes; anything else is left out. */
export function keptIn(text) {
  const kept = new Map();
  let all;
  try { all = JSON.parse(text); } catch { return kept; }
  if (!all || typeof all !== "object" || Array.isArray(all)) return kept;
  for (const [id, v] of Object.entries(all)) {
    if (!id.startsWith("#") && Array.isArray(v) && v.length === 5 && v.slice(0, 4).every((n) => Number.isSafeInteger(n) && n >= 0) && (v[4] === "" || NAMES.includes(v[4]))) kept.set(id, v);
  }
  return kept;
}

/** The counts of the records given and of what a tally kept (`kept`): every answer once, the record's count where it
 *  still holds the answer, the tally's where it has lost it. `all` is the tally to keep. */
export function cost(records, kept = new Map(), made = new Map()) {
  const all = new Map([...kept, ...answersIn(records, made)]);
  return { ...summed(all.values()), all };
}

/** The answers, the four counts summed and the families of the counts given. */
function summed(counts) {
  const sum = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  const families = new Set();
  let answers = 0;
  for (const c of counts) {
    answers++;
    FIELDS.forEach((f, i) => { sum[f] += c[i]; });
    if (c[4]) families.add(c[4]);
  }
  return { answers, sum, families: [...families].sort() };
}

const n = (value) => value.toLocaleString("en-US");
const counts = ({ answers, sum, families }) => `${n(answers)} answers${families.length ? ` (${families.join(", ")})` : ""}; tokens in ${n(sum.input_tokens)}, ` +
  `cache written ${n(sum.cache_creation_input_tokens)}, cache read ${n(sum.cache_read_input_tokens)}, out ${n(sum.output_tokens)}.`;

/** The line for a PR's description, or "" where there is nothing to say: the session's whole, then, where `own`
 *  (split()) is given, the pull request's own share, or why the line gives the session's whole. */
export function line(whole, own) {
  if (!whole.answers) return "";
  const session = `Session so far: ${counts(whole)}`;
  if (!own) return session;
  return own.why ? `${session} This pull request: not told apart, so the line gives the session's whole (${own.why}).` : `${session} This pull request: ${counts(own)}`;
}

/** Why a line gives the session's whole (#1051): run on no pull request's branch, or a tally begun before the split. */
export const NO_BRANCH = "run on no branch of a pull request's", BEGUN = "its tally was begun before it kept each pull request's share";

/** The branch a pull request is built on, or "": the default branch (`base`), a detached head and no name are none. */
export const pullBranch = (name, base = "main") => (typeof name === "string" && name && name !== "HEAD" && name !== base ? name : "");

/** What a tally kept of its split, read back from its text: `pulls`, each branch with the ids given to it, and `whole`
 *  where the split cannot be told (a tally that holds answers and no split was begun before the script kept one). */
export function splitIn(text) {
  let all;
  try { all = JSON.parse(text); } catch { return { pulls: new Map(), whole: false }; }
  if (!all || typeof all !== "object" || Array.isArray(all)) return { pulls: new Map(), whole: false };
  const list = all["#pulls"];
  const pulls = new Map(Array.isArray(list) ? list.filter((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === "string" && p[0] && Array.isArray(p[1]))
    .map(([branch, ids]) => [branch, ids.filter((id) => typeof id === "string")]) : []);
  return { pulls, whole: all["#whole"] === true || (!Array.isArray(list) && keptIn(text).size > 0) };
}

/** Gives each answer of `all` (cost()) no run has given to a pull request yet to one: the branch the record says it was
 *  made on (`made`) where a line was given for that branch before, else `branch`, the one the line is for, where that
 *  is a pull request's, so a branch that never prints a line keeps nothing from the pull request that follows. Returns
 *  the split to keep and this pull request's share (summed), or, with `why`, the reason the line gives the whole. */
export function split(all, kept, made, branch, base = "main") {
  const pulls = new Map([...kept.pulls].map(([b, ids]) => [b, [...ids]]));
  const given = new Set([...pulls.values()].flat());
  for (const id of all.keys()) {
    if (given.has(id)) continue;
    const on = made.get(id), to = pulls.has(on) && pullBranch(on, base) ? on : pullBranch(branch, base);
    if (!to) continue;
    if (!pulls.has(to)) pulls.set(to, []);
    pulls.get(to).push(id);
  }
  const why = kept.whole ? BEGUN : !pullBranch(branch, base) ? NO_BRANCH : "";
  const own = why ? { why } : summed((pulls.get(branch) ?? []).filter((id) => all.has(id)).map((id) => all.get(id)));
  return { pulls, whole: kept.whole, own };
}

/** The branch git has checked out where the script runs and the default branch as origin names it (else "main"), each
 *  "" where git cannot say. */
export function branches(cwd = process.cwd()) {
  const git = (...args) => { try { return gitExec(args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
  return { branch: git("symbolic-ref", "--quiet", "--short", "HEAD"), base: git("symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD").replace(/^origin\//u, "") || "main" };
}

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
  for (const [, counts] of answersIn([text], undefined, { mainOnly: true })) last = counts[0] + counts[1] + counts[2];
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

/** A helper's brief: its record's first entry where that is the helper's own opening message, else "" (a session's own
 *  record opens otherwise). */
export function briefOf(text) {
  let first;
  try { first = JSON.parse(String(text).split("\n", 1)[0]); } catch { return ""; }
  if (first?.isSidechain !== true || first.type !== "user") return "";
  const said = first.message?.content;
  return typeof said === "string" ? said : Array.isArray(said) ? said.map((part) => (typeof part?.text === "string" ? part.text : "")).join("\n") : "";
}

/** The record of the one helper of a session whose brief holds `mark`, or "" where none or more do, or the mark is of
 *  another shape: a reviewer started as a helper prints its own cost with it (#2463). Only the brief is read, so a
 *  helper that met the mark later in its work, and the session's own record, never match. */
export const MARK_SHAPE = /^[A-Za-z0-9][\w.-]{5,79}$/u;
export function helperRecord(home, session, mark) {
  if (!MARK_SHAPE.test(mark ?? "")) return "";
  const found = records(home, session).filter((text) => briefOf(text).includes(mark));
  return found.length === 1 ? found[0] : "";
}

/** A session's tally under Claude Code's folder, or null for a session id of another shape. */
export const tallyOf = (home, session) => (SESSION.test(session ?? "") ? path.join(home, "session-cost", `${session}.json`) : null);

/** A tally's text, or "" where there is none that can be read (or one too large to be this script's). */
export function tallyText(file) {
  return (typeof file === "string" && ownText(file, { root: path.dirname(file), bound: 64 * MIB })) || "";
}

/** Writes the tally whole and in one step (a file beside it, then renamed): the answers, and, where given, the split
 *  (split()); and removes what no run has touched for 90 days. What it cannot write, it leaves: the line was printed
 *  already. */
export function keep(file, all, now = Date.now(), parts = null) {
  try {
    const dir = path.dirname(file), part = `${file}.${process.pid}.part`;
    const tally = Object.fromEntries(all);
    if (parts) { tally["#pulls"] = [...parts.pulls]; if (parts.whole) tally["#whole"] = true; }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(part, JSON.stringify(tally), { mode: 0o600 });
    fs.renameSync(part, file);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, entry.name);
      if (entry.isFile() && now - fs.statSync(at).mtimeMs > DAYS_KEPT * 86400000) fs.rmSync(at, { force: true });
    }
  } catch { /* (a line without a tally is the line as it was before this script kept one) */ }
}

if (started(import.meta.url)) {
  try {
    const home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
    const file = tallyOf(home, process.env.CLAUDE_CODE_SESSION_ID);
    const at = process.argv.indexOf("--condenses"), given = process.argv[at + 1] ?? "", helper = process.argv.indexOf("--helper");
    if (process.argv.includes("--usage")) {
      const out = process.argv.length === 3 && usageLine(inputText({ bound: MIB }));
      if (out) console.log(out);
    } else if (helper >= 0) {
      const mark = process.argv[helper + 1] ?? "";
      if (!MARK_SHAPE.test(mark)) {
        console.error(ownMend`FAIL: --helper needs the mark its brief gave it after it, 6 to 80 letters, digits, dots, dashes or underscores. Mend: give that mark, as review-2481-c4ddc68`);
        process.exitCode = 2;
      } else {
        const out = line(cost([helperRecord(home, process.env.CLAUDE_CODE_SESSION_ID, mark)]));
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
        const now = context(ownRecord(home, process.env.CLAUDE_CODE_SESSION_ID));
        const shown = at >= 0 ? Number(given) : 0, viaVariable = variablePoint(process.env, shown), point = setPoint() || viaVariable;
        // (the settings' point is set aside where the session's tool shows it condenses past it: it does not condense there)
        if (now) console.log(contextLine(now, markOf(at >= 0 ? shown : undefined), shown > point && !viaVariable ? 0 : point));
      }
    } else if (file) {
      const text = tallyText(file), made = new Map();
      const counted = cost(records(home, process.env.CLAUDE_CODE_SESSION_ID), keptIn(text), made);
      const { branch, base } = branches();
      const parts = split(counted.all, splitIn(text), made, branch, base);
      const out = line(counted, parts.own);
      if (out) { console.log(out); keep(file, counted.all, Date.now(), parts); }
    }
  } catch { /* (nothing to say) */ }
}
