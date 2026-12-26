// The merge line's measure (tasks/hosts.md, "Ready pull requests merge in a line"; #702), which the
// monthly state report gives through merge-line.mjs --measure, beside this file: of the last merged pull requests into
// the default branch, the pushes whose checks ran on each. For recent deliveries, minutes from turn to merge, the turn the
// later of the delivery before it and its last marking ready; and, which new-lane.mjs reads, the minutes from a draft's
// recorded start (its opening where no start is known) to its first marking ready. Apart from the host's facts and the cancelling, which it
// shares nothing with but its refusal (#1345). gh and Node's own modules.
import { aCommit, aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { ghApi } from "./labels.mjs";
import { pullRepository, listPage } from "./pull-pages.mjs";
import { COUNT, mergedThrough, median } from "./wait.mjs";
import { own } from "./own-mend.mjs";

// A refusal, which merge-line.mjs prints as one with its mend, and the reading of what gh answers.
export class Refused extends Error {}
export const refuse = (what, mend) => { throw new Refused(own`${what}. Mend: ${mend}`); };
export const json = text => parseBounded(text || "null");

// An invalid page, a full tenth page or a missing row can hide the removal of a label.
export function timeline(repo, n, gh) {
  const all = [], perPage = 100;
  let complete = true;
  for (let page = 1; page <= 10; page++) {
    const rows = listPage(`repos/${repo}/issues/${n}/timeline?per_page=${perPage}&page=${page}`, gh);
    if (rows.length > perPage) return { rows: all, complete: false };
    for (const e of rows) {
      if (e && typeof e === "object") all.push(e);
      else complete = false;
    }
    if (rows.length < perPage) return { rows: all, complete };
  }
  return { rows: all, complete: false };
}

// The time of a pull request's last marking ready, from its timeline, or null where it was never a draft.
export const readyIn = rows => rows.reduce((last, e) => (e.event === "ready_for_review" && timeOf(e.created_at) !== null ? Math.max(last ?? 0, timeOf(e.created_at)) : last), null);
// And of its first, or null where it was never a draft (new-lane.mjs: a lane's time from its start to ready).
export const firstReadyIn = rows => rows.reduce((first, e) => (e.event === "ready_for_review" && timeOf(e.created_at) !== null ? Math.min(first ?? Infinity, timeOf(e.created_at)) : first), null);

function draftTiming(p, { rows, complete }) {
  const opened = timeOf(p.created_at), first = firstReadyIn(rows);
  if (!complete || opened === null || first === null || first < opened || first > timeOf(p.merged_at)) return null;
  // An earlier conversion hides a period when it was already ready. An undated ready event hides the first one.
  const uncertain = rows.some(e => (e.event === "ready_for_review" && timeOf(e.created_at) === null) ||
    (e.event === "convert_to_draft" && (timeOf(e.created_at) ?? -Infinity) <= first));
  return uncertain ? null : { opened, first };
}

// The head commits a pull request's checks were started on, from its branch's runs between its opening and its merge.
function pushesRun(repo, p, gh) {
  const from = timeOf(p.created_at), to = timeOf(p.merged_at), shas = new Set();
  for (let page = 1; page <= 10; page++) {
    const got = listPage(`repos/${repo}/actions/runs?branch=${encodeURIComponent(p.head.ref)}&event=pull_request&per_page=100&page=${page}`, gh, "workflow_runs");
    for (const run of got) { const at = timeOf(run.created_at); if (at !== null && at >= from && at <= to) shas.add(run.head_sha); }
    if (got.length < 100) break;
  }
  return shas.size;
}

// Only a full post-merge commit on this base can link PRs. A draft may have had
// reviews and builds of its own, but cannot have carried the integration.
export const deliveryOf = p => aCommit(p.merge_commit_sha) ? p.merge_commit_sha : p.number;
const deliveries = rows => [...Map.groupBy(rows.filter(p => !p.draft), deliveryOf).values()];
const oldest = (a, b) => timeOf(a.merged_at) - timeOf(b.merged_at);

// No predecessor is different from one whose merge time cannot be established.
function deliveryTime(group) {
  if (!group) return null;
  const done = timeOf(group[0].merged_at);
  return group.every(p => timeOf(p.merged_at) === done) ? done : undefined;
}

export function history(repo, branch, count, gh, turns = false) {
  function into(p) {
    if (p.base.ref !== branch) return false;
    if (p.draft !== undefined && typeof p.draft !== "boolean") throw new Error("GitHub gave an invalid draft status");
    return !turns || typeof p.head?.ref === "string";
  }
  const { merged, complete } = mergedThrough(repo, gh, into, rows => turns ? deliveries(rows)[count]?.[0] : rows[count]);
  const work = merged.slice(0, count).sort(oldest);
  // The time cutoff proves which PRs to measure, not whether a companion
  // shares their merge commit. Keep all identities on the pages already read.
  const groups = deliveries(merged).slice(0, count + 1);
  const before = new Map(), possiblyShared = new Set();
  for (const [id, rows] of Map.groupBy(merged, deliveryOf)) {
    if (rows.length > 1 || (!complete && aCommit(id))) possiblyShared.add(id);
  }
  for (const [i, group] of groups.entries()) {
    const prior = deliveryTime(groups[i + 1]), done = deliveryTime(group);
    // A PR's individual place within a tie is not known from update order.
    if (!turns && (done === prior || done === deliveryTime(groups[i - 1]))) continue;
    before.set(deliveryOf(group[0]), prior);
  }
  return { work, groups: groups.slice(0, count).reverse(), before, possiblyShared };
}

// Older standalone records can omit draft status. On a shared commit that omission
// could hide a component that never became ready.
export function readyStart(p, rows, possiblyShared) {
  const marked = readyIn(rows);
  if (marked !== null || p.draft || (p.draft === undefined && possiblyShared.has(deliveryOf(p)))) return marked;
  return timeOf(p.created_at);
}

// Multiple possible carriers establish a turn only when their timings agree.
// Keep reads bounded to the PR sample and at most one extra timeline per turn.
function turnMinutes(group, done, before, ready) {
  if (before === undefined) return null;
  const starts = new Set();
  for (const p of group) {
    const start = ready.get(p.number);
    if (start == null || start > done) return null;
    starts.add(Math.max(start, before ?? 0));
  }
  return starts.size === 1 ? (done - [...starts][0]) / 60000 : null;
}

// Work stays per PR even when it shares a delivery. A timeline can serve both samples.
export function measure({ repo, count = COUNT, gh = ghApi, timingOnly = false, readStarts = null, readRepository = pullRepository }) {
  if (!aRepository(repo)) refuse(`${JSON.stringify(String(repo)).slice(0, 80)} names no repository`, "name it as <owner>/<name>");
  const repository = readRepository(repo, gh), branch = repository.default_branch;
  const { work, groups, before, possiblyShared } = history(repo, branch, count, gh, true);
  const pushes = timingOnly ? null : [], minutes = [], drafts = new Map(), ready = new Map();
  function read(p) {
    const trace = timeline(repo, p.number, gh);
    ready.set(p.number, readyStart(p, trace.rows, possiblyShared));
    return trace;
  }
  for (const p of work) {
    const draft = draftTiming(p, read(p));
    if (draft) drafts.set(p.number, draft);
    if (pushes) pushes.push(pushesRun(repo, p, gh));
  }
  for (const group of groups) {
    const [first] = group;
    if (group.length === 1 && !ready.has(first.number)) read(first);
  }
  // A tied set of distinct commits has one first turn and the rest take zero
  // recorded time. Count that first duration only if every possible order agrees.
  for (const [done, tied] of Map.groupBy(groups, deliveryTime)) {
    if (done === undefined) continue;
    const duration = turnMinutes(tied.flat(), done, before.get(deliveryOf(tied[0][0])), ready);
    if (duration !== null) minutes.push(duration);
    for (let i = 1; i < tied.length; i++) minutes.push(0);
  }
  const starts = readStarts?.(repository, drafts) ?? null;
  const built = [...drafts].map(([n, { opened, first }]) => (first - (starts?.times.get(n) ?? opened)) / 60000);
  return { branch, read: minutes.length, unknown: groups.length - minutes.length, pushes, minutes, built, starts };
}

// The state report's line of the measure.
export function line(m) {
  if (!m?.pushes?.length) return "- the merge line: not read (no merged pull request could be read).";
  const all = m.pushes.reduce((a, b) => a + b, 0);
  const mins = m.read ? (median(m.minutes.map(x => Math.round(x * 10))) / 10).toFixed(1) : null;
  const timing = mins === null ? "turn time unknown" : `a median of ${mins} min from turn to merge across ${m.read} deliveries`;
  const note = m.unknown ? ` (${m.unknown} more with unknown turn time)` : "";
  return `- the merge line: of the last ${m.pushes.length} merged pull requests, ${all} pushes whose checks ran (a median of ${median(m.pushes)} each), and ${timing}${note}. A turn starts at the later of the previous delivery and the last marking ready (\`merge-line.mjs --measure\`).`;
}
