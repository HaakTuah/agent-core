// The wait from ready to merge (tasks/test-runs.md, "Ready work has a time mark"; #2217), for every project that takes the
// core: of the last merged pull requests into the default branch, the hours from each one's last marking ready (its
// opening, where it was never a draft) to its merge, their median and 90th percentile, and the pull requests open when
// it is read, ready and draft apart. Only the median held to the mark leaves out time under needs-owner (#2343).
// The shape check's "merge-wait" mark defaults to 8 hours and rises only with a reason. For each PR whose
// elapsed time is past the mark it splits the
// hours, from its timeline and its commits' checks, by what held it, each minute counted once, in this order: a wait on
// the owner (the label needs-owner on it), its rounds of fixes (from a review's blocking answer to the next commit),
// its wait for its reviews (from its marking ready and from each commit after it to the next review's answer), its
// checks (on each commit, each check's own run, from its start to its end), its turn in the line (to the delivery before
// it, as the merge line's measure takes a turn: merge-line-measure.mjs) and the rest. A review's answer, and whether it
// blocks, is what the review rounds read (review-comments.mjs, reviewEvents): a review the owner's account posted, and
// Codex's receipts and finds, a find of P0 or P1 blocking, its inline ones read from the pull request's comments; a
// review on GitHub's own form, and anyone else's text, is none. Counted, not judged: a commit's time is its
// committer's date, and what the session that takes the look's issue makes of the split is its own. The monthly state report gives the
// measure (state-report.mjs), and the scheduled look keeps one issue open while the median stands past the mark
// (dueIssue, which look.mjs runs). It reads, and fails nothing. gh and Node's own modules.
//
//   node core/scripts/merge-wait.mjs --repo <owner>/<name> [--count <n>] [--owner <account>]
//       the measure against the project's mark, then the split of those past it, the reviews posted by <account> (the
//       repository's owner where none is named); reads only.
import path from "node:path";
import fs from "node:fs";
import { aCommit, aLogin, aRepository } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { ghApi } from "./labels.mjs";
import { defaultBranch, listPage } from "./pull-pages.mjs";
import { COUNT, latest } from "./wait.mjs";
import { deliveryOf, firstReadyIn, history, json, readyStart, refuse, Refused, timeline } from "./merge-line-measure.mjs";
import { reviewEvents } from "./review-comments.mjs";
import { rulesOf } from "./dose.mjs";
import { notLinked, where } from "./shape-files.mjs";
import { MERGE_WAIT, parseConfig } from "./shape-config.mjs";
import { readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { own } from "./own-mend.mjs";
import { named as asNamed } from "./mend.mjs";

export const TITLE = "Ready pull requests wait past the mark";
// The slowest the look's issue names, and the commits of one pull request whose checks are read, its newest.
export const SLOWEST = 5;
export const COMMITS = 10;
// What held a pull request, in the order a minute is given to the first that holds it, then the rest.
export const HELD = { owner: "waiting on the owner (`needs-owner`)", fixes: "rounds of fixes", reviews: "waiting for its reviews", checks: "its checks", turn: "waiting for its turn in the line" };
const HOUR = 3600000;

const tenth = x => Math.round(x * 10) / 10;
// Round each median and the elapsed nearest-rank 90th percentile to tenths of an hour.
export const medianOf = (xs, round = tenth) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length ? round(s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : null; };
export const p90Of = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? tenth(s[Math.ceil(0.9 * s.length) - 1]) : null; };

// The pull requests open now, ready and draft apart, of at most 10 pages.
function openNow(repo, gh) {
  const open = { ready: 0, draft: 0 };
  for (let page = 1; page <= 10; page++) {
    const rows = listPage(`repos/${repo}/pulls?state=open&per_page=100&page=${page}`, gh);
    for (const p of rows) if (p && typeof p === "object") open[p.draft === true ? "draft" : "ready"]++;
    if (rows.length < 100) break;
  }
  return open;
}

// The measure of the last `count` merged pull requests into the default branch: { read, pulls (each its number, ready,
// merged, the merge before it, elapsed hours and timeline), elapsed median and p90, laneMedian, open }.
export function measure({ repo, count = COUNT, gh = ghApi }) {
  if (!aRepository(repo)) refuse(`${JSON.stringify(String(repo)).slice(0, 80)} names no repository`, "name it as <owner>/<name>");
  const branch = defaultBranch(repo, gh);
  const { work, before, possiblyShared } = history(repo, branch, count, gh);
  const pulls = [];
  for (const p of work) {
    const { rows, complete } = timeline(repo, p.number, gh), done = timeOf(p.merged_at), opened = timeOf(p.created_at);
    const ready = readyStart(p, rows, possiblyShared);
    if (p.draft && ready === null) {
      const transitions = ["ready_for_review", "convert_to_draft", "converted_to_draft"];
      if (!complete || rows.some(e => !text(e.event) || transitions.includes(e.event)))
        refuse(`unknown readiness for #${p.number}`, "check its draft timeline");
      continue;
    }
    if (ready === null || ready > done) refuse(`no valid start for #${p.number}`, "check its opening and ready times");
    // The first ready mark proves the pull request existed when its opening cannot be read.
    const spans = complete ? ownerSpans(rows, ready, done, opened ?? firstReadyIn(rows)) : null;
    // A member's merge can be reported earlier than its carrier's.
    const prior = before.get(deliveryOf(p));
    pulls.push({ number: p.number, ready, merged: done, before: prior != null && prior < done ? prior : null,
      hours: (done - ready) / HOUR, rows, ownerSpans: spans });
  }
  const hours = pulls.map(p => p.hours);
  const waits = pulls.map(p => (p.merged - p.ready - (p.ownerSpans?.reduce((sum, [a, b]) => sum + (b - a), 0) ?? 0)) / HOUR);
  return { read: pulls.length, sampled: work.length, pulls, median: medianOf(hours), p90: p90Of(hours), laneMedian: medianOf(waits), open: openNow(repo, gh) };
}

// The spans of a commit's checks, each the latest run of a check that ran, from its start to its end: [[from, to], ...],
// none where none did. (Each its own: a check run again late, as the description's are on an edit, holds only its run.)
export function checksSpans(repo, sha, gh = ghApi) {
  const runs = json(gh(`repos/${repo}/commits/${sha}/check-runs?filter=latest&per_page=100`))?.check_runs;
  const ran = latest((Array.isArray(runs) ? runs : []).filter(c => c && typeof c === "object")).filter(c => timeOf(c?.started_at) !== null && timeOf(c.completed_at) !== null && c.conclusion !== "skipped");
  return ran.map(c => [timeOf(c.started_at), timeOf(c.completed_at)]);
}

// (an account as review-comments.mjs reads it, its login and type text or empty)
const who = u => ({ login: typeof u?.login === "string" ? u.login : "", type: typeof u?.type === "string" ? u.type : "" });
const text = x => (typeof x === "string" ? x : "");

// The inline comments of one pull request, of at most 10 pages, in the form reviewEvents reads.
export function inlineOf(repo, number, gh = ghApi) {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const rows = listPage(`repos/${repo}/pulls/${number}/comments?per_page=100&page=${page}`, gh);
    for (const c of rows) if (c && typeof c === "object") out.push(inlineRow({ ...c, at: c.created_at }));
    if (rows.length < 100) break;
  }
  return out;
}

// (an inline comment in the form reviewEvents reads, its fields in no form made empty)
const inlineRow = c => ({ in_reply_to_id: Number.isSafeInteger(c.in_reply_to_id) ? c.in_reply_to_id : null, at: text(c.at), user: who(c.user), body: text(c.body) });

// (an event's time: its creation, a review's submission, a commit's committer's date)
const at = e => timeOf(e.created_at ?? e.submitted_at ?? e.committer?.date);

// A missing event, unknown label or unreadable transition can hide a removal, so deduct nothing on that PR.
function ownerEvents(rows, merged, opened) {
  const events = [];
  for (const e of rows) {
    if (!text(e.event) || (e.event === "ready_for_review" && timeOf(e.created_at) === null)) return null;
    if (e.event !== "labeled" && e.event !== "unlabeled") continue;
    const t = timeOf(e.created_at);
    if (t !== null && t > merged) continue;
    const label = text(e.label?.name);
    if (!label) return null;
    if (label !== "needs-owner") continue;
    if (t === null || t < (opened ?? -Infinity)) return null;
    events.push({ t, on: e.event === "labeled" });
  }
  return events.sort((a, b) => a.t - b.t);
}

// A label is either on or off. Repeated adds cannot reset its start. Clip the disjoint spans to the wait.
function ownerSpans(rows, ready, merged, opened = null) {
  const events = ownerEvents(rows, merged, opened), out = [];
  if (!events) return null;
  let since = null;
  for (const { t, on } of events) {
    if (on) since ??= Math.max(ready, t);
    else {
      if (since === null) return null;
      if (t > since) out.push([since, t]);
      since = null;
    }
  }
  if (since !== null && since < merged) out.push([since, merged]);
  return out;
}

// The reviews' answers, each blocking or not, as the review rounds read them (reviewEvents), oldest first: of the
// timeline's comments and the pull request's inline ones, those with a time; a comment with no login is no one's, and an
// owner that is no account's login counts no posted review.
function answersIn(rows, inline, owner) {
  const comments = rows.filter(r => r.e.event === "commented").map(r => ({ at: text(r.e.created_at), user: who(r.e.user), body: text(r.e.body) })).filter(c => c.user.login);
  return reviewEvents(comments, (Array.isArray(inline) ? inline : []).filter(c => c && typeof c === "object").map(inlineRow), aLogin(owner) ? owner : "").filter(x => x.answered && timeOf(x.at) !== null)
    .map(x => ({ t: timeOf(x.at), blocking: x.blocking })).sort((a, b) => a.t - b.t);
}

// The checks' spans of the commits whose checks can fall in the wait: the last before its marking ready and those
// after, the newest COMMITS.
function checkSpans(commits, ready, span) {
  const from = commits.findLastIndex(r => r.t <= ready), out = [];
  for (const { e } of commits.slice(Math.max(0, from)).slice(-COMMITS)) if (aCommit(e.sha)) for (const s of span(e.sha) ?? []) out.push(s);
  return out;
}

// The spans that held one pull request, by HELD's keys, read from its timeline and its inline comments (p.inline);
// `span` gives a commit's checks, and `owner` is the account whose posted reviews count.
export function heldBy(p, span, owner) {
  const rows = p.rows.map(e => ({ e, t: at(e) })).filter(r => r.t !== null).sort((a, b) => a.t - b.t);
  const commits = rows.filter(r => r.e.event === "committed"), pushed = rows.filter(r => r.e.event === "committed" || r.e.event === "head_ref_force_pushed").map(r => r.t);
  const answers = answersIn(rows, p.inline, owner);
  const { ownerSpans: spans = ownerSpans(p.rows, p.ready, p.merged) } = p;
  const held = { owner: spans ?? [], fixes: [], reviews: [], checks: checkSpans(commits, p.ready, span), turn: [] };
  for (const a of answers.filter(x => x.blocking)) held.fixes.push([a.t, pushed.find(t => t > a.t) ?? p.merged]);
  for (const t of [p.ready, ...pushed.filter(x => x > p.ready)]) { const next = answers.find(a => a.t > t); if (next) held.reviews.push([t, next.t]); }
  if (p.before !== null && p.before > p.ready) held.turn.push([p.ready, p.before]);
  return held;
}

// The hours of one pull request by what held it, each moment given to the first of HELD's keys whose span holds it,
// else to "rest": the wait cut at every span's ends, each piece read at its middle.
export function split(p, span, owner) {
  const held = heldBy(p, span, owner), keys = Object.keys(HELD), out = Object.fromEntries([...keys, "rest"].map(k => [k, 0]));
  const cuts = [...new Set([p.ready, p.merged, ...Object.values(held).flat(2).filter(t => t > p.ready && t < p.merged)])].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const mid = (cuts[i - 1] + cuts[i]) / 2, k = keys.find(key => held[key].some(([a, b]) => a <= mid && mid < b)) ?? "rest";
    out[k] += (cuts[i] - cuts[i - 1]) / HOUR;
  }
  return Object.fromEntries(Object.entries(out).map(([k, h]) => [k, tenth(h)]));
}

// The mark of the project at `root`: its shape check config's `key` ("merge-wait" by default; bug-age.mjs reads
// "bug-age"), else `fallback`.
export function markOf(root, manifest, key = "mergeWait", fallback = MERGE_WAIT) {
  try {
    const where_ = where(rulesOf(manifest, root).rules);
    return fs.existsSync(notLinked(where_, root)) ? parseConfig(readOwn(path.join(root, where_), { root }), where_)[key] : fallback;
  } catch { return fallback; }
}

// The state report's line of the measure.
export function line(m, mark) {
  if (m?.sampled && !m.read) return "- the wait from ready to merge: no ready wait in the sample.";
  if (!m?.read) return "- the wait from ready to merge: not read (no merged pull request could be read).";
  const sample = m.sampled > m.read ? `${m.read} ready waits among the last ${m.sampled}` : `of the last ${m.read}`;
  const unknown = m.pulls.filter(p => p.ownerSpans === null).map(p => `#${p.number}`);
  const note = unknown.length ? ` Incomplete timelines for ${unknown.join(", ")}. Elapsed time retained, owner time unknown.` : "";
  return `- the wait from ready to merge: ${sample} merged pull requests, a median of ${m.median.toFixed(1)} h and a 90th percentile of ${m.p90.toFixed(1)} h from a pull request's last marking ready to its merge, a lane median of ${m.laneMedian.toFixed(1)} h excluding \`needs-owner\` against the mark of ${mark} h; open when read, ${m.open.ready} ready and ${m.open.draft} draft (\`merge-wait.mjs\`).${note}`;
}

// The state report's line, read through gh, which says "not read", and why, where GitHub did not answer.
export function reportLine(repo, root, manifest, gh = ghApi) {
  try { return line(measure({ repo, gh }), markOf(root, manifest)); }
  catch { return "- the wait from ready to merge: not read (GitHub did not answer for the pull requests: the look's job needs `pull-requests: read`)."; }
}

// The issue's body: what it holds back first, the measure, where the time of those past the mark went, the slowest.
export function body(m, mark, splits) {
  const past = splits.length, sums = Object.fromEntries([...Object.keys(HELD), "rest"].map(k => [k, tenth(splits.reduce((n, s) => n + s.split[k], 0))]));
  const slowest = [...splits].sort((a, b) => b.p.hours - a.p.hours).slice(0, SLOWEST);
  const parts = s => Object.entries(s).filter(([, h]) => h > 0).map(([k, h]) => `${k === "rest" ? "the rest" : HELD[k]} ${h} h`).join(", ");
  return [
    "While this issue stands open, the orchestrator starts no new lane except for urgent defects under the lane rules (`roles/orchestrator.md`, \"A new lane only where it merges sooner\"). It keeps work already in flight moving (`tasks/test-runs.md`, \"Ready work has a time mark\").",
    "",
    line(m, mark),
    "",
    `Where the elapsed hours of the ${past} past the mark went, each counted once:`,
    ...Object.entries(sums).map(([k, h]) => `- ${k === "rest" ? "the rest" : HELD[k]}: ${h} h`),
    "",
    "The slowest:",
    ...slowest.map(s => `- #${s.p.number}: ${tenth(s.p.hours)} h (${parts(s.split) || "nothing read"})`),
    "",
    "The session that takes this issue decides only the fix, and files it as the task that brings the time down. The look closes this issue once the lane median is within the mark.",
  ].join("\n");
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where the median stands under the mark, so the
// look closes it, and `unread` where GitHub did not answer, so it stands as it is; null where no repository is named.
// The reviews counted are those the owner's account posted, the repository's owner where the look names none.
export function dueIssue({ repo, manifest, owner }, read = r => measure({ repo: r }), root = process.cwd(), span = sha => checksSpans(repo, sha), inline = n => inlineOf(repo, n)) {
  if (!aRepository(repo)) return null;
  const mark = markOf(root, manifest);
  let m;
  try { m = read(repo); } catch (e) { return { title: TITLE, body: null, unread: `the wait from ready to merge could not be read: ${String(e?.message ?? e).slice(0, 200)}` }; }
  if (m?.sampled && !m.read) return { title: TITLE, body: null, unread: "no ready wait in the sample" };
  if (!m?.read || !(m.laneMedian > mark)) return { title: TITLE, body: null };
  let splits;
  try { splits = m.pulls.filter(p => p.hours > mark).map(p => ({ p, split: split({ ...p, inline: inline(p.number) }, span, owner ?? repo.split("/")[0]) })); }
  catch (e) { return { title: TITLE, body: null, unread: `the checks or comments of the pull requests past the mark could not be read: ${String(e?.message ?? e).slice(0, 200)}` }; }
  return { title: TITLE, owner: false, body: body(m, mark, splits) };
}

function main(argv) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), count = Number(opt("--count") ?? COUNT), owner = opt("--owner") ?? String(repo).split("/")[0];
  if (!aRepository(repo) || !(Number.isInteger(count) && count > 0) || !aLogin(owner)) refuse("no repository was named, the count is no whole number, or the owner is no account's login", `run node ${asNamed(import.meta.url)} --repo <owner>/<name> [--count <n>] [--owner <account>]`);
  const m = measure({ repo, count }), mark = markOf(".", null);
  console.log(line(m, mark));
  for (const p of m.pulls.filter(x => x.hours > mark)) {
    const s = split({ ...p, inline: inlineOf(repo, p.number) }, sha => checksSpans(repo, sha), owner);
    console.log(`  #${p.number}: ${tenth(p.hours)} h; ${Object.entries(s).map(([k, h]) => `${k} ${h}`).join(", ")}`);
  }
  return 0;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) {
    console.error(e instanceof Refused ? e.message :
      own`FAIL: GitHub did not provide an unambiguous merge history. Mend: verify pull request access, draft status and merge times, then retry with a complete sample`);
    process.exitCode = 1;
  }
}
