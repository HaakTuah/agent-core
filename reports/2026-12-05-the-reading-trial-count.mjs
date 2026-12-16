// The counting run of #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, step 11), from the figures
// the trial published, since the inputs `scripts/replay.mjs --read --results` reads (each copy's session records and
// review files) were lost with the first runner's container. It reads, by script and never by hand: wave 1's builds,
// rankings and measure 3 (wave1-state.md), the three late builds and two judgings (addendum-485-650.md), wave 2's
// rankings, the judge's guesses, the three builds the first wave-2 runner stored and the staged cases (wave2.md), and
// wave 2's costs and measure 3 for every build it reviewed (wave2-measures.json), from `trial/692-wave1-state` at the
// commit given; the noise's reruns and #679's pair from the record beside this file; #739's pair from the state's
// builder-notes.md. It hands them as rows to `decide()` of scripts/replay-decide.mjs, the plan's rule as merged.
// A build's cost is measure 7's: its own sessions and its fix round. A fix round that resumed the build's session
// (every one of wave 1's, and those wave 2 marks "resumed") reports the session's running total, the build's own spend
// in it, so it is the cost, even where the build's own spend was not published; a fresh one is added to the build's. A
// figure not published is no row's: a row's measure is null there, never taken as nought, and so is the cost of a
// build whose fix round was due and never ran.
//
//   git fetch origin trial/692-wave1-state
//   node reports/2026-12-05-the-reading-trial-count.mjs [--state <commit>] [--faults <faults.json>]
// After measure 5's window closes, --faults takes the fresh judgments in replay-results.mjs's format
// (numeric PRs only). Queue follow-ups are reported apart. Without the file every judgment stays unread.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseBounded } from "../scripts/guards.mjs";
import { duplicateKeys } from "../scripts/json-keys.mjs";
import { ownText } from "../scripts/own-read.mjs";
import { COMPARISONS, compare, comparisonLines, decide, linesOf, noiseOf } from "../scripts/replay-decide.mjs";
import { NOISE, SETUPS } from "../scripts/replay-record.mjs";
import { faultsFrom } from "../scripts/replay-results.mjs";
import { REVISION } from "../scripts/revision.mjs";

/** The state's commit every figure here was read at: `trial/692-wave1-state` once wave2-measures.json held measure 3
 *  for every wave-2 build. */
export const STATE = "86f999fe01d56a21024827c4de57768b7b07d708";
const RECORD = fileURLToPath(new URL("./2026-12-05-the-reading-trial-record.md", import.meta.url));
// The trial record's "Where the builds run" gives this assignment for the builds and their reruns.
const ASSIGNMENT = { tool: "claude", model: "opus", effort: "high" };

/** The section of a Markdown text under the heading that starts with `title`, to the next heading of its level. */
export function sectionOf(text, title) {
  const parts = text.split(/^## /mu), found = parts.find(p => p.startsWith(title));
  if (!found) throw new Error(`no section "${title}"`);
  return found;
}

/** A line's id as the rows name it: a replay's "r" and its pull request, a queue line's number. */
const idOf = (num, replay) => replay ? `r${num}` : num;
/** A count "c/s/d" summed, null where none was read ("?" or "-"). */
export const blockingOf = cell => /^\d+\/\d+\/\d+$/u.test(cell) ? cell.split("/").reduce((s, n) => s + Number(n), 0) : null;
/** A decoded ranking, "B(1) A(2) D(3) C(3)", as { setup: rank }; the merged change left out. */
export const ranksOf = cell => Object.fromEntries([...cell.matchAll(/\b([A-D])\((\d+)\)/gu)].map(([, s, r]) => [s, Number(r)]));
/** A table's rows in `text`, each its cells trimmed, the header and its rule left out. */
const tableRows = text => text.split("\n").filter(l => l.startsWith("|") && !/^\|[-| ]+\|$/u.test(l)).slice(1)
  .map(l => l.slice(1, -1).split("|").map(c => c.trim()));
/** A fix round's cost from wave 1's measure 3 "Fix $" cell, "3.57 (1)", null where none ran ("-"). */
export const fixOf = cell => { const m = cell.match(/^([\d.]+) \(/u); return m ? Number(m[1]) : null; };

/** A build's cost with its fix round (measure 7), from its own sessions' `own` and the round: none ran where nothing
 *  blocked (`blocking` 0), so `own`; a resumed round's figure is the session's running total, so the cost whether `own`
 *  was published or not, and never below it; a fresh round's is added to `own`; null where a figure it needs is, or
 *  where a round was due (blocking unread or above 0) and none is recorded. */
export function withFix(own, blocking, fix) {
  if (!fix) return blocking === 0 ? own : null;
  if (fix.session === "fresh") return own === null ? null : own + fix.cost;
  if (own !== null && fix.cost < own) throw new Error(`a resumed fix round's total $${fix.cost} below its build's $${own}`);
  return fix.cost;
}

// Only an existing replay row can take a judgment. The same digits alone name a queue line here.
function applyFaults(builds, file) {
  const text = ownText(file, { root: path.dirname(file) });
  if (text === null) throw new Error("Cannot read faults.json. Give a regular file of at most 1 MiB.");
  let faults;
  try { faults = faultsFrom(parseBounded(text)); }
  catch { throw new Error("Cannot parse faults.json. Give valid JSON within the nesting limit."); }
  if (!faults || duplicateKeys(text).length) throw new Error("Invalid faults.json. Give each PR and setup once with a boolean judgment.");
  for (const [pr, judgments] of Object.entries(faults)) {
    if (pr.startsWith("line-") || !Object.keys(judgments).length) throw new Error("Give only replay PR numbers with judgments in faults.json.");
    for (const [setup, repeats] of Object.entries(judgments)) {
      const build = builds[`${idOf(pr, true)} ${setup}`];
      if (!build) throw new Error(`No replay build for PR ${pr}, setup ${setup}. Check faults.json against the recorded builds.`);
      build.repeats = repeats;
    }
  }
}

/** Every figure the rule reads, from the published files, record and optional faults.json: { builds: { "<line> <setup>": row },
 *  staged }. A row has its id, setup and documented assignment (tool, model, effort), then its measures:
 *  { own, cost, rank, blocking, guess, repeats, twice }, `own` the build's sessions alone and `cost` measure 7's,
 *  with its fix round; each measure null where not published. */
export function figuresFrom({ wave1, addendum, wave2, measures, notes, record, faults }) {
  const builds = {}, at = (id, setup) => (builds[`${id} ${setup}`] ??= {
    id, setup, ...ASSIGNMENT, own: null, cost: null, rank: null, blocking: null, guess: null, repeats: null, twice: null,
  });
  // Wave 1's builds: a build that ended ("success") with its cost and commits; the one stopped by the hold (D-1283) is no build.
  const commits = {};
  for (const [, setup, line, num, cost, n] of sectionOf(wave1, "The builds").matchAll(/^- \*\*([A-D]|A2)-(line-)?(\d+)\*\*: \$([\d.]+), (\d+) commits .*?, success,/gmu)) {
    // Keep the original count intact. Measure 5 needs an individual A2 replay, never the noise's aggregate.
    if (setup === NOISE && (faults === undefined || line)) continue;
    at(idOf(num, !line), setup).own = Number(cost); commits[`${idOf(num, !line)} ${setup}`] = Number(n);
  }
  // The late builds' final costs, in place of the snapshots wave 1's list holds for them.
  for (const [build, , cost] of tableRows(sectionOf(addendum, "The three builds"))) { const [, setup, num] = build.match(/^([A-D])-(\d+)$/u); at(num, setup).own = Number(cost.replace("$", "")); }
  // The noise: the reruns stand in for the first runs of 593 and 812; #679's pair from the record, #739's from the notes.
  for (const [build, , , rerun] of tableRows(sectionOf(record, "The noise's first runs"))) { const [, setup, num] = build.match(/^(A2?)-line-(\d+)$/u); at(num, setup).own = Number(rerun.match(/^\$([\d.]+),/u)[1]); }
  for (const [, num, a, a2] of [...record.matchAll(/#(\d+)'s A \$([\d.]+) and A2 \$([\d.]+)/gu), ...notes.matchAll(/line (\d+)'s noise pair \(A \$([\d.]+), A2 \$([\d.]+)\)/gu)]) {
    at(num, "A").own = Number(a); at(num, NOISE).own = Number(a2);
  }
  // Wave 2's builds: each CLI cost line from the measures, and the three the first wave-2 runner stored, from wave2.md.
  for (const [key, m] of Object.entries(measures.measure7and9)) { const [setup, id] = key.split("-"); at(id, setup).own = m.cliCostUsd; }
  const stored = sectionOf(wave2, "The builds").match(/^Stored before this run, from the first wave-2 runner: (.*)$/mu)[1];
  for (const [, num, setup, cost] of stored.matchAll(/\b(\d+)-([A-D]) \(\$([\d.]+)\)/gu)) at(num, setup).own = Number(cost);
  // The rankings: wave 1's decoded, the addendum's in order, wave 2's decoded with the judge's guesses.
  const wave1Lines = new Set();
  for (const [line, , ranking] of tableRows(sectionOf(wave1, "The judges' rankings"))) { wave1Lines.add(line); for (const [s, r] of Object.entries(ranksOf(ranking))) at(line, s).rank = r; }
  for (const [line, ranking] of tableRows(sectionOf(addendum, "The judging"))) { wave1Lines.add(line); ranking.split(", ").forEach((s, i) => { at(line, s).rank = i + 1; }); }
  for (const [line, , ranking, , , guesses] of tableRows(sectionOf(wave2, "The judgements"))) {
    for (const [s, r] of Object.entries(ranksOf(ranking))) at(line, s).rank = r;
    for (const [, s, rules] of guesses.matchAll(/\b([A-D]):[^/]*\/(many|few)\//gu)) at(line, s).guess = { rules };
  }
  // Measure 3's first round and fix round: wave 1's for its lines, a build with no row there having changed nothing
  // where it made no commit; the measures' for the lines first judged in wave 2 (a wave-1 winner's round 1 and fix
  // round in wave 2 stand apart, wave2.md says).
  const wave1Reviews = {};
  for (const [line, s, r1, , fix] of tableRows(sectionOf(wave1, "Measure 3"))) wave1Reviews[`${line} ${s}`] = { blocking: blockingOf(r1), fix: fixOf(fix) };
  for (const [key, m] of Object.entries(measures.measure3)) {
    const [setup, id] = key.split("-");
    if (!wave1Lines.has(id)) at(id, setup).blocking = m.r1.reduce((s, n) => s + n, 0);
  }
  for (const [key, b] of Object.entries(builds)) {
    if (wave1Lines.has(b.id)) {
      const review = wave1Reviews[key] ?? (commits[key] === 0 ? { blocking: 0, fix: null } : null);
      if (wave1Reviews[key]) b.blocking = review.blocking;
      b.cost = review ? withFix(b.own, review.blocking, review.fix === null ? null : { cost: review.fix, session: "resumed" }) : null;
    } else {
      const m = measures.measure3[`${b.setup}-${b.id}`];
      b.cost = m ? withFix(b.own, b.blocking, m.fix ? { cost: m.fixcost, session: m.fixsession } : null) : null;
    }
  }
  if (faults !== undefined) applyFaults(builds, faults);
  // Measure 6: each case's counted verdict, the bold word where it ran three times; A2 the noise's own run.
  const staged = {};
  for (const [name, ...cells] of tableRows(sectionOf(wave2, "Measure 6"))) staged[name] = Object.fromEntries(["A", "B", "C", "D", NOISE].map((s, i) => [s, cells[i].match(/\b(pass|fail)\b/u)[1]]));
  for (const b of Object.values(builds)) if (!SETUPS.test(b.setup)) throw new Error(`a setup that is none: ${b.setup}`);
  return { builds, staged };
}

const byLine = (a, b) => Number(a.replace("r", "")) - Number(b.replace("r", ""));
const money = n => n === null ? "-" : `$${n.toFixed(2)}`;

/** The rows as a table, a line each: each setup's cost, the judge's rank and measure 3's first-round count. */
export function tableOf(builds) {
  const lines = [...new Set(Object.values(builds).map(b => b.id))].sort(byLine);
  const cell = b => b ? `${money(b.cost)} / ${b.rank ?? "-"} / ${b.blocking ?? "-"}` : "";
  return ["| Line | A | A2 | B | C | D |", "| --- | --- | --- | --- | --- | --- |",
    ...lines.map(id => `| ${id} | ${["A", NOISE, "B", "C", "D"].map(s => cell(builds[`${id} ${s}`])).join(" | ")} |`)];
}

/** The builds whose own cost was published and whose cost with its fix round is not, by setup. */
export function gapsOf(builds) {
  const gaps = Object.values(builds).filter(b => b.own !== null && b.cost === null).sort((a, b) => byLine(a.id, b.id));
  return [...new Set(gaps.map(b => b.setup))].sort().map(s => `${s}: ${gaps.filter(b => b.setup === s).map(b => b.id).join(", ")}`);
}

/** The noise on the builds' own sessions, fix rounds out on both sides, since A2's never ran: one line. */
export function ownNoiseOf(builds, staged) {
  const noise = noiseOf(linesOf(Object.values(builds).map(b => ({ ...b, cost: b.own }))), staged), c = noise.comparison, r = c.ratio;
  return `On the builds' own sessions, fix rounds out on both sides, ${NOISE} against A reads ${c.cost} on cost over ${c.costs} pairs: the ratio of totals ${r ? `${r.estimate.toFixed(2)}, its 90% interval ${r.low.toFixed(2)} to ${r.high.toFixed(2)}` : "-"}; the standard deviation of log(cost ${NOISE}/A) ${noise.logCost === null ? "-" : noise.logCost.toFixed(2)}, against the plan's guess of 0.4.`;
}

/** The comparisons again with the cost of each build in `doubtful` ("<line> <setup>") taken as unpublished, to show
 *  whether a doubtful figure turns a verdict: each comparison's lines, at the cost difference the noise leaves. */
export function withoutOf(builds, staged, doubtful) {
  const rows = Object.entries(builds).map(([key, b]) => doubtful.includes(key) ? { ...b, cost: null } : b), lines = linesOf(rows);
  const { cost } = noiseOf(lines, staged);
  return COMPARISONS.flatMap(([x, y]) => comparisonLines(compare(lines, staged, x, y, cost)));
}

/** The two stored costs that equal another build's to the cent (the record's "Readings taken"). */
export const DOUBTFUL = ["663 B", "679 B"];

export function countOptions(args) {
  const usage = "Give [--state <commit>] [--faults <faults.json>] once each.";
  let parsed;
  try { parsed = parseArgs({ args, tokens: true, options: { state: { type: "string" }, faults: { type: "string" } } }); }
  catch { throw new Error(usage); }
  const { state = STATE, faults } = parsed.values;
  if (parsed.tokens.length !== Object.keys(parsed.values).length || !REVISION.test(state) || faults === "") throw new Error(usage);
  return { state, faults };
}

function run({ state, faults }) {
  const show = file => execFileSync("git", ["show", `${state}:${file}`], { encoding: "utf8", maxBuffer: 1 << 24 });
  const files = { faults, wave1: show("wave1-state.md"), addendum: show("addendum-485-650.md"), wave2: show("wave2.md"),
    measures: JSON.parse(show("wave2-measures.json")), notes: show("builder-notes.md"), record: fs.readFileSync(RECORD, "utf8") };
  const { builds, staged } = figuresFrom(files);
  console.log(`Read from trial/692-wave1-state at ${state} and the record: ${Object.keys(builds).length} builds, ${Object.keys(staged).length} staged cases. Each cell: cost with the fix round / the judge's rank / measure 3's first-round blocking findings, "-" where none was published.\n`);
  console.log(`The trial record assigns ${ASSIGNMENT.tool}, ${ASSIGNMENT.model} at ${ASSIGNMENT.effort} to the builds.\n`);
  if (faults !== undefined) console.log(`Measure 5 judgments read from faults.json: ${Object.values(builds).filter(b => b.repeats !== null).length}.\n`);
  console.log([...tableOf(builds), "", ...decide(Object.values(builds), staged), "", ownNoiseOf(builds, staged), "",
    "Costs with no fix round recorded where one was due (the build's own sessions published, its measure 7 not):", "",
    ...gapsOf(builds).map(g => `- ${g}`), "",
    `With the costs of ${DOUBTFUL.map(k => k.split(" ").reverse().join("-")).join(" and ")} taken as unpublished:`, "",
    ...withoutOf(builds, staged, DOUBTFUL)].join("\n"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { run(countOptions(process.argv.slice(2))); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
