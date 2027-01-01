// The trials of #767 (the core's AGENTS.md, "A bug fix and a rework of tests are built on Sonnet"): of the pull
// requests merged from --since on (by default 18 November 2026), those whose work is a bug fix or a rework of tests, by
// who built them, with what review-record.mjs, beside this file, reads of each. A pull request's
//   kind      is "bug fix" where a line of its description says "Fixes #n" (or Closes, Resolves) of an issue labelled
//             `bug`, else "tests" where more than half of the lines it changes lie under tests/; a line "Trial kind:
//             bug fix", "tests" or "neither" in its description overrides what was read;
//   model     is the one of Sonnet and Opus its opening builder declaration names (a Sonnet builder's says so:
//             tools/claude.md, "Who to call"), else a single family on its validated PR share (#1051), else unknown;
//   effort    is the effort that same declaration names. An observation outside the comparison is listed
//             in neither group.
// The groups set against each other: Sonnet and Opus, or with --effort Sonnet at medium and Sonnet at high. For each
// kind and group it prints the pull requests and the mean, per pull request, of the findings its reviews raised
// (blocking and other, of review-record.mjs's five; a pull request with a review that ran and whose count was not read
// is left out of it), the blocking ones among them, its rounds of review, the bugs tied to it that reached `main` all
// the same, linked post-merge correction records and what it cost (core-cost.mjs, priced: only historical PR shares estimate answers, output
// and tokens carried in), each
// over the pull requests it could be read for. Then, for each kind, on findings, rounds and bugs alone, whether the
// first group comes out worse than the second: its mean above the other's by more than twice the standard error of
// the difference. The bug fixes' verdicts decided the first trial, since tests were Sonnet's already; in the second,
// each kind's verdicts decided its own lane. For its start and verdicts see archive/instructions/issue-767.4.md.
// --through includes the named merge on the default branch's first-parent line and excludes all later merges.
// It reads; it writes nothing. Git, gh, Node's own modules and the core's
// installed Markdown reader for declarations with emphasis.
//
//   node core/scripts/builder-trial.mjs [--since YYYY-MM-DD] [--effort --since YYYY-MM-DD] [--through SHA] [--owner login]
//
// #2463's arms, which read each pull request as these trials do: cheaper-trial.mjs, beside this file.
import { DAY, grid, priced, reading, readings } from "./core-cost.mjs";
import { FIVE, broughtBy, bugs, findingsOf, followUp, gather, latestLink, reviewEvents } from "./review-record.mjs";
import { kindOf as correctionKind, same } from "./outcomes.mjs";
import { reviewCounts } from "./review-comments.mjs";
import { commitOf, roundHeads } from "./review-rounds.mjs";
import { correctionEvidence } from "./usage-attempts.mjs";
import { aCommit } from "./guards.mjs";
import { markdownSource } from "./markdown.mjs";
import { linesOf } from "./pr-head.mjs";
import { installed, loadSync } from "./packages.mjs";
import { timeOf } from "./moment.mjs";
import { started } from "./started.mjs";
import { pages } from "./stand-in-record.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

export const SINCE = "2026-11-18", WANTED = 20;
export const KINDS = ["bug fix", "tests"], BUILDERS = ["Sonnet", "Opus"];
export const GROUPS = { model: ["Sonnet", "Opus"], effort: ["Sonnet at medium", "Sonnet at high"] };
const MEASURES = [["findings", "findings"], ["blocking", "of them blocking"], ["rounds", "rounds"], ["bugs", "bugs that reached main"],
  ["corrections", "linked corrections"], ["answers", "answers"], ["out", "output tokens"], ["into", "tokens carried in"]];
const DECIDE = ["findings", "rounds", "bugs"]; // (#767, point 3; the cost is given beside them, and decides nothing)

export const lines = body => String(body ?? "").replaceAll("\r", "").split("\n");

// The blocking points of a pull request's reviews (review-record.mjs's perPull, its reviews each counted once: FIVE),
// null where a review that ran was not read for them, since an unknown is never counted as none; all its findings,
// blocking and other: review-record.mjs's findingsOf.
export const blockingOf = reviews => !FIVE.some(key => reviews[key].got)
  || FIVE.some(key => reviews[key].blocked === "unread") ? null : FIVE.reduce((s, key) => s + reviews[key].points, 0);

// The group a pull request (with its model and effort) stands in, of GROUPS' `mode`, or null where it stands in none.
export function groupOf(p, mode) {
  return GROUPS[mode].find(group => {
    if (mode === "model") return group === p.model;
    const [model, effort] = group.split(" at ");
    return model === p.model && effort === p.effort;
  }) ?? null;
}

// A session may span several builders. Only the validated share can supply a family.
export const familiesOf = body => reading(body)?.own?.families ?? null;

// Both trials use the same family and effort evidence from the opening declaration.
export const MODELS = ["Haiku", "Sonnet", "Opus", "Fable"];
const role = new RegExp(`^(?:Builder:|Built by |(?:${MODELS.join("|")}|Claude Code|Codex) builder\\b)`, "iu");
const ambiguous = Object.freeze({ model: null, effort: null, codex: false });

// Earlier builders named the assignment beside the issue number or the session.
function assignment(text) {
  const issue = /^(?:Fixes|Closes|Resolves|Builds|Part of|From a builder session, on) #[1-9]\d{0,8}(?: \((?:a (?:rule )?)?([^()]+)\)|, (on .+))$/iu.exec(text);
  if (issue) return issue[1] ?? issue[2];
  const session = /^Built by a builder session on ([a-z]+ at [a-z]+)(?:, started by the orchestrator, for #[1-9]\d{0,8})?$/iu.exec(text);
  return session?.[1] ?? text.replace(/^([a-z]+) built it, at /iu, "$1 at ");
}

function declaration(text) {
  // A named tool identifies an outside builder without giving its effective settings.
  if (/^(?:Builder: Codex(?:, requested [^,]+)?|Codex builder(?: `[A-Za-z0-9_-]{1,40}`)?|Built by Codex)$/u.test(text)) return { ...ambiguous, codex: true };
  const match = /^(?:(?:Built by|Built on|Builder:|on|builder on) )?([a-z]+)(?: builder(?: session)?| built this(?: PR)?)?(?: at (low|medium|high|xhigh|max))?$/iu.exec(text);
  if (!match) return null;
  const effort = match[2]?.toLowerCase() ?? null;
  if (/^Built at /iu.test(text)) return { model: null, effort, codex: false };
  const model = MODELS.find(name => name.toLowerCase() === match[1].toLowerCase());
  return model ? { model, effort, codex: false } : null;
}

const partsOf = text => text.trim().replace(/[ \t]+/gu, " ").split(/\.(?: |$)|, (?=Builder:|Built (?:at|by|on) )/iu).map(assignment);

// Only emphasis can be removed from a claim. Retain the spelling of code,
// examples, links and escaped marks so they cannot become declarations.
const unstyled = tokens => tokens.map(t => t.type === "strong" || t.type === "em" ? unstyled(t.tokens) : t.raw).join("");
function claimsOf(visible) {
  const text = visible.map(line => line.text);
  const heading = /^ {0,3}#{1,6}\s+/u;
  const styled = line => /[*_]/u.test(line.prose) || heading.test(line.prose);
  if (!visible.some(styled)) return text;
  if (!installed("marked", { install: false })) {
    // Without the lexer only paired marks around whole words can confirm
    // a plain opening. Removing other marks can suggest a claim, never
    // prove one: underscores inside a name can be literal.
    const possible = visible.map((line, i) => {
      if (!styled(line)) return line.text;
      const title = heading.test(line.text) ? line.text.replace(heading, "").trimEnd().replace(/[ \t]#+$/u, "") : line.text;
      const plain = title.replace(/(?<!\S)(\*{1,3}|_{1,3})(?!\s)([^*_]+)(?<!\s)\1(?=[.,:\s]|$)/gu, "$2");
      if (i && !/[*_]/u.test(plain)) return plain;
      const parts = partsOf(plain.replace(/[*_]/gu, ""));
      return parts.some(p => role.test(p) || declaration(p)) ? null : line.text;
    });
    return possible.includes(null) ? null : possible;
  }
  // A single span can cover several statements. Preserve gaps for omitted
  // quotes and code, then recover the individual lines after reading emphasis.
  const source = [];
  for (const line of visible) source[line.at - 1] = line.text;
  try {
    const blocks = loadSync("marked").Lexer.lex(markdownSource(source.join("\n")));
    return blocks.flatMap(block => lines(block.type === "paragraph" || block.type === "heading" ? unstyled(block.tokens) : block.raw));
  } catch { return null; }
}

// Keep the opening's place even if it is a quote or code. The one code span
// a declaration can use is a builder's name. A comma can introduce another role.
function statements(body) {
  const first = lines(body).findIndex(line => line.trim()) + 1;
  const visible = linesOf(body, span => /^`[A-Za-z0-9_-]{1,40}`$/u.test(span))
    .filter(({ prose, text }) => prose.trim() && !/^ {0,3}(?:\t| {4})/u.test(text));
  const claims = claimsOf(visible);
  if (!claims) return null;
  const parts = claims.filter(line => line.trim()).flatMap(partsOf);
  if (visible[0]?.at !== first) parts.unshift("");
  return parts;
}

function opening(text, body) {
  const claim = declaration(text);
  if (claim?.model || claim?.codex) return claim;
  // A share can identify the family beside unrelated prose. It cannot
  // decide between alternatives such as "Opus or Sonnet".
  const choices = text.split(/ or /iu);
  if (role.test(text) || choices.length > 1 && choices.every(declaration)) return ambiguous;
  const family = familiesOf(body);
  return { model: MODELS.includes(family) ? family : null, effort: claim?.effort ?? null, codex: false };
}

// Only the opening assigns. Later claims can confirm or dispute the fields
// they name, never supply a missing model or effort.
export function builderEvidence(body) {
  const parts = statements(body);
  if (!parts) return ambiguous;
  const [first, ...rest] = parts, claim = opening(first, body);
  const others = rest.map(declaration);
  if (others.some((other, i) => !other && role.test(rest[i]))) return ambiguous;
  const all = [claim, ...others];
  const builders = new Set(all.map(c => c?.codex ? "Codex" : c?.model).filter(Boolean));
  const efforts = new Set(all.map(c => c?.effort).filter(Boolean));
  return builders.size > 1 || efforts.size > 1 ? ambiguous : claim;
}

export const effortOf = body => builderEvidence(body).effort;
export function builderOf(body, names = BUILDERS) {
  const { model } = builderEvidence(body);
  return names.includes(model) ? model : null;
}

// The kind of a pull request's work, from its description, the issues labelled `bug` (a Set of their numbers) and the
// lines it changes ({ tests, all }): "bug fix", "tests" or null.
// Undefined means the two listings disagree on a label needed for this choice.
export function kindOf(body, bugIssues, changed, disputedBugs = undefined) {
  const said = lines(body).map(l => /^Trial kind: (bug fix|tests|neither)\s*$/u.exec(l.trim())?.[1]).filter(Boolean).at(-1);
  if (said) return said === "neither" ? null : said;
  const fixes = lines(body).flatMap(l => [...l.matchAll(/\b(?:Fix(?:e[sd])?|Close[sd]?|Resolve[sd]?) #([1-9]\d{0,8})\b/giu)].map(m => Number(m[1])));
  if (fixes.some(n => bugIssues.has(n) && !disputedBugs?.has(n))) return "bug fix";
  if (fixes.some(n => disputedBugs?.has(n))) return undefined;
  return changed && changed.all > 0 && changed.tests * 2 > changed.all ? "tests" : null;
}

// The lines a merge changes, all and those under tests/, from `git diff --numstat` of its first parent.
export function changedOf(numstat) {
  const out = { tests: 0, all: 0 };
  for (const row of String(numstat).split("\n").filter(Boolean)) {
    const [add, del, file] = row.split("\t");
    if (!/^\d+$/.test(add) || !/^\d+$/.test(del)) continue; // (a binary file has no lines)
    const n = Number(add) + Number(del);
    out.all += n;
    if (file.startsWith("tests/")) out.tests += n;
  }
  return out;
}

export const mean = ns => ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null;
const variance = (ns, m) => ns.reduce((s, n) => s + (n - m) ** 2, 0) / (ns.length - 1);

// No positive loss agreed (#2043). Keep #767's approximate two-standard-error band for independent PR means.
// Its upper end must clear zero strictly. Identical samples (especially no observed rare events) prove no such gain.
const MAX_LOSS = 0;
export const METHOD = `Maximum acceptable quality loss: ${MAX_LOSS} per PR. Compare candidate minus control means ± twice the standard error (approximate, assumes independent comparable PRs). Harm if the lower end exceeds the margin. Require the upper end strictly below it and ${WANTED} or more observations each.`;

export function interval(a, b) {
  if (a.length < 2 || b.length < 2 || ![...a, ...b].every(n => Number.isFinite(n) && n >= 0)) return null;
  const first = mean(a), second = mean(b);
  const diff = first - second, width = 2 * Math.sqrt(variance(a, first) / a.length + variance(b, second) / b.length);
  // Summation order alone can put an endpoint just across the margin. Treat that uncertainty symmetrically.
  const roundoff = Number.EPSILON * (a.length + b.length) * Math.max(first, second, width);
  const endpoint = n => Math.abs(n) <= roundoff ? 0 : n;
  return { diff, low: endpoint(diff - width), high: endpoint(diff + width) };
}

const harm = diff => `worse, by ${diff.toFixed(2)} a pull request`;
export function verdict(candidate, control) {
  const band = interval(candidate, control);
  if (!band) return "inconclusive (too few to tell)";
  if (band.low > MAX_LOSS) return harm(band.diff);
  if (band.high < MAX_LOSS && Math.min(candidate.length, control.length) >= WANTED) return "no worse";
  return "inconclusive";
}

export const values = (ps, key) => ps.map(p => p[key]).filter(v => Number.isFinite(v) && v >= 0);

// A subset can warn of harm, never establish a gain for the arm.
export function compare(a, b, key, assess = verdict) {
  const x = values(a, key), y = values(b, key), observed = assess(x, y);
  if (!x.length || !y.length || x.length === a.length && y.length === b.length) return observed;
  return observed.startsWith("worse") ? observed + " (partial evidence)" : "inconclusive (partial evidence)";
}

// Reproduce the settled readings of #767, never used to decide a new arm.
function historical(a, b) {
  const band = interval(a, b);
  if (!band) return "too few to tell";
  return band.low > 0 ? harm(band.diff) : "no worse within noise";
}

// The printout, from `pulls` as { number, kind, group, findings, blocking, rounds, bugs, answers, out, into } (a measure
// null where it was not read), for GROUPS' `mode`.
export function print(repo, since, pulls, mode = "model") {
  const groups = GROUPS[mode], [first, second] = groups;
  const fmt = n => n === null ? "-" : Number.isInteger(n) ? String(n) : n.toFixed(1);
  const of = (kind, group) => pulls.filter(p => p.kind === kind && p.group === group);
  // (the twenty the trial waits for: Sonnet's in the first, those of both efforts together in the second)
  const inTrial = p => groups.includes(p.group);
  const built = pulls.filter(p => mode === "effort" ? inTrial(p) : p.group === first), unmatched = pulls.filter(p => !inTrial(p));
  const out = [`The ${mode === "effort" ? "second trial of #767, of effort alone" : "trial of #767"} in ${repo}, from ${since}: bug fixes and reworks of tests, by who built them. ${mode === "effort" ? `${first} and ${second.replace(/^Sonnet /u, "")}` : first} built ${built.length} of the ${WANTED} the trial waits for, ${built.filter(p => p.kind === "bug fix").length} of them bug fixes.`,
    "Means over PRs with evidence (sample size in brackets). Token and answer estimates use reported PR shares only.", ""];
  out.push(grid([["", "pull requests", ...MEASURES.map(([, name]) => name)],
    ...KINDS.flatMap(kind => [first, second].map(group => { const ps = of(kind, group);
      return [`${kind}, ${group}`, String(ps.length), ...MEASURES.map(([key]) => { const v = values(ps, key); return v.length ? `${fmt(mean(v))} (${v.length})` : "-"; })]; }))]));
  out.push("", `Historical criterion of #767. ${first} against ${second}, kind by kind: a measure is worse where ${first}'s mean is above ${second}'s by more than twice the standard error of the difference.`);
  for (const kind of KINDS) out.push(`- ${kind}: ${DECIDE.map(key => `${MEASURES.find(([k]) => k === key)[1]} ${historical(values(of(kind, first), key), values(of(kind, second), key))}`).join("; ")}`);
  out.push("“No worse within noise” only meant harm was not detected. Linked corrections reflect the current reading. Unlinked bugs and corrections leave their counts unknown for earlier merges. PR shares leave end-to-end cost unknown, so a new recommendation is inconclusive (#2043).", METHOD);
  for (const kind of KINDS) {
    const a = of(kind, first), b = of(kind, second);
    out.push(`- Current test, ${kind}: ${[...DECIDE, "corrections"].map(key => `${key} ${compare(a, b, key)}`).join("; ")}`);
  }
  if (unmatched.length) out.push("", `In neither group (${mode === "effort" ? `no match for ${first} or ${second}` : "no first line naming Sonnet or Opus, nor a valid PR share naming one alone"}): ${unmatched.map(p => `#${p.number}`).join(", ")}`);
  return out.join("\n");
}

// The options given: { mode, since, by }; `fail` is called with what is wrong.
function options(args, fail) {
  const value = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const mode = args.includes("--effort") ? "effort" : "model", since = value("--since") ?? (mode === "effort" ? null : SINCE), by = value("--owner");
  if (!DAY.test(since ?? "")) fail(`--since takes a day, YYYY-MM-DD${mode === "effort" ? ", the one the second trial started on" : ""}`);
  if (args.includes("--owner") && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(by ?? "")) fail("--owner needs the owner's account after it");
  return { mode, since, by };
}

// The lines merge `m` changes (changedOf), and what the trials measure of it, with `read` (readAll's): its reviews
// (perPull's) and what it took (priced's, or null), its findings, blocking ones, rounds, bugs tied to it, and cost.
export const changedAt = m => changedOf(gitExec(["diff", "--numstat", "--no-renames", `${m.sha}^1`, m.sha], { encoding: "utf8" }));
export function measuresOf(m, read) {
  const given = read.of(m), { reviews, incomplete, unplaced } = reviewCounts(...given), cost = read.took.get(m.number) ?? null;
  const blocking = incomplete ? null : blockingOf(reviews), findings = blocking === null ? null : findingsOf(reviews);
  const rounds = unplaced ? null : measuredRounds(reviewEvents(...given), m, read);
  return { reviews, cost, findings, blocking, rounds,
    bugs: read.tied.has(m.number) ? read.tied.get(m.number) : 0, corrections: read.corrections?.get(m.number) ?? null, answers: cost?.answers ?? null, out: cost?.out ?? null, into: cost?.into ?? null };
}

// Compare the host graph with the merge's own history. A squash retains no
// branch edges, so only its boundary with main can be independently checked.
function checkedCommits(text, merge, commits) {
  if (typeof text !== "string") return null;
  const rows = text.trim().split("\n").map(line => line.split(" "));
  const parents = rows.find(([, sha]) => sha === merge)?.slice(2);
  if (!parents?.every(aCommit) || rows.some(([at]) => timeOf(at) === null)) return null;
  if (parents.length === 1) return rows.length === 1 ? commits : null;
  if (parents.length !== 2 || parents[1] !== commits.at(-1).sha || rows.length !== commits.length + 1) return null;
  const times = new Map(rows.map(([at, ...edge]) => [edge.join(" "), at]));
  const checked = commits.map(c => ({ ...c, at: times.get([c.sha, ...c.parents.map(p => p.sha)].join(" ")) }));
  return checked.every(c => c.sha !== merge && c.at) ? checked : null;
}

// Include every unlisted parent. Anything outside pre-merge main adds an
// unexpected row. Allow room for the merge and an extra row beyond the cap.
function historyOf({ sha }, parents) {
  if (!aCommit(sha)) return null;
  const input = parents.map(p => p + "^{commit}").concat(sha, `^${sha}^1`, "").join("\n");
  try {
    return gitExec(["--no-replace-objects", "rev-list", "--format=%cI %H %P", "--no-commit-header", "--max-count=251", "--stdin"], {
      input, encoding: "utf8", stdio: "pipe", timeout: 5000, maxBuffer: 65536,
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
    });
  } catch { return null; }
}

// GitHub may cut a list at 250 commits. Start at the independently listed tip and
// walk back to main. Missing interior commits and cycles cannot establish a round.
function boundary(commits, tip) {
  if (!Array.isArray(commits) || !commits.length || commits.length >= 250 || commits.at(-1)?.sha !== tip) return null;
  const ancestors = new Set([tip]), listed = new Set();
  for (const c of commits.toReversed()) {
    if (!aCommit(c?.sha) || !ancestors.delete(c.sha) || timeOf(c.at) === null || !Array.isArray(c.parents) || !c.parents.length) return null;
    if (new Set(c.parents.map(p => p?.sha)).size !== c.parents.length) return null;
    listed.add(c.sha);
    for (const p of c.parents) {
      if (!aCommit(p?.sha) || listed.has(p.sha)) return null;
      ancestors.add(p.sha);
    }
  }
  return [...ancestors];
}

// An omitted named head must not fall back to another commit by date.
function measuredRounds(events, m, read) {
  if (!events.length) return null;
  const commits = read.commitsOf(m.number), parents = boundary(commits, read.heads?.get(m.number));
  if (!parents) return null;
  const proof = (read.inBase ?? historyOf)(m, parents, commits);
  const checked = proof === true ? commits : checkedCommits(proof, m.sha, commits);
  if (!checked || events.some(e => e.sha != null ? !commitOf(checked, e.sha) : timeOf(e.at) === null)) return null;
  const heads = roundHeads(events, checked);
  return heads.flatMap(h => h.events).length === events.length ? heads.length : null;
}

// One merged pull request `m` as the trial reads it, or null where it is of neither kind.
function trialRow(m, mode, read) {
  const body = read.bodies.get(m.number) ?? "", kind = kindOf(body, read.bugSet, changedAt(m), read.coverage?.disputedBugs);
  if (kind === undefined) return { number: m.number, kind: null, group: null };
  if (!kind) return null;
  const { reviews: _reviews, cost: _cost, ...measures } = measuresOf(m, read);
  return { number: m.number, kind, group: groupOf(builderEvidence(body), mode), ...measures };
}

// Count the same linked post-merge records as the outcomes report, not raw comments.
// An unread or disputed thread could belong to either group. No attribution is safer than a false zero.
export function correctionCounts({ merged, correctionIssues, issueComments, owner }) {
  if (!correctionIssues) return null;
  // A note may inherit an issue link only when the owner supplied that link.
  const issues = correctionIssues.map(i => same(i.user?.login, owner) ? i : { ...i, body: null });
  // The shared reader takes the last explicit link. Pass the full listing,
  // preserving identity checks, in chronological order even across pages.
  const notes = issueComments.toSorted((a, b) => (timeOf(a.at) ?? 0) - (timeOf(b.at) ?? 0));
  const { records, invalidOrConflicting } = correctionEvidence(issues, notes, owner);
  if (invalidOrConflicting) return null;
  const byIssue = Map.groupBy(notes.filter(c => same(c.login, owner)), c => c.issue);
  const unresolved = [];
  for (const [number, [issue]] of Map.groupBy(issues, i => i.number)) {
    const replies = byIssue.get(number) ?? [];
    // Only records that actually need a disputed fallback make earlier
    // counts unknown. Explicit links on the filing or a note still stand.
    if (broughtBy(issue.body) !== null || latestLink(replies, { correction: true }) !== null || !replies.some(c => broughtBy(c.body) !== null)) continue;
    if (same(issue.user?.login, owner)) unresolved.push({ at: issue.created_at, pull: null });
    for (const c of replies) {
      if (correctionKind(c.body) && broughtBy(c.body) === null) unresolved.push({ at: c.at, pull: null });
    }
  }
  return followUp(new Map(merged.map(m => [m.number, m])), [...records, ...unresolved]);
}

// What a trial reads of every merged pull request from --since on: gather's answer, the descriptions, what each took
// (core-cost.mjs's priced), and the bugs labelled and those tied to each.
export function readAll(since, by, fail) {
  const g = gather(since, by, fail, true);
  const rows = pages(`repos/${g.repo}/pulls?state=all&sort=created&direction=desc`, ".[] | [.number, (.head.repo.full_name // \"\"), (.body // \"\"), .head.sha] | @json");
  const bodies = new Map(), pulls = readings(rows, g.repo, Math.min(...g.merged.map(m => m.number)));
  const heads = new Map();
  for (const [number, , , head] of rows) heads.set(number, heads.has(number) && heads.get(number) !== head ? null : head);
  const corrections = correctionCounts(g);
  if (!corrections) console.warn("Linked corrections unknown. Check the correction listing and comment history for missing or conflicting records.");
  return { ...g, bodies, heads, corrections, took: priced(pulls, undefined, bodies),
    bugSet: new Set(g.labelled.map(b => b.number)), tied: bugs(g.issues, g.issueComments, new Map(g.merged.map(m => [m.number, m])), g.owner, true, g.coverage).byPull };
}

// gather keeps git log's newest-first order, even for several merges on the same day.
export function trialMerges(merged, args, fail) {
  const flag = args.indexOf("--through");
  if (flag < 0) return merged;
  const end = merged.findIndex(m => m.sha === args[flag + 1]);
  if (end < 0) return fail("--through needs the full SHA of a first-parent merge in the range from --since");
  return merged.slice(end);
}

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const { mode, since, by } = options(args, fail), read = readAll(since, by, fail);
  const merged = trialMerges(read.merged, args, fail);
  console.log(print(read.repo, since, merged.map(m => trialRow(m, mode, read)).filter(Boolean), mode));
}

if (started(import.meta.url)) main(process.argv.slice(2));
