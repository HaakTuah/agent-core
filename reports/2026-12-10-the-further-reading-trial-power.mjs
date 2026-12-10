// The power of #692 point 7's further trial (reports/2026-12-10-the-further-reading-trial-plan.md, "The count, from
// the power"), computed before any build from what the first trial measured: the rows of its record beside this file
// (each line's cost with its fix round and its first-round blocking findings, in A and in C) and the noise the record
// states. It gives the lines the first plan's formula needs for a true gain in cost to read "cost lower" four times in
// five, at each spread of one pair; and, by drawing trials of 75 and of 110 pairs and reading each by the rule as
// merged (scripts/replay-decide.mjs), how often each truth reads "cost lower", "no worse" and "ahead". A drawn line
// costs in A what one of the first trial's lines did; the two builds of a pair differ by the true gain and by a
// spread shared evenly between them, normal in the log of cost; a pair's difference in blocking findings is one of
// the first trial's, moved to the true excess; the judge ranks the two by a coin. Each drawn trial takes the plan's
// noise step first: A built twice on 20 lines, no true difference between the two, read by the same rule, and the
// smallest cost difference that counts raised to the one it showed where it reads ahead or behind (noiseOf there).
// The noise's pairs spread as the trial's do, the cautious reading, since the lines' true differences widen the
// trial's pairs alone. Seeded, so the same record gives the same lines. It takes about three minutes.
//
//   node reports/2026-12-10-the-further-reading-trial-power.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { RULE, costVerdict, qualityOf, ratioOf, streamOf, verdictOf } from "../scripts/replay-decide.mjs";

const RECORD = fileURLToPath(new URL("./2026-12-05-the-reading-trial-record.md", import.meta.url));
/** The first plan's numbers for the power: the one-sided 95% point and the 80% point of the normal curve, the share
 *  of the lines' worth it took the total's weighting of a fourfold spread of costs to leave (its formula's alone: a
 *  drawn trial's costs carry that weighting themselves), and the spread of one pair's log of cost it guessed. */
export const POWER = { z: 1.645 + 0.84, share: 0.8, guessed: 0.4 };
/** What each drawn trial is read with: the bootstrap's resamples here (the rule's own 10,000 give the same reading to
 *  the second place, at five times the time), the trials drawn for each truth, the lines of the noise step, and the
 *  seed. */
export const DRAWS = { resamples: 2000, trials: 400, noise: 20, seed: "692-7" };
export const COUNTS = [75, 110], GAINS = [0, 0.1, 0.15, 0.2, 0.25], EXCESSES = [0, 0.2, 0.55];

const mean = ns => ns.reduce((s, n) => s + n, 0) / ns.length;
const sd = ns => Math.sqrt(ns.reduce((s, n) => s + (n - mean(ns)) ** 2, 0) / (ns.length - 1));

/** The record's rows as the first trial's pairs of A and C: `costs`, [{ id, a, c }] where both builds' cost with the
 *  fix round was published, and `blocking`, each line's C less A in first-round blocking findings where both were;
 *  and `noise`, the standard deviation of the log of cost the record states for A2 against A. */
export function figuresOf(record) {
  const cell = text => { const m = text.trim().match(/^(?:\$([\d.]+)|-) \/ (?:\d+|-) \/ (\d+|-)$/u); return m ? { cost: m[1] ? Number(m[1]) : null, blocking: m[2] === "-" ? null : Number(m[2]) } : { cost: null, blocking: null }; };
  const rows = [...record.matchAll(/^\| (r?\d+) \|([^|\n]*)\|[^|\n]*\|[^|\n]*\|([^|\n]*)\|[^|\n]*\|$/gmu)].map(([, id, a, c]) => ({ id, a: cell(a), c: cell(c) }));
  const noise = record.match(/the standard deviation of log cost ([\d.]+)/u);
  if (!rows.length || !noise) throw new Error("the record's rows or its noise do not read");
  return { costs: rows.filter(r => r.a.cost && r.c.cost).map(r => ({ id: r.id, a: r.a.cost, c: r.c.cost })),
    blocking: rows.filter(r => r.a.blocking !== null && r.c.blocking !== null).map(r => r.c.blocking - r.a.blocking), noise: Number(noise[1]) };
}

/** The lines the first plan's formula needs for a true `gain` in cost to read "cost lower" four times in five, where
 *  one pair's log of cost spreads by `spread`; and the gain that `lines` reach the same way. */
export const linesFor = (spread, gain) => Math.ceil((POWER.z * spread / -Math.log(1 - gain)) ** 2 / POWER.share);
export const gainAt = (spread, lines) => 1 - Math.exp(-POWER.z * spread / Math.sqrt(POWER.share * lines));

// (a draw from the normal curve, by Box and Muller's method, from a stream of numbers in [0, 1))
const normal = next => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());

// (`pairs` drawn pairs at one truth: each pair's two costs, its difference in blocking findings, the judge's two ranks)
const pairsOf = ({ pairs, gain, excess, spread }, figures, next) => {
  const pick = list => list[Math.floor(next() * list.length)], centre = mean(figures.blocking);
  return { costs: Array.from({ length: pairs }, () => { const a = pick(figures.costs).a; return { x: a * (1 - gain) * Math.exp(normal(next) * spread / Math.SQRT2), y: a * Math.exp(normal(next) * spread / Math.SQRT2) }; }),
    found: Array.from({ length: pairs }, () => [pick(figures.blocking) - centre + excess, 0]), ranks: Array.from({ length: pairs }, () => next() < 0.5 ? [1, 2] : [2, 1]) };
};
// (drawn pairs read by the rule, at the smallest cost difference that counts `bar`: the ratio, the cost's verdict, the quality)
const readBy = ({ costs, found, ranks }, name, bar = RULE.cost) => {
  const ratio = ratioOf(costs, name, DRAWS.resamples);
  return { ratio, cost: costVerdict(ratio, bar), quality: qualityOf(key => key === "blocking" ? found : key === "rank" ? ranks : [], {}, "C", "A").quality };
};

/** One drawn trial of `lines` pairs read by the rule, its noise step first: the smallest cost difference that counts
 *  the noise left (`bar`), the cost's verdict at it and the quality, at the true `gain` in cost, the true `excess` of
 *  blocking findings a line, and one pair's `spread`, from `figures` and the stream `next`. */
export function drawn({ lines, gain, excess, spread }, figures, next, name) {
  const noise = readBy(pairsOf({ pairs: DRAWS.noise, gain: 0, excess: 0, spread }, figures, next), `${name} noise`);
  const showed = 1 - Math.min(noise.ratio.estimate, 1 / noise.ratio.estimate);
  const bar = !["level", "too few to tell"].includes(verdictOf(noise.quality, noise.cost)) && showed > RULE.cost ? showed : RULE.cost;
  return { bar, ...readBy(pairsOf({ pairs: lines, gain, excess, spread }, figures, next), name, bar) };
}

/** How often, of DRAWS.trials drawn trials at one truth, the cost reads lower, the quality no worse and worse, the
 *  comparison ahead, and the noise step raised the bar: each a share; and `bar`, the median of the raised bars. */
export function chances(truth, figures) {
  const next = streamOf(`${DRAWS.seed} ${JSON.stringify(truth)}`), count = { lower: 0, "no worse": 0, worse: 0, ahead: 0, raised: 0 }, bars = [];
  for (let t = 0; t < DRAWS.trials; t++) {
    const one = drawn(truth, figures, next, `${DRAWS.seed} ${t}`);
    if (one.cost === "lower") count.lower++;
    if (one.quality in count) count[one.quality]++;
    if (one.cost === "lower" && one.quality === "no worse") count.ahead++;
    if (one.bar > RULE.cost) { count.raised++; bars.push(one.bar); }
  }
  bars.sort((a, b) => a - b);
  return { ...Object.fromEntries(Object.entries(count).map(([k, n]) => [k, n / DRAWS.trials])), bar: bars.length ? bars[Math.floor(bars.length / 2)] : null };
}

const pct = share => `${Math.round(100 * share)}%`;

/** The whole reading, as lines of text. */
export function powerLines(figures) {
  const logs = figures.costs.map(p => Math.log(p.c / p.a)), spreads = [["the noise the first trial measured", figures.noise], ["the first plan's guess", POWER.guessed], ["C against A with fix rounds", Math.round(100 * sd(logs)) / 100]];
  const out = [`Read from the first trial's record: ${figures.costs.length} lines with the cost of A and of C, the standard deviation of log(cost C/A) ${sd(logs).toFixed(2)}; ${figures.blocking.length} lines with both counts of blocking findings, C less A ${mean(figures.blocking).toFixed(2)} a line, standard deviation ${sd(figures.blocking).toFixed(2)}; the noise, A2 against A on the builds' own sessions, ${figures.noise}.`, "",
    `Lines needed for a true gain in cost to read "cost lower" four times in five, by the first plan's formula, (${POWER.z.toFixed(3)} × spread / −ln(1 − gain))² / ${POWER.share}:`, "",
    `| One pair's spread | ${GAINS.slice(1).map(g => `gain ${pct(g)}`).join(" | ")} | the gain ${COUNTS.join(" and ")} lines reach |`, `| --- | ${GAINS.slice(1).map(() => "---").join(" | ")} | --- |`,
    ...spreads.map(([name, s]) => `| ${s} (${name}) | ${GAINS.slice(1).map(g => linesFor(s, g)).join(" | ")} | ${COUNTS.map(n => pct(gainAt(s, n))).join(" and ")} |`), "",
    `Drawn trials read by the rule as merged, the noise step on ${DRAWS.noise} lines first (${DRAWS.trials} for each truth, the bootstrap at ${DRAWS.resamples} resamples): how often the cost reads lower.`, "",
    `| Pairs | One pair's spread | ${GAINS.map(g => g ? `gain ${pct(g)}` : "no gain").join(" | ")} |`, `| --- | --- | ${GAINS.map(() => "---").join(" | ")} |`];
  for (const lines of COUNTS) for (const [, spread] of spreads) out.push(`| ${lines} | ${spread} | ${GAINS.map(gain => pct(chances({ lines, gain, excess: 0, spread }, figures).lower)).join(" | ")} |`);
  out.push("", "How often the quality reads no worse, and worse, by the true excess of blocking findings a line (the smallest that counts is 0.55):", "",
    `| Pairs | ${EXCESSES.map(e => `excess ${e}: no worse, worse`).join(" | ")} |`, `| --- | ${EXCESSES.map(() => "---").join(" | ")} |`);
  for (const lines of COUNTS) out.push(`| ${lines} | ${EXCESSES.map(excess => { const c = chances({ lines, gain: 0, excess, spread: figures.noise }, figures); return `${pct(c["no worse"])}, ${pct(c.worse)}`; }).join(" | ")} |`);
  const widest = spreads[2][1], ahead = (gain, excess, spread) => pct(chances({ lines: COUNTS[1], gain, excess, spread }, figures).ahead);
  out.push("", `How often the noise step raises the smallest cost difference that counts, and the median it is raised to: ${spreads.map(([, s]) => { const c = chances({ lines: COUNTS[1], gain: 0, excess: 0, spread: s }, figures); return `${pct(c.raised)} and ${c.bar === null ? "-" : c.bar.toFixed(2)} at spread ${s}`; }).join(", ")}.`);
  out.push("", `How often ${COUNTS[1]} pairs read ahead: a true gain of 20% at no excess, ${spreads.map(([, s]) => `${ahead(0.2, 0, s)} at spread ${s}`).join(", ")}; no gain at no excess, ${ahead(0, 0, widest)} at spread ${widest}; a gain of 20% at an excess of ${RULE.blocking}, ${ahead(0.2, RULE.blocking, figures.noise)} at spread ${figures.noise}.`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(powerLines(figuresOf(fs.readFileSync(RECORD, "utf8"))).join("\n"));
