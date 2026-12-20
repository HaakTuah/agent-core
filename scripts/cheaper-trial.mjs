// The arms of #2463 (the core's AGENTS.md, "A bug fix and a rework of tests are built on Sonnet"): of the pull requests
// merged from --since on (by default CHEAPER_SINCE), each kind of work on a cheaper model set against a dearer one, by
// what builder-trial.mjs, beside this file, reads of each.
//   The builders' arms (points 1 and 10), ARMS: a pull request's kind is "bug fix" or "tests" as builder-trial.mjs reads
//   it, else "scripts" where every path it changes stands outside KEPT and outside automated workflows and settings
//   (powerOf), at the merge and at its parent; its model is the one of MODELS its first line names, else its PR share's alone; and
//   its effort is the single one its first line names. A pull request belongs to a group only where both match one
//   entry in its arm. Quality counts for a matched pull request even when its cost is unknown.
//   With --reviewers, the reviewers' arm (point 11), REVIEWER_ARM: every pull request whose paths all stand outside
//   KEPT and what runs with power (power.mjs's whole set), whoever built it; its group is the one model and effort every code and security
//   review the owner's account posted on it names on a line "Reviewer: <model> at <effort>.", and its cost estimated from
//   one isolated session on one head (reviewsOf); what decides it is the blocking points Codex found, which the reviewer missed
//   (missedOf), the rounds and the bugs.
// Given --prices (as replay.mjs takes them, dollars a million tokens), the cost is priced at its one family's prices.
// Then, kind by kind, the verdicts, whether the cost is lower, and where the arm stands (armsPrint): it waits for WANTED
// merged on each model and stops early where the cheaper's blocking findings, or the blockers it missed, read worse
// after EARLY of its own (points 2 and 6).
// It reads; it writes nothing. Git, gh and Node's own modules.
//
//   node core/scripts/cheaper-trial.mjs [--reviewers] [--since YYYY-MM-DD] [--prices <family>:<in>,<written>,<read>,<out>[/...]] [--owner login]
import { DAY, grid, reading, withInputTotal } from "./core-cost.mjs";
import { WANTED, builderOf, changedAt, effortOf, kindOf, lines, mean, measuresOf, readAll, verdict } from "./builder-trial.mjs";
import { NO_COST } from "./pr-cost.mjs";
import { snapshotLine } from "./usage.mjs";
import { seen } from "./guards.mjs";
import { combinedDeclaration } from "./review-assessment.mjs";
import { postedKind } from "./review-record.mjs";
import { named as reviewHeads } from "./review-stands.mjs";
import { WORKFLOW, gitTree, setOf } from "./power.mjs";
import { pricesFrom } from "./replay-results.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const CHEAPER_SINCE = "2026-12-10", EARLY = 10, MODELS = ["Haiku", "Sonnet", "Opus", "Fable"];
// Kind by kind, the cheaper group and the dearer, each at its lane's effort.
export const ARMS = { "bug fix": ["Haiku at high", "Sonnet at high"], tests: ["Haiku at high", "Sonnet at medium"], scripts: ["Sonnet at high", "Opus at high"] };
export const REVIEWER_ARM = { reviews: ["Sonnet at high", "Opus at high"] };
// What the arms keep on Opus by where it stands: rule text and settings (floor rule 3's rule files, the rules' folders,
// the setup, .github/ and .claude/), the queue and the README.
export const KEPT = /^(?:\.github|\.claude|setup|floor|roles|tasks|core-changes|tools|kinds)\/|(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|REVIEW)\.md$|(?:^|\/)\.agents?\/|^(?:README|SECURITY(?:\.inputs)?|QUEUE)\.md$/u;

// What `took` (core-cost.mjs's priced, or reviewsOf's cost) cost in dollars at `prices` (pricesFrom) of the families of
// MODELS `families` names: of one, at its prices; of more, bound each token category at its highest or lowest
// family rate for the given `side`. Without a side for a mixed share, named families, or their rates, return null.
// The cheaper group is priced high and the dearer low, so a cost reads lower only where it is so however it splits;
// one that reads not lower on such a bound decides nothing (boundOf).
function namedIn(families) {
  const names = (families ?? "").split(", ").map(f => f.replace(/ at (?:low|medium|high|xhigh|max)$/u, ""));
  return names.every(name => MODELS.includes(name)) ? names : [];
}
export const boundOf = families => namedIn(families).length > 1;
export function dollarsOf(took, families, prices, side) {
  const named = namedIn(families), each = named.map(m => prices?.get(m.toLowerCase()));
  if (!took || !named.length || each.some(p => !p) || named.length > 1 && !side) return null;
  const counts = [took.input, took.written, took.read, took.out];
  if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return null;
  const bound = side === "low" ? Math.min : Math.max;
  return counts.reduce((sum, count, i) => sum + count * bound(...each.map(rates => rates[i])), 0) / 1e6;
}

// The side a group's mixed lines are priced at: "high" for its arm's cheaper group, "low" for the dearer.
const sideOf = (group, arm) => group === arm[0] ? "high" : group === arm[1] ? "low" : undefined;

// The paths of `tree` (power.mjs's gitTree) that point 10 keeps out of the builders' arm beside KEPT, "automated
// workflows or settings": a seed of power.mjs's set (a workflow with power, a place, a script that calls out or cannot
// be read), and a file a workflow names; not a file that joins the set only for a seed beside it ("runs"), which would
// leave the arm no script. The reviewers' arm keeps out power.mjs's whole set (setOf), what runs with power.
export function powerOf(tree) {
  const why = new Map(), flows = tree.paths.filter(f => WORKFLOW.test(f)).map(f => tree.read(f) ?? "");
  setOf(tree, why);
  return new Set([...[...why].filter(([, from]) => from !== "runs").map(([f]) => f), ...tree.paths.filter(f => flows.some(text => text.includes(f)))]);
}

// Whether `paths`, the paths a merge changes, all stand outside KEPT and every set of `powers` (powerOf at the merge and
// at its parent): point 10's kind, and point 11's.
export const plain = (paths, powers) => paths.length > 0 && paths.every(f => !KEPT.test(f) && !powers.some(set => set.has(f)));

// The kind of a pull request in the builders' arms: kindOf's, else "scripts" where `isPlain()` holds; a line "Trial
// kind: neither" puts it in none.
export const cheaperKind = (body, bugIssues, changed, isPlain) => kindOf(body, bugIssues, changed)
  ?? (lines(body).some(l => /^Trial kind: neither\s*$/u.test(l.trim())) || !isPlain() ? null : "scripts");

// The group of `arm` a pull request stands in, when its model and effort match exactly one entry.
export function armGroupOf(model, effort, arm) {
  if (!Array.isArray(arm) || ![model, effort, ...arm].every(s => typeof s === "string" && s.trim())) return null;
  const group = `${model} at ${effort}`;
  return arm.filter(entry => entry === group).length === 1 ? group : null;
}

// The reviewer a posted review names on a line of its own ("Reviewer: Sonnet at high."), or null where none or two.
export function reviewerOf(body) {
  const said = new Set(lines(body).map(l => /^Reviewer: (\w+) at (low|medium|high|xhigh|max)\.$/u.exec(l.replaceAll("**", "").trim())).filter(m => m && MODELS.includes(m[1])).map(m => `${m[1]} at ${m[2]}`));
  return said.size === 1 ? [...said][0] : null;
}

// Historical code and security comments omit a reader alias. A direct
// declaration must identify its primary reader before its cost can count.
function costReader(body) {
  if (!/^(?:Reader|Focus|Effects):/mu.test(seen(body))) return undefined;
  const declaration = combinedDeclaration(body);
  return declaration && !declaration.focus ? declaration.reader : null;
}

// The last review may report its helper session for the whole revision (#2463). Two
// observations can overlap, and a change of head says nothing about a change of session.
function reviewCost(mine) {
  const heads = new Set(mine.map(({ body }) => {
    const commits = reviewHeads(body);
    return commits.length === 1 ? commits[0] : undefined;
  }));
  const readers = new Set(mine.map(c => costReader(c.body)));
  if (heads.size !== 1 || heads.has(undefined) || readers.size !== 1 || readers.has(null)) return null;
  let cost = null;
  for (const { body } of mine) {
    if (!lines(body).some(l => l.trimStart().startsWith("Session so far:") || l.trim() === NO_COST || snapshotLine(l.trim()))) continue;
    if (cost || body.includes(" This pull request:")) return null;
    const r = reading(body);
    if (!r?.answers) return null;
    const { own: _own, families, ...counts } = r;
    cost = { ...withInputTotal(counts), families };
  }
  return cost;
}

export function reviewsOf(comments, owner) {
  const mine = comments.filter(c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase() && ["code", "security"].includes(postedKind(c.body)));
  const named = new Set(mine.map(c => reviewerOf(c.body)));
  const group = named.size === 1 ? [...named][0] : null;
  return { group, cost: group ? reviewCost(mine) : null };
}

// The blocking points Codex's reviews found, which the revision's reviewer missed, from perPull's answer: null where
// neither of Codex's reviews ran or one that ran was not read for them.
export function missedOf(reviews) {
  const ran = ["codexCode", "codexSecurity"].filter(k => reviews[k].got);
  return !ran.length || ran.some(k => reviews[k].blocked === "unread") ? null : ran.reduce((s, k) => s + reviews[k].points, 0);
}

// Whether `cheaper`'s cost comes out lower than `dearer`'s: below it by more than twice the standard error of the
// difference, "too few to tell" where either has fewer than two priced, "not priced" where neither has one.
export function lowerOf(cheaper, dearer) {
  if (!cheaper.length && !dearer.length) return "not priced (no --prices, or no cost line its prices cover)";
  const said = verdict(dearer, cheaper);
  return said.startsWith("worse, by ") ? `lower, by ${said.slice(10)}` : said === "too few to tell" ? said : "not lower within noise";
}

// Where an arm stands, from its cheaper group's pulls `a` and dearer's `b`, `said` (each measure of quality's verdict),
// `cost` (lowerOf's), `name` (a measure's name by its key) and `early` (the key point 6 stops an arm on).
function stateOf([cheap, dear], a, b, said, cost, name, early) {
  const worse = Object.keys(said).filter(key => said[key].startsWith("worse")), unread = Object.keys(said).filter(key => said[key] === "too few to tell");
  const bound = [...a, ...b].some(p => p.bound && p.dollars !== null);
  if (a.length >= EARLY && said[early].startsWith("worse")) return `Stops early: its ${name(early)} read worse after ${EARLY} (#2463, point 6).`;
  if (a.length < WANTED || b.length < WANTED) return `Runs: ${a.length} and ${b.length} of the ${WANTED} merged.`;
  if (worse.length) return `Done: stays on ${dear}, worse on ${worse.map(name).join(", ")}.`;
  if (unread.length) return `Undecided: ${unread.map(name).join(", ")} too few to tell; it moves only where each reads no worse (#2463, point 4).`;
  if (cost.startsWith("lower")) return `Done: moves to ${cheap} (#2463, point 4).`;
  if (!cost.startsWith("not lower")) return `Undecided: its cost ${cost}.`;
  return bound ? "Undecided: its cost not lower on the bounds of lines naming two families, which no line splits." : `Done: stays on ${dear}, its cost not lower.`;
}

// The printout, from `pulls` as { number, kind, group, ...a value of each measure, null where not read }, for `arms`
// (kind: [cheaper group, dearer group]), `measures` ([key, name], "dollars" the cost, "bound" true where it was priced
// at a bound, a line naming two families), `decide` (the keys of quality)
// and `early` (the key point 6 stops an arm on): kind by kind, the verdicts and where the arm stands.
export function armsPrint(title, pulls, arms, measures, decide, early) {
  const fmt = n => n === null ? "-" : Number.isInteger(n) ? String(n) : n.toFixed(2);
  const of = (kind, group) => pulls.filter(p => p.kind === kind && p.group === group), values = (ps, key) => ps.map(p => p[key]).filter(v => v !== null && v !== undefined);
  const name = key => measures.find(([k]) => k === key)[1], kinds = Object.keys(arms);
  const out = [title, `Each a mean per pull request, over those it was read for (how many: in brackets). An arm waits for ${WANTED} merged on each model, and stops early where the cheaper model's ${name(early)} read worse after ${EARLY} of its own (#2463, points 2 and 6).`, ""];
  out.push(grid([["", "pull requests", ...measures.map(([, n]) => n)], ...kinds.flatMap(kind => arms[kind].map(group => { const ps = of(kind, group);
    return [`${kind}, ${group}`, String(ps.length), ...measures.map(([key]) => { const v = values(ps, key); return v.length ? `${fmt(mean(v))} (${v.length})` : "-"; })]; }))]));
  out.push("", "Kind by kind, the cheaper against the dearer: a measure is worse where the cheaper's mean is above the dearer's by more than twice the standard error of the difference, and the cost lower where it is below by as much.");
  for (const kind of kinds) {
    const [cheap, dear] = arms[kind], a = of(kind, cheap), b = of(kind, dear), said = Object.fromEntries(decide.map(key => [key, verdict(values(a, key), values(b, key))]));
    const cost = lowerOf(values(a, "dollars"), values(b, "dollars")), state = stateOf(arms[kind], a, b, said, cost, name, early);
    out.push(`- ${kind}, ${cheap} against ${dear}: ${decide.map(key => `${name(key)} ${said[key]}`).join("; ")}; cost ${cost}. ${state}`);
  }
  const none = pulls.filter(p => p.group === null);
  if (none.length) out.push("", `In neither group (no unambiguous model and effort match): ${none.map(p => `#${p.number}`).join(", ")}`);
  return out.join("\n");
}

// The options given: { reviewers, since, by, prices }; `fail` is called with what is wrong.
function options(args, fail) {
  const value = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const since = value("--since") ?? CHEAPER_SINCE, by = value("--owner"), prices = args.includes("--prices") ? pricesFrom(value("--prices")) : null;
  if (!DAY.test(since ?? "")) fail("--since takes a day, YYYY-MM-DD");
  if (args.includes("--owner") && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(by ?? "")) fail("--owner needs the owner's account after it");
  if (args.includes("--prices") && !prices) fail("--prices takes <family>:<in>,<written>,<read>,<out>, dollars a million tokens, joined by /, each family once");
  return { reviewers: args.includes("--reviewers"), since, by, prices };
}

// Whether merge `m` changes only paths that stand outside KEPT and the set `of` gives (powerOf, or setOf for what runs
// with power), at it and at its parent (each commit's tree read once; both names of a moved file).
const trees = new Map(), sets = new Map();
const treeAt = sha => { if (!trees.has(sha)) trees.set(sha, gitTree(sha, process.cwd())); return trees.get(sha); };
const setAt = (sha, of) => { const key = `${of.name} ${sha}`; if (!sets.has(key)) sets.set(key, of(treeAt(sha))); return sets.get(key); };
const pathsOf = m => gitExec(["diff", "--name-only", "-z", "--no-renames", `${m.sha}^1`, m.sha], { encoding: "utf8" }).split("\0").filter(Boolean);
const plainMerge = (m, of) => plain(pathsOf(m), [setAt(m.sha, of), setAt(`${m.sha}^1`, of)]);

// One merged pull request `m` as an arm reads it, or null where it is of no kind of the arms; `read` is readAll's.
function builderRow(m, read, prices) {
  const body = read.bodies.get(m.number) ?? "", kind = cheaperKind(body, read.bugSet, changedAt(m), () => plainMerge(m, powerOf));
  if (!kind) return null;
  const { reviews: _reviews, cost, ...measures } = measuresOf(m, read);
  const group = armGroupOf(builderOf(body, MODELS), effortOf(body), ARMS[kind]);
  const families = cost?.families;
  return { number: m.number, kind, group, ...measures, dollars: dollarsOf(cost, families, prices, sideOf(group, ARMS[kind])), bound: boundOf(families) };
}
function reviewerRow(m, read, prices) {
  if (!plainMerge(m, setOf)) return null;
  const [comments, , owner] = read.of(m), { reviews, rounds, bugs } = measuresOf(m, read), { group: named, cost } = reviewsOf(comments, owner);
  const group = named && REVIEWER_ARM.reviews.includes(named) ? named : null;
  return { number: m.number, kind: "reviews", group, missed: missedOf(reviews), rounds, bugs,
    dollars: dollarsOf(cost, cost?.families, prices, sideOf(group, REVIEWER_ARM.reviews)), bound: boundOf(cost?.families), answers: cost?.answers ?? null, out: cost?.out ?? null, into: cost?.into ?? null };
}

const COST = [["dollars", "dollars"], ["answers", "answers"], ["out", "output tokens"], ["into", "tokens carried in"]];

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const { reviewers, since, by, prices } = options(args, fail), read = readAll(since, by, fail);
  const rows = read.merged.map(m => (reviewers ? reviewerRow : builderRow)(m, read, prices)).filter(Boolean);
  console.log(reviewers
    ? armsPrint(`The reviewers' arm of #2463 in ${read.repo}, from ${since}: Sonnet against Opus on PRs changing no rule text or code with power. Only one review session on one head supplies a cost estimate.`,
      rows, REVIEWER_ARM, [["missed", "blocking findings missed"], ["rounds", "rounds"], ["bugs", "bugs that reached main"], ...COST], ["missed", "rounds", "bugs"], "missed")
    : armsPrint(`The builders' arms of #2463 in ${read.repo}, from ${since}: bug fixes and reworks of tests, Haiku against Sonnet; scripts, checks and records, Sonnet against Opus. Costs are estimates from reported PR shares.`,
      rows, ARMS, [["findings", "findings"], ["blocking", "blocking findings"], ["rounds", "rounds"], ["bugs", "bugs that reached main"], ...COST], ["findings", "blocking", "rounds", "bugs"], "blocking"));
}

if (started(import.meta.url)) main(process.argv.slice(2));
