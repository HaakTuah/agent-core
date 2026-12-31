// The arms of #2463 (the core's AGENTS.md, "A bug fix and a rework of tests are built on Sonnet"): of the pull requests
// merged from --since on (by default CHEAPER_SINCE), each kind of work on a cheaper model set against a dearer one, by
// what builder-trial.mjs, beside this file, reads of each.
//   The builders' arms (points 1 and 10), ARMS: a pull request's kind is "bug fix" or "tests" as builder-trial.mjs reads
//   it, else "scripts". All exclude rule text and security work. Scripts also exclude README and queue changes.
//   Check automated workflows and settings
//   (powerOf), at the merge and at its parent; its model is the one of MODELS its builder declares, else its PR share's alone; and
//   its effort is the single one its builder declares. A pull request belongs to a group only where both match one
//   entry in its arm. Quality counts for a matched pull request even when its cost is unknown.
//   With --reviewers, the reviewers' arm (point 11), REVIEWER_ARM: every pull request whose paths all stand outside
//   KEPT and what runs with power (power.mjs's whole set), whoever built it; its group is the one model and effort each primary
//   review verified as posted by the owner's account by merge names on a line "Reviewer: <model> at <effort>.", and its cost estimated from
//   one isolated session on one head (reviewsOf). Finding totals cannot tell which blockers the primary missed.
//   A decision needs distinct misses, rounds and bugs. Both arms also count post-merge corrections.
// Given --prices, role costs are estimates. PR shares and review sessions alone cannot establish end-to-end cost.
// Then, kind by kind, the verdicts, whether the cost is lower, and where the arm stands (armsPrint): it waits for WANTED
// merged on each model and stops early where the cheaper's blocking findings, or the blockers it missed, read worse
// after EARLY of its own (points 2 and 6).
// Read only. Git, gh, Node's own modules and the core's installed readers.
// Without YAML or Bash support a guide's workflow use can remain unknown.
//
//   node core/scripts/cheaper-trial.mjs [--reviewers] [--since YYYY-MM-DD] [--prices <family>:<in>,<written>,<read>,<out>[/...]] [--owner login]
import path from "node:path";
import { DAY, grid, reading, withInputTotal } from "./core-cost.mjs";
import { METHOD, WANTED, MODELS, builderEvidence, compare, interval, changedAt, kindOf, lines, mean, measuresOf, readAll, values } from "./builder-trial.mjs";
import { NO_COST } from "./pr-cost.mjs";
import { snapshotLine } from "./usage.mjs";
import { seen } from "./guards.mjs";
import { combinedDeclaration } from "./review-assessment.mjs";
import { postedKind } from "./review-record.mjs";
import { asPosted } from "./review-writers.mjs";
import { timeOf } from "./moment.mjs";
import { named as reviewHeads } from "./review-stands.mjs";
import { WORKFLOW, gitTree, setOf } from "./power.mjs";
import { installed, loadSync } from "./packages.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { folder } from "./step-paths.mjs";
import { shellOf, simpleRun, uncommentedRun } from "./step-commands.mjs";
import { pricesFrom } from "./replay-results.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const CHEAPER_SINCE = "2026-12-10", EARLY = 10;
export { MODELS };
// Kind by kind, the cheaper group and the dearer, each at its lane's effort.
export const ARMS = { "bug fix": ["Haiku at high", "Sonnet at high"], tests: ["Haiku at high", "Sonnet at medium"], scripts: ["Sonnet at high", "Opus at high"] };
export const REVIEWER_ARM = { reviews: ["Sonnet at high", "Opus at high"] };
// What the arms keep on Opus by where it stands: rule text and settings (floor rule 3's rule files, the rules' folders,
// the setup, .github/ and .claude/), the queue and the README.
const reserved = /^(?:\.github|\.claude|setup|floor|roles|tasks|core-changes|tools|kinds)\/|(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|REVIEW)\.md$|(?:^|\/)\.agents?\/|^SECURITY(?:\.inputs)?\.md$/u;
const guide = /^(?:README|QUEUE)\.md$/u;
export const KEPT = new RegExp(`${reserved.source}|${guide.source}`, "u");

// What `took` (core-cost.mjs's priced, or reviewsOf's cost) cost in dollars at `prices` (pricesFrom) of the families of
// MODELS `families` names: of one, at its prices; of more, bound each token category at its highest or lowest
// family rate for the given `side`. Without a side for a mixed share, named families, or their rates, return null.
// The cheaper group is priced high and the dearer low, so a cost reads lower only where it is so however it splits;
// one that reads not lower on such a bound decides nothing (boundOf).
function namedIn(families) {
  if (typeof families !== "string") return [];
  const names = families.split(", ").map(f => f.replace(/ at (?:low|medium|high|xhigh|max)$/u, ""));
  return names.every(name => MODELS.includes(name)) ? names : [];
}
export const boundOf = families => namedIn(families).length > 1;
const validRates = rates => Array.isArray(rates) && rates.length === 4
  && [...rates].every(n => Number.isFinite(n) && n >= 0 && n < 1e6);
export function dollarsOf(took, families, prices, side) {
  if (!(prices instanceof Map)) return null;
  const named = namedIn(families), each = named.map(m => prices.get(m.toLowerCase()));
  if (!took || !named.length || !each.every(validRates) || named.length > 1 && !["low", "high"].includes(side)) return null;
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
export function powerOf(tree, ordinary = false) {
  const why = new Map(), flows = tree.paths.filter(f => WORKFLOW.test(f)).map(f => tree.read(f));
  setOf(tree, why);
  const guides = ordinary && tree.paths.some(f => guide.test(f)) ? flows.map(guideInputs) : [];
  const named = f => ordinary && guide.test(f) ? guides.some(inputs => inputs?.found.has(f)) : flows.some(text => text?.includes(f));
  const power = new Set([...[...why].filter(([, from]) => from !== "runs").map(([f]) => f), ...tree.paths.filter(named)]);
  const unreadGuides = new Set(guides.flatMap(inputs => inputs ? [...inputs.unread] : GUIDES));
  return unreadGuides.size ? Object.assign(power, { unreadGuides }) : power;
}

const ordinaryPower = tree => powerOf(tree, true);

// Adjacent merges usually share most workflows. Keep results for a bounded set
// of recent texts, not the parsed documents.
const recent = new Map();
function guideInputs(text) {
  if (text == null) return null;
  if (recent.has(text)) return recent.get(text);
  if (!installed("yaml", { install: false })) return null;
  if (recent.size >= 32) recent.delete(recent.keys().next().value);
  const inputs = readGuides(text);
  recent.set(text, inputs);
  return inputs;
}

const GUIDES = ["README.md", "QUEUE.md"];
// After normalization, a root guide from a subdirectory has exactly one
// ".." per directory level. An unknown directory could have any depth.
function namedGuides(value, root = "") {
  const names = new Set();
  for (const word of value.match(/[\w./$-]+/gu) ?? []) {
    const file = path.posix.normalize(word);
    const name = root === null ? file.replace(/^(?:\.\.\/)+/u, "") : file.startsWith(root) ? file.slice(root.length) : "";
    if (guide.test(name)) names.add(name);
    else if (word.includes("$") || word.startsWith("/")) {
      for (const guideName of GUIDES) if (word.endsWith("/" + guideName)) names.add(guideName);
    }
  }
  return names;
}

// A possible name only calls for interpretation. Keep that uncertainty
// local to the guide and step, so another step can still prove an input.
function possibleGuides(run) {
  const bare = run.replaceAll("\\\n", "").replace(/['"\\]/gu, "");
  return new Set([...namedGuides(run, null), ...namedGuides(bare, null)]);
}

function guideRoot(dir) {
  if (dir.dynamic || /^[a-z]:/iu.test(dir.at)) return null;
  return dir.at === "." ? "" : "../".repeat(dir.at.split("/").length);
}
function runGuides(run, shell, root, { found, unread }) {
  const resolved = root === null ? unread : found;
  // Simple paths don't depend on shell grammar. A wrapper option can
  // change the starting directory, so leave those flags to the reader.
  if (simpleRun(run)) {
    for (const name of namedGuides(run, root)) resolved.add(name);
    return;
  }
  const possible = possibleGuides(run);
  if (!possible.size) return;
  const read = shell === "bash" ? uncommentedRun(run) : null;
  if (!read) {
    for (const name of possible) unread.add(name);
    return;
  }
  for (const word of read.uncertain) for (const name of possibleGuides(word)) unread.add(name);
  const names = namedGuides(read.text, root);
  // A remaining backslash may be literal path data or an escape.
  const escaped = namedGuides(read.text.replaceAll("\\", ""), root);
  const joined = namedGuides(read.text.replaceAll("\\\n", ""), root);
  for (const name of possible) {
    if (escaped.has(name) !== names.has(name) || names.has(name) && !joined.has(name)) unread.add(name);
    else if (names.has(name)) resolved.add(name);
  }
}

// YAML spelling is irrelevant after decoding. Interpret only step commands,
// with shell precedence as in own-runs. Environment values stay literal.
function readGuides(text) {
  try {
    const { doc, value } = parseYaml(text, { strict: true, withSource: true });
    const inputs = { found: new Set(), unread: new Set() };
    // Read each use after alias resolution. Two steps can give the same
    // command text to different shells or run it in different directories.
    for (const job of Object.values(value.jobs ?? {})) {
      const defaults = job?.defaults?.run, all = value.defaults?.run;
      const root = guideRoot(folder(defaults?.["working-directory"], all?.["working-directory"]));
      for (const step of job?.steps ?? []) {
        if (typeof step?.run !== "string") continue;
        const shell = shellOf(step.shell ?? defaults?.shell ?? all?.shell, job["runs-on"]);
        const dir = step["working-directory"];
        runGuides(step.run, shell, dir == null ? root : guideRoot(folder(dir)), inputs);
      }
    }
    const { visit, isAlias } = loadSync("yaml");
    visit(doc, (key, node, parents) => {
      if (key === "value" && parents.at(-1)?.key?.value === "run" && parents.at(-4)?.key?.value === "steps") return;
      const literal = isAlias(node) ? node.resolve(doc)?.value : node?.value;
      if (typeof literal === "string") for (const name of namedGuides(literal)) inputs.found.add(name);
    });
    return inputs;
  } catch { return null; }
}

// Points 10 and 11 keep every path in KEPT out. All arms check both trees.
export function plain(paths, powers, kind = "scripts") {
  const excluded = kind === "scripts" ? KEPT : reserved;
  if (!paths.length || paths.some(f => excluded.test(f) || powers.some(set => set.has(f)))) return false;
  return paths.some(f => powers.some(set => set.unreadGuides?.has(f))) ? null : true;
}

// The kind of a pull request in the builders' arms: kindOf's, else "scripts" where `isPlain()` holds; a line "Trial
// kind: neither" puts it in none.
export function cheaperKind(body, bugIssues, changed, isPlain, disputedBugs = undefined) {
  const kind = kindOf(body, bugIssues, changed, disputedBugs);
  if (kind !== null) return kind;
  return lines(body).some(l => /^Trial kind: neither\s*$/u.test(l.trim())) || !isPlain() ? null : "scripts";
}

// The group of `arm` a pull request stands in, when its model and effort match exactly one entry.
export function armGroupOf(model, effort, arm) {
  if (!Array.isArray(arm) || ![model, effort, ...arm].every(s => typeof s === "string" && s.trim())) return null;
  const group = `${model} at ${effort}`;
  return arm.filter(entry => entry === group).length === 1 ? group : null;
}

// A missing field cannot exclude a PR. What is known may still rule out both groups.
function excludedBuilder(model, effort, arm) {
  return arm.every(entry => {
    const [family, level] = entry.split(" at ");
    return model !== null && model !== family || effort !== null && effort !== level;
  });
}

// The reviewer a posted review names on a line of its own ("Reviewer: Sonnet at high."), or null where none or two.
export function reviewerOf(body) {
  const said = new Set(lines(body).map(l => /^Reviewer: (\w+) at (low|medium|high|xhigh|max)\.$/u.exec(l.replaceAll("**", "").trim())).filter(m => m && MODELS.includes(m[1])).map(m => `${m[1]} at ${m[2]}`));
  return said.size === 1 ? [...said][0] : null;
}

// Historical code and security comments omit a reader alias. A direct
// declaration must identify its primary reader before its cost can count.
function reviewRole(body) {
  if (!/^(?:Reader|Focus|Effects|Writers):/mu.test(seen(body))) return { reader: undefined, focus: false };
  return combinedDeclaration(body);
}

// The last review may report its helper session for the whole revision (#2463). Two
// observations can overlap, and a change of head says nothing about a change of session.
function reviewCost(mine, roles) {
  const heads = new Set(mine.map(({ body }) => {
    const commits = reviewHeads(body);
    return commits.length === 1 ? commits[0] : undefined;
  }));
  const readers = new Set(roles.map(role => role.reader));
  if (heads.size !== 1 || heads.has(undefined) || readers.size !== 1) return null;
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

export function reviewsOf(comments, owner, mergedAt) {
  const mine = comments.filter(c => String(c.user?.login ?? "").toLowerCase() === owner.toLowerCase() && ["code", "security"].includes(postedKind(c.body)));
  const cutoff = timeOf(mergedAt);
  const original = mine.filter(c => cutoff !== null && asPosted(c) && (timeOf(c.created_at) ?? Infinity) <= cutoff);
  const roles = original.map(c => reviewRole(c.body));
  const primary = original.filter((_, i) => roles[i] && !roles[i].focus);
  const named = new Set(primary.map(c => reviewerOf(c.body)));
  const group = named.size === 1 ? [...named][0] : null;
  const unverified = original.length !== mine.length || roles.includes(null);
  return { group, unverified, cost: group && primary.length === mine.length ? reviewCost(primary, roles) : null };
}

// Preserve the historical export for readers of the proxy alone. Overlap and later discoveries are unknown.
export { codexBlocking as missedOf };
function codexBlocking(reviews) {
  const ran = ["codexCode", "codexSecurity"].filter(k => reviews[k].got);
  return !ran.length || ran.some(k => reviews[k].blocked === "unread") ? null : ran.reduce((s, k) => s + reviews[k].points, 0);
}

// A saving needs affirmative evidence as well. A failure to show one is not a finding of equal costs.
export function lowerOf(cheaper, dearer) {
  if (!cheaper.length && !dearer.length) return "not priced";
  const band = interval(cheaper, dearer);
  if (!band) return "inconclusive (too few to tell)";
  const amount = Math.abs(band.diff), shown = amount < 0.005 ? amount.toPrecision(2) : amount.toFixed(2);
  if (band.high < 0) return `lower, by ${shown} a pull request`;
  if (band.low > 0) return `higher, by ${shown} a pull request`;
  return band.diff === 0 ? "inconclusive (equal observed means)" : "inconclusive";
}

const complete = (ps, key) => values(ps, key).length === ps.length;

function stateOf([cheap, dear], a, b, said, costs, name, early, unverified) {
  const harm = key => said[key].startsWith("worse");
  const covered = key => complete(a, key) && complete(b, key);
  if (new Set([...a, ...b].map(p => p.number)).size !== a.length + b.length) return "Inconclusive: repeated pull requests.";
  if (values(a, early).length >= EARLY && harm(early)) return `Stops early: its ${name(early)} read worse after ${EARLY} (#2463, point 6).`;
  if (a.length < WANTED || b.length < WANTED) return `Runs: ${a.length} and ${b.length} of the ${WANTED} merged.`;
  if (unverified) return "Inconclusive: unverified trial assignment.";
  const worse = Object.keys(said).filter(key => covered(key) && harm(key));
  if (worse.length) return `Done: stays on ${dear}, worse on ${worse.map(name).join(", ")}.`;
  const missing = [...Object.keys(said), ...Object.keys(costs)].filter(key => !covered(key));
  if (missing.length) return `Inconclusive: incomplete coverage of ${missing.map(name).join(", ")}.`;
  if ([...a, ...b].some(p => p.bound)) return "Inconclusive: mixed-family price bounds are estimates.";
  const higher = Object.keys(costs).filter(key => costs[key].startsWith("higher"));
  if (higher.length) return `Done: stays on ${dear}, higher ${higher.map(name).join(", ")}.`;
  if (!Object.values(said).every(s => s === "no worse")) return "Inconclusive: quality loss has not been ruled out.";
  if (!Object.values(costs).every(s => s.startsWith("lower"))) return "Inconclusive: savings have not been demonstrated.";
  return `Done: moves to ${cheap} (#2463, point 4).`;
}

// A builder share and an isolated review are separately observable estimates. They can overlap.
export function armCosts(role, counterpart, prices, side) {
  const price = cost => dollarsOf(cost, cost?.families, prices, side);
  return { dollars: price(role), counterpart: price(counterpart),
    bound: boundOf(role?.families) || boundOf(counterpart?.families) };
}

// Only a trusted caller with reconciled records can supply this evidence (as for daily-cost.mjs).
// Include coordination, other reviews, retries, abandoned attempts, handoffs and correction work once.
function totalOf({ dollars, counterpart }, proof) {
  if (proof?.complete !== true || proof.disjoint !== true) return null;
  if (![dollars, counterpart, proof.additionalDollars].every(n => Number.isFinite(n) && n >= 0)) return null;
  return dollars + counterpart + proof.additionalDollars;
}

const FOLLOW_UP = [["corrections", "corrections"], ["counterpart", "other role ($)"], ["total", "end-to-end cost"]];

// List confirmed exclusions separately from assignments that still need evidence.
function unmatchedLines(pulls, arms) {
  const out = [];
  const outside = pulls.filter(p => p.excluded === true && !p.unverified);
  const none = pulls.filter(p => p.unverified || p.excluded !== true && !arms[p.kind]?.includes(p.group));
  if (outside.length) out.push("", `Outside the comparison: ${outside.map(p => `#${p.number}`).join(", ")}`);
  if (none.length) out.push("", `In neither group (no unambiguous model and effort match): ${none.map(p => `#${p.number}`).join(", ")}`);
  return out;
}

// Include follow-up even for older callers supplying only #2463's original measures.
// The optional map is keyed by PR number, independent of the host posts. The CLI has only host data.
// Callers supplying reviewer rows must reconcile the distinct misses separately, including later rounds.
export function armsPrint(title, pulls, arms, measures, decide, early, reconciled = new Map()) {
  const rows = pulls.map(p => ({ ...p, total: totalOf(p, reconciled.get(p.number)) }));
  const columns = new Map([...measures, ...FOLLOW_UP]), name = key => columns.get(key) ?? key;
  const of = (kind, group) => rows.filter(p => !p.unverified && p.kind === kind && p.group === group);
  const kinds = Object.keys(arms);
  const fmt = n => Number.isInteger(n) ? String(n) : n.toFixed(2);
  const out = [title, METHOD, `Means over observed PRs (counts in brackets). Require complete observations on both sides and lower role and end-to-end costs by the same interval test. Stop early for worse ${name(early)} after ${EARLY} measured cheaper PRs.`,
    "Other role is review for builders and build for reviewers. An end-to-end total requires independent evidence of complete, disjoint costs including retries, handoffs, coordination and corrections. Host posts alone leave it unknown.",
    "Only original primary reviews posted by merge identify reviewers. PR descriptions and corrections reflect the current reading.",
    ...(kinds.includes("reviews") ? ["Codex blockers may overlap the primary’s findings. Misses require separate evidence including later rounds."] : []),
    "PRs sharing a task or worker may be correlated. These intervals assume independence and can understate uncertainty.",
    "Unlinked bugs or corrections leave their counts unknown for earlier merges. Follow-up and task mix may differ. Missing evidence is shown as a dash.", ""];
  out.push(grid([["", "pull requests", ...columns.values()], ...kinds.flatMap(kind => arms[kind].map(group => { const ps = of(kind, group);
    return [`${kind}, ${group}`, String(ps.length), ...[...columns.keys()].map(key => { const v = values(ps, key); return v.length ? `${fmt(mean(v))} (${v.length})` : "-"; })]; }))]));
  for (const kind of kinds) {
    const [cheap, dear] = arms[kind], a = of(kind, cheap), b = of(kind, dear);
    const stop = kind === "reviews" ? "missed" : "blocking";
    const required = kind === "reviews" ? [stop] : ["findings", stop];
    const quality = [...new Set([...decide, ...required, "rounds", "bugs", "corrections"])];
    const said = Object.fromEntries(quality.map(key => [key, compare(a, b, key)]));
    const costs = { dollars: compare(a, b, "dollars", lowerOf), total: compare(a, b, "total", lowerOf) };
    const unverified = rows.some(p => p.kind == null || p.kind === kind && (p.unverified || !arms[kind].includes(p.group) && p.excluded !== true));
    const state = stateOf(arms[kind], a, b, said, costs, name, stop, unverified);
    const bounds = [...a, ...b].some(p => p.bound) ? " (price bounds)" : "";
    out.push(`- ${kind}, ${cheap} against ${dear}: ${quality.map(key => `${name(key)} ${said[key]}`).join("; ")}; role cost ${costs.dollars}${bounds}; end-to-end cost ${costs.total}. ${state}`);
  }
  out.push(...unmatchedLines(pulls, arms));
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
const plainMerge = (m, of, kind) => plain(pathsOf(m), [setAt(m.sha, of), setAt(`${m.sha}^1`, of)], kind);

// One merged pull request `m` as an arm reads it, or null where it is of no kind of the arms; `read` is readAll's.
export function builderRow(m, read, prices, changed = changedAt, eligible = plainMerge) {
  const body = read.bodies.get(m.number);
  // A disputed classification or unread workflow cannot fill a group or be silently excluded.
  const kind = typeof body === "string" && body.trim()
    ? cheaperKind(body, read.bugSet, changed(m), () => true, read.coverage?.disputedBugs) : undefined;
  if (kind === null) return null;
  const included = eligible(m, kind === "scripts" ? powerOf : ordinaryPower, kind ?? null);
  if (included === false) return null;
  if (kind === undefined) return { number: m.number, kind: null, group: null };
  const { model, effort, codex } = builderEvidence(body);
  const group = armGroupOf(model, effort, ARMS[kind]);
  const excluded = codex || excludedBuilder(model, effort, ARMS[kind]);
  if (!included) return { number: m.number, kind, group: null, excluded };
  const { reviews: _reviews, cost, ...measures } = measuresOf(m, read);
  const [comments, , owner] = read.of(m);
  const review = reviewsOf(comments, owner, m.when);
  return { number: m.number, kind, group, excluded,
    ...measures, ...armCosts(cost, review.cost, prices, sideOf(group, ARMS[kind])) };
}
export function reviewerRow(m, read, prices, eligible = plainMerge) {
  if (!eligible(m, setOf)) return null;
  const [comments, , owner] = read.of(m), { reviews, rounds, bugs, corrections, cost: build } = measuresOf(m, read);
  const { group: named, cost, unverified } = reviewsOf(comments, owner, m.when);
  const group = named && REVIEWER_ARM.reviews.includes(named) ? named : null;
  return { number: m.number, kind: "reviews", group, unverified, excluded: named !== null && group === null,
    missed: null, codexBlocking: codexBlocking(reviews), rounds, bugs, corrections,
    ...armCosts(cost, build, prices, sideOf(group, REVIEWER_ARM.reviews)), answers: cost?.answers ?? null, out: cost?.out ?? null, into: cost?.into ?? null };
}

const COST = [["dollars", "dollars"], ["answers", "answers"], ["out", "output tokens"], ["into", "tokens carried in"]];

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const { reviewers, since, by, prices } = options(args, fail), read = readAll(since, by, fail);
  const rows = read.merged.map(m => (reviewers ? reviewerRow : builderRow)(m, read, prices)).filter(Boolean);
  console.log(reviewers
    ? armsPrint(`The reviewers' arm of #2463 in ${read.repo}, from ${since}: Sonnet against Opus on PRs changing no rule text or code with power. Only one review session on one head, as posted by merge, supplies a cost estimate.`,
      rows, REVIEWER_ARM, [["missed", "blocking findings missed"], ["codexBlocking", "Codex blockers"], ["rounds", "rounds"], ["bugs", "bugs that reached main"], ...COST], ["missed", "rounds", "bugs"], "missed")
    : armsPrint(`The builders' arms of #2463 in ${read.repo}, from ${since}: bug fixes and reworks of tests, Haiku against Sonnet; scripts, checks and records, Sonnet against Opus. Costs are estimates from reported PR shares.`,
      rows, ARMS, [["findings", "findings"], ["blocking", "blocking findings"], ["rounds", "rounds"], ["bugs", "bugs that reached main"], ...COST], ["findings", "blocking", "rounds", "bugs"], "blocking"));
}

if (started(import.meta.url)) main(process.argv.slice(2));
