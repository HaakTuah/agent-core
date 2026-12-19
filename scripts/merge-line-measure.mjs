// The merge line's measure (tasks/hosts.md, "Ready pull requests merge in a line"; #702), which the
// monthly state report gives through merge-line.mjs --measure, beside this file: of the last merged pull requests into
// the default branch, the pushes whose checks ran on each, and the minutes from its turn to its merge, its turn the
// later of the merge before it and its last marking ready; and, which new-lane.mjs reads, the minutes from a draft's
// recorded start (its opening where no start is known) to its first marking ready. Apart from the host's facts and the cancelling, which it
// shares nothing with but its refusal (#1345). gh and Node's own modules.
import { aRepository, parseBounded } from "./guards.mjs";
import { timeOf } from "./moment.mjs";
import { ghApi } from "./labels.mjs";
import { pullRepository, listPage } from "./pull-pages.mjs";
import { COUNT, lastMerged, median } from "./wait.mjs";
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

// The measure of the last `count` merged pull requests into the default branch: { branch, read, pushes (counts, null for timingOnly),
// minutes (from its turn to its merge), built (from start or opening to first ready), starts (lease evidence where read) }.
export function measure({ repo, count = COUNT, gh = ghApi, timingOnly = false, readStarts = null, readRepository = pullRepository }) {
  if (!aRepository(repo)) refuse(`${JSON.stringify(String(repo)).slice(0, 80)} names no repository`, "name it as <owner>/<name>");
  const repository = readRepository(repo, gh), branch = repository.default_branch;
  // (those into the default branch are kept before the sample is cut, so the merge before the oldest is one of them)
  const into = p => Number.isSafeInteger(p.number) && p.base?.ref === branch && timeOf(p.merged_at) !== null && typeof p.head?.ref === "string";
  const merged = lastMerged(repo, count + 1, gh, into)
    .sort((a, b) => timeOf(a.merged_at) - timeOf(b.merged_at));
  const pushes = timingOnly ? null : [], minutes = [], drafts = new Map();
  merged.forEach((p, i) => {
    if (i === 0 && merged.length > count) return;
    const trace = timeline(repo, p.number, gh), ready = readyIn(trace.rows) ?? timeOf(p.created_at);
    const draft = draftTiming(p, trace);
    if (draft) drafts.set(p.number, draft);
    const turn = Math.max(ready ?? 0, i > 0 ? timeOf(merged[i - 1].merged_at) : 0);
    minutes.push(Math.max(0, (timeOf(p.merged_at) - turn) / 60000));
    if (pushes) pushes.push(pushesRun(repo, p, gh));
  });
  const starts = readStarts?.(repository, drafts) ?? null;
  const built = [...drafts].map(([n, { opened, first }]) => (first - (starts?.times.get(n) ?? opened)) / 60000);
  return { branch, read: minutes.length, pushes, minutes, built, starts };
}

// The state report's line of the measure.
export function line(m) {
  if (!m?.read) return "- the merge line: not read (no merged pull request could be read).";
  const all = m.pushes.reduce((a, b) => a + b, 0), mins = median(m.minutes.map(x => Math.round(x * 10))) / 10;
  return `- the merge line: of the last ${m.read} merged pull requests, ${all} pushes whose checks ran (a median of ${median(m.pushes)} each), and a median of ${mins.toFixed(1)} min from a pull request's turn to its merge, its turn the later of the merge before it and its last marking ready (\`merge-line.mjs --measure\`).`;
}
