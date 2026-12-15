// Before each new lane (roles/orchestrator.md). Reads GitHub, writes nothing. Exit 0 start, 1 hold, 2 unread.
//   node core/scripts/new-lane.mjs --repo owner/name [--lane minutes] [--reviews N] [--ci N] [--building N]
//     [--complete 4,7] [--parked 9,10] [--blocked] [--late]
//     [--exempt open-pr|faster-merge|others-wait --pr N | --exempt bug --urgent issue-number]
//
// Give the median builder minutes to ready, or a conservative estimate from comparable work. Give the total
// active PRs (including the candidate) reviewers and CI can each serve over that interval and the next turn.
// Use actual assignments, queued runs, completions and remaining work. Allow for other users of each resource.
// --building counts starts without PRs. Name promotable drafts and separately PRs unable to use any capacity
// in that interval (e.g. an owner hold). --blocked means the candidate itself must wait, --late the look's
// ready-wait issue stands. Record the evidence, including urgency or how the named PR will advance, in the lease.
// Urgency changes order only. If full, first release real commitments and rerun with the updated inventory.
// Include each priority start in --building until it appears as a PR. Only a handover of active work adds none.
// On other hosts apply the same comparison to their inventory and merge times.
import { parseArgs } from "node:util";
import { aRepository, oneLine } from "./guards.mjs";
import { ghApi } from "./labels.mjs";
import { Refused, measure, refuse } from "./merge-line-measure.mjs";
import { listPage } from "./pull-pages.mjs";
import { medianOf } from "./merge-wait.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";

const usage = "run node core/scripts/new-lane.mjs --repo owner/name with the options in its header";
const string = /** @type {const} */ ({ type: "string", multiple: false }), flag = /** @type {const} */ ({ type: "boolean" });
const options = { repo: string, lane: string, reviews: string, ci: string, building: string,
  complete: string, parked: string, blocked: flag, late: flag, exempt: string, pr: string, urgent: string };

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
  const { values: v, tokens } = parsed;
  if (tokens.length !== Object.keys(v).length) refuse("repeated lane option", usage);
  if (!aRepository(v.repo ?? "")) refuse("no repository was named", usage);
  if (v.lane !== undefined && !(/^\d{1,5}(?:\.\d+)?$/u.test(v.lane) && Number(v.lane) > 0))
    refuse("--lane needs a number of minutes above 0", usage);
  const number = key => v[key] === undefined ? undefined : count(v[key], key);
  return { ...v, lane: Number(v.lane) || null, building: number("building") ?? 0,
    reviews: number("reviews"), ci: number("ci"), pr: number("pr"), urgent: number("urgent"),
    complete: numbers(v.complete, "complete"), parked: numbers(v.parked, "parked") };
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

function workload(v, open, branch) {
  let ready = 0, drafts = 0, other = 0;
  for (const [n, p] of open) {
    if (v.parked.has(n)) continue;
    if (p.base.ref !== branch) other++;
    else if (p.draft) drafts++;
    else ready++;
  }
  const active = ready + drafts + v.building + other;
  // Other bases also compete for reviews and runners. Charge them to the proxy until both stages are known.
  const observed = v.reviews !== undefined && v.ci !== undefined;
  return { active, observed, ahead: observed ? active - other : active,
    text: `${ready} ready, ${drafts} drafts into default branch, ${other} into other branches, ${v.complete.size} identified for promotion, ${v.building} without PRs, ${v.parked.size} parked` };
}

// A turn is measured from the later of ready and the preceding merge. At equality the new PR can go next.
// Where one stage is unknown, the observed end-to-end line stands in for it. Without a timed line, grow an
// active queue only on explicit evidence of room in BOTH stages. An empty queue can always get its first sample.
function decision(v, work, ahead, lane) {
  if (v.late && !v.urgent) return "ready wait past the mark";
  if (work.active >= (v.reviews ?? Infinity)) return "review capacity committed";
  if (work.active >= (v.ci ?? Infinity)) return "CI capacity committed";
  if (v.complete.size && !v.urgent) return "promote eligible drafts first";
  if (v.exempt && work.observed) return null;
  if (ahead === null || !lane) return work.active && !work.observed ? "finish active work or supply capacity evidence" : null;
  return ahead <= lane ? null : "finish work ahead";
}

function verdict(v, open, gh) {
  if (v.blocked) return { start: false, line: "hold: candidate blocked." };
  if (v.exempt === "open-pr") return { start: true, line: `start: continue active work (open-pr #${v.pr}).` };
  const m = measure({ repo: v.repo, gh, timingOnly: true });
  const work = workload(v, open, m.branch), turn = medianOf(m.minutes);
  const lane = v.lane ?? medianOf(m.built);
  const ahead = turn > 0 ? Number((work.ahead * turn).toFixed(1)) : null;
  const reason = decision(v, work, ahead, lane);
  const wait = turn > 0 ? `${work.ahead} × ${turn} min a merge (median of ${m.read}) = ${ahead} min ahead` : "merge time unknown";
  const duration = v.lane ? `${lane} min to ready (--lane)` : lane > 0 ? `${lane} min draft floor` : "lane time unknown";
  const evidence = `${work.text}. ${wait}, ${duration}. Review ${v.reviews ?? "unknown"}, CI ${v.ci ?? "unknown"}`;
  const priority = v.exempt ? ` (${v.exempt} #${v.urgent ?? v.pr})` : "";
  const result = reason ? `hold: ${reason}` : v.exempt ? "start: priority" : "start: room for work";
  return { start: !reason, line: `${result}${priority}. ${evidence}.` };
}

export function main(argv, { gh = ghApi, say = console.log } = {}) {
  const v = request(argv);
  checkPriority(v);
  const open = inventory(v.repo, gh);
  for (const n of v.complete) if (!open.get(n)?.draft || v.parked.has(n)) refuse("only active drafts can be complete", usage);
  for (const n of v.parked) if (!open.has(n)) refuse("only open pull requests can be parked", usage);
  if (v.pr && !open.has(v.pr)) refuse("--pr needs an open pull request", usage);
  const result = verdict(v, open, gh);
  say(result.line);
  return result.start ? 0 : 1;
}

if (started(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (e) { console.error(e instanceof Refused ? `FAIL: ${e.message}` : ownMend`FAIL: GitHub did not answer (${oneLine(e.message).slice(0, 200)}). Mend: run it where gh answers for the repository, and say in the lease that the line was not read`); process.exitCode = 2; }
}
