// The orchestrator's lease (core/tasks/tools.md, "One orchestrator works a queue"; #1106): one issue of the project's,
// opened by the *owner's account* under the lease's title and labelled as labels.json's state marked `lease` (the label
// alone never makes one: any account that can write sets it), locked as it opens, whose newest lease comment names the session that holds the queue, its tool and how many
// builders it had running, its time the host's own (the comment's creation), and whose current text is the
// orchestrator's hand-off. Only comments the *owner's account* wrote are read: any other account's, and a session's word
// beyond what the issue shows, decide nothing (floor rule 4). GitHub's answers are untrusted (floor rule 4): each comment
// is read by its lines' form, a session's name and a tool's in a form of their own, and only the repository's name, an
// issue's number and a time in its form reach gh's route.
// Last line: yes.
// Done: stop competing wakes against a fresh lease or hand-over and refuse claims on incomplete pages or records.
//   - At a wake (--session): where another session's lease is fresh (younger than TERM_HOURS), or a hand-over note newer
//     than the newest lease names another or replaced this session's own lease, it prints "Stop:" and ends with 2, so the orchestrator deletes every wake of
//     its own and stops; else it writes its lease comment (renewing its own, or claiming a stale one, or one handed to it
//     or to any) and ends with 0. Where no lease issue stands, it opens one first, its text the hand-off's frame, and
//     locks it, locking it again at each wake that finds it unlocked, saying so at each where it cannot and going on.
//     Where more than one stands, it says so and reads a locked one holding the owner's account's leases first. Where
//     the comments it may read (PAGES pages of PER_PAGE, a page past gh's buffer unread) hold no lease of the owner's
//     account and do not reach back a day, the lease is unread: it neither claims nor fails, and the wake goes on
//     without one. Where gh acts as another account than the owner's, it writes
//     nothing: another session's fresh lease still stops the wake, and else the wake goes on without one, so such a
//     session neither opens an issue at each wake nor takes another's lease; a hand-over from it fails.
//   - Where no lease can stand (no repository on github.com, issues switched off, no gh here, or gh refused by its
//     sign-in: signed out, an app's token, an account that cannot see the repository) it says so and ends with 0: the
//     wake goes on without one ("Nothing locks a project"). Any other failure (a passing fault of the host's) ends with
//     1: this wake works no lane, and keeps its next only while work is in flight.
//   - Read alone (no --session): who holds the lease, its tool, its last wake and how long ago, whether that is over
//     COLD_MINUTES old (the holder's cache lapsed) and whether it had builders running, and so whether a new orchestrator
//     may be started; it writes nothing. Whoever starts one (the owner, the adviser) reads it first.
//   - A status read, claim or renewal reports an oversized hand-off. Its size never decides who may act.
//   - --hand-over <session or "any">: the hand-over note, written by whoever starts a fresh orchestrator in place of a
//     cold one, or by an orchestrator that stops keeping no wake; the session it names, or with "any" the next that
//     wakes save the holder it replaced, takes the lease.
//   - For the scheduled look (`dueIssue`, look.mjs): over the last LOOK_HOURS, a lease renewed by two sessions (a lease
//     of one session while another's was fresh, with no hand-over note between that names it or any), and a holder's
//     lease records more than COLD_MINUTES apart with builders recorded at the earlier wake. Also any
//     overdue expected wake, even after another record, or outstanding named hand-over (lease-wake.mjs).
//   - --expect records a justified wake with the lease. It never schedules or authorises one.
// It writes on the host only the lease comment, the hand-over note, the lease issue and its lock, and only where it is
// run with --session or --hand-over. Comments are read from the newest back, at most PAGES pages, never failing past
// them; an edited comment is never a lease record. The size advice alone reads the current brief, including edits.
// Node's own modules and gh.
//
//   node core/scripts/lease.mjs                                  who holds the lease, and whether one may be started
//   node core/scripts/lease.mjs --session <id> --tool <t> [--builders <n>] [--expect <UTC second>]   at a wake: renew, claim, or Stop
//   node core/scripts/lease.mjs --hand-over <id or any> [--tool <t>] [--from <holder>]   hand the lease over
//   --from guards a holder's own recovery against a changed lease or a lost reply. Check actual workers,
//   access and cancellation separately. Issue comments are not atomic. Confirm the write at source.
//   ... [--repo <owner>/<name>] [--owner <login>]               the repository and the owner's account, where not read
import { spawnSync } from "node:child_process";
import { CORE } from "./core-address.mjs";
import { aLogin, aRepository, oneLine, parseBounded } from "./guards.mjs";
import { repoOf } from "./inbox.mjs";
import { LEASE_OPENER, LIST } from "./labels.mjs";
import { overdue, stopped, wakeIsLate, wakeTime } from "./lease-wake.mjs";
import { timeOf } from "./moment.mjs";
import { ownerOf, plainEnv } from "./releases.mjs";
import { readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

export const LABEL = Object.keys(LIST.state).find(s => LIST.state[s].lease === true);
export const ISSUE_TITLE = "The orchestrator's lease and hand-off";
export const TITLE = "The orchestrator's lease shows two holders or a late wake";
// A lease is fresh this long after its holder's last wake (a few hours, a first guess); a holder's cache lapses an
// hour after its last step; the look reads this far back; the most comments read.
export const TERM_HOURS = 3, COLD_MINUTES = 60, LOOK_HOURS = 26, PAGES = 10, PER_PAGE = 30;
const MAX_LOOK_FINDINGS = 100; // Leave room for long session IDs and the issue's attribution.
const HAND_OFF_MARK = 20 * 1024;
export const SENDER = "by:orchestrator";
const HOUR = 3600000, MINUTE = 60000;
const SESSION = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/u, TOOL = /^[a-z][a-z0-9-]{0,39}$/u;
export const OPENER = LEASE_OPENER;

// The attribution line each text it writes ends with (floor rule 4: an agent's text under the owner's account says so,
// and is never read as the owner's own word), naming the tool of the session that ran it where it is given.
export const signed = tool => `\n\n---\n_Generated by [the core's lease script, for ${tool ? `a ${tool} session` : "a session"}](https://github.com/${CORE}/blob/main/scripts/lease.mjs)_`;
// The lease comment and the hand-over note as the script writes them, and as `entryOf` reads them back.
export const leaseText = ({ session, tool, builders, expect = null }) => [
  OPENER, `Lease: ${session}`, `Tool: ${tool}`, `Builders: ${builders}`,
  ...(expect ? [`Expected wake: ${expect}`] : []),
].join("\n") + signed(tool);
export const handOverText = (to, opener = OPENER, tool = null) => [opener, `Hand-over: ${to}`].join("\n") + signed(tool);

const valueOf = (lines, key) => {
  const found = lines.filter(l => l.startsWith(`${key}:`));
  if (!found.length) return undefined;
  return found.length === 1 && found[0].startsWith(`${key}: `) ? found[0].slice(key.length + 2).trim() : null;
};

const sameLogin = (a, b) => aLogin(a) && aLogin(b) && a.toLowerCase() === b.toLowerCase();

// A comment's lines and the host's time where the owner's account wrote it, in a size the reader takes; else null.
function authored(comment, owner) {
  if (!sameLogin(comment?.user?.login, owner)) return null;
  const at = timeOf(comment.created_at), edited = timeOf(comment.updated_at);
  if (at === null || (comment.updated_at !== undefined && edited !== at) || typeof comment.body !== "string" || comment.body.length > 4000) return null;
  return { at, lines: comment.body.split(/\r?\n/u).map(l => l.trim()) };
}

// A lease's lines read as { kind: "lease", session, tool, builders, at, expect }, or null where one is out of its form.
function leaseOf(lines, session, at) {
  const tool = valueOf(lines, "Tool") ?? "", builders = Number(valueOf(lines, "Builders") ?? NaN);
  const expect = valueOf(lines, "Expected wake");
  const fits = SESSION.test(session) && TOOL.test(tool) && Number.isInteger(builders) && builders >= 0 && builders <= 999;
  return fits ? { kind: "lease", session, tool, builders, at, expect } : null;
}

// A comment read as { kind: "lease", session, tool, builders, at, expect } or { kind: "hand-over", to, at }, or null: one the
// owner's account did not write, one with no time of the host's, and one whose lines are of neither form (both, or a
// key twice, is neither).
export function entryOf(comment, owner) {
  const got = comment && typeof comment === "object" ? authored(comment, owner) : null;
  if (!got) return null;
  const session = valueOf(got.lines, "Lease"), to = valueOf(got.lines, "Hand-over");
  if (session && to === undefined) return leaseOf(got.lines, session, got.at);
  const handed = to && session === undefined && SESSION.test(to);
  return handed ? { kind: "hand-over", to, at: got.at } : null;
}

// GitHub lists issue comments by ascending ID. Pages are prepended in that order and
// the stable sort preserves it when creation times coincide, including across pages.
export const entriesOf = (comments, owner) => (Array.isArray(comments) ? comments : []).map(c => entryOf(c, owner)).filter(Boolean).sort((a, b) => a.at - b.at);

const inTerm = (entry, now) => now - entry.at < TERM_HOURS * HOUR;
const ago = (at, now) => Math.max(0, Math.round((now - at) / MINUTE));

// Who holds the lease at `now`, from the entries (entriesOf): { holder, tool, builders, at, minutes, fresh, cold,
// handedTo } where a lease stands (handedTo: the session or "any" a hand-over note newer than it names), else null.
export function holding(entries, now) {
  const lease = entries.findLast(e => e.kind === "lease");
  const latest = entries.at(-1);
  const note = latest?.kind === "hand-over" ? latest : null;
  if (!lease && !note) return null;
  const base = lease ? { holder: lease.session, tool: lease.tool, builders: lease.builders, at: lease.at, minutes: ago(lease.at, now) } : { holder: null, tool: null, builders: 0, at: note.at, minutes: ago(note.at, now) };
  const stranded = !!note && note.to !== "any" && !inTerm(note, now);
  return {
    ...base, fresh: inTerm(base, now), cold: now - base.at > COLD_MINUTES * MINUTE,
    handedTo: note?.to ?? null, noteAt: note?.at ?? null, stranded, expect: lease?.expect,
  };
}

// Neither a fresh claimant nor a named successor may reuse a holder in readable history.
const heldBefore = (entries, session) => entries.some(e => e.kind === "lease" && e.session === session);

// What a wake of session `me` does: { act: "renew" | "claim" | "stop", why }.
export function decide(entries, me, now) {
  const h = holding(entries, now);
  if (!h) return { act: "claim", why: "no lease stands" };
  // Never recycle a superseded holder, even after the successor goes stale.
  if (h.holder !== me && heldBefore(entries, me))
    return { act: "stop", why: "another session already replaced this holder" };
  if (h.handedTo !== null) {
    if (h.holder === me) return { act: "stop", why: "a hand-over note newer than this session's lease replaced it" };
    if (h.handedTo === "any") return { act: "claim", why: "the lease was handed over to the next that wakes" };
    if (h.handedTo === me) return { act: "claim", why: "the lease was handed over to this session" };
    if (!h.stranded) return { act: "stop", why: `a hand-over note names ${h.handedTo}` };
    return { act: "claim", why: `the hand-over note to ${h.handedTo} is over ${TERM_HOURS} hours old and it never took the lease` };
  }
  if (h.holder === me) return { act: "renew", why: "this session holds the lease" };
  if (h.fresh) return { act: "stop", why: `${h.holder} (${h.tool}) holds the lease, its last wake ${h.minutes} minutes ago` };
  return { act: "claim", why: `the lease of ${h.holder} is stale, its last wake ${h.minutes} minutes ago` };
}

// The lines read alone print: who holds it and whether a new orchestrator may be started.
export function said(h) {
  if (!h) return ["No lease stands: a new orchestrator may be started."];
  const when = new Date(h.at).toISOString().replace(/\.\d{3}Z$/u, "Z");
  const out = h.holder ? [`Held by ${h.holder} (${h.tool}), its last wake ${when}, ${h.minutes} minutes ago, with ${h.builders} builder${h.builders === 1 ? "" : "s"} running.`] : [];
  if (!h.handedTo && h.expect) out.push(`Expected wake: ${wakeTime(h.expect) === null ? "unreadable" : h.expect}.`);
  if (h.stranded) out.push(`The hand-over to ${h.handedTo} is stale. Check the stop switch, holds, live sessions and builders. Confirm the intended successor is inactive before naming a replacement. The previous holder stays stopped.`);
  else if (h.handedTo) out.push(`Handed over to ${h.handedTo === "any" ? "the next that wakes" : h.handedTo}: ${h.handedTo === "any" ? "a new orchestrator may be started" : "only that session takes it"}.`);
  else if (!h.fresh) out.push(`The lease is stale. Verify the hand-off, stop switch, holds and actual sessions and builders. Only with work due and no one still running may a new orchestrator be started.`);
  else if (h.cold && h.builders === 0) out.push(`Its last wake is over an hour old and it had no builder running. Check for later builder starts, live sessions, holds and the stop switch. If work is due and nobody is running, name one fresh successor with \`--hand-over <id>\` (or release with \`--hand-over any\` when unnamed). Do not wake the old holder.`);
  else if (h.cold) out.push(`Its last wake is over an hour old, but it had builders running, which report to it: do not replace it. Wake only for an expected change or necessary productive work.`);
  else out.push("Its last wake is within the hour: do not start another.");
  return out;
}

function conflict(held, note, claim) {
  if (note) {
    if (note.to !== "any" && note.to !== claim.session && inTerm(note, claim.at))
      return `${claim.session} took the lease while the hand-over named ${note.to}`;
  } else if (held && held.session !== claim.session && inTerm(held, claim.at)) {
    return `renewed by two sessions: ${claim.session} took the lease ${ago(held.at, claim.at)} minutes after ${held.session}'s wake, with no hand-over note between`;
  }
  return null;
}

// An interval ends at the next record. Count its time and the builder count at the earlier wake.
function wakeGap(earlier, next) {
  if (earlier?.kind !== "lease" || next.kind === "incomplete") return null;
  if (wakeIsLate(earlier, next.at)) {
    const record = next.kind === "lease" ? `lease for ${next.session}` : `hand-over to ${next.to}`;
    return `${earlier.session} expected a wake at ${earlier.expect}. The next lease or hand-over was a ${record} recorded at ${iso(next.at)}.`;
  }
  if (next.kind === "lease" && earlier.session === next.session && earlier.builders > 0 && next.at - earlier.at > COLD_MINUTES * MINUTE) {
    const builders = `${earlier.builders} builder${earlier.builders === 1 ? "" : "s"}`;
    return `${next.session}'s lease records are ${ago(earlier.at, next.at)} minutes apart (${iso(earlier.at)} to ${iso(next.at)}). The earlier lease lists ${builders} running.`;
  }
  return null;
}

// Keep claim conflicts and recorded wake intervals in order, including the first interval that ends within the look.
export function faults(history, from) {
  const out = [];
  let held = null, note = null, earlier = null;
  for (const record of history) {
    if (record.at >= from) {
      const clash = record.kind === "lease" && conflict(held, note, record);
      if (clash) out.push(clash);
      const gap = wakeGap(earlier, record);
      if (gap) out.push(gap);
    }
    if (record.kind === "hand-over") note = record;
    if (record.kind === "lease") {
      held = record;
      note = null;
    }
    earlier = record;
  }
  return out;
}

const plain = route => route.split("?")[0];
// Why no lease can stand, where gh failed for good in a way only the owner mends (not here, or refused by its sign-in),
// else null: a passing fault (a 5xx, a timeout) is none.
export function refusalOf(r, route) {
  const err = String(r.stderr || "");
  if (r.error?.code === "ENOENT") return "gh is not installed here";
  if (r.status === 4 || /HTTP 401|gh auth login/u.test(err)) return "gh is not signed in here (gh auth login)";
  if (/HTTP 403/u.test(err) && !/rate limit/iu.test(err)) return "gh's sign-in is refused here (HTTP 403: a token without the grant, an app's, or an organisation's sign-in)";
  if (/HTTP 404/u.test(err) && /^repos\/[^/]+\/[^/]+$/u.test(plain(route))) return "gh's account cannot see the repository";
  return null;
}
// (`overflow`: an answer past gh's buffer, which the comments' reader reads as unread)
const ghFailed = (r, what, route) => Object.assign(new Error(`gh could not ${what} ${plain(route)}: ${oneLine(String(r.stderr || r.error || "")).trim().slice(0, 200)}`), { refused: refusalOf(r, route), overflow: r.error?.code === "ENOBUFS" });
const ghRead = route => {
  const r = spawnSync("gh", ["api", route], { encoding: "utf8", maxBuffer: 1 << 24, timeout: 60000, env: plainEnv() });
  if (r.status !== 0) throw ghFailed(r, "read", route);
  return parseBounded(r.stdout);
};
const ghWrite = (route, payload, method = "POST") => {
  const r = spawnSync("gh", ["api", "-X", method, route, "--input", "-"], { input: JSON.stringify(payload), encoding: "utf8", maxBuffer: 1 << 24, timeout: 60000, env: plainEnv() });
  if (r.status !== 0) throw ghFailed(r, "write", route);
  return r.stdout.trim() ? parseBounded(r.stdout) : null;
};

// The lease issues among the host's answer: open issues, no pull request, each opened by the owner's account under the
// lease's title (the label the query asks never enough), lowest number first.
export const leaseIssues = (got, owner) => (Array.isArray(got) ? got : [])
  .filter(i => i && !i.pull_request && Number.isInteger(i.number) && i.number > 0 && i.title === ISSUE_TITLE && sameLogin(i.user?.login, owner))
  .sort((a, b) => a.number - b.number);

// The lease issue read where more than one stands: a locked one before an unlocked, then one holding a lease of the
// owner's account (`holds`), then the lowest number.
export function chosenIssue(issues, holds = () => false) {
  if (issues.length < 2) return issues[0];
  const score = new Map(issues.map(i => [i, (i.locked === true ? 2 : 0) + (holds(i) ? 1 : 0)]));
  return [...issues].sort((a, b) => score.get(b) - score.get(a) || a.number - b.number)[0];
}

// Whether the comments read (`comments`) are the lease unread: they stop short of `since` and hold no owner's lease.
export const unread = (rows, entries) => rows?.short === true && !entries.some(e => e.kind === "lease");

// An omitted row can hide a renewal or a contradictory start. Require complete pages and ordered host times before using a cutoff.
export function checkPages(count) {
  let newer = Infinity, laterId = Infinity;
  return (rows, page) => {
    const expected = Math.min(PER_PAGE, count - (page - 1) * PER_PAGE);
    if (!Number.isSafeInteger(count) || rows.length !== expected) throw new Error("incomplete lease comment page");
    for (let i = rows.length - 1; i >= 0; i--) {
      const at = timeOf(rows[i]?.created_at), id = rows[i]?.id;
      if (at === null || at > newer) throw new Error("undated or out-of-order lease comment");
      if (id !== undefined) {
        if (!Number.isSafeInteger(id) || id < 1 || id >= laterId) throw new Error("invalid or out-of-order lease comment ID");
        laterId = id;
      }
      newer = at;
    }
  };
}

// The host as the script reads and writes it: the repository's answer, the login gh acts as, the lease issues, an
// issue's comments from the newest back to the first older than `since` (an ISO time), at most PAGES pages of PER_PAGE,
// `short` where they stop before it (the bound, or a page past gh's buffer). A caller can check each page before its
// times are used to stop, returning false to read further. Also provides the lease issue opened and locked
// ({ number, locked, why }), and an issue locked ({ locked, why }).
export function hostOf(repo, read = ghRead, write = ghWrite) {
  if (!aRepository(repo)) throw new Error("no repository in the form owner/name");
  const lock = number => {
    try { write(`repos/${repo}/issues/${number}/lock`, {}, "PUT"); return { locked: true, why: "" }; }
    catch (e) { return { locked: false, why: oneLine(String(e.message)).slice(0, 200) }; }
  };
  return {
    repository: () => read(`repos/${repo}`),
    stopped: () => stopped(read(`repos/${repo}/git/matching-refs/heads/agents-stop`)),
    login: () => read("user")?.login ?? null,
    issues: owner => {
      if (!aLogin(owner)) return [];
      const got = read(`repos/${repo}/issues?labels=${LABEL}&state=open&creator=${owner}&per_page=100`);
      if (!Array.isArray(got)) throw new Error("GitHub gave no list of lease issues");
      return leaseIssues(got, owner);
    },
    comments: (issue, since, checkPage = null) => {
      const from = timeOf(since) ?? 0, count = issue?.comments;
      const last = Number.isInteger(count) && count > 0 ? Math.ceil(count / PER_PAGE) : 1;
      const rows = Object.assign([], { short: last > PAGES });
      for (let page = last; page >= 1 && page > last - PAGES; page--) {
        let got;
        try { got = read(`repos/${repo}/issues/${issue.number}/comments?per_page=${PER_PAGE}&page=${page}`); }
        catch (e) { if (e.overflow) { rows.short = true; return rows; } throw e; }
        if (!Array.isArray(got)) throw new Error("GitHub gave no list of comments");
        const canStop = checkPage?.(got, page) !== false;
        rows.unshift(...got);
        if (canStop && got.some(c => (timeOf(c?.created_at) ?? 0) < from)) { rows.short = false; break; }
      }
      return rows;
    },
    lock,
    open: tool => {
      const got = write(`repos/${repo}/issues`, { title: ISSUE_TITLE, labels: [LABEL, SENDER], body: frame() + signed(tool) });
      if (!Number.isInteger(got?.number) || got.number < 1) throw new Error("GitHub gave no issue's number for the lease issue it opened");
      return { number: got.number, comments: 0, ...lock(got.number) };
    },
    comment: (number, body) => write(`repos/${repo}/issues/${number}/comments`, { body }),
  };
}

// The hand-off's frame, the lease issue's first text, which the orchestrator keeps current at each change.
export const frame = () => [
  LIST.headings.current,
  "",
  "The newest lease comment names the queue holder (core/tasks/tools.md, \"One orchestrator works a queue\"). Update this hand-off at each change so a fresh orchestrator can resume from it. Link accessible decisions and give any missing context safe to share.",
  "",
  "**Lanes and their pull requests, and what each waits on:** none yet.",
  "**Orders for now in force:** none.",
  "**Next:** the first wake's work.",
  "",
  "Found while: an orchestrator's first wake, taking the lease.",
].join("\n");

const iso = t => new Date(t).toISOString().replace(/\.\d{3}Z$/u, "Z");
const hasLeaseLine = record => record?.lines.some(line => /^(?:Lease|Hand-over):/u.test(line));

// Use the same bounded history to choose an issue, read it and decide a claim. Continue
// past ordinary remarks and hand-overs to the last holder, even outside the look window.
function leaseReader(h, owner, now, look = false) {
  const from = now - LOOK_HOURS * HOUR, since = iso(from - TERM_HOURS * HOUR), seen = new Map();
  return issue => {
    if (seen.has(issue)) return seen.get(issue);
    let found = false, predecessor = false, readCount = 0, originalCutoff = 0;
    const check = checkPages(issue.comments);
    const historyRows = h.comments(issue, since, (page, number) => {
      check(page, number);
      found ||= page.some(c => entryOf(c, owner)?.kind === "lease");
      if (!look) return found;
      // The advisory reader also needs the record before its first possible finding. Remarks can cross the cutoff first.
      readCount += page.length;
      if (originalCutoff === 0 && found && page.length && timeOf(page[0].created_at) < timeOf(since)) originalCutoff = readCount;
      predecessor ||= page.some(c => timeOf(c.created_at) < from && entryOf(c, owner));
      return found && predecessor;
    });
    // Keep the original snapshot for readers of the current lease and session activity.
    const rows = originalCutoff > 0 && (historyRows.short || historyRows.length > originalCutoff)
      ? Object.assign(historyRows.slice(-originalCutoff), { short: false }) : historyRows;
    const entries = entriesOf(rows, owner);
    const last = rows.findLast(c => hasLeaseLine(authored(c, owner)));
    const uncertain = !!last && !entryOf(last, owner);
    if (!entries.length && uncertain) throw new Error("no readable lease or hand-over among the owner's lease records");
    const view = { rows, entries, uncertain, historyRows };
    seen.set(issue, view);
    return view;
  };
}

const choose = (issues, read) => chosenIssue(issues, i => read(i).entries.some(e => e.kind === "lease"));

// All the look's lease readers use one snapshot, including on a failed read. Choosing among
// competing issues may already have read the winning issue's comments.
export function lookLease(ctx, host = undefined) {
  const cache = ctx.lease ?? {};
  if ("failure" in cache) throw cache.failure;
  try { cache.view ??= leaseView(ctx, host); }
  catch (e) { cache.failure = e; throw e; }
  return cache.view;
}

function leaseView({ repo, owner, at }, host = () => hostOf(repo)) {
  const now = timeOf(at) ?? Date.now(), h = host();
  const read = leaseReader(h, owner, now, true), issue = choose(h.issues(owner), read);
  return { now, issue, stopped: h.stopped, ...(issue && read(issue)) };
}

// The newest lease can identify today's holder even where earlier wakes or holders are missing.
// Only a complete read can clear a finding about the whole look period.
export const noHistoryFinding = (title, rows) => rows.short
  ? { title, body: null, unread: "the lease comments stopped short of the look's reach" }
  : { title, body: null };

// An incomplete owner record could hide the end of an interval. Keep it in the look's history alone.
function historyOf(rows, owner, now) {
  return rows.flatMap(comment => {
    const entry = entryOf(comment, owner);
    if (entry) return entry.at <= now ? [entry] : [];
    const unread = authored(comment, owner);
    return hasLeaseLine(unread) && unread.at <= now ? [{ kind: "incomplete", at: unread.at }] : [];
  }).sort((a, b) => a.at - b.at);
}

// Historical failures stand independently of the latest expectation and stop switch.
function findings(entries, history, from, now, stopped) {
  const found = faults(history, from);
  try {
    const pending = overdue(holding(entries, now), now);
    if (pending && !stopped()) found.push(pending);
  } catch (error) {
    if (!found.length) throw error;
    found.push("The current wake or hand-over could not be checked. Verify the lease and stop switch.");
  }
  return found;
}

// The scheduled look's reader (look.mjs, DUE): its issue while a recent or outstanding fault stands, closed once none
// does; none at all where no lease issue stands, or no repository on the host is named.
export function dueIssue(ctx, host = undefined) {
  if (!aRepository(ctx.repo ?? "")) return null;
  try {
    const { issue, entries, rows, historyRows, now, stopped, uncertain } = lookLease(ctx, host);
    if (timeOf(ctx.at) === null || !aLogin(ctx.owner)) throw new Error("missing lease evidence, look time or owner");
    if (!issue) return null;
    if (unread(rows, entries)) return { title: TITLE, owner: true, body: `The orchestrator's lease (#${issue.number}; \`node core/scripts/lease.mjs\`) cannot be read: the comments it reads hold no lease of the owner's account, so no wake can hold the lease and none stops another. For the owner: hide or delete the comments after the newest lease and lock #${issue.number}, or close it so the next wake opens a fresh one.` };
    const from = now - LOOK_HOURS * HOUR, history = historyOf(historyRows, ctx.owner, now);
    const found = findings(entries, history, from, now, stopped);
    if (!found.length && uncertain) throw new Error("the latest lease or hand-over is incomplete");
    if (!found.length) {
      const first = history.findIndex(record => record.at >= from);
      if (first >= 0 && history.slice(Math.max(0, first - 1)).some(record => record.kind === "incomplete"))
        throw new Error("lease or hand-over history is incomplete");
      return noHistoryFinding(TITLE, historyRows);
    }
    const shown = found.slice(-MAX_LOOK_FINDINGS);
    return {
      title: TITLE, owner: false,
      body: [
        `The orchestrator's lease (#${issue.number}; \`node core/scripts/lease.mjs\`; core/tasks/tools.md, "One orchestrator works a queue") shows these outstanding or recent findings (history over ${LOOK_HOURS} hours):`,
        "",
        ...shown.map(f => `- ${f}`),
        ...(shown.length < found.length ? ["", `Showing the latest ${shown.length} of ${found.length} findings. See lease issue #${issue.number} for the recorded comments.`] : []),
        ...(historyRows.short ? ["", "The lease comments stopped short of the look's reach."] : []),
        "",
        "Check the lease, hand-off, stop switch, holds and actual sessions and builders. The session without the lease deletes its wakes and stops. Check gaps for missed work. Cache age alone calls for no wake.",
        "This report grants no authority. Before cold succession verify nobody is still running, including any named successor. If work is still due, name one eligible successor and confirm its claim.",
      ].join("\n"),
    };
  } catch (e) { return { title: TITLE, body: null, unread: `the orchestrator's lease could not be read: ${oneLine(String(e.message)).slice(0, 200)}` }; }
}

const KEYS = { "--session": "session", "--tool": "tool", "--builders": "builders", "--expect": "expect", "--hand-over": "handOver", "--from": "from", "--repo": "repo", "--owner": "owner" };
// What makes the options wrong, each with what it says: the first that holds fails them.
const WRONG = [
  [o => o.expect !== null && (!o.session || wakeTime(o.expect) === null), "--expect needs --session and a UTC time YYYY-MM-DDTHH:MM:SSZ"],
  [o => o.session !== null && !SESSION.test(o.session), "--session is no session's name: letters, digits and _ . : - alone, at most 100"],
  [o => o.session !== null && !TOOL.test(o.tool ?? ""), "--session needs --tool, the tool's name in lower case (claude, codex)"],
  [o => o.tool !== null && !TOOL.test(o.tool), "--tool is the tool's name in lower case (claude, codex)"],
  [o => !Number.isInteger(o.builders) || o.builders < 0 || o.builders > 999, "--builders is a whole number of builders running"],
  [o => o.handOver !== null && o.handOver !== "any" && !SESSION.test(o.handOver), "--hand-over names a session, or any"],
  [o => o.handOver !== null && o.session !== null, "--hand-over and --session go apart"],
  [o => o.from !== null && (!SESSION.test(o.from) || !o.handOver || (o.handOver !== "any" && o.from === o.handOver)), "--from needs the current holder and --hand-over to a different session or any"],
  [o => o.repo !== null && !aRepository(o.repo), "--repo is owner/name"],
  [o => o.owner !== null && !aLogin(o.owner), "--owner is an account's login"],
];

// The options, or { fail }.
export function optionsOf(argv) {
  const o = { session: null, tool: null, builders: 0, expect: null, handOver: null, from: null, repo: null, owner: null };
  for (let i = 0; i < argv.length; i += 2) {
    const key = KEYS[argv[i]], value = argv[i + 1];
    if (!Object.hasOwn(KEYS, argv[i])) return { fail: `${oneLine(argv[i])} is no option of this script (${Object.keys(KEYS).join(", ")})` };
    if (value === undefined || value.startsWith("--")) return { fail: `${argv[i]} needs a value` };
    if (["from", "handOver", "expect"].includes(key) && o[key] !== null) return { fail: `${argv[i]} given twice` };
    o[key] = key === "builders" ? Number(value) : value;
  }
  const wrong = WRONG.find(([holds]) => holds(o));
  return wrong ? { fail: wrong[1] } : o;
}

function repoHere() {
  if (process.env.GITHUB_ACTIONS === "true" && aRepository(process.env.GITHUB_REPOSITORY ?? "")) return process.env.GITHUB_REPOSITORY;
  return repoOf(gitSync(["config", "--get", "remote.origin.url"], { encoding: "utf8", env: plainEnv() }).stdout);
}
const manifestOwner = () => { try { return ownerOf(readOwn("core-manifest.md")); } catch { return null; } };

// The line printed where no lease can stand, and the wake goes on ("Nothing locks a project").
const UNREAD = issue => `the comments it reads of #${issue.number} hold no lease of the owner's account and do not reach back a day, so the lease is unread and it claims none; whether another orchestrator runs cannot be told, so name it to the owner in the report`;
export const noLease = why => `No lease can stand here: ${why}. The wake goes on without one, saying so in its report.`;

// Whether a lease can stand here, and as whom the script writes: { code } where the run ends there (issues switched
// off, or a hand-over from another account), else { as }: null where gh acts as the owner's account (read alone, it
// writes nothing and asks not), else what it acts as.
function standing(h, o, print) {
  const got = h.repository();
  if (got?.has_issues === false) {
    if (o.from) throw new Error("issues are switched off");
    print(noLease("its issues are switched off"));
    return { code: 0 };
  }
  const login = o.session !== null || o.handOver !== null ? h.login() : o.who;
  const as = sameLogin(login, o.who) ? null : `gh acts as ${aLogin(login ?? "") ? login : "no account it could name"}, not the owner's account ${o.who}`;
  if (as && o.handOver !== null) { console.error(own`FAIL: ${as}, so it wrote no hand-over note. Mend: sign gh in as ${o.who}, then run it again`); return { code: 1 }; }
  return { as };
}

// The lease issue opened and locked, said so, or said where it could not be locked.
function opened(h, o, print) {
  const issue = h.open(o.tool);
  print(`Opened the lease issue #${issue.number}${issue.locked ? ", locked" : `. It could not be locked (${issue.why}): the lease goes on, reading the owner's account's comments alone; lock it by hand`}.`);
  return issue;
}

// An incomplete record cannot release a queue. Keep definite stops and let the current
// holder renew a fresh lease. A later complete record resolves the uncertainty.
function currentIssue(all, read, session, now) {
  const issue = choose(all, read);
  if (!issue) return issue;
  const { entries, uncertain } = read(issue);
  if (!uncertain) return issue;
  const act = session && decide(entries, session, now).act;
  if (act === "stop" || (act === "renew" && holding(entries, now).fresh)) return issue;
  throw new Error("the latest lease or hand-over is incomplete");
}

// A failed check never falls back to the starter's unguarded hand-over.
function guardRelease(h, all, entries, from, now) {
  if (!from) return;
  const current = holding(entries, now);
  if (all.length !== 1 || current?.holder !== from || current.handedTo || !current.fresh || current.at > now)
    throw new Error("no single current lease for this holder or already handed over");
  if (current.builders || current.expect !== undefined || h.stopped() !== false)
    throw new Error("check workers, cancellation and stop switch before releasing the lease");
}

function handOver(h, o, all, issue, entries, now, print) {
  const open = o.handOver === "any";
  if (!open && heldBefore(entries, o.handOver)) {
    console.error(own`FAIL: the named successor already held this lease. Mend: verify a fresh successor before handing over`);
    return 1;
  }
  guardRelease(h, all, entries, o.from, now);
  h.comment(issue.number, handOverText(o.handOver, OPENER, o.tool));
  print(`Handed the lease (#${issue.number}) over to ${open ? "the next that wakes" : o.handOver}.`);
  return 0;
}

// GitHub supplies the comments but has no size advisory for the current lease brief.
// A newer gathered note settles the question even if earlier pages are missing.
// The description needs complete history: the lease reader may have stopped at its time cutoff.
const briefText = text => typeof text === "string" && text.length <= 65536;

// "One current text": the declaration opens the note, optionally after its session opener.
// Skip blank lines and up to three spaces (four can start a code block). Count the original text.
const opening = body => body.replace(/^(?:[ \t]*\r?\n)* {0,3}/u, "");
function declaresBrief(body) {
  const start = opening(body), opener = start.slice(0, start.indexOf(":") + 1);
  const sender = opener.slice(0, -1).replace(/, on #\d+$/u, "");
  const session = opener === OPENER || (sender.startsWith("From ") && LIST.openers.includes(sender));
  const text = session ? opening(start.slice(opener.length)) : start;
  const marker = LIST.headings.current;
  return text.startsWith(marker) && (text.length === marker.length || /\s/u.test(text[marker.length]));
}

function handOffText(issue, rows, owner) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i], author = row?.user?.login;
    if (typeof author !== "string" || !author) return null;
    if (!sameLogin(author, owner)) continue;
    if (!briefText(row.body)) return null;
    if (declaresBrief(row.body)) return row.body;
  }
  return !rows.short && rows.length === issue.comments && briefText(issue.body) ? issue.body : null;
}

function handOffAdvice(issue, rows, owner) {
  const body = handOffText(issue, rows, owner);
  if (body === null) return `\nHand-off #${issue.number} size unknown. Verify the issue's current text before relying on the brief.`;
  const bytes = Buffer.byteLength(body);
  if (bytes <= HAND_OFF_MARK) return "";
  return `\nHand-off #${issue.number} is ${bytes} UTF-8 bytes, past the ${HAND_OFF_MARK}-byte mark. `
    + "Use the newest gathered note marked current by the owner's account, or the description if none. "
    + "The holder preserves older notes and moves only settled history to a signed note. "
    + "Start each summary with YYYY-MM-DD. Use one dated line of prose in your own plain words "
    + "with source links, no copied text or current-text markers.";
}

// What a run with an issue (or none) does, once the host answers: prints its lines and gives its exit code.
function run(h, o, now, print) {
  const here = standing(h, o, print);
  if (here.code !== undefined) return here.code;
  const read = leaseReader(h, o.who, now), all = h.issues(o.who);
  let issue = currentIssue(all, read, o.session, now);
  if (all.length > 1) print(`${all.length} lease issues stand (${all.map(i => `#${i.number}`).join(", ")}): it reads #${issue.number}; close the others by hand.`);
  if (here.as) return readOnly(read, issue, o, now, print, here.as);
  if (!issue && o.session === null) {
    if (o.handOver === null) { print(said(null).join("\n")); return 0; }
    console.error(own`FAIL: no lease issue stands to hand over. Mend: nothing to hand over; the next orchestrator's wake opens it`);
    return 1;
  }
  const unlocked = issue?.locked === false && o.session !== null;
  if (!issue) issue = opened(h, o, print);
  if (unlocked) {
    const l = h.lock(issue.number);
    print(l.locked ? `Locked the lease issue #${issue.number} again.` : `The lease issue #${issue.number} is unlocked and could not be locked (${l.why}): lock it by hand.`);
  }
  const { rows, entries } = read(issue);
  if (unread(rows, entries)) {
    if (o.handOver !== null) throw new Error("cannot hand over an unread lease");
    print(noLease(UNREAD(issue)));
    return 0;
  }
  if (o.handOver !== null) return handOver(h, o, all, issue, entries, now, print);
  if (o.session === null) { print([`The lease: #${issue.number}.`, ...said(holding(entries, now))].join("\n") + handOffAdvice(issue, rows, o.who)); return 0; }
  return wake(h, issue, rows, entries, o, now, print);
}

// A wake where gh acts as another account: it writes nothing, opening no issue and taking no lease; another session's
// fresh lease still stops it, and else the wake goes on without one, saying so.
function readOnly(read, issue, o, now, print, as) {
  const { rows, entries } = issue ? read(issue) : { rows: [], entries: [] };
  if (issue && unread(rows, entries)) { print(noLease(`${UNREAD(issue)}, and ${as}`)); return 0; }
  const d = issue ? decide(entries, o.session, now) : { act: "claim" };
  if (d.act === "stop") { print(`Stop: ${d.why} (#${issue.number}). Delete every wake of your own and stop; keep no wake.`); return 2; }
  print(noLease(`${as}, so it writes nothing (sign gh in as ${o.who} to hold the lease)`));
  return 0;
}

// A wake: Stop where another holds the lease, else the lease comment written.
function wake(h, issue, rows, entries, o, now, print) {
  const d = decide(entries, o.session, now);
  if (d.act === "stop") { print(`Stop: ${d.why} (#${issue.number}). Delete every wake of your own and stop; keep no wake.`); return 2; }
  const advice = handOffAdvice(issue, rows, o.who);
  h.comment(issue.number, leaseText(o));
  print(`${d.act === "renew" ? "Renewed" : "Claimed"} the lease (#${issue.number}): ${d.why}.${o.expect ? ` Expected wake: ${o.expect}.` : ""} Schedule a wake only for a concrete expected change or necessary productive work in flight (core/tasks/tools.md).${advice}`);
  return 0;
}

export function main(argv, { host = hostOf, now = Date.now(), print = console.log, repo = null, owner = null, here = repoHere } = {}) {
  const o = optionsOf(argv);
  if (o.fail) { console.error(own`FAIL: ${o.fail}. Mend: run it as its header shows`); return 1; }
  if (o.expect && wakeTime(o.expect) <= now) { console.error(own`FAIL: --expect is not in the future. Mend: check the clock and supply the next justified wake in UTC`); return 1; }
  const where = o.repo ?? repo ?? here();
  if (!where && o.from) { console.error(own`FAIL: no repository. Mend: check origin and the lease before any hand-over`); return 1; }
  if (!where) { print(noLease("no repository on github.com could be read from origin (give --repo <owner>/<name> where it is one)")); return 0; }
  o.who = o.owner ?? owner ?? manifestOwner() ?? where.split("/")[0];
  try { return run(host(where), o, now, print); }
  catch (e) {
    if (o.from) {
      console.error(own`FAIL: hand-over unconfirmed. Mend: read the lease, stop switch, workers and continuations at source before any further action. Never repeat a posted hand-over`);
      return 1;
    }
    if (e.refused && o.handOver === null) { print(noLease(e.refused)); return 0; }
    console.error(own`FAIL: ${oneLine(String(e.message)).slice(0, 300)}. Mend: this wake works no lane and keeps its next only while work is in flight, for a concrete expected change or necessary productive continuation. Report continued failure`);
    return 1;
  }
}

if (started(import.meta.url)) process.exitCode = main(process.argv.slice(2));
