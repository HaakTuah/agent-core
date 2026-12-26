// Before each new lane (roles/orchestrator.md). Reads GitHub, writes nothing. Exit 0 start, 1 hold, 2 unread.
//   node core/scripts/new-lane.mjs --repo owner/name [--owner login] [--lane minutes] [--reviews N] [--ci N] [--building N]
//     [--review-window 30-60,0-30] [--ci-window 40-70,0-0] [--merge-window 70-80,30-40]
//     [--integrations '10@head=1@head,2@head;11@head=3@head']
//     [--complete 4,7] [--parked 9,10] [--blocked] [--late]
//     [--exempt open-pr|faster-merge|others-wait --pr N | --exempt bug --urgent issue-number]
//
// Add ordinary independent candidates in priority order for one decision, e.g.
//   --next 35,35-55,40-60,60-70 --next '50,?,?,?'   (minutes to ready,review,CI,merge; ? if unknown).
// Use the same capacities and time origin throughout. Only the first can have a blocker or exemption.
// Read each verdict in order. Exit 1 if any hold. Refresh on changed evidence or a start not made.
// Include only candidates with available builders. The forecast charges each start to later candidates.
// Give each lane's credible estimate from start to ready. For a historical estimate, the owner-account
// lease hand-off can begin with one `Builder start: #123 2026-12-17T09:00:00Z` line per observed start.
// Name the draft PR once known, using the start actually observed. Use --owner for a lease opened by an
// account other than the repository's user owner. Draft openings supply lower bounds for missing starts.
// Give each known stage window of the first candidate followed by one per known commitment in any
// order, in minutes from now (start-end). Above, review frees at minute 30, CI is done (0-0) and the
// earlier merge clears at 40. Count all active work across bases for review and CI, only default-branch
// work for a serial merge turn. Cover repeated use with one interval. Merge bookings cannot overlap.
// Each unplaced turn needs one uninterrupted gap. Without a merge window, check the measured turn
// at the earliest estimated arrival. Keep that start unplaced for subsequent candidates.
// With an unknown review or CI window, allow for the peak across all known bookings at that stage.
// Omitted commitments count conservatively. Merge after known checks and reviews finish.
// Give --reviews and --ci as simultaneous slots if using windows for that stage anywhere in the call,
// otherwise the number it can serve through readiness and the next turn. Allow for outside users.
// In a shared worker pool, deduct competing non-review assignments still occupying slots at review.
// Count each commitment once. Keep CI separate.
// Only for a chosen combined delivery, give its PR on the left of = and its component drafts on the
// right. Use full current head SHAs in this repository. Each PR must target the default branch and appear
// once. The plan replaces only the components' separate merge turns. It proves no inclusion or checks.
// Keep active components in review and CI estimates (0-0 for a stage already done or not needed).
// Without both estimates measured throughput still stands in for their shared review or CI demand.
// Verify each change alone and in combination, even on a clean merge. Preserve separate recovery.
// On a change, interruption or split, refresh or omit the plan. Never promote a component separately.
// --building counts starts without PRs. Name promotable drafts and separately PRs unable to use any capacity
// in that interval (e.g. an owner hold). Use --blocked only when the operation itself must wait, including
// for a required worker. Direct or mechanical steps in active work need no new lane. --late means the look's
// ready-wait issue stands. Record the evidence, including urgency or how the named PR will advance, in the lease.
// Urgency changes order only. If full, first release real commitments and rerun with the updated inventory.
// Include each priority start in --building until it appears as a PR. A handover adds no work.
// On other hosts apply the same comparison to their inventory and merge times.
import { parseArgs } from "node:util";
import { aLogin, aRepository, oneLine } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { builderStarts } from "./lease-builder-starts.mjs";
import { Refused, measure, refuse } from "./merge-line-measure.mjs";
import { integrations, listPage, pullRepository } from "./pull-pages.mjs";
import { medianOf } from "./merge-wait.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

const usage = "run node core/scripts/new-lane.mjs --repo owner/name with the options in its header";
const string = /** @type {const} */ ({ type: "string", multiple: false }), flag = /** @type {const} */ ({ type: "boolean" });
const options = { repo: string, owner: string, lane: string, reviews: string, ci: string, building: string,
  next: /** @type {const} */ ({ ...string, multiple: true }),
  "review-window": string, "ci-window": string, "merge-window": string,
  integrations: string, complete: string, parked: string, blocked: flag, late: flag, exempt: string, pr: string, urgent: string };

function count(value, field) {
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value))) refuse(`--${field} needs a nonnegative whole number`, usage);
  return Number(value);
}

function numbers(value, field) {
  if (value === undefined) return new Set();
  const ids = value.split(",").map(x => count(x, field));
  const set = new Set(ids);
  if (set.has(0) || set.size !== ids.length) refuse(`--${field} needs distinct pull request numbers`, usage);
  return set;
}

function request(argv) {
  let parsed;
  try { parsed = parseArgs({ args: argv, options, tokens: true }); }
  catch { refuse("invalid or missing lane option", usage); }
  const { next = [], ...v } = parsed.values;
  if (parsed.tokens.length !== Object.keys(v).length + next.length) refuse("repeated lane option", usage);
  if (!aRepository(v.repo ?? "")) refuse("no repository was named", usage);
  if (v.owner !== undefined && !aLogin(v.owner)) refuse("--owner needs the lease owner's login", usage);
  const number = key => v[key] === undefined ? undefined : count(v[key], key);
  return { ...v, next, lane: minutes(v.lane), building: number("building") ?? 0,
    reviews: number("reviews"), ci: number("ci"), pr: number("pr"), urgent: number("urgent"),
    reviewWindow: windows(v["review-window"], "review"), ciWindow: windows(v["ci-window"], "CI"),
    mergeWindow: windows(v["merge-window"], "merge"),
    complete: numbers(v.complete, "complete"), parked: numbers(v.parked, "parked") };
}

function minutes(value) {
  if (value === undefined) return null;
  if (!/^\d{1,5}(?:\.\d+)?$/u.test(value) || !(Number(value) > 0))
    refuse("--lane needs a number of minutes above 0", usage);
  return Number(value);
}

// No partial inventory, even when a changing page repeats a PR or the last permitted page fills.
function inventory(repo, gh) {
  const open = new Map();
  for (let page = 1; page <= 10; page++) {
    const rows = listPage(`repos/${repo}/pulls?state=open&per_page=100&page=${page}`, gh);
    if (rows.length > 100) throw new Error("oversized open pull request page");
    for (const p of rows) {
      if (!Number.isSafeInteger(p?.number) || p.number <= 0 || open.has(p.number) || typeof p.draft !== "boolean" ||
        typeof p.base?.ref !== "string" || !p.base.ref.trim()) throw new Error("incomplete or repeated open pull request");
      open.set(p.number, p);
    }
    if (rows.length < 100) return open;
  }
  throw new Error("open pull request list may be incomplete after ten pages");
}

function checkPriority(v) {
  if (v.exempt !== undefined && !["open-pr", "bug", "faster-merge", "others-wait"].includes(v.exempt))
    refuse("unknown lane exemption", usage);
  if (v.exempt === "bug") {
    if (!v.urgent || v.pr !== undefined) refuse("an urgent bug needs --urgent and its issue number", usage);
  } else if (v.urgent !== undefined || (v.exempt ? !v.pr : v.pr !== undefined))
    refuse("name an open pull request with --pr only for a handover or work that advances it", usage);
  if (v.exempt === "open-pr" && v.parked.has(v.pr)) refuse("a parked pull request is not active for handover", usage);
  if (v.exempt === "others-wait" && !v.parked.has(v.pr)) refuse("name the blocked pull request in --parked", usage);
}

// One interval per known commitment at this stage. Missing work reserves capacity through the candidate's
// whole interval. Half-open intervals allow a slot to change hands at the instant it becomes free.
function windows(value, stage) {
  if (value === undefined) return null;
  const [candidate, ...jobs] = value.split(",").map((pair, i) => {
    const [start, end] = pair.split("-").map(Number);
    if (!/^\d{1,5}-\d{1,5}$/u.test(pair) || (start >= end && !(i && stage !== "merge" && pair === "0-0")))
      refuse(`invalid ${stage} window`, usage);
    return { start, end };
  });
  if (stage === "merge") {
    jobs.sort((a, b) => a.start - b.start);
    if (jobs.some((job, i) => i && jobs[i - 1].end > job.start))
      refuse("existing merge bookings overlap", usage);
  }
  return { ...candidate, jobs };
}

// Count the peak jointly occupied, not the number of jobs touching the interval.
function forecast(name, capacity, total, window, jobs) {
  if (!window && !jobs.length) return { demand: total, text: `${name} ${capacity ?? "unknown"}` };
  if (capacity === undefined || jobs.length > total) refuse(`${name} needs capacity and at most one window per active commitment`, usage);
  const events = [];
  for (const job of jobs) {
    if (window ? job.start < window.end && job.end > window.start : job.end > 0) events.push([job.start, 1], [job.end, -1]);
  }
  let busy = 0, peak = 0;
  for (const [, change] of events.sort(([a, x], [b, y]) => a - b || x - y)) {
    busy += change;
    peak = Math.max(busy, peak);
  }
  const unknown = total - jobs.length, demand = unknown + peak;
  const when = window ? `${window.start}-${window.end} min` : "peak";
  return { demand, text: `${name} ${demand}/${capacity} at ${when} (${unknown} unplaced)` };
}

function deliveryPlan(v, open, branch) {
  const { components, deliveries, problem } = integrations(v.integrations, open, branch);
  if (problem) refuse(problem, usage);
  for (const n of deliveries) if (v.parked.has(n)) refuse("a parked PR cannot carry a planned delivery", usage);
  for (const n of components.keys()) if (v.complete.has(n)) refuse("a component cannot be promoted separately", usage);
  const assigned = [...components.keys()].filter(n => !v.parked.has(n)).length;
  const text = components.size ? `, ${components.size} components in ${deliveries.size} deliveries planned` : "";
  return { assigned, text };
}

function workload(v, open, branch) {
  const plan = deliveryPlan(v, open, branch);
  let ready = 0, drafts = 0, other = 0;
  for (const [n, p] of open) {
    if (v.parked.has(n)) continue;
    if (p.base.ref !== branch) other++;
    else if (p.draft) drafts++;
    else ready++;
  }
  const active = ready + drafts + v.building + other;
  const observed = v.reviews !== undefined && v.ci !== undefined;
  const review = forecast("Review", v.reviews, active, v.reviewWindow, v.jobs.reviewWindow);
  const ci = forecast("CI", v.ci, active, v.ciWindow, v.jobs.ciWindow);
  // With a missing stage estimate, keep shared work in the measured throughput fallback only.
  const shared = other + plan.assigned;
  return { active, observed, review, ci, shared,
    text: `${ready} ready, ${drafts} drafts into default branch, ${other} into other branches, ${v.complete.size} identified for promotion, ${v.building} without PRs, ${v.parked.size} parked${plan.text}` };
}

// A measured turn stands in for missing stage evidence. With no timing, require room at both stages to
// grow active work. Promotion can continue in parallel. Priority changes order, never actual reservations.
function decision(v, work, { ahead, arrival, merge, missing }) {
  if (v.late && !v.urgent) return "ready wait past the mark";
  if (work.review.demand >= (v.reviews ?? Infinity)) return "review capacity committed";
  if (work.ci.demand >= (v.ci ?? Infinity)) return "CI capacity committed";
  if (merge.overlap) return "merge turn committed";
  if (v.exempt && work.observed) return null;
  if (missing) return missing;
  if (ahead === null || arrival === null) return work.active && !work.observed ? "finish active work or supply capacity evidence" : null;
  return ahead <= arrival ? null : "finish work ahead";
}

function earliestMerge(v, lane) {
  return Math.max(lane ?? 0, v.reviewWindow?.end ?? 0, v.ciWindow?.end ?? 0);
}

// A stage ending can rule out earlier bookings. Without a lane estimate
// only an explicit merge window establishes when the turn will end.
function mergeForecast(v, total, arrival, turn, lane = null) {
  const jobs = v.jobs.mergeWindow, window = v.mergeWindow;
  if (jobs.length > total) refuse("Merge needs at most one window per active commitment", usage);
  const unknown = total - jobs.length;
  const end = window?.end ?? (lane !== null && turn > 0 ? arrival + turn : null);
  const overlap = jobs.some(job => (arrival === null || job.end > arrival) && (end === null || job.start < end));
  const text = window ? `. Merge ${Number(overlap)} overlap at ${arrival}-${window.end} min (${unknown} unplaced)` :
    jobs.length ? `. Merge ${jobs.length} booked (${unknown} unplaced)` : "";
  return { unknown, overlap, text };
}

// Pack whole estimated turns into each gap before the candidate. Use the median's own tenths of a
// minute so an exact fit stays exact. Turns still unplaced follow the last earlier reservation.
function finishAhead(jobs, arrival, remaining, turn) {
  const size = Math.round(turn * 10);
  let end = 0;
  for (const job of jobs) {
    if (arrival === null || job.start >= arrival) break;
    const fit = Math.floor((job.start - end) * 10 / size);
    remaining = Math.max(0, remaining - fit);
    end = job.end;
  }
  return (end * 10 + remaining * size) / 10;
}

const lowerTenth = n => Math.floor(n * 10) / 10;
const hasDraftFloor = ({ built, starts }) => built.length > (starts?.times.size ?? 0);

function missingTime(m, remaining, turn, arrival) {
  if (!remaining) return null;
  if (arrival === null && m.incompleteBuild) return "build sample incomplete";
  if (m.unknown && turn === null) return "merge time unbounded";
  return null;
}

function timing(v, work, history) {
  const total = work.active - work.shared;
  // With every turn booked, earlier merges either clear by arrival or overlap. No gap needs a median.
  if (v.lane && stages.every(key => v[key] && v.jobs[key].length === (key === "mergeWindow" ? total : work.active))) {
    const arrival = v.mergeWindow.start, merge = mergeForecast(v, total, arrival, null);
    return { arrival, ahead: null, merge, missing: null, text: `all merges booked, ${v.lane} min to ready (--lane)${merge.text}` };
  }
  const m = history();
  // Placing every unknown above the known turns shifts the middle
  // exactly as far as dropping that many of the lowest known turns.
  const floor = hasDraftFloor(m), turn = medianOf(m.minutes.toSorted((a, b) => a - b).slice(m.unknown));
  const basis = m.unknown ? `median upper bound from ${m.read} known` : `median of ${m.read}`;
  const lane = v.lane ?? medianOf(m.built, floor ? lowerTenth : undefined);
  const earliest = earliestMerge(v, lane);
  const arrival = v.mergeWindow?.start ?? (earliest > 0 ? earliest : lane);
  const merge = mergeForecast(v, total, arrival, turn, lane);
  const remaining = merge.unknown + (work.observed ? 0 : work.shared);
  const ahead = turn > 0 ? finishAhead(v.jobs.mergeWindow, arrival, remaining, turn) : null;
  const wait = turn > 0 ? `${remaining} × ${turn} min a merge (${basis})${merge.text ? " around existing bookings" : ""} = ${ahead} min ahead` : "merge time unknown";
  const unknown = m.unknown ? `, ${m.unknown} deliveries with unknown turn time` : "";
  const duration = v.lane ? `${lane} min to ready (--lane)` : measuredDuration(lane, floor, m.starts);
  const missing = missingTime(m, remaining, turn, arrival);
  return { arrival, ahead, merge, missing, text: `${wait}${unknown}${m.window}, ${duration}${merge.text}` };
}

function measuredDuration(lane, floor, starts) {
  if (lane === null) return "lane time unknown";
  const duration = `${floor ? "at least " : ""}${lane} min to ready`;
  const sources = floor ? ["draft opening where start unknown"] : [];
  if (starts) {
    const named = [...starts.times].sort(([a], [b]) => a - b).map(([n, start]) => `#${n} ${new Date(start).toISOString()}`);
    sources.push(`lease #${starts.issue} start${named.length > 1 ? "s" : ""} ${named.join(", ")}`);
  }
  return `${duration} (${sources.join(", ")})`;
}

function verdict(v, open, readRepository, history) {
  if (v.blocked) return { start: false, line: "hold: candidate blocked." };
  if (v.exempt === "open-pr") return { start: true, line: `start: continue active work (open-pr #${v.pr}).` };
  const work = workload(v, open, readRepository().default_branch);
  const time = timing(v, work, history);
  const reason = decision(v, work, time);
  const evidence = `${work.text}. ${time.text}. ${work.review.text}, ${work.ci.text}`;
  const priority = v.exempt ? ` (${v.exempt} #${v.urgent ?? v.pr})` : "";
  const result = reason ? `hold: ${reason}` : v.exempt ? "start: priority" : "start: room for work";
  return { start: !reason, line: `${result}${priority}. ${evidence}.` };
}

function nextCandidate(value, first) {
  const fields = value.split(",").map(field => field === "?" ? undefined : field);
  if (fields.length !== 4) refuse("--next needs minutes,review,CI,merge", usage);
  const [lane, review, ci, merge] = fields;
  return { ...first, blocked: false, exempt: undefined, urgent: undefined, pr: undefined,
    lane: minutes(lane), reviewWindow: windows(review, "review"), ciWindow: windows(ci, "CI"),
    mergeWindow: windows(merge, "merge") };
}

function startReader(candidates, { repo, owner }, gh) {
  if (!candidates.some(c => c.lane === null && !c.blocked && c.exempt !== "open-pr")) return null;
  return (repository, drafts) => builderStarts(repo, repository, drafts, { owner, gh: gh === ghApi ? undefined : gh });
}

const stages = ["reviewWindow", "ciWindow", "mergeWindow"];
export function main(argv, { gh = ghApi, say = console.log } = {}) {
  const v = request(argv);
  checkPriority(v);
  const candidates = [v, ...v.next.map(value => nextCandidate(value, v))];
  for (const c of candidates) if (c.mergeWindow && c.mergeWindow.start < earliestMerge(c, c.lane))
    refuse("merge window starts before the candidate is ready or its review or CI ends", usage);
  const open = inventory(v.repo, gh);
  for (const n of v.complete) if (!open.get(n)?.draft || v.parked.has(n)) refuse("only active drafts can be complete", usage);
  for (const n of v.parked) if (!open.has(n)) refuse("only open pull requests can be parked", usage);
  if (v.pr && !open.has(v.pr)) refuse("--pr needs an open pull request", usage);

  let repository, sample, building = v.building;
  const readRepository = () => (repository ??= pullRepository(v.repo, gh));
  const readStarts = startReader(candidates, v, gh);
  const history = () => (sample ??= measure({ repo: v.repo, gh, timingOnly: true, readRepository, readStarts }));
  const jobs = Object.fromEntries(stages.map(key => [key, v[key]?.jobs ?? []]));
  const results = candidates.map(c => {
    const result = verdict({ ...c, building, jobs }, open, readRepository, history);
    if (result.start && c.exempt !== "open-pr") {
      building++;
      for (const key of stages) if (c[key]) jobs[key].push({ start: c[key].start, end: c[key].end });
      jobs.mergeWindow.sort((a, b) => a.start - b.start);
    }
    return result;
  });
  for (const result of results) say(result.line);
  return results.every(result => result.start) ? 0 : 1;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(e instanceof Refused ? `FAIL: ${e.message}` : ownMend`FAIL: GitHub did not answer (${oneLine(e.message).slice(0, 200)}). Mend: run it where gh answers for the repository, and say in the lease that the line was not read`); process.exitCode = 2; }
}
