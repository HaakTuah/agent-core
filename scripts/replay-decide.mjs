// The decision rule of #692's point 13 trial (reports/2026-12-05-the-reading-trial-plan.md, "The decision rule and the
// noise"), computed from what replay-read.mjs reads: each comparison X against Y paired by line and recorded assignment, its quality from four
// one-sided tests taken together by Holm's method and a bound on its excess of blocking findings, its cost from a
// bootstrap interval of the ratio of total costs, seeded, and its verdict ahead, behind, level or too few to tell; the
// noise, A2 (the plan's A', A built a second time) against A, first, which raises the smallest cost difference that
// counts where it reads anything but level or too few to tell. Each test is written here, small and stable, as the
// plan states it, so the reading needs Node's own modules alone. Pure: it takes rows and returns rows and lines.
//
//   import { decide } from "./replay-decide.mjs";
import crypto from "node:crypto";
import { NOISE, WORD } from "./replay-record.mjs";

/** The plan's numbers, fixed before the run: the false alarm the four tests allow together, the one-sided 90% bound's
 *  z, the smallest differences that count, the band a level cost lies in, and the bootstrap's resamples and seed. */
export const RULE = { alpha: 0.1, z: 1.282, blocking: 0.55, cost: 0.10, band: [0.80, 1.25], resamples: 10_000, seed: "692" };
/** The comparisons the plan reads, each X against Y: whether C (release 7's design) is ahead of A, of B (reading by
 *  task), and B of C (keeping the rules at the start), each of the two read apart, as "ahead" asks quality no worse and
 *  cost lower of the one named first, and whether D (the checks alone) is ahead of C. */
export const COMPARISONS = [["C", "A"], ["C", "B"], ["B", "C"], ["D", "C"]];
/** The setups whose builder reads many rules at its start, as the judge is asked to guess: A, its second build, and B. */
export const READS_MANY = new Set(["A", NOISE, "B"]);

const mean = ns => ns.reduce((s, n) => s + n, 0) / ns.length;
const sd = ns => ns.length < 2 ? null : Math.sqrt(ns.reduce((s, n) => s + (n - mean(ns)) ** 2, 0) / (ns.length - 1));

/** The one-sided p of a sign test: the chance of `k` or more of `n` under even odds. 1 where `n` is 0. */
export function signP(k, n) {
  let p = 0, term = 0.5 ** n;
  for (let i = 0; i <= n; i++) { if (i >= k) p += term; term = term * (n - i) / (i + 1); }
  return Math.min(1, p);
}

/** The one-sided p of a Wilcoxon signed-rank test that `diffs` lean above 0: zeros dropped, tied sizes given their
 *  mean rank, the chance under the null of a positive rank sum as large or larger, exact given the ranks. 1 where
 *  none is left. */
export function wilcoxonP(diffs) {
  const d = diffs.filter(x => x !== 0).map(x => ({ x, size: Math.abs(x) })).sort((a, b) => a.size - b.size);
  if (!d.length) return 1;
  // (each rank doubled, so a tie's mean rank stays whole)
  const ranks = new Array(d.length);
  for (let i = 0; i < d.length;) {
    let j = i;
    while (j < d.length && d[j].size === d[i].size) j++;
    for (let k = i; k < j; k++) ranks[k] = i + j + 1;
    i = j;
  }
  const seen = d.reduce((s, e, i) => s + (e.x > 0 ? ranks[i] : 0), 0);
  let dist = [1];
  for (const r of ranks) {
    const next = new Array(dist.length + r).fill(0);
    dist.forEach((p, s) => { next[s] += p / 2; next[s + r] += p / 2; });
    dist = next;
  }
  return Math.min(1, dist.slice(seen).reduce((s, p) => s + p, 0));
}

/** Holm's method over the p's at `alpha`: for each, whether it is rejected, so that all together give a false alarm at
 *  most `alpha` of the time. */
export function holm(ps, alpha = RULE.alpha) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), out = ps.map(() => false);
  for (const [step, [p, i]] of order.entries()) { if (p > alpha / (ps.length - step)) break; out[i] = true; }
  return out;
}

/** A stream of numbers in [0, 1) from `seed`, the same seed giving the same stream (mulberry32, from the first four
 *  bytes of the seed's SHA-256). */
export function streamOf(seed) {
  let a = crypto.createHash("sha256").update(String(seed)).digest().readUInt32LE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The ratio of X's total to Y's over `pairs` ([{ x, y }]), with its 90% bootstrap interval, the pairs resampled
 *  `resamples` times from `seed`, the 5th and 95th percentiles; and the geometric mean of the paired ratios beside it. */
export function ratioOf(pairs, seed = RULE.seed, resamples = RULE.resamples) {
  const total = ps => ps.reduce((s, p) => s + p.x, 0) / ps.reduce((s, p) => s + p.y, 0);
  const next = streamOf(seed), draws = [];
  for (let r = 0; r < resamples; r++) {
    const sample = Array.from({ length: pairs.length }, () => pairs[Math.floor(next() * pairs.length)]);
    draws.push(total(sample));
  }
  draws.sort((a, b) => a - b);
  return { estimate: total(pairs), low: draws[Math.floor(0.05 * resamples)], high: draws[Math.ceil(0.95 * resamples) - 1],
    geometric: Math.exp(mean(pairs.map(p => Math.log(p.x / p.y)))) };
}

/** The cost's verdict from a ratio ratioOf gives, at the smallest difference that counts `cost` (lower below 1 − cost,
 *  higher above 1 / (1 − cost)): "lower", "higher", "level" or "too few to tell". */
export function costVerdict(ratio, cost = RULE.cost) {
  if (!ratio) return "too few to tell";
  const lo = 1 - cost, hi = 1 / (1 - cost), { estimate, low, high } = ratio;
  if (high < 1 && estimate < lo) return "lower";
  if (low > 1 && estimate > hi) return "higher";
  if (estimate >= lo && estimate <= hi && low >= RULE.band[0] && high <= RULE.band[1]) return "level";
  return "too few to tell";
}

// (a sign test of X worse over `pairs` of [x, y], dropping those where `worse` and `better` both fail)
const signed = (pairs, worse, better) => { const k = pairs.filter(([x, y]) => worse(x, y)).length, n = k + pairs.filter(([x, y]) => better(x, y)).length; return { k, n, p: signP(k, n) }; };

/** Whether the judge told X's builds from Y's by its guesses of how many rules each builder read: over the lines it
 *  guessed both, a sign test of the lines it guessed both right against those it guessed both the other way round.
 *  { k, n, p, failed }, failed where p < alpha; null where X and Y read alike, so the guesses cannot tell them apart. */
export function blindingOf(lines, x, y) {
  if (READS_MANY.has(x) === READS_MANY.has(y)) return null;
  const truth = s => READS_MANY.has(s) ? "many" : "few";
  const both = lines.map(l => [l[x]?.guess?.rules, l[y]?.guess?.rules]).filter(([a, b]) => a && b);
  const t = signed(both, (a, b) => a === truth(x) && b === truth(y), (a, b) => a !== truth(x) && b !== truth(y));
  return { ...t, failed: t.p < RULE.alpha };
}

// A record can omit effort. Keep such observations in the report, but two gaps cannot establish a match.
// Pair each comparison separately so an incompatible A2, for example, never costs C a valid pair with A.
const known = value => typeof value === "string" && WORD.test(value) && value.toLowerCase() !== "unknown";
/** A match says only that the recorded assignments agree. */
export const assignmentGaps = (x, y) => ["tool", "model", "effort"].filter(k => !known(x[k]) || x[k] !== y[k]);
function pairsOf(lines, x, y) {
  const paired = [], excluded = [];
  for (const [id, line] of Object.entries(lines)) {
    if (!line[x] || !line[y]) continue;
    const fields = assignmentGaps(line[x], line[y]);
    if (fields.length) excluded.push(`Excluded ${id} (${fields.join(", ")}).`);
    else paired.push(line);
  }
  const two = key => paired.map(l => [l[x][key], l[y][key]]).filter(([a, b]) => a !== null && b !== null);
  return { paired, excluded, two };
}

/** One comparison, X against Y, from `lines` ({ id: { setup: row } }, a row's blocking, cost, rank, a guess and
 *  repeats, each null where not read) and `staged` ({ case: { setup: "pass" | "fail" } }), at the smallest cost
 *  difference `cost`: its tests, its quality, its cost and its verdict. */
export function compare(lines, staged, x, y, cost = RULE.cost) {
  return comparisonOf(pairsOf(lines, x, y), staged, x, y, cost);
}

function comparisonOf({ paired, excluded, two }, staged, x, y, cost) {
  const blinding = blindingOf(paired, x, y), { tests, bound, quality } = qualityOf(two, staged, x, y, blinding?.failed);
  const costs = two("cost").map(([a, b]) => ({ x: a, y: b })).filter(p => p.x > 0 && p.y > 0);
  const ratio = costs.length >= 2 ? ratioOf(costs) : null, spend = costVerdict(ratio, cost);
  const failsHere = Object.entries(staged).filter(([, c]) => c[x] === "fail" && c[y] === "pass").map(([name]) => name);
  return { x, y, lines: paired.length, excluded, tests, blinding, bound, quality, ratio, costs: costs.length, cost: spend, verdict: verdictOf(quality, spend), failsHere };
}

/** X's quality against Y's, from `two(key)` (each line's pair of values, both read) and the staged cases: the four
 *  tests, the judge's ranking left out where `unblinded`, taken together by Holm's method; the bound on X's excess of
 *  blocking findings; and "worse", "no worse" or "too few to tell". */
export function qualityOf(two, staged, x, y, unblinded = false) {
  const diffs = two("blocking").map(([a, b]) => a - b);
  const tests = [{ name: "blocking findings (Wilcoxon signed-rank)", k: diffs.filter(d => d > 0).length, n: diffs.filter(d => d !== 0).length, p: wilcoxonP(diffs) },
    ...(unblinded ? [] : [{ name: "the judge's ranking (sign)", ...signed(two("rank"), (a, b) => a > b, (a, b) => a < b) }]),
    { name: "later faults repeated (sign)", ...signed(two("repeats"), (a, b) => a && !b, (a, b) => !a && b) },
    { name: "staged cases (sign)", ...signed(Object.values(staged).map(c => [c[x], c[y]]).filter(([a, b]) => a && b), (a, b) => a === "fail" && b === "pass", (a, b) => a === "pass" && b === "fail") }];
  holm(tests.map(t => t.p)).forEach((r, i) => { tests[i].rejected = r; });
  const bound = diffs.length >= 2 ? mean(diffs) + RULE.z * sd(diffs) / Math.sqrt(diffs.length) : null;
  return { tests, bound, quality: tests.some(t => t.rejected) ? "worse" : bound !== null && bound < RULE.blocking ? "no worse" : "too few to tell" };
}

/** The verdict from the quality and the cost: behind where the quality is worse or the cost higher; ahead where no
 *  worse and lower; level where no worse and level; else too few to tell. */
export const verdictOf = (quality, spend) => quality === "worse" || spend === "higher" ? "behind" : quality !== "no worse" ? "too few to tell"
  : spend === "lower" ? "ahead" : spend === "level" ? "level" : "too few to tell";

/** The noise, A2 against A: the spread of one pair (the standard deviation of log(cost A2/A), of the per-line
 *  difference in blocking findings and in the work done twice), how often the judge ranks A2 above A, the comparison
 *  itself, and the smallest cost difference the other comparisons are read at: RULE.cost, raised to the one A2 against
 *  A showed where it reads anything but level or too few to tell. */
export function noiseOf(lines, staged) {
  const pairs = pairsOf(lines, NOISE, "A"), { two } = pairs;
  const ranked = two("rank").filter(([a, b]) => a !== b);
  const comparison = comparisonOf(pairs, staged, NOISE, "A", RULE.cost);
  const showed = comparison.ratio ? 1 - Math.min(comparison.ratio.estimate, 1 / comparison.ratio.estimate) : 0;
  const raised = !["level", "too few to tell"].includes(comparison.verdict) && showed > RULE.cost;
  return { lines: comparison.lines, logCost: sd(two("cost").filter(([a, b]) => a > 0 && b > 0).map(([a, b]) => Math.log(a / b))),
    blocking: sd(two("blocking").map(([a, b]) => a - b)), twice: sd(two("twice").map(([a, b]) => a - b)),
    above: ranked.length ? ranked.filter(([a, b]) => a < b).length / ranked.length : null, ranked: ranked.length,
    comparison, cost: raised ? showed : RULE.cost, raised };
}

/** Every row read (replay-read.mjs's, one a build) as `lines`: { id: { setup: row } }, the merged rows left out. */
export const linesOf = rows => rows.filter(r => r.setup !== "merged").reduce((out, r) => ({ ...out, [r.id]: { ...out[r.id], [r.setup]: r } }), {});

const fmt = (n, d = 2) => n === null || n === undefined ? "-" : n.toFixed(d);
const testLine = t => `${t.name}: ${t.k} of ${t.n} against, p ${fmt(t.p, 3)}${t.rejected ? ", rejected" : ""}`;

/** The lines of one comparison's verdict, with its numbers. */
export function comparisonLines(c, name = `${c.x} against ${c.y}`) {
  const r = c.ratio;
  return [`- ${name}: ${c.verdict.toUpperCase()}, over ${c.lines} lines with matching labels. Quality ${c.quality} (${c.tests.map(testLine).join("; ")}; Holm's method at ${RULE.alpha}; the bound on ${c.x}'s excess of blocking findings a line ${fmt(c.bound)}, against ${RULE.blocking}).`,
    ...c.excluded.map(line => `  ${line}`),
    `  Cost ${c.cost}: the ratio of totals ${fmt(r?.estimate)}, its 90% interval ${fmt(r?.low)} to ${fmt(r?.high)} (${RULE.resamples} resamples, seed ${RULE.seed}), the geometric mean of ${c.costs} paired ratios ${fmt(r?.geometric)}.`,
    ...(c.blinding ? [`  Blinding: the judge's guesses of how many rules each read, ${c.blinding.k} of ${c.blinding.n} right, p ${fmt(c.blinding.p, 3)}${c.blinding.failed ? ": the blinding failed, so the judge's ranking counts for nothing here" : ""}.`] : []),
    ...(c.failsHere.length ? [`  Staged cases ${c.x} fails and ${c.y} passes, whose rules stay where ${c.y} has them: ${c.failsHere.join(", ")}.`] : [])];
}

/** The decision's printout from the rows read and the staged cases' verdicts: the noise first, then each comparison at
 *  the smallest cost difference the noise leaves. */
export function decide(rows, staged = {}) {
  const lines = linesOf(rows), noise = noiseOf(lines, staged);
  const out = ["The decision rule (the plan's \"The decision rule and the noise\"): X is ahead of Y where its quality is no worse and its cost lower; behind where its quality is worse or its cost higher; level where its quality is no worse and its cost level; else too few to tell.",
    "Pairs use recorded labels only. Effective settings are unknown. Exclusions name each line and the missing or differing tool, model or effort.",
    `The noise, ${NOISE} (A built a second time) against A, over ${noise.lines} lines: the standard deviation of log(cost ${NOISE}/A) ${fmt(noise.logCost)}, of the difference in blocking findings ${fmt(noise.blocking)}, in the work done twice ${fmt(noise.twice)}; the judge ranks ${NOISE} above A in ${noise.above === null ? "-" : `${Math.round(noise.above * 100)}%`} of ${noise.ranked} lines ranked apart.`,
    ...comparisonLines(noise.comparison),
    noise.raised ? `The noise reads ${noise.comparison.verdict}, so the rule is too loose for it: the smallest cost difference that counts is raised from ${RULE.cost} to ${fmt(noise.cost, 3)} for every comparison below.`
      : `The smallest cost difference that counts stays ${RULE.cost}.`];
  for (const [x, y] of COMPARISONS) out.push(...comparisonLines(compare(lines, staged, x, y, noise.cost)));
  return out;
}
