// The reading of replays (#1121; replay.mjs, beside this file, picks and sets them up): for each replay folder in the
// folder given that holds a replay.json, what was merged set against the rebuild, the work it did twice, its reviews
// and the blind verdicts on it, and, with --blind, the packets a blind judge reads; a queue line's build (replay.mjs's
// --line) the same, with no merge to set it against. The revised mode omits the merged change, host measures,
// prices and first-trial decision. It reports A2 then R against A, assignment gaps and observations. Per replay it reads
//   paths and lines  `git diff --numstat` of the merged change (base to merge, in the core's clone) and of the rebuild
//                    (the copy's start, its setup's list committed on the base, to `replay/<pr>`, or a line's
//                    `line/<issues>`, in its copy), OWN_FILES left out, so the setup's own change is never the
//                    rebuild's; the overlap is the paths both changed over those either changed;
//   work done twice  the rebuild's commits after its start, as review-checks.mjs's checksOn reads the host's checks: its
//                    the command --check gives, else the base's quick check, never one of the replay's own, run on
//                    each commit but the last as replay-run.mjs says (exit code 0 passes, else, or where it cannot
//                    start, it fails), a head that failed and was then changed counted; none named, not read;
//   reviews          of the rebuild, the files reviews/*.md in its folder, each in the posted form (review-lines.mjs),
//                    the first round's, which the decision rule tests, and its fix round's in reviews/fix/, kept apart;
//                    of the pull request merged, its comments on the host (gh), through replay-attribution.mjs,
//                    the owner's account the repository's; one not read is "not read", never none;
//   blind verdicts   <folder>/blind/<id>/verdict.md's ranking and guesses (replay-judge.mjs), the letters read through
//                    the key <folder>/blind-key/<id>.json, the id as replay-record.mjs's idOf gives it;
//   its start        held to its setup: the start its setup's list of changes, as setups.json on the core's main
//                    records it, makes again on its base outside every copy (replay-start.mjs), so no copy's own refs
//                    decide what is diffed, checked or shown blind, its replace refs not honoured;
//   cost and reading with --results, from the records of its sessions kept outside the copies, and the staged cases'
//                    verdicts and the later faults beside them (replay-results.mjs).
// It prints, by setup, tool, model and effort, then each tool and each model, the mean of each measure over the
// replays it was read for, with their count, and the plan's decision rule (replay-decide.mjs): the noise, then each
// comparison. Before the decision it shows each build beside its recorded merge and the differences by the same
// groups where the host confirms that merge. It writes nothing but the blind packets (writeBlind). Git, gh and Node.
// Last line: yes
// Done: exclude conflicting merges, unbuilt PRs and stale packets. Require a confirmed merge for host measures,
// a complete history for work done twice and a replay for fault recurrence. For revised blind packets require
// matching known assignments including repeats, and never overwrite prior packets, keys or verdicts.
//
//   node scripts/replay.mjs --read <folder> [--check <command>] [--results <folder> --prices <family>:<in>,<written>,<read>,<out>[/...]] [--blind [--seed S]]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { grid } from "./core-cost.mjs";
import { timeOf } from "./moment.mjs";
import { originalOf } from "./replay-attribution.mjs";
import { checksOn, failedOn } from "./review-checks.mjs";
import { SHA } from "./review-stands.mjs";
import { blockingOf, otherOf, postedKind, scoreOf } from "./review-comments.mjs";
import { leadsOut, parseBounded } from "./guards.mjs";
import { duplicateKeys } from "./json-keys.mjs";
import { ID, branchOf, idOf, keyFrom, recordFrom, sha256 } from "./replay-record.mjs";
import { LETTERS, REVISED_BRIEF, VERDICT_FORM, judgedOf, lettersFor } from "./replay-judge.mjs";
import { assignmentGaps, decide, linesOf } from "./replay-decide.mjs";
import { listsOnMain, remadeStart } from "./replay-start.mjs";
import { faultsFrom, measurements, openedIn, pricesFrom, readBytes, recordsIn, stagedFrom, startReading } from "./replay-results.mjs";
import { checkRun, commandFor } from "./replay-run.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { shown } from "./reading.mjs";
import { own } from "./own-mend.mjs";
import { gitExec } from "./git-entry.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

/** The replay's own files in its clone, never part of the rebuild. */
export const OWN_FILES = ["brief.md", "replay.json", "reviews"];
const EXCLUDED = OWN_FILES.map(f => `:(exclude,top)${f}`);
const MEASURES = [["overlap", "overlap"], ["added", "lines added"], ["removed", "lines removed"], ["twice", "work done twice"],
  ["blocking", "blocking findings"], ["fixBlocking", "blocking findings, fix round"], ["other", "other findings"], ["score", "review score"],
  ["fixOther", "other, fix round"], ["fixScore", "score, fix round"], ["rank", "blind rank"], ["cost", "cost ($)"], ["read", "rules read (bytes)"], ["repeats", "later fault repeated"]];

/** The paths and lines a `git diff --numstat` gives: { paths, added, removed } (a binary file is a path with no lines). */
export function numstatOf(text) {
  const out = { paths: [], added: 0, removed: 0 };
  for (const row of String(text).split("\n").filter(Boolean)) {
    const [add, del, ...file] = row.split("\t");
    out.paths.push(file.join("\t"));
    if (/^\d+$/u.test(add) && /^\d+$/u.test(del)) { out.added += Number(add); out.removed += Number(del); }
  }
  return out;
}

/** The paths both changed over those either changed, 0 to 1; null where neither changed any. */
export function overlapOf(a, b) {
  return pathCounts(a, b).overlap;
}
function pathCounts(a, b) {
  const one = new Set(a), two = new Set(b), shared = [...one].filter(p => two.has(p)).length;
  const union = one.size + two.size - shared;
  return { shared, onlyMerged: one.size - shared, onlyBuilt: two.size - shared, overlap: union ? shared / union : null };
}

// (the sum of the numbers, or null where there are none or one is not read)
const sumRead = ns => ns.length && ns.every(n => n !== null) ? ns.reduce((s, n) => s + n, 0) : null;
const mean = ns => ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null;
const POSTED = ["code", "security", "design"];

/** What a rebuild's reviews found, from its files `reviews` as [{ name, body }]: { read, blocking, other, score },
 *  each count null (not read) where no review in the posted form is there, or one of them declares none; the score
 *  their mean. */
export function reviewsOf(files) {
  const posted = files.filter(f => POSTED.includes(postedKind(f.body)));
  const scores = posted.map(f => scoreOf(f.body)).filter(s => s !== null);
  return { read: posted.length, blocking: sumRead(posted.map(f => blockingOf(f.body))), other: sumRead(posted.map(f => otherOf(f.body))), score: mean(scores) };
}

export { originalOf };

/** Each row's place in the judge's ranking and the judge's guesses on it, from `blind`: { id: { key, rank, guesses } },
 *  the key mapping a letter to a setup or "merged" (replay-judge.mjs's judgedOf). */
export function withBlind(rows, blind) {
  return rows.map(r => {
    const b = blind[r.id];
    const letter = b && Object.keys(b.key).find(l => b.key[l] === r.setup);
    return { ...r, rank: letter && b.rank ? b.rank[letter] : null, guess: letter ? b.guesses[letter] ?? null : null };
  });
}

/** How often the judge named the merged change: of the packets holding one, those where it guessed "merged" of one
 *  letter alone, and of those, the ones where that letter was the merged change. */
export function mergedGuessed(blind) {
  const named = Object.values(blind).filter(b => Object.values(b.key).includes("merged"))
    .map(b => ({ key: b.key, letters: Object.keys(b.guesses).filter(l => b.guesses[l].merged) })).filter(n => n.letters.length === 1);
  return { named: named.length, right: named.filter(n => n.key[n.letters[0]] === "merged").length };
}

const fmt = n => !Number.isFinite(n) ? "-" : Number.isInteger(n) ? String(n) : n.toFixed(2);

/** The table of `rows` grouped by `keyOf`: each group's rows and the mean of each measure over those it was read
 *  for, with how many (in brackets). */
export function groupLines(rows, keyOf, title, measures = MEASURES) {
  const groups = Map.groupBy(rows, keyOf);
  const cell = (rs, key) => { const v = rs.map(r => r[key]).filter(x => x !== null && x !== undefined).map(Number); return v.length ? `${fmt(mean(v))} (${v.length})` : "-"; };
  return grid([[title, "rows", ...measures.map(([, name]) => name)],
    ...[...groups].sort(([a], [b]) => a.localeCompare(b)).map(([key, rs]) => [key, String(rs.length), ...measures.map(([k]) => cell(rs, k))])]);
}

// Parentheses cannot occur in a recorded word, even the literal label "unknown".
const effortOf = r => r.effort ?? "(unknown)";
const byAssignment = (rows, measures = MEASURES) => groupLines(rows, r => r.setup === "merged" ? "merged"
  : `${r.setup}, ${r.tool}, ${r.model}, ${effortOf(r)}`, "setup, tool, model, effort", measures);

// An original has no recorded builder. Group differences by the rebuild's labels only. Each cell keeps its own
// denominator: a missing check or review on either side says nothing about the difference on that measure.
const BOTH = MEASURES.filter(([k]) => ["added", "removed", "twice", "blocking", "other", "score", "rank"].includes(k));
function comparisons(rows) {
  const originals = new Map(rows.filter(r => r.setup === "merged" && r.merged).map(r => [r.id, r]));
  if (!originals.size) return [];
  const table = [["PR", "setup", "tool/model", "paths", "added", "removed", "twice", "blocking", "other", "score", "rank", "fix", "repeat", "effort", "merge"]];
  const differences = [];
  for (const r of rows) {
    const m = originals.get(r.id);
    if (!m || r.setup === "merged" || r.merged !== m.merged) continue;
    const pair = BOTH.map(([k]) => `${fmt(m[k])}/${fmt(r[k])}`);
    table.push([`#${r.pr}`, r.setup, `${r.tool}/${r.model}`, [r.shared, r.onlyMerged, r.onlyBuilt].join("/"), ...pair,
      [r.fixBlocking, r.fixOther, r.fixScore].map(fmt).join("/"), fmt(r.repeats === null ? null : Number(r.repeats)),
      effortOf(r), m.verified ? m.merged : `${m.merged} unverified`]);
    if (m.verified) differences.push({ setup: r.setup, tool: r.tool, model: r.model, effort: r.effort,
      ...Object.fromEntries(BOTH.map(([k]) =>
        [k, Number.isFinite(m[k]) && Number.isFinite(r[k]) ? r[k] - m[k] : null])) });
  }
  const lines = ["Original/rebuild by PR. Paths are shared/original only/rebuild only. Fix is blocking/other/score on the rebuild. Unverified means the host could not confirm the PR's merge.", grid(table), ""];
  if (differences.length) lines.push("Rebuild minus original where the host confirms the merge. Each mean uses only values read on both sides.",
    byAssignment(differences, BOTH), groupLines(differences, r => r.tool, "tool", BOTH), groupLines(differences, r => r.model, "model", BOTH), "");
  return lines;
}

// Only aliases, comment IDs, commit names and counts leave the reader. The app gives aggregate evidence.
function reviewLines(rows) {
  const table = [["PR", "role", "reader", "comment", "state", "blocking", "other", "score", "head", "base"]];
  for (const row of rows.filter(r => r.setup === "merged")) {
    for (const r of [...(row.rounds ?? []), ...(row.hosted ?? [])]) {
      table.push([`#${row.pr}`, r.role, r.reader ?? "-", fmt(r.id), r.state ?? "aggregate",
        fmt(r.blocking), fmt(r.other), fmt(r.score), r.head ?? "-", r.base ?? "-"]);
    }
  }
  return table.length === 1 ? [] : [
    "Host reviews. Readers and bases are declarations. Each reader and role counts once per revision. Disputed counts stay unknown. Scores average the known readings. Partial hosted counts are lower bounds.",
    grid(table), ""];
}

/** The printout, from the rows read (one a replay, and one a merged pull request, its setup "merged"), what was not,
 *  the staged cases' verdicts and how often the judge named the merged change (mergedGuessed). */
export function print(rows, unread, staged = {}, guessed = { named: 0, right: 0 }) {
  const replays = rows.filter(r => r.setup !== "merged");
  const lines = new Map(replays.filter(r => r.pr === null).map(r => [r.id, r.line]));
  const followed = replays.filter(r => r.pr === null && typeof r.followUp === "boolean");
  const out = [`Replays read: ${replays.length}, of ${new Set(replays.filter(r => r.pr !== null).map(r => r.pr)).size} pull requests${lines.size ? ` and ${lines.size} queue lines` : ""}. Each a mean over those it was read for (how many: in brackets); a measure not read is "-", never zero.`,
    ...[...lines].filter(([, issues]) => Array.isArray(issues)).map(([id, issues]) => `${id}: #${issues.join(", #")}`),
    "Work done twice: the heads whose checks failed and were then changed (review-checks.mjs's count). The rows \"merged\" read the host's checks and reviews of the pull requests merged. Blind rank: the judge's place for it, 1 the best.", "",
    "Tool, model and effort are recorded labels only. Missing effort appears as (unknown). Effective settings are unknown. Later fault repeated is 1 for yes and 0 for no.",
    "Costs are estimated at the supplied run-day API prices. Subscription usage remains unknown. Rule bytes estimate Claude imports and paths named by tools. Only priced pairs with positive estimates enter cost comparisons. Coverage depends on the supplied records.",
    ...replays.filter(r => r.snapshot).map(r => `${r.setup}-${r.id} ${r.tool}/${r.model} at ${effortOf(r)} session only: ${r.snapshot.line ?? "snapshot shared across builds, usage unknown"}`),
    ...comparisons(rows), ...reviewLines(rows),
    "All recorded rows, including local diffs with unverified merges. Overlap is shared paths divided by all paths in either change.",
    byAssignment(rows), "",
    groupLines(replays, r => r.tool, "tool"), "", groupLines(replays, r => r.model, "model"), "",
    ...(followed.length ? ["Queue follow-up (reported only)", ...followed.map(r => `${r.id} ${r.setup} ${r.tool}/${r.model}: ${r.followUp ? "yes" : "no"}, effort ${effortOf(r)}`), ""] : []),
    `The judge named one letter the merged change in ${guessed.named} packets holding it, rightly in ${guessed.right}.`, "",
    ...decide(replays, staged)];
  if (unread.length) out.push("", `Not read: ${unread.join("; ")}`);
  return out.join("\n");
}

// The further trial asks about the procedure. Keep each observation, including unmatched assignments,
// apart from the historical report, its prices, its comparisons with merged answers and its decision rule.
const assignments = line => ["R", "A2"].filter(setup => line[setup])
  .map(setup => ({ setup, gaps: assignmentGaps(line[setup], line.A) }));

// Keep ranks ordinal and missing counts distinct from zero. The folder reader already
// checks the common base, wave, merge and brief digest and reproduces each setup's start.
function differencesFromA(row, A) {
  const difference = key => {
    if (!Number.isFinite(row[key]) || !Number.isFinite(A[key])) return "-";
    const delta = row[key] - A[key];
    return delta > 0 ? `+${delta}` : fmt(delta);
  };
  return `${row.setup} minus A: twice ${difference("twice")}, blocking ${difference("blocking")}, fix blocking ${difference("fixBlocking")}. Blind rank (${row.setup}/A): ${fmt(row.rank)}/${fmt(A.rank)}`;
}

function revisedRow(id, r) {
  const first = r.firstGreen ?? (r.green === 0 ? "none" : "-");
  return [id, r.setup, `${r.tool}/${r.model}`, effortOf(r), ...[r.added, r.removed, r.checked, r.twice, r.green].map(fmt),
    first, ...[r.blocking, r.fixBlocking, r.rank, r.read].map(fmt), String(r.repeats ?? r.followUp ?? "-")];
}

function revisedEvidence(lines, id, row) {
  const build = `${id} ${row.setup}`;
  for (const { sha, outcome } of row.replayed) lines.push(`${build} replay ${sha} ${outcome}`);
  if (row.snapshot) lines.push(`${build} session only: ${row.snapshot.line ?? "shared snapshot, usage unknown"}`);
}

function revisedReport(rows, staged) {
  const out = ["Revised setups. Descriptive observations only. No decision on feasibility or adoption.",
    "Tool, model and effort are recorded assignments. Effective settings, PR attribution and other controls are unverified.",
    "Checked counts replayed heads before the tip. Twice counts those that failed, green those that passed every run.",
    "Receiver only. Match replay lines to the exact reviewed build and commit. Unobserved revisions remain unknown.",
    "First green identifies the first pass in replay order. Later commits alone show neither defects nor rework.",
    "Blocking findings are shown separately for initial and fix reviews. Blind ranks show places, with 1 best.",
    "A dash means unknown. Snapshot counts cover one session only. Rule bytes estimate reading. Neither demonstrates subscription savings."];
  const pairs = [];
  const table = [["line", "setup", "assigned tool/model", "effort", "added", "removed", "checked", "twice", "green", "first green", "blocking", "fix blocking", "blind rank", "rule bytes", "later fault"]];
  for (const [id, line] of Object.entries(linesOf(rows))) {
    pairs.push(`${id} wave ${line.A.wave}, base ${line.A.base}`);
    for (const { setup, gaps } of assignments(line)) {
      if (!line.A.briefMatches || !line[setup].briefMatches) gaps.push("brief");
      if (setup === "A2" && line.A.start !== line.A2.start) gaps.push("start");
      const label = `${id} ${setup} against A: ${gaps.length ? `unmatched (${gaps.join(", ")})` : "recorded labels match"}`;
      const section = setup === "A2" ? out : pairs;
      section.push(gaps.length ? label : `${label}. ${differencesFromA(line[setup], line.A)}`);
    }
    for (const r of Object.values(line)) {
      table.push(revisedRow(id, r));
      revisedEvidence(pairs, id, r);
    }
  }
  for (const [name, verdicts] of Object.entries(staged)) pairs.push(`Staged ${name}: ${JSON.stringify(verdicts)}`);
  return [...out, ...pairs, grid(table)].join("\n");
}

// --- what reads git, gh and the files ---

// (no copy's replace refs are honoured, which its session could write to swap its start's tree for another; grafts,
// which git honours still, move only parents, never a tree, so what is diffed and sized stays the commits' own)
const git = (dir, args) => gitExec(["--no-replace-objects", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 });
const tipOf = (dir, record) => { try { return git(dir, ["rev-parse", "--verify", "--quiet", `refs/heads/${branchOf(record)}`]).trim(); } catch { return null; } };

/** Why a build's record does not hold in its copy and the core's clone `source`, or null where it does: a replay's base
 *  the first parent of its merge there; the start the one `startOf(record)` makes again outside every copy
 *  (startsFrom), the commit replay.mjs's applySetup makes on the base (its one parent the base, by the name "replay"),
 *  or the base where the list changes nothing, so a session that forges its start, another setup's among them, and
 *  moves its copy's refs to match is still caught; and the start on the line of the build's branch, where one stands.
 *  The record is the building session's to write, and its start decides what is diffed, checked and shown blind. */
export function faultOf(dir, record, source, startOf = startsFrom(source), tip = tipOf(dir, record), freeze = false) {
  const said = (args, at = dir) => { try { return git(at, args).trim(); } catch { return null; } };
  if (record.merged && said(["rev-parse", "--verify", "--quiet", `${record.merged}^1`], source) !== record.base) return "its base is not the first parent of its merge in the core's clone";
  let made;
  try { made = startOf(record); } catch (e) { return String(e.message).split("\n")[0]; }
  if (made !== record.start) return "its start is not the one its setup's list of changes makes on its base, made again outside every copy";
  if (said(["rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"]) !== record.start) return "its start is not the copy's origin/main, where the copy was made to start";
  if (record.start !== record.base && (said(["rev-list", "--parents", "-n", "1", record.start]) !== `${record.start} ${record.base}`
    || said(["log", "-1", "--format=%an", record.start]) !== "replay")) return "its start is not the copy's start made on its base";
  if (freeze) return tip === record.start ? null : "freeze each assignment at its start before building";
  return branchFault(record, tip, said);
}

// Check the very tip whose diff the reader will use. A revised queue branch still at its start
// establishes an empty change. A missing branch leaves the change unknown.
function branchFault(record, tip, said) {
  if (record.merged && (!tip || tip === record.start)) return "its replay branch has no build after its start";
  if (record.wave && !tip) return "its revised branch is missing or unreadable";
  if (tip && said(["merge-base", "--is-ancestor", record.start, tip]) === null) return "its start is not on the line of its branch";
  // (where the branch's work holds a copy's start, by any parent, the record names it: never the base, which would show the setup's change)
  const starts = tip ? (said(["log", "--format=%H %an %P", `${record.base}..${tip}`]) ?? "").split("\n").filter(l => l.endsWith(` replay ${record.base}`)).map(l => l.split(" ")[0]) : [];
  if (starts.some(s => s !== record.start)) return "its start is not the copy's start its branch holds";
  return null;
}

/** The start each setup's list of changes makes on a record's base, made again outside every copy from the core's
 *  clone `source` (replay-start.mjs's remadeStart), once for each base and setup: the lists setups.json on the clone's
 *  main records (listsOnMain), read once, or `lists` where given ({ setup: applySetup's list }). It throws, saying why,
 *  where main holds no such record, it names no list of the record's setup, or the list does not apply. */
export function startsFrom(source, lists = null, waves = null) {
  const made = new Map();
  let known = lists;
  return record => {
    if (waves) {
      known = waves.get(record.wave)?.lists;
      if (!known) throw new Error("no such wave selected for the further trial");
    }
    if (known === null) { try { known = listsOnMain(source).lists; } catch (e) { known = e; } }
    if (known instanceof Error) throw new Error(`${known.message}, so its start cannot be made again outside the copy`);
    const list = Object.hasOwn(known, record.setup) ? known[record.setup] : null;
    if (!list) throw new Error(`no list of setup ${record.setup} is known, so its start cannot be made again outside the copy`);
    const at = `${record.wave ?? ""} ${record.base} ${record.setup}`;
    if (!made.has(at)) {
      try { made.set(at, remadeStart(source, record.base, list)); } catch (e) { made.set(at, new Error(`its setup's list does not make a start on its base outside the copy (${String(e.message).split("\n")[0]})`)); }
    }
    const got = made.get(at);
    if (got instanceof Error) throw got;
    return got;
  };
}

// (the ids whose builds in `folder`, each in the folder named for it, stand on more than one base or were briefed with
// more than one text, or disagree on the merge even though its first parent is the same)
const splitBases = replays => {
  const seen = new Map();
  for (const { record } of replays.filter(r => r.record && path.basename(r.dir) === `${r.record.setup}-${idOf(r.record)}`)) {
    seen.set(idOf(record), [...(seen.get(idOf(record)) ?? []), `${record.base} ${record.brief} ${record.merged} ${record.wave ?? ""}`]);
  }
  return new Set([...seen].filter(([, b]) => new Set(b).size > 1).map(([id]) => id));
};

/** The rebuild's commits after `base`, oldest first, as checksOn takes them: { sha, parents: [{ sha }] }. */
export const commitsOf = (dir, base, tip) => git(dir, ["rev-list", "--reverse", "--parents", `${base}..${tip}`]).split("\n").filter(Boolean)
  .map(l => { const [sha, ...parents] = l.split(" "); return { sha, parents: parents.map(p => ({ sha: p })) }; });

// (a rebuild's reviews in the posted form: the first round's in reviews/, its fix round's in reviews/fix/)
const reviewFiles = (dir, round = "reviews") => { const at = path.join(dir, round);
  return fs.existsSync(at) ? fs.readdirSync(at).filter(f => f.endsWith(".md")).sort().map(name => ({ name, body: readOwn(path.join(at, name), { root: dir }) })) : []; };

// The first pass need not be the submission that went to review.
// A skipped or inconclusive run can escape the failure count without proving success.
function replayChecks(commits, runsOf, revised) {
  if (!revised) return { twice: checksOn(commits, runsOf)?.failed ?? null };
  const replayed = [];
  const checks = checksOn(commits, sha => {
    const runs = runsOf(sha);
    const passed = runs?.length && runs.every(run => run?.conclusion === "success");
    replayed.push({ sha, outcome: passed ? "green" : runs && failedOn(runs) ? "failed" : "unknown" });
    return runs;
  });
  if (!checks) return { replayed, twice: null, checked: null, green: null, firstGreen: null };
  const green = replayed.filter(r => r.outcome === "green");
  return { replayed, twice: checks.failed, checked: checks.heads, green: green.length, firstGreen: green[0]?.sha ?? null };
}

/** One replay as its row: what it changed against what was merged (and the merged change's lines, `mergedLines`), the
 *  work it did twice and its reviews; a queue line's build, with no merge, the same but the overlap. The merged change
 *  is read in `source`, the core's clone, since the replay's copy holds nothing after its base. `runsOf(dir, sha,
 *  command)` runs its checks on one commit (replay-run.mjs's checkRun), the command `check`, else the base's quick
 *  check, never the record's. With `results` ({ folder, prices, faults }, kept outside the copies: replay-results.mjs),
 *  its cost, what it read and whether it repeats its merge's later fault. */
export function readReplay(dir, record, source, runsOf = checkRun, check = null, results = null, { tip = tipOf(dir, record), original = null } = {}) {
  const diff = ["-c", "core.quotePath=true", "diff", "--numstat", "--no-renames"];
  const merged = original ?? (record.merged && !record.wave ? numstatOf(git(source, [...diff, record.base, record.merged])) : null);
  const rebuilt = tip ? numstatOf(git(dir, [...diff, record.start, tip, "--", ".", ...EXCLUDED])) : null;
  const command = tip ? commandFor(source, record.base, check) : null;
  const commits = command ? commitsOf(dir, record.start, tip) : null;
  const checks = replayChecks(commits, sha => runsOf(dir, sha, command), record.wave);
  const fix = reviewsOf(reviewFiles(dir, path.join("reviews", "fix")));
  return { id: idOf(record), pr: record.pr, line: record.line, setup: record.setup, tool: record.tool, model: record.model, effort: record.effort ?? null,
    base: record.base, merged: record.merged, start: record.start, tip, paths: rebuilt?.paths ?? null,
    ...(rebuilt && merged ? pathCounts(merged.paths, rebuilt.paths) : { overlap: null }), added: rebuilt?.added ?? null, removed: rebuilt?.removed ?? null,
    ...checks, mergedLines: merged, ...reviewsOf(reviewFiles(dir)), fixBlocking: fix.blocking, fixOther: fix.other, fixScore: fix.score,
    ...measuredIn(dir, record, results) };
}

// (a build's cost, what it read and whether it repeats its merge's later fault, from the results kept outside the
// copies; each null where not read. What it read is sized at its start, which faultOf held to its setup, so the copy's
// own files decide nothing of it)
function measuredIn(dir, record, results) {
  const records = results ? recordsIn(path.join(results.folder, `${record.setup}-${idOf(record)}`)) : null;
  const fault = results?.faults?.[idOf(record)]?.[record.setup];
  const observed = typeof fault === "boolean" ? fault : null;
  // Measure 5: only one queue build merges. Report its follow-up apart from recurrence on historical replays.
  const { readable, ...usage } = measurements(records, results?.prices, record.tool, results?.snapshots, results?.answers);
  return { ...usage, read: readable ? readOf(dir, record.start, records) : null,
    repeats: record.pr === null ? null : observed, followUp: record.pr === null ? observed : null };
}
const readOf = (dir, start, records) => {
  const sizes = new Map(git(dir, ["ls-tree", "-r", "-l", "-z", "--full-tree", start]).split("\0").filter(Boolean)
    .map(l => { const [meta, file] = l.split("\t"); return /** @type {[string, number]} */ ([file, Number(meta.trim().split(/\s+/u)[3])]); }).filter(([, size]) => Number.isSafeInteger(size)));
  const textAt = f => sizes.has(f) ? git(dir, ["cat-file", "blob", `${start}:${f}`]) : null;
  return readBytes(startReading(textAt), openedIn(records, [dir, fs.realpathSync(dir)]), sizes);
};

// A later occurrence of a key must never overwrite setup attribution.
function trialJson(file, root) {
  const text = readOwn(file, { root });
  if (duplicateKeys(text).length) throw new Error("a key occurs twice");
  return parseBounded(text);
}

/** The replay folders in `folder`: [{ dir, name, record }], each a folder holding a replay.json (record null where it
 *  does not read or a field has another shape: replay-record.mjs). */
export function replaysIn(folder, revised = false) {
  return fs.readdirSync(folder, { withFileTypes: true }).filter(e => e.isDirectory() && fs.existsSync(path.join(folder, e.name, "replay.json")))
    .map(e => { const dir = path.join(folder, e.name);
      try {
        const raw = trialJson(path.join(dir, "replay.json"), dir);
        const record = recordFrom(raw, revised);
        if (!revised && (raw?.wave !== undefined || raw?.setup === "R")) return { dir, name: e.name, record: null, wrongTrial: true };
        return { dir, name: e.name, record };
      } catch { return { dir, name: e.name, record: null }; } })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The blind verdicts and keys in `folder`: { id: { key, rank, guesses } }, for each pull request or queue line that
 *  has both, its key of the shape replay-record.mjs's keyFrom reads (else its verdict is not read), its verdict as
 *  replay-judge.mjs's judgedOf reads it. */
export function blindIn(folder, revised = false) {
  const out = {}, keys = path.join(folder, "blind-key");
  if (!fs.existsSync(keys)) return out;
  for (const f of fs.readdirSync(keys).filter(n => n.endsWith(".json") && ID.test(n.slice(0, -5)))) {
    const id = f.slice(0, -5), said = path.join(folder, "blind", id, "verdict.md");
    if (!fs.existsSync(said)) continue;
    try {
      const key = keyFrom(trialJson(path.join(keys, f), folder), id, revised);
      if (key) out[id] = { key, ...judgedOf(readOwn(said, { root: folder }), Object.keys(key), revised) };
    } catch { /* (a key that does not read: no verdict) */ }
  }
  return out;
}

// Generate exactly the same diff when checking a verdict as when writing the judge's packet.
const packetDiff = (dir, start, tip, paths = []) => git(dir, ["diff", "--no-color", "--no-renames", start, tip, ...paths]);
const buildDiff = (dir, start, tip) => packetDiff(dir, start, tip, ["--", ".", ...EXCLUDED]);

// A verdict can outlive its builds even with the same labels. No rank or guess stands where any letter's
// saved diff is missing or no longer matches the change being measured.
function matchesDiff(folder, source, row, letter) {
  if (row.setup !== "merged" && !row.tip) return false;
  try {
    const saved = readOwn(path.join(folder, "blind", row.id, `${letter}.diff`), { root: folder, bytes: true, linked: false });
    const diff = row.setup === "merged" ? packetDiff(source, row.base, row.merged)
      : buildDiff(path.join(folder, `${row.setup}-${row.id}`), row.start, row.tip);
    return Buffer.from(diff).equals(saved);
  } catch { return false; }
}

function matchingPackets(rows, folder, source, revised) {
  const packets = blindIn(folder, revised);
  const matched = {};
  for (const [id, builds] of Map.groupBy(rows, row => row.id)) {
    const packet = packets[id];
    if (!packet) continue;
    const bySetup = new Map(builds.map(r => [r.setup, r]));
    const letters = Object.entries(packet.key);
    if (letters.length === builds.length && letters.every(([letter, setup]) => bySetup.has(setup)
      && matchesDiff(folder, source, bySetup.get(setup), letter))) matched[id] = packet;
  }
  return matched;
}

// The record is writable by the build. The first parent alone cannot establish which PR was merged. A contrary
// answer excludes the PR. Without an answer only the local diff is available, clearly marked unverified.
function confirmedPull(host, { pr, merged }, pulls) {
  if (!pr || !host) return null;
  if (!pulls.has(pr)) {
    try { pulls.set(pr, host.pull(pr)); } catch { pulls.set(pr, null); }
  }
  const pull = pulls.get(pr);
  if (!pull) return null;
  if (pull.number !== pr || pull.merge_commit_sha !== merged || pull.merged_at === null) throw new Error("the host does not match its pull number and merge");
  return timeOf(pull.merged_at) === null ? null : pull;
}

const wholeSha = sha => typeof sha === "string" && SHA.test(sha);
const linkedCommit = c => wholeSha(c?.sha) && Array.isArray(c.parents) && c.parents.length > 0
  && c.parents.every(p => wholeSha(p?.sha)) && new Set(c.parents.map(p => p.sha)).size === c.parents.length;

// checksOn can fall back to list order for ambiguous histories. Prove the unique tip first. Walk back from it
// only after every child of a commit has been seen. A cycle leaves commits behind. Parents outside the PR
// (for instance, an update from main) need no check.
function oneHead(commits, head) {
  const children = new Map(commits.map(c => [c.sha, 0]));
  if (children.size !== commits.length) return false;
  for (const c of commits) for (const { sha } of c.parents) {
    if (children.has(sha)) children.set(sha, children.get(sha) + 1);
  }
  const pending = commits.filter(c => children.get(c.sha) === 0);
  if (pending.length !== 1 || pending[0].sha !== head) return false;
  const bySha = new Map(commits.map(c => [c.sha, c]));
  for (const c of pending) for (const { sha } of c.parents) {
    if (!children.has(sha)) continue;
    children.set(sha, children.get(sha) - 1);
    if (!children.get(sha)) pending.push(bySha.get(sha));
  }
  return pending.length === commits.length;
}

// GitHub can truncate a PR's list of commits. A partial list cannot tell how many heads failed before the tip.
function hostFailures(host, pull, commits) {
  if (!wholeSha(pull.head?.sha) || !Number.isSafeInteger(pull.commits) || pull.commits < 1) return null;
  if (!Array.isArray(commits) || commits.length !== pull.commits || !commits.every(linkedCommit) || !oneHead(commits, pull.head.sha)) return null;
  return checksOn(commits, host.runsOf)?.failed ?? null;
}

// A PR commit the host lists by name is evidence even if the list is too short to count rework.
// A combined reading names a default-branch checkout, possibly earlier than the merge's first parent.
function reviewContext(source, merged, pull, commits) {
  const heads = new Set([pull.head?.sha, ...commits.map(c => c?.sha)].filter(wholeSha));
  let history;
  const onMain = base => {
    if (!source) return false;
    try {
      history ??= new Set(git(source, ["--no-lazy-fetch", "rev-list", "--first-parent", `${merged}^1`]).split("\n"));
      return history.has(base);
    } catch { return false; }
  };
  return { merged_at: pull.merged_at, heads, onMain };
}

/** The original row for a recorded merge, with host measures only for a confirmed pull (confirmedPull).
 *  Keep the exact merge and paths alongside the counts so the pairs survive outside the printed tables. */
export function mergedRow(pr, lines, host, pull, merged, source) {
  let reviews = { blocking: null, other: null, score: null }, twice = null;
  if (pull) {
    const read = what => { try { return what(pr); } catch { return null; } };
    const commits = read(host.commits);
    try { twice = hostFailures(host, pull, commits); } catch { /* (not read) */ }
    const context = reviewContext(source, merged, pull, Array.isArray(commits) ? commits : []);
    reviews = originalOf(read(host.comments), read(host.inline), host.owner, context);
  }
  return { id: String(pr), pr, line: null, setup: "merged", tool: "-", model: "-", merged, verified: Boolean(pull), overlap: null, ...lines, twice, ...reviews };
}

// Each build needs its own sessions. Withhold costs on every side of an overlap before any
// summaries or comparisons, keeping private answer IDs out of the returned rows.
function checkReuse(row, answers, owners) {
  for (const id of answers.keys()) {
    const prior = owners.get(id);
    if (prior) {
      prior.cost = null;
      row.cost = null;
    } else owners.set(id, row);
  }
}

/** Every replay and queue line's build in `folder` read, the merged changes in `source`, with a row for each pull
 *  request merged: { rows, unread, guessed }. `trial` gives what the reading takes from outside the copies: `results`
 *  (readReplay), and `lists` in place of the setups' lists on main (startsFrom). */
export function readFolder(folder, source, host, runsOf = checkRun, check = null, { lists = null, results = null, waves = null } = {}) {
  const rows = [], unread = [], mergedOf = new Map(), pulls = new Map(), startOf = startsFrom(source, lists, waves);
  // (each printed through reading.mjs's shown, since a folder's name and an error that holds it are the rebuilding
  // session's to choose, and a control character would reach the reader's terminal)
  const replays = replaysIn(folder, Boolean(waves)), split = splitBases(replays);
  const snapshots = new Map(), owners = new Map();
  for (const { dir, name, record } of replays) {
    if (!record) { unread.push(shown(`${name} (its replay.json does not read)`)); continue; }
    if (name !== `${record.setup}-${idOf(record)}`) { unread.push(shown(`${name} (its replay.json names another setup, pull request or line than its folder)`)); continue; }
    if (split.has(idOf(record))) { unread.push(shown(`${name} (the builds of ${idOf(record)} stand on more than one base or were briefed with more than one text or name different merges)`)); continue; }
    try {
      const tip = tipOf(dir, record), fault = faultOf(dir, record, source, startOf, tip);
      if (fault) throw new Error(fault);
      const pull = waves ? null : confirmedPull(host, record, pulls);
      const answers = new Map(), trial = results && { ...results, snapshots, answers };
      const { mergedLines, ...row } = readReplay(dir, record, source, runsOf, check, trial, { tip, original: mergedOf.get(record.pr)?.lines });
      if (waves) Object.assign(row, { wave: record.wave, briefMatches: briefMatches(dir, record) });
      checkReuse(row, answers, owners);
      rows.push(row);
      if (mergedLines) mergedOf.set(record.pr, { lines: { ...mergedLines, base: record.base }, pull, merged: record.merged });
    } catch (e) { unread.push(shown(`${name} (${String(e.message).split("\n")[0]})`)); }
  }
  for (const [pr, { lines, pull, merged }] of mergedOf) rows.push(mergedRow(pr, lines, host, pull, merged, source));
  const blind = matchingPackets(rows, folder, source, Boolean(waves));
  return { rows: withBlind(rows, blind), unread, guessed: mergedGuessed(blind) };
}

// (the folder is the rebuilding sessions' to write, so a path on its way may be a link out of it: none is removed or
// written through, each checked again as it is made)
const inside = (folder, at) => { if (leadsOut(folder, at)) throw new Error(`${path.relative(folder, at)} leads out of the replay folder, through a link`); return at; };

// Both the receiver's pre-build check and the packet writer use these same records.
// Only the former takes historical branches at their starts.
function packetBuilds(replays, source, lists, waves, freeze = false) {
  const byId = new Map(), split = splitBases(replays), startOf = startsFrom(source, lists, waves);
  for (const { record, dir } of replays) {
    if (!record || split.has(idOf(record)) || path.basename(dir) !== `${record.setup}-${idOf(record)}`) continue;
    const tip = tipOf(dir, record);
    if (faultOf(dir, record, source, startOf, tip, freeze)) continue;
    byId.set(idOf(record), [...(byId.get(idOf(record)) ?? []), { record, dir, tip }]);
  }
  if (waves) checkRevised(byId, replays.length);
  return byId;
}

function checkRevised(byId, count) {
  const rows = [...byId.values()].flat().map(({ record }) => ({ ...record, id: idOf(record) }));
  if (!rows.length || rows.length !== count || !paired(rows)) throw new Error("the folder must hold whole A and R pairs from the selected waves");
  for (const [id, line] of Object.entries(linesOf(rows))) {
    for (const { setup, gaps } of assignments(line)) {
      if (gaps.length) throw new Error(`${id} ${setup} against A: unmatched (${gaps.join(", ")})`);
    }
  }
}

function briefMatches(dir, record) {
  const bytes = ownText(path.join(dir, "brief.md"), { root: dir, bytes: true, linked: false, single: true });
  return bytes !== null && sha256(bytes) === record.brief;
}

// recordFrom supplies fields in fixed order, independent of the input JSON, and
// omits the creation timestamp so a fresh retry of the same assignment still matches.
function assignmentDigest(byId) {
  const records = [...byId.values()].flat().map(({ record, dir }) => {
    if (!briefMatches(dir, record)) throw new Error("brief.md is unreadable or differs from its setup record");
    return JSON.stringify(record);
  });
  return sha256(JSON.stringify(records.sort()));
}

/** Freeze the same revised copies the receiver compared with its schedule, without rereading replay.json. */
export function freezeAssignments(copies, source, waves) {
  if (!waves) throw new Error("select the revised starts before freezing");
  return assignmentDigest(packetBuilds(copies, source, null, waves, true));
}

// Claim both exclusively so concurrent or repeated revised runs cannot replace even partial evidence.
function reserveRevised(folder) {
  const roots = ["blind", "blind-key"].map(name => inside(folder, path.join(folder, name)));
  if (roots.some(root => fs.lstatSync(root, { throwIfNoEntry: false }))) throw new Error("blind or blind-key already exists");
  for (const root of roots) fs.mkdirSync(root);
}

/** The blind packets: for each pull request replayed or queue line built in `folder`, <folder>/blind/<id>/<letter>.diff
 *  for the merged change, a first-trial replay's alone (read in `source`, the core's clone, from its base), and each setup's build,
 *  `git diff` alone from the copy's start, and the key in <folder>/blind-key/<id>.json, the letters shuffled from `seed`.
 *  `lists` as readFolder's. The ids written. */
export function writeBlind(folder, seed, source, lists = null, waves = null, frozen = null) {
  if (frozen !== null && (typeof seed !== "string" || !seed.trim() || seed.trimStart().startsWith("-"))) {
    throw new Error("--seed needs a nonempty packet seed that does not start with a hyphen");
  }
  const byId = packetBuilds(replaysIn(folder, Boolean(waves)), source, lists, waves);
  if (frozen !== null && (!waves || assignmentDigest(byId) !== frozen)) throw new Error("the submissions differ from the frozen assignments");
  if (waves) reserveRevised(folder);
  const written = [];
  for (const [id, builds] of byId) {
    const { record } = builds[0];
    const diffs = record.merged && !waves ? { merged: packetDiff(source, record.base, record.merged) } : {};
    for (const { dir, record: build, tip } of builds) diffs[build.setup] = tip ? buildDiff(dir, build.start, tip) : "";
    writePacket(folder, id, lettersFor(seed, id, Object.keys(diffs)), diffs, Boolean(waves));
    written.push(id);
  }
  return written;
}

// Only the first trial replaces an old packet. Revised output directories are already reserved.
function writePacket(folder, id, key, diffs, revised) {
  const at = inside(folder, path.join(folder, "blind", id));
  const options = revised ? { flag: "wx" } : undefined;
  if (!revised) fs.rmSync(at, { recursive: true, force: true });
  fs.mkdirSync(inside(folder, at), { recursive: !revised });
  for (const [letter, label] of Object.entries(key)) fs.writeFileSync(inside(folder, path.join(at, `${letter}.diff`)), diffs[label], options);
  if (!revised) fs.mkdirSync(inside(folder, path.join(folder, "blind-key")), { recursive: true });
  fs.writeFileSync(inside(folder, path.join(folder, "blind-key", `${id}.json`)), `${JSON.stringify(key, null, 2)}\n`, options);
}

/** The reader of the host for mergedRow, from `pages` (stand-in-record.mjs) and review-checks.mjs's runsReader. */
export const hostReader = (repo, pages, runsOf) => ({
  owner: repo.split("/")[0],
  pull: pr => {
    const rows = pages(`repos/${repo}/pulls/${pr}?`, "{number, merged_at, merge_commit_sha, commits, head: {sha: .head.sha}} | @json");
    return rows.length === 1 ? rows[0] : null;
  },
  comments: pr => pages(`repos/${repo}/issues/${pr}/comments?`, ".[] | {id, created_at, updated_at, author_association, user: {login: .user.login, type: .user.type}, body} | @json"),
  inline: pr => pages(`repos/${repo}/pulls/${pr}/comments?`, ".[] | {id, in_reply_to_id, original_commit_id, created_at, updated_at, user: {login: .user.login, type: .user.type}, body} | @json"),
  commits: pr => pages(`repos/${repo}/pulls/${pr}/commits?`, ".[] | {sha, parents: [.parents[] | {sha}]} | @json"),
  runsOf,
});

// (a JSON file the trial's runner keeps in the results' folder, held to its shape; {} where none stands)
const resultFile = (at, name, shape) => {
  const file = path.join(at, name);
  if (!fs.existsSync(file)) return {};
  const value = shape(trialJson(file, at));
  if (!value) throw new Error(`${name} has another shape than replay-results.mjs reads`);
  return value;
};

// (what the reading takes from outside the replays' folder, refused where it lies inside that folder, which the
// building sessions write in)
function checkResults(folder, results, fail) {
  if (!results || !fs.existsSync(results) || !fs.statSync(results).isDirectory()) fail(own`--results takes a folder. Mend: give the folder after --results`);
  if (!leadsOut(folder, results) || !leadsOut(results, folder)) fail(own`--results lies inside the replays' folder, or holds it, where the building sessions write. Mend: keep it outside the folder given after --read`);
}

function trialFrom(folder, { results, prices, waves }, fail) {
  if (results !== undefined && results !== null) checkResults(folder, results, fail);
  if (waves && prices !== null) return fail(own`the revised report does not price observations. Mend: omit --prices`);
  const priced = results && !waves ? pricesFrom(prices) : null;
  if (!waves && results && !priced) fail(own`--results needs --prices, for each model family the builds ran on, the dollars a million tokens in, written to the cache, read from it and out on the day of the run. Mend: give them after --prices, as opus:4,5,0.2,20/sonnet:2.4,3,0.12,12`);
  try {
    return { waves, staged: results ? resultFile(results, "staged.json", raw => stagedFrom(raw, Boolean(waves))) : {},
      results: results ? { folder: results, prices: priced, faults: resultFile(results, "faults.json", raw => faultsFrom(raw, Boolean(waves))) } : null };
  } catch (e) { return fail(own`what --results gives does not read (${shown(String(e.message).split("\n")[0])}). Mend: write it as replay-results.mjs says`); }
}

// A noise build cannot stand in for either member of a pair.
const paired = rows => [...Map.groupBy(rows, r => r.id).values()].every(group =>
  ["A", "R"].every(setup => group.some(r => r.setup === setup)));

/** The --read mode: `folder` as given, `blind` whether to write the packets, `seed` theirs, `source` the core's clone,
 *  `host` the reader of the host (or null), `results` and `prices` as given (trialFrom). `fail` is called with what is
 *  wrong. */
export function readMode(folder, { blind, seed, source, host, check, freeze = false, frozen = null, results = null, prices = null, waves = null }, fail) {
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) fail(own`--read needs the folder the replays stand in. Mend: give the --dir the setups were made in, after --read`);
  const copies = replaysIn(folder, Boolean(waves));
  if (copies.some(r => r.wrongTrial)) return fail(own`the folder holds a further trial build. Mend: use --revised for each start and keep the first trial separate`);
  if (!copies.length) fail(own`no replay found in the folder given (a folder in it holding a replay.json). Mend: make one with --setup or --line and this --dir, or give the folder they stand in`);
  if (freeze) {
    if (!waves || blind) return fail(own`invalid freeze mode. Mend: use --freeze with --revised before work, without --blind`);
    try { return console.log(freezeAssignments(copies, source, waves)); }
    catch { return fail(own`cannot freeze the revised assignments. Mend: check each A, R and designated A2 record, matching labels, brief.md and branch at the verified start before building`); }
  }
  const trial = trialFrom(folder, { results, prices, waves }, fail);
  if (blind) return blindMode(folder, { seed, source, waves, frozen }, fail);
  const { rows, unread, guessed } = readFolder(folder, source, host, checkRun, check, trial);
  if (waves && (unread.length || !paired(rows))) return fail(own`incomplete or invalid revised pairs (${unread.join("; ")}). Mend: keep whole A and R pairs from the selected waves together and correct any named records`);
  console.log(waves ? revisedReport(rows, trial.staged) : print(rows, unread, trial.staged, guessed));
}

function blindMode(folder, { seed, source, waves, frozen }, fail) {
  let ids;
  try {
    const packetSeed = frozen === null ? seed ?? crypto.randomBytes(16).toString("hex") : seed;
    ids = writeBlind(folder, packetSeed, source, null, waves, frozen);
  } catch (e) {
    const reason = shown(String(e.message).split("\n")[0]);
    if (waves) return fail(own`revised blind packets refused (${reason}). Mend: preserve all evidence and withhold the packets. Check assignments and checkpoints with the receiver. Use --read without --blind for observations.`);
    return fail(own`a blind packet could not be written (${reason}). Mend: run it in the core's clone that holds the merges replayed, \`git fetch --unshallow\` if it is shallow`);
  }
  if (waves && frozen === null) console.log("No frozen assignment check. Withhold these packets from the feasibility trial.");
  const instructions = waves
    ? `Give each judge the common requirements and evidence with only the brief below. Return the full verdict.md to its packet here.\n\nFor the judge:\n${REVISED_BRIEF}`
    : `The judge writes its verdict in verdict.md in its copy, these lines: ${VERDICT_FORM.join("; ")}; put that verdict.md back in the packet's folder here, where the reading takes it.`;
  console.log([`Blind packets written, one a pull request or queue line, each diff under a letter (${LETTERS.join(", ")}), the key apart.`,
    ...ids.map(id => `Copy to a folder of its own, outside this one, and hand the judge that copy: ${path.join(folder, "blind", id)}`),
    `Keep from the judge: ${path.join(folder, "blind-key")}, and this folder with it, since the key stands beside the packets. ${instructions}`].join("\n"));
}
