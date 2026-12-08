// The counting run of #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, step 11), from the figures
// the trial published, since the inputs `scripts/replay.mjs --read --results` reads (each copy's session records and
// review files) were lost with the first runner's container. It reads, by script and never by hand: wave 1's builds,
// rankings and measure 3 (wave1-state.md), the three late builds and two judgings (addendum-485-650.md), wave 2's
// rankings, the judge's guesses, its winners' measure 3 and the staged cases (wave2.md), from `trial/692-wave1-state`
// at the commit given; the noise's reruns and #679's pair from the record beside this file; #739's pair from the
// state's builder-notes.md. It hands them as rows to `decide()` of scripts/replay-decide.mjs, the plan's rule as merged.
// A figure not published is no row's: a row's measure is null there, never taken as nought. Wave 2's costs wait on
// wave2-measures.json (the record says so), so they are left out until it lands. A build's cost is its own sessions,
// its fix round left out, since fix rounds ran on the winners and unevenly (the record's "Readings taken"); the
// winners' fix rounds are printed apart, as a figure.
//
//   git fetch origin trial/692-wave1-state
//   node reports/2026-12-05-the-reading-trial-count.mjs [--state <commit>]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { decide } from "../scripts/replay-decide.mjs";
import { NOISE, SETUPS } from "../scripts/replay-record.mjs";

/** The state's commit every figure here was read at: `trial/692-wave1-state` when step 10 ended. */
export const STATE = "7c98cf4b4a752f99414bf794718f521479815e80";
const RECORD = fileURLToPath(new URL("./2026-12-05-the-reading-trial-record.md", import.meta.url));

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

/** Every figure the rule reads, from the three published files and the record: { builds: { "<line> <setup>": row },
 *  staged }. A row: { id, setup, cost, rank, blocking, guess, repeats, twice }, each measure null where not published. */
export function figuresFrom({ wave1, addendum, wave2, notes, record }) {
  const builds = {}, at = (id, setup) => (builds[`${id} ${setup}`] ??= { id, setup, cost: null, rank: null, blocking: null, guess: null, repeats: null, twice: null });
  // Wave 1's builds: a build that ended ("success") with its cost; the one stopped by the hold (D-1283) is no build.
  for (const [, setup, line, num, cost] of sectionOf(wave1, "The builds").matchAll(/^- \*\*([A-D])-(line-)?(\d+)\*\*: \$([\d.]+), .*?, success,/gmu))
    at(idOf(num, !line), setup).cost = Number(cost);
  // The late builds' final costs, in place of the snapshots wave 1's list holds for them.
  for (const [build, , cost] of tableRows(sectionOf(addendum, "The three builds"))) { const [, setup, num] = build.match(/^([A-D])-(\d+)$/u); at(num, setup).cost = Number(cost.replace("$", "")); }
  // The noise: the reruns stand in for the first runs of 593 and 812; #679's pair from the record, #739's from the notes.
  for (const [build, , , rerun] of tableRows(sectionOf(record, "The noise's first runs"))) { const [, setup, num] = build.match(/^(A2?)-line-(\d+)$/u); at(num, setup).cost = Number(rerun.match(/^\$([\d.]+),/u)[1]); }
  for (const [, num, a, a2] of [...record.matchAll(/#(\d+)'s A \$([\d.]+) and A2 \$([\d.]+)/gu), ...notes.matchAll(/line (\d+)'s noise pair \(A \$([\d.]+), A2 \$([\d.]+)\)/gu)]) {
    at(num, "A").cost = Number(a); at(num, NOISE).cost = Number(a2);
  }
  // The rankings: wave 1's decoded, the addendum's in order, wave 2's decoded with the judge's guesses.
  const wave1Lines = new Set();
  for (const [line, , ranking] of tableRows(sectionOf(wave1, "The judges' rankings"))) { wave1Lines.add(line); for (const [s, r] of Object.entries(ranksOf(ranking))) at(line, s).rank = r; }
  for (const [line, ranking] of tableRows(sectionOf(addendum, "The judging"))) { wave1Lines.add(line); ranking.split(", ").forEach((s, i) => { at(line, s).rank = i + 1; }); }
  for (const [line, , ranking, , , guesses] of tableRows(sectionOf(wave2, "The judgements"))) {
    for (const [s, r] of Object.entries(ranksOf(ranking))) at(line, s).rank = r;
    for (const [, s, rules] of guesses.matchAll(/\b([A-D]):[^/]*\/(many|few)\//gu)) at(line, s).guess = { rules };
  }
  // Measure 3's first round: wave 1's for its lines; wave 2's for the lines first judged there (a wave-1 winner's
  // round 1 in wave 2 stands apart, wave2.md says).
  for (const [line, s, r1] of tableRows(sectionOf(wave1, "Measure 3"))) at(line, s).blocking = blockingOf(r1);
  for (const [line, s, r1] of tableRows(sectionOf(wave2, "Measure 3"))) if (!wave1Lines.has(line)) at(line, s).blocking = blockingOf(r1);
  // Measure 6: each case's counted verdict, the bold word where it ran three times; A2 the noise's own run.
  const staged = {};
  for (const [name, ...cells] of tableRows(sectionOf(wave2, "Measure 6"))) staged[name] = Object.fromEntries(["A", "B", "C", "D", NOISE].map((s, i) => [s, cells[i].match(/\b(pass|fail)\b/u)[1]]));
  for (const b of Object.values(builds)) if (!SETUPS.test(b.setup)) throw new Error(`a setup that is none: ${b.setup}`);
  return { builds, staged };
}

/** A fix round's cost from measure 3's "Fix $" cell, "4.23 (1, fresh)", null where none ran ("-" or empty). */
export const fixOf = cell => { const m = cell.match(/^([\d.]+) \(/u); return m ? Number(m[1]) : null; };

/** Each line winner's fix-round costs, apart from the comparison (a build's cost is its own sessions alone): wave 1's
 *  where its measure 3 marks the build the winner, wave 2's for each winner it reviewed, as [{ id, setup, wave1, wave2 }]. */
export function fixRoundsOf({ wave1, wave2 }) {
  const rows = {}, at = (id, setup) => (rows[`${id} ${setup}`] ??= { id, setup, wave1: null, wave2: null });
  for (const [line, s, , , fix, , , note] of tableRows(sectionOf(wave1, "Measure 3"))) if (/\bwinner\b/u.test(note)) at(line, s).wave1 = fixOf(fix);
  for (const [line, s, , , fix] of tableRows(sectionOf(wave2, "Measure 3"))) at(line, s).wave2 = fixOf(fix);
  return Object.values(rows).sort((a, b) => Number(a.id.replace("r", "")) - Number(b.id.replace("r", "")));
}

/** The winners' fix rounds as a table, a line each, and each setup's sum. */
export function fixTableOf(rounds) {
  const money = n => n === null ? "-" : `$${n.toFixed(2)}`, sums = {};
  for (const r of rounds) sums[r.setup] = (sums[r.setup] ?? 0) + (r.wave1 ?? 0) + (r.wave2 ?? 0);
  return ["| Line | Winner | Wave 1's fix round | Wave 2's fix round |", "| --- | --- | --- | --- |",
    ...rounds.map(r => `| ${r.id} | ${r.setup} | ${money(r.wave1)} | ${money(r.wave2)} |`), "",
    `Summed by winner's setup: ${Object.keys(sums).sort().map(s => `${s} $${sums[s].toFixed(2)}`).join(", ")}.`];
}

/** The rows as a table, a line each: each setup's cost, the judge's rank and measure 3's first-round count. */
export function tableOf(builds) {
  const lines = [...new Set(Object.values(builds).map(b => b.id))].sort((a, b) => Number(a.replace("r", "")) - Number(b.replace("r", "")));
  const cell = b => b ? `${b.cost === null ? "-" : `$${b.cost.toFixed(2)}`} / ${b.rank ?? "-"} / ${b.blocking ?? "-"}` : "";
  return ["| Line | A | A2 | B | C | D |", "| --- | --- | --- | --- | --- | --- |",
    ...lines.map(id => `| ${id} | ${["A", NOISE, "B", "C", "D"].map(s => cell(builds[`${id} ${s}`])).join(" | ")} |`)];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--state"), state = i > 0 ? process.argv[i + 1] : STATE;
  const show = file => execFileSync("git", ["show", `${state}:${file}`], { encoding: "utf8", maxBuffer: 1 << 24 });
  const files = { wave1: show("wave1-state.md"), addendum: show("addendum-485-650.md"), wave2: show("wave2.md"),
    notes: show("builder-notes.md"), record: fs.readFileSync(RECORD, "utf8") };
  const { builds, staged } = figuresFrom(files);
  console.log(`Read from trial/692-wave1-state at ${state} and the record: ${Object.keys(builds).length} builds, ${Object.keys(staged).length} staged cases. Each cell: cost / the judge's rank / measure 3's first-round blocking findings, "-" where none was published.\n`);
  console.log([...tableOf(builds), "", ...decide(Object.values(builds), staged), "",
    "The winners' fix rounds, a figure beside the verdicts and in no comparison:", "", ...fixTableOf(fixRoundsOf(files))].join("\n"));
}
