// The wait from ready to merge (tasks/tests.md, "Ready work has a time mark"; #2217), for every project that takes the
// core: of the last merged pull requests into the default branch, the hours from each one's last marking ready (its
// opening, where it was never a draft) to its merge, their median and 90th percentile, and the pull requests open when
// it is read, ready and draft apart; the median held to the mark the shape check's config gives under "merge-wait" (8
// hours where it gives none, which shape.mjs lets rise only with a reason). Of each one past the mark it splits the
// hours, from its timeline and its commits' checks, by what held it, each minute counted once, in this order: a wait on
// the owner (the label needs-owner on it), its rounds of fixes (from a review that declares blocking findings, or asks
// for changes, to the next commit), its wait for its reviews (from its marking ready and from each commit after it to
// the next review posted), its checks (on each commit, from the first one's start to the last one's end), its turn in
// the line (to the merge before it, as the merge line's measure takes a turn: merge-line-measure.mjs) and the rest.
// Counted, not judged: a commit's time is its committer's date, Codex's inline findings are not read as blocking, and
// what the session that takes the look's issue makes of the split is its own. The monthly state report gives the
// measure (state-report.mjs), and the scheduled look keeps one issue open while the median stands past the mark
// (dueIssue, which look.mjs runs). It reads, and fails nothing. gh and Node's own modules.
//
//   node core/scripts/merge-wait.mjs --repo <owner>/<name> [--count <n>]
//       the measure against the project's mark, then the split of those past it; reads only.
import path from "node:path";
import fs from "node:fs";
import { aCommit, aRepository } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { ghApi } from "./labels.mjs";
import { COUNT, lastMerged, latest } from "./wait.mjs";
import { json, readyIn, refuse, Refused, timeline } from "./merge-line-measure.mjs";
import { blockingOf, postedKind } from "./review-comments.mjs";
import { rulesOf } from "./dose.mjs";
import { notLinked, where } from "./shape-files.mjs";
import { MERGE_WAIT, parseConfig } from "./shape-config.mjs";
import { readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { named as asNamed } from "./mend.mjs";

export const TITLE = "Ready pull requests wait past the mark";
// The slowest the look's issue names, and the commits of one pull request whose checks are read, its newest.
export const SLOWEST = 5;
export const COMMITS = 10;
// What held a pull request, in the order a minute is given to the first that holds it, then the rest.
export const HELD = { owner: "waiting on the owner (`needs-owner`)", fixes: "rounds of fixes", reviews: "waiting for its reviews", checks: "its checks", turn: "waiting for its turn in the line" };
const HOUR = 3600000;

const tenth = x => Math.round(x * 10) / 10;
// (the median of hours, and their 90th percentile by the nearest rank, each to a tenth; null of none)
export const medianOf = xs => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length ? tenth(s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : null; };
export const p90Of = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? tenth(s[Math.ceil(0.9 * s.length) - 1]) : null; };

// The pull requests open now, ready and draft apart, of at most 10 pages.
function openNow(repo, gh) {
  const open = { ready: 0, draft: 0 };
  for (let page = 1; page <= 10; page++) {
    const rows = json(gh(`repos/${repo}/pulls?state=open&per_page=100&page=${page}`));
    if (!Array.isArray(rows)) break;
    for (const p of rows) if (p && typeof p === "object") open[p.draft === true ? "draft" : "ready"]++;
    if (rows.length < 100) break;
  }
  return open;
}

// The measure of the last `count` merged pull requests into the default branch: { read, pulls (each its number, ready,
// merged, the merge before it, hours, timeline and head), median, p90, open }.
export function measure({ repo, count = COUNT, gh = ghApi }) {
  if (!aRepository(repo)) refuse(`${JSON.stringify(String(repo)).slice(0, 80)} names no repository`, "name it as <owner>/<name>");
  const branch = json(gh(`repos/${repo}`))?.default_branch;
  const into = p => Number.isSafeInteger(p.number) && p.base?.ref === branch && timeOf(p.merged_at) !== null;
  const merged = lastMerged(repo, count + 1, gh, into).sort((a, b) => timeOf(a.merged_at) - timeOf(b.merged_at));
  const pulls = [];
  merged.forEach((p, i) => {
    if (i === 0 && merged.length > count) return;
    const rows = timeline(repo, p.number, gh), done = timeOf(p.merged_at), ready = readyIn(rows) ?? timeOf(p.created_at);
    if (ready === null) return;
    pulls.push({ number: p.number, ready, merged: done, before: i > 0 ? timeOf(merged[i - 1].merged_at) : null, hours: Math.max(0, (done - ready) / HOUR), rows });
  });
  const hours = pulls.map(p => p.hours);
  return { read: pulls.length, pulls, median: medianOf(hours), p90: p90Of(hours), open: openNow(repo, gh) };
}

// The span of a commit's checks, from the first one's start to the last one's end, of the latest of each that ran:
// [from, to], or null where none did.
export function checksSpan(repo, sha, gh = ghApi) {
  const runs = json(gh(`repos/${repo}/commits/${sha}/check-runs?filter=latest&per_page=100`))?.check_runs;
  const ran = latest((Array.isArray(runs) ? runs : []).filter(c => c && typeof c === "object")).filter(c => timeOf(c?.started_at) !== null && timeOf(c.completed_at) !== null && c.conclusion !== "skipped");
  return ran.length ? [Math.min(...ran.map(c => timeOf(c.started_at))), Math.max(...ran.map(c => timeOf(c.completed_at)))] : null;
}

// (an event's time: its creation, a review's submission, a commit's committer's date)
const at = e => timeOf(e.created_at ?? e.submitted_at ?? e.committer?.date);

// The spans `needs-owner` stood on it, from its labelling to its unlabelling, or to the merge.
function ownerSpans(rows, merged) {
  const out = [];
  let since = null;
  for (const { e, t } of rows.filter(r => /^(?:un)?labeled$/u.test(r.e.event) && r.e.label?.name === "needs-owner")) {
    if (e.event === "labeled") since ??= t;
    else if (since !== null) { out.push([since, t]); since = null; }
  }
  if (since !== null) out.push([since, merged]);
  return out;
}

// The reviews' answers: a review on GitHub, or a comment a review's kind line marks, each blocking or not.
function answersIn(rows) {
  const text = e => (typeof e.body === "string" ? e.body : "");
  return rows.filter(r => r.e.event === "reviewed" || (r.e.event === "commented" && ["code", "security", "design"].includes(postedKind(text(r.e)))))
    .map(r => ({ t: r.t, blocking: r.e.event === "reviewed" ? r.e.state === "changes_requested" : blockingOf(text(r.e)) > 0 }));
}

// The checks' spans of the commits whose checks can fall in the wait: the last before its marking ready and those
// after, the newest COMMITS.
function checkSpans(commits, ready, span) {
  const from = commits.findLastIndex(r => r.t <= ready), out = [];
  for (const { e } of commits.slice(Math.max(0, from)).slice(-COMMITS)) if (aCommit(e.sha)) { const s = span(e.sha); if (s) out.push(s); }
  return out;
}

// The spans that held one pull request, by HELD's keys, read from its timeline; `span` gives a commit's checks.
export function heldBy(p, span) {
  const rows = p.rows.map(e => ({ e, t: at(e) })).filter(r => r.t !== null).sort((a, b) => a.t - b.t);
  const commits = rows.filter(r => r.e.event === "committed"), pushed = rows.filter(r => r.e.event === "committed" || r.e.event === "head_ref_force_pushed").map(r => r.t);
  const answers = answersIn(rows), held = { owner: ownerSpans(rows, p.merged), fixes: [], reviews: [], checks: checkSpans(commits, p.ready, span), turn: [] };
  for (const a of answers.filter(x => x.blocking)) held.fixes.push([a.t, pushed.find(t => t > a.t) ?? p.merged]);
  for (const t of [p.ready, ...pushed.filter(x => x > p.ready)]) { const next = answers.find(a => a.t > t); if (next) held.reviews.push([t, next.t]); }
  if (p.before !== null && p.before > p.ready) held.turn.push([p.ready, p.before]);
  return held;
}

// The hours of one pull request by what held it, each moment given to the first of HELD's keys whose span holds it,
// else to "rest": the wait cut at every span's ends, each piece read at its middle.
export function split(p, span) {
  const held = heldBy(p, span), keys = Object.keys(HELD), out = Object.fromEntries([...keys, "rest"].map(k => [k, 0]));
  const cuts = [...new Set([p.ready, p.merged, ...Object.values(held).flat(2).filter(t => t > p.ready && t < p.merged)])].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const mid = (cuts[i - 1] + cuts[i]) / 2, k = keys.find(key => held[key].some(([a, b]) => a <= mid && mid < b)) ?? "rest";
    out[k] += (cuts[i] - cuts[i - 1]) / HOUR;
  }
  return Object.fromEntries(Object.entries(out).map(([k, h]) => [k, tenth(h)]));
}

// The mark of the project at `root`: its shape check config's "merge-wait", else MERGE_WAIT.
export function markOf(root, manifest) {
  try {
    const where_ = where(rulesOf(manifest, root).rules);
    return fs.existsSync(notLinked(where_, root)) ? parseConfig(readOwn(path.join(root, where_), { root }), where_).mergeWait : MERGE_WAIT;
  } catch { return MERGE_WAIT; }
}

// The state report's line of the measure.
export function line(m, mark) {
  if (!m?.read) return "- the wait from ready to merge: not read (no merged pull request could be read).";
  return `- the wait from ready to merge: of the last ${m.read} merged pull requests, a median of ${m.median.toFixed(1)} h and a 90th percentile of ${m.p90.toFixed(1)} h from a pull request's last marking ready to its merge, against the mark of ${mark} h; open when read, ${m.open.ready} ready and ${m.open.draft} draft (\`merge-wait.mjs\`).`;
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
    "While this issue stands open, the orchestrator starts no new lane: it keeps its builders on the work in flight, reviews answered, fixes made and the line kept, until the median is back under the mark (`roles/orchestrator.md`, \"A new lane only where it merges sooner\"; `tasks/tests.md`, \"Ready work has a time mark\"). A bug's fix does not wait.",
    "",
    line(m, mark),
    "",
    `Where the hours of the ${past} past the mark went, each counted once:`,
    ...Object.entries(sums).map(([k, h]) => `- ${k === "rest" ? "the rest" : HELD[k]}: ${h} h`),
    "",
    "The slowest:",
    ...slowest.map(s => `- #${s.p.number}: ${tenth(s.p.hours)} h (${parts(s.split) || "nothing read"})`),
    "",
    "The session that takes this issue decides only the fix, and files it as the task that brings the time down. The look closes this issue once the median is back under the mark.",
  ].join("\n");
}

// The scheduled look's reader (look.mjs, DUE): its issue, its body null where the median stands under the mark, so the
// look closes it, and `unread` where GitHub did not answer, so it stands as it is; null where no repository is named.
export function dueIssue({ repo, manifest }, read = r => measure({ repo: r }), root = process.cwd(), span = sha => checksSpan(repo, sha)) {
  if (!aRepository(repo)) return null;
  const mark = markOf(root, manifest);
  let m;
  try { m = read(repo); } catch (e) { return { title: TITLE, body: null, unread: `the wait from ready to merge could not be read: ${String(e?.message ?? e).slice(0, 200)}` }; }
  if (!m?.read || !(m.median > mark)) return { title: TITLE, body: null };
  let splits;
  try { splits = m.pulls.filter(p => p.hours > mark).map(p => ({ p, split: split(p, span) })); }
  catch (e) { return { title: TITLE, body: null, unread: `the checks of the pull requests past the mark could not be read: ${String(e?.message ?? e).slice(0, 200)}` }; }
  return { title: TITLE, owner: false, body: body(m, mark, splits) };
}

function main(argv) {
  const opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const repo = opt("--repo"), count = Number(opt("--count") ?? COUNT);
  if (!aRepository(repo) || !(Number.isInteger(count) && count > 0)) refuse("no repository was named, or the count is no whole number", `run node ${asNamed(import.meta.url)} --repo <owner>/<name> [--count <n>]`);
  const m = measure({ repo, count }), mark = markOf(".", null);
  console.log(line(m, mark));
  for (const p of m.pulls.filter(x => x.hours > mark)) {
    const s = split(p, sha => checksSpan(repo, sha));
    console.log(`  #${p.number}: ${tenth(p.hours)} h; ${Object.entries(s).map(([k, h]) => `${k} ${h}`).join(", ")}`);
  }
  return 0;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { if (!(e instanceof Refused)) throw e; console.error(e.message); process.exitCode = 1; }
}
