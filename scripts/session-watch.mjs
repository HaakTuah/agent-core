// The sessions past their marks (tasks/ways.md, "A session the core starts runs under the project's settings"; #2322):
// run by the orchestrator and the adviser at each wake, in a project's clone, on the records the session tool gives of
// the running sessions the core started that they can read, it names each that has no repository attached, condenses
// above the point the project sets, is past that point, past $40, or blocked for over 30 minutes. Check each reported
// wait under "Owner decisions" in tasks/tools.md before escalating. The records are a JSON array in a file,
// each a session as the cloud's tool gives it (`get_session`), bare
// or under `ccr`, or only the fields read, at the same paths: `id`, `session_status`, `status_bucket`, `updated_at`,
// `session_context.sources`, `external_metadata.context_usage.used_tokens`, `external_metadata.autocompact_state.threshold`
// and `external_metadata.usage.cost_usd`. It reads no title and no message and prints only ids, links, sizes, costs and
// times; a session archived, completed or failed is no longer running and is passed over. The point is the project's
// (session-cost.mjs, setPoint), else the core's hand-over mark, read for each session from where its own tool condenses
// (session-cost.mjs, markOf), as session-cost.mjs reads its own. It reads only, posts nothing, and exits 0 where it
// could read: what to do with a session named stays its starter's. Node's own modules only.
//
//   node core/scripts/session-watch.mjs --sessions <file>
//   node core/scripts/session-watch.mjs --recovery <file>  (session-recovery.mjs, #3063)
import path from "node:path";
import { recovery } from "./session-recovery.mjs";
import { jsonWithin } from "./guards.mjs";
import { named, readOwn } from "./own-read.mjs";
import { markOf, setPoint } from "./session-cost.mjs";
import { timeOf } from "./moment.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { own as ownMend } from "./own-mend.mjs";
guardProcess();

// The marks; how large a file of records may be; and the largest count of tokens and cost read, any larger taken as
// not given, so that no figure past what a session holds is printed.
export const COST = 40, WAITED = 30, SESSIONS_MAX = 1 << 20, TOKENS_MAX = 100_000_000, COST_MAX = 1_000_000;
const ID = /^session_[0-9A-Za-z]{1,64}$/u;
const n = v => v.toLocaleString("en-US");

// A state the tool gives in either form ("SESSION_STATUS_BUCKET_BLOCKED" or "blocked"), as its last word, lower case.
const word = v => (typeof v === "string" ? v.split("_").at(-1).toLowerCase() : "");
const count = v => (Number.isSafeInteger(v) && v >= 0 && v <= TOKENS_MAX ? v : null);
const money = v => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= COST_MAX ? v : null);
// Whether the session has a repository attached: true or false where its sources are given, null where not.
const attached = sources => (Array.isArray(sources) ? sources.some(x => typeof x?.git_repository?.url === "string" && x.git_repository.url !== "") : null);

// The sessions `text` gives, each { id, running, blocked, at, used, threshold, cost, repository }, or { problem } with
// its mend, which names a record refused by its place alone, so that nothing of it is printed.
export function readSessions(text) {
  const mend = ownMend`Mend: write the file as one JSON array of the running sessions the core started that the session tool gives (get_session), each its record or only the fields this script reads, no larger than ${SESSIONS_MAX} bytes`;
  const { value, problem } = jsonWithin(text, { bound: SESSIONS_MAX, what: "the sessions given", mend });
  if (problem) return { problem };
  if (!Array.isArray(value)) return { problem: `the sessions given are no JSON array. ${mend}` };
  const out = [];
  for (const [i, item] of value.entries()) {
    const s = item?.ccr && typeof item.ccr === "object" ? item.ccr : item;
    if (!s || typeof s !== "object" || typeof s.id !== "string" || !ID.test(s.id)) return { problem: `record ${i + 1} of the sessions given has no id of the form session_ and at most 64 letters or digits. ${mend}` };
    out.push(sessionOf(s));
  }
  return out;
}

// One session's record, its id read, as readSessions() gives it.
function sessionOf(s) {
  const meta = s.external_metadata ?? {}, bucket = word(s.status_bucket);
  return {
    id: s.id,
    running: word(s.session_status) !== "archived" && bucket !== "completed" && bucket !== "failed",
    blocked: bucket === "blocked",
    at: timeOf(s.updated_at),
    used: count(meta.context_usage?.used_tokens),
    threshold: count(meta.autocompact_state?.threshold),
    cost: money(meta.usage?.cost_usd),
    repository: attached(s.session_context?.sources),
  };
}

// The sessions in the file at `file`, as readSessions() reads them, or { problem } where it cannot be read, naming the
// file from the folder the script runs in.
export function sessionsIn(file) {
  let text;
  try { text = readOwn(file, { root: path.dirname(file), bound: SESSIONS_MAX }); } catch {
    return { problem: ownMend`--sessions needs a file after it that can be read, of at most ${SESSIONS_MAX} bytes: ${JSON.stringify(named(file ?? "(none)", process.cwd()))}. Mend: give the path of the file the sessions' records were written to` };
  }
  return readSessions(text);
}

// What each running session of `sessions` is past, at `now` (milliseconds) against `point`, the tokens the project sets
// it to condense at (0 where it sets none: each session's hand-over mark): { named: [{ id, past: [...] }], unread: the
// running sessions missing evidence needed to check at least one mark }.
export function watch(sessions, { now, point = 0 }) {
  const named = [];
  let unread = 0;
  for (const s of sessions.filter(x => x.running)) {
    if (s.repository === null || s.used === null || s.cost === null || (point && s.threshold === null) || (s.blocked && s.at === null)) unread++;
    const past = [s.repository === false ? "no repository attached" : "", abovePoint(s, point), contextPast(s, point), costPast(s), waitPast(s, now)].filter(Boolean);
    if (past.length) named.push({ id: s.id, past });
  }
  return { named, unread };
}

// What a session is past, one mark each, or "".
const abovePoint = (s, point) => (point && s.threshold !== null && s.threshold > point ? `it condenses at ${n(s.threshold)}, above the project's point of ${n(point)}` : "");
function contextPast(s, point) {
  const limit = point || markOf(s.threshold ?? undefined);
  if (s.used === null || s.used <= limit) return "";
  const its = !point && s.threshold !== null && s.threshold !== limit ? `; it condenses at ${n(s.threshold)}` : "";
  return `context ${n(s.used)} tokens, past ${point ? "the project's point" : "the core's hand-over mark"} of ${n(limit)}${its}`;
}
const costPast = s => (s.cost !== null && s.cost > COST ? `cost $${s.cost.toFixed(2)}, past $${COST}` : "");
function waitPast(s, now) {
  const waited = s.blocked && s.at !== null ? Math.floor((now - s.at) / 60_000) : 0;
  return waited > WAITED ? `possibly waiting on a person for ${waited} minutes, past ${WAITED}, verify the prompt before escalation` : "";
}

// The lines to print for watch()'s answer, out of `total` running sessions.
export function lines({ named, unread }, total) {
  const out = named.map(s => `${s.id} (https://claude.ai/code/${s.id}): ${s.past.join("; ")}.`);
  if (!named.length) out.push(unread ? "No running session was found past any mark that could be checked." : `None of the ${total} running sessions given is past its marks.`);
  if (unread) out.push(`Evidence was missing for one or more marks in ${unread} of ${total} running session${total === 1 ? "" : "s"}.`);
  return out;
}

// What the program prints for `args`, at `now` against the point the project sets (`set`, 0 where none): { lines } or
// { problem } with its mend.
export function run(args, { now, set = 0 }) {
  if (args.length === 2 && args[0] === "--recovery") return recovery(args[1]);
  if (args.length !== 2 || args[0] !== "--sessions") return { problem: ownMend`give the sessions' records, and nothing else: node core/scripts/session-watch.mjs --sessions <file>. Mend: write the records of the running sessions the core started that you can read, as the session tool gives them, to a file and give its path` };
  const sessions = sessionsIn(path.resolve(args[1]));
  if (!Array.isArray(sessions)) return sessions;
  return { lines: lines(watch(sessions, { now, point: set }), sessions.filter(s => s.running).length) };
}

if (started(import.meta.url)) {
  const out = run(process.argv.slice(2), { now: Date.now(), set: setPoint() });
  if ("problem" in out) { console.error(`FAIL: ${out.problem}`); process.exit(1); }
  for (const l of out.lines) console.log(l);
}
