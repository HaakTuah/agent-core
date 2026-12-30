// What the reviews find, beside what the core costs (core-changes/releases.md of the core, "The core is measured as a feature is"):
// run in a project's clone, it reads the pull requests merged into the default branch as core-cost.mjs does (sync,
// upkeep, update, own) and, from GitHub (gh, page by page), every comment on the repository's issues and pull requests
// and the issues labelled `bug`, and counts for each kind of pull request, in five reviews, which got the review, in how
// many it blocked, how many blocking points it raised and how many other points:
//   Codex's code review      its own account (`chatgpt-codex-connector[bot]`, a Bot): a top-level inline comment with a
//                            P-badge and no security marker is a find; P0 and P1 block (roles/shared/review-guidelines.md),
//                            P2 and P3 count as other points; it ran where its summary (scripts/review-codex.mjs
//                            `codexState`; perPull, review-comments.mjs) says completed, or a receipt or a find of it is there
//   Codex's security review  the same, for the finds that open with its security marker
//   posted reviews           comments of the owner's account (--owner, else the repository's account: floor rule 4)
//                            whose first line opens "Security review:", "Code review:" or "Design check:"; a security
//                            review posted is the second one, beside Codex's. Its points are read only from the lines
//                            of its form (tasks/reviews.md, "What a posted review declares"; #299): the blocking ones
//                            from a line that opens with "Blocking findings: N." (N points), or "No blocking finding.",
//                            "No finding.", "Nothing blocks." or "Blocking: none." (none), the others from one that
//                            opens with "Other findings: M." or "No other finding." ("No finding." too), with or
//                            without ** round it; a comment without the line, or whose lines disagree, is not read for
//                            it, and is never counted as none; nor is one that names, in a code span, no file its pull
//                            request changed by its merge (showsRead, review-comments.mjs), where it was posted once the
//                            rule that asks it stood in this clone (shownSince, below; tasks/reviews.md, "A review
//                            that read nothing is not one that found nothing"; #2386).
//                            A "Security review: none needed" is a note, not a review.
//                            A posted code review is counted again by its stance, from a line "Stance: adversarial." or
//                            "Stance: regular." (stanceOf, review-comments.mjs; #397), and one with neither in neither row.
// A review that was not read is said so ("not read"); it is never added as a zero. It also lists the pull requests whose
// second security review blocked where Codex's own found no blocking point, and counts the bugs that reached `main`
// all the same: a bug counts against a pull request only where the owner's account filed it, and a line "Brought in by:
// #N" (the bug form's last line) stands in its body or in a comment of the owner's account (the newest wins), N is a
// pull request that was read and merged before the bug was filed; any other bug is not read, never none. No prose is
// guessed at. It lists each rule the findings of two pull requests or more name, on their line "Rule:" (rulesNamed,
// review-comments.mjs), and the findings by the reviewer's job their line "Job:" names, with each named a missing check on
// a rule that stands, by its pull request (#1120; jobsNamed, review-comments.mjs). Last it counts the rounds of review each pull request took (#477; review-rounds.mjs, beside this file), from
// the head each review was asked or posted on (reviewEvents, review-comments.mjs) and the pull request's commits, read for those it
// counts, the last 30 merged and, given --since, the 30 merged before it, and how often the host's checks failed on a
// head of the last 30 counted that was then changed (#900; review-checks.mjs, beside this file). It reads; it writes nothing and changes
// nothing. Git, gh and Node's own modules.
//
//   node core/scripts/review-record.mjs [--since YYYY-MM-DD] [--owner login]
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import { timeOf } from "./moment.mjs";
import { DAY, grid, mergedPulls, repoOf, rulesFor } from "./core-cost.mjs";
import { recordLogin } from "./guards.mjs";
import { codexs } from "./review-codex.mjs";
import { JOBS, broughtBy, codexFind, jobsNamed, perPull, reviewEvents, ruleOf, rulesNamed } from "./review-comments.mjs";
import { checksLines, checksRead, runsReader } from "./review-checks.mjs";
import { roundsLines, roundsOf, wanted } from "./review-rounds.mjs";
import { started } from "./started.mjs";
import { HERE, realFiles, regular } from "./reading.mjs";
import { HIDDEN, filesWithHidden } from "./hidden.mjs";
import { coreItself } from "./core-path.mjs";
import { ROOT, rules, rulesWithHidden } from "./rules.mjs";
import { pages } from "./stand-in-record.mjs";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

// (how a comment is read as a review stands in review-comments.mjs; the names stay importable from here)
export { blockingOf, broughtBy, codexFind, firstLine, jobsIn, jobsNamed, otherOf, perPull, postedKind, reviewEvents, ruleOf, rulesIn, rulesNamed, scoreOf, stanceOf } from "./review-comments.mjs";

export const REVIEWS = [
  ["codexCode", "Codex's code review"], ["postedCode", "Code review posted (the next reviewer's or the revision's)"],
  ["postedAdversarial", "of those, its stance adversarial"], ["postedRegular", "of those, its stance regular"],
  ["codexSecurity", "Codex's security review"], ["postedSecurity", "Security review posted (the second)"],
  ["postedDesign", "Design check posted"],
];
export const KINDS = ["own", "upkeep", "sync", "update"];
// The reviews counted, each once: the rows of the posted code review by its stance are of that review, so they are
// left out, and any review added to REVIEWS is counted. All the findings of a pull request's reviews (perPull's
// answer), blocking and other, or null where a review that ran was not read for them, an unknown never counted as none:
// what builder-trial.mjs and the count by job (jobLines) read.
const BY_STANCE = ["postedAdversarial", "postedRegular"];
export const FIVE = REVIEWS.map(([key]) => key).filter(key => !BY_STANCE.includes(key));
export const findingsOf = reviews => FIVE.some(key => reviews[key].blocked === "unread" || reviews[key].otherUnread) ? null
  : FIVE.reduce((s, key) => s + reviews[key].points + reviews[key].other, 0);

// The rules the findings of two pull requests or more name, from `pulls` as { number, when, rules } (rulesNamed's
// answer), each as { rule, pulls }, the most named first: those alone that a pull request merged on or after `since`
// (a day, YYYY-MM-DD) named, where one is given, so that a month's report lists only what came up again in it.
export function foundTwice(pulls, since = null) {
  const by = new Map(), from = since ? Date.parse(`${since}T00:00:00Z`) : null;
  for (const p of pulls) for (const rule of new Set(p.rules ?? [])) by.set(rule, [...(by.get(rule) ?? []), p]);
  return [...by].filter(([, ps]) => ps.length > 1 && (from === null || ps.some(p => Date.parse(p.when) >= from)))
    .map(([rule, ps]) => ({ rule, pulls: ps.map(p => p.number).sort((a, b) => a - b) }))
    .sort((a, b) => b.pulls.length - a.pulls.length || a.rule.localeCompare(b.rule));
}

// The rules that stand, keyed as ruleOf keys a finding's line: those of the floor, the roles and the modules of the core
// at `core` (rules.mjs), and those of the AGENTS.md and SECURITY.md at the root of the project at `project`, its own,
// with, in the core's own repository, the files of core-changes/ beside its AGENTS.md (#1202), read as rules.mjs reads
// them, each with its part in the hidden place there (hidden.mjs; rules.mjs, rulesWithHidden); null where they cannot be read.
export function standing(core = ROOT, project = process.cwd()) {
  try {
    const itself = coreItself(project), hiddenOf = f => (itself ? regular(project, `${HIDDEN}/${f}`) : null);
    const read = (f, text) => rulesWithHidden(f, typeof text === "string" ? text : null, hiddenOf(f));
    const own = ["AGENTS.md", "SECURITY.md"].filter(f => fs.existsSync(path.join(project, f)))
      .flatMap(f => read(f, readOwn(path.join(project, f), { root: project })))
      .concat((itself ? filesWithHidden : realFiles)(project, HERE, new Set()).flatMap(f => read(`${HERE}/${f}`, regular(project, `${HERE}/${f}`) ?? "")));
    return new Set([...rules(core), ...own].map(r => ruleOf(r.key)));
  } catch { return null; }
}

// The counts by review and by kind of pull request, from `pulls` as { number, kind, reviews } (perPull's answer).
export function tally(pulls) {
  const t = {};
  for (const [key] of REVIEWS) {
    t[key] = Object.fromEntries(KINDS.map(k => [k, { merged: 0, got: 0, blocked: 0, unread: 0, points: 0, other: 0, otherUnread: 0 }]));
    for (const p of pulls) {
      const row = t[key][p.kind], r = p.reviews[key];
      row.merged++;
      if (!r.got) continue;
      row.got++;
      if (r.blocked === "yes") row.blocked++;
      if (r.blocked === "unread") row.unread++;
      if (r.otherUnread) row.otherUnread++;
      row.points += r.points; row.other += r.other;
    }
  }
  return t;
}

// The pull requests whose second security review blocked where Codex's read no blocking point (it ran, and was read).
export const secondFound = pulls => pulls.filter(p => p.reviews.codexSecurity.blocked === "no" && p.reviews.postedSecurity.blocked === "yes").map(p => p.number);

// Repeated pages may echo a record, but two versions of the same ID cannot establish an observation.
const identical = versions => versions.every(v => isDeepStrictEqual(versions[0], v));
const validId = id => Number.isSafeInteger(id) && id > 0;
const readable = body => typeof body === "string" && body.length <= 65_536;

function trialBugs(list, comments, coverage) {
  if (!coverage) {
    const index = issueIndex(list, new Set());
    for (const c of comments) index.visit(c, false);
    coverage = index.complete;
  }
  const records = [];
  const groups = Map.groupBy(list, b => b.number);
  // A later listing can name a dual-labelled filing omitted by the first.
  for (const [number, filing] of coverage.disputedBugs ?? []) if (!groups.has(number)) groups.set(number, [filing]);
  for (const [number, listed] of groups) {
    const first = listed[0], versions = coverage.conflicts?.get(number) ?? listed;
    if (!coverage.disputedBugs?.has(number) && validId(number) && identical(listed) && coverage(first) && (first.body === null || readable(first.body))) {
      records.push(first);
      continue;
    }
    // Without a reliable identity or attribution, any of these filings may be an unlinked bug.
    const sameFiler = versions.every(v => account(v.login) === account(first.login));
    for (const { login, at } of versions) records.push({ login: sameFiler ? login : null, at, body: null, number: null });
  }
  return records;
}

// Bug links need dates. A correction inherits a target if every possible
// newest link agrees, including undated replies. The record keeps its own date.
export function latestLink(posts, { correction = false } = {}) {
  let newest = -Infinity, pull = null, undated = null;
  for (const post of posts) {
    const n = broughtBy(post.body);
    if (n === null) continue;
    const at = timeOf(post.at);
    if (at === null) {
      if (!correction || undated !== null && n !== undated) return null;
      undated = n;
      continue;
    }
    if (at > newest) { newest = at; pull = n; }
    else if (at === newest && n !== pull) pull = null;
  }
  if (newest === -Infinity) return undated;
  return undated === null || undated === pull ? pull : null;
}

// The bugs, given as { number, at, login, body, comments } with the owner's comments on any issue as { issue, at, login, body }:
// how many the owner's account filed, which of them are tied to a merged pull request (the newest "Brought in by" of the
// bug's body and the owner's comments on it, naming a pull request that merged, `merged`: Map of number to
// { when, kind }, before the bug was filed), by the kind of that pull request, how many of the rest have no such line
// (`unlined`) and how many name no pull request read that merged before (`unmatched`), and how many other accounts filed;
// `byPull`, the bugs tied to each pull request, by its number. A trial needs coverage, including unknowns.
export function bugs(list, comments, merged, owner, trial = false, coverage = undefined) {
  const same = login => typeof login === "string" && login.toLowerCase() === owner.toLowerCase();
  const out = { filed: 0, tied: 0, byKind: Object.fromEntries(KINDS.map(k => [k, 0])), byPull: new Map(), unlined: 0, unmatched: 0, others: 0 };
  const records = [], notes = Map.groupBy(comments.filter(c => same(c.login)), c => String(c.issue));
  for (const b of trial ? trialBugs(list, comments, coverage) : list) {
    const replies = b.number === null ? [] : notes.get(String(b.number)) ?? [];
    if (trial && !recordLogin(b.login)) { records.push({ at: b.at, pull: null }); continue; }
    if (!same(b.login)) { out.others++; continue; }
    out.filed++;
    const named = latestLink([b, ...replies]);
    if (trial) records.push({ at: b.at, pull: named });
    if (named === null) { out.unlined++; continue; }
    const pull = merged.get(named);
    if (!pull || !(Date.parse(pull.when) < Date.parse(b.at))) { out.unmatched++; continue; }
    out.tied++; out.byKind[pull.kind]++; out.byPull.set(named, (out.byPull.get(named) ?? 0) + 1);
  }
  if (trial) out.byPull = followUp(merged, records);
  return out;
}

// A missing link can affect any earlier merge, but none on or after that filing.
export function followUp(merged, records) {
  const when = new Map([...merged].map(([n, m]) => [n, timeOf(m.when)]));
  const counts = new Map([...when].map(([n, time]) => [n, time === null ? null : 0]));
  let lastUnlinked = -Infinity;
  for (const { pull, at } of records) {
    const filed = timeOf(at);
    if (pull === null) lastUnlinked = Math.max(lastUnlinked, filed ?? Infinity);
    if (!when.has(pull) || counts.get(pull) === null) continue;
    if (filed === null) counts.set(pull, null);
    else if (filed > when.get(pull)) counts.set(pull, counts.get(pull) + 1);
  }
  for (const [number, time] of when) if (time < lastUnlinked) counts.set(number, null);
  return counts;
}

// The part on what was found twice: each rule that stands which two pull requests' findings name, and apart those that
// are no rule that stands (known as print takes it).
function twiceLines(pulls, since, twice, known) {
  const naming = pulls.filter(p => p.rules?.length).length;
  const stands = twice.filter(f => known?.has(f.rule)), not = twice.filter(f => !known?.has(f.rule));
  const listed = found => found.map(f => `- ${f.rule}: ${f.pulls.map(n => `#${n}`).join(", ")}`);
  return [`Found twice, a rule that stands which the findings of two pull requests or more name${since ? `, one of them merged from ${since}` : ""}: ${stands.length}${stands.length ? "" : " (none)"}`,
    ...listed(stands),
    ...(not.length ? [`Named twice but no rule that stands${known ? "" : " (the rules could not be read)"}, so no issue is filed for it: ${not.length}`, ...listed(not)] : []),
    `A finding names its rule on a line "Rule: <file>: <bold lead>" (the core's tasks/review-record.md, "A finding seen twice becomes a check"); one without it names none. Of the ${pulls.length} pull requests read, ${naming} have a finding that names one.`];
}

// The part on the reviewers' four jobs (roles/shared/review-guidelines.md, "A reviewer does four jobs"; #1120): the
// findings by the job their line "Job:" names, of those the reviews declare (findingsOf), from each pull request's
// `jobs` (jobsNamed's answer), a pull request whose findings are not read left out, its lines with those jobsNamed left
// out; then each pull request with a finding named a missing check, once, and the rules that stand its lines "Rule:" names,
// which the monthly state report files (the core's tasks/review-record.md, "A finding seen twice becomes a check"), and apart those naming none that stands
// (`known` as print takes it): a posted review's, which that session files as an idea, and
// Codex's, for which no issue is filed; where the rules could not be read, all of them on one line, nothing filed.
function jobLines(pulls, known) {
  const had = pulls.filter(p => p.jobs), read = had.filter(p => findingsOf(p.reviews) !== null), all = read.flatMap(p => p.jobs.jobs);
  const left = had.reduce((s, p) => s + p.jobs.unread + (read.includes(p) ? 0 : p.jobs.jobs.length), 0), none = all.filter(j => !j.job).length;
  const next = had.flatMap(p => p.jobs.jobs.filter(j => j.job === "next check").map(j => ({ number: p.number, from: j.from, rules: j.rules.filter(r => known?.has(r)) })));
  const once = list => [...new Map(list.map(n => [n.number, n])).values()], many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
  const rulesOf = new Map();
  for (const n of next) rulesOf.set(n.number, [...new Set([...(rulesOf.get(n.number) ?? []), ...n.rules])]);
  const stands = [...rulesOf].filter(([, rules]) => rules.length).map(([number, rules]) => ({ number, rules }));
  const idea = known ? once(next.filter(n => !n.rules.length && n.from === "posted")) : [], not = known ? once(next.filter(n => !n.rules.length && n.from !== "posted")) : [];
  return [`By job, the findings whose line "Job:" names one: ${JOBS.map(j => `${j} ${all.filter(x => x.job === j).length}`).join(", ")}; ${all.length - none} of the ${read.reduce((s, p) => s + findingsOf(p.reviews), 0)} findings the reviews declare${none ? `, and ${many(none, "line")} "Job:" naming none of the four` : ""}${left ? ` (${many(left, "line")} "Job:" left out, of a review whose counts were not read or past its count)` : ""}. One with no such line is counted under no job, never guessed.`,
    `Named a missing check on a rule that stands (tasks/review-record.md, "A finding named a missing check is filed as one found twice"): ${stands.length}${stands.length ? "" : " (none)"}`,
    ...stands.map(n => `- #${n.number}: ${n.rules.join("; ")}`),
    ...(idea.length ? [`Named a missing check but no rule that stands, by a posted review, so filed as an idea: ${idea.map(n => `#${n.number}`).join(", ")}`] : []),
    ...(not.length ? [`Named a missing check but no rule that stands, by Codex, so no issue is filed for it: ${not.map(n => `#${n.number}`).join(", ")}`] : []),
    ...(!known && next.length ? [`Named a missing check, but the rules could not be read, so nothing is filed for it until they are: ${once(next).map(n => `#${n.number}`).join(", ")}`] : [])];
}

// From when a posted review is read for the files it names (#2386): the moment the rule that asks it reached the clone,
// the committer's date of the oldest commit on the first-parent line of `tip` (the default branch's newest merge) that
// brought the rule's lead to a `tasks/reviews.md`, the core's own or a copy's wherever it stands. A review posted
// before it was asked to name no file, so a project that syncs the rule later is read from its own sync, and no day is
// written here. Null where no commit brought it or git cannot say: then no review is asked.
export const SHOWN_LEAD = "A review that read nothing is not one that found nothing";
export function shownSince(tip, git = gitExec) {
  if (!/^[0-9a-f]{40,64}$/u.test(tip ?? "")) return null;
  let log;
  try { log = String(git(["log", "--first-parent", "-m", "--format=%cI", `-S${SHOWN_LEAD}`, tip, "--", ":(glob)**/tasks/reviews.md"], { encoding: "utf8" })); } catch { return null; }
  const oldest = log.split("\n").map(l => l.trim()).filter(Boolean).at(-1);
  return oldest && Number.isFinite(Date.parse(oldest)) ? oldest : null;
}
// What perPull and its kin are given for one merged pull request: its comments, the owner, and for perPull alone the
// files it changed and the moment the rule reached the clone.
export const givenOf = (m, issueComments, inline, owner, shown) => [issueComments.filter(c => c.issue === m.number), inline.filter(c => c.pull === m.number), owner, m.files ?? null, shown];

// `known`: the rules that stand, as ruleOf keys them (standing, below), or null where they were not read; a rule found
// twice that is none of them is listed apart, for no issue is filed for it. `shown`: shownSince's moment, or null.
export function print(repo, since, pulls, t, bug, twice = [], known = null, shown = null) {
  const count = k => pulls.filter(p => p.kind === k).length;
  const out = [`The reviews in ${repo}, ${since ? `from ${since}` : "from the first merge read"}: ${pulls.length} merged pull requests (${KINDS.map(k => `${k} ${count(k)}`).join(", ")})`];
  out.push(`A point blocks where it is P0 or P1 (Codex) or declared in the form read (a posted review); a posted review in any other wording is "not read", never none, and so for its other points, ${shown
    ? `and so is one posted from ${shown}, when the rule that asks it reached this clone, that names no file its pull request changes (#2386).`
    : "and no review is yet asked which file of its pull request it names, the rule that asks it (#2386) not read on this clone's default branch."}`);
  for (const [key, name] of REVIEWS) {
    const rows = KINDS.map(k => [k, t[key][k]]);
    const got = rows.reduce((s, [, r]) => s + r.got, 0);
    out.push("", got ? name : `${name}: on no pull request read`);
    if (!got) continue;
    const codex = key.startsWith("codex");
    out.push(grid([["", "merged", "got it", "blocked", "not read", "blocking points", "other points", ...(codex ? [] : ["other not read"])],
      ...rows.map(([k, r]) => [k, ...(r.merged ? [r.merged, r.got, r.blocked, r.unread, r.points, r.other, ...(codex ? [] : [r.otherUnread])].map(String) : Array(codex ? 6 : 7).fill("-"))])]));
  }
  const second = secondFound(pulls);
  out.push("", `Second security review blocked where Codex's read no blocking point: ${second.length}${second.length ? ` (${second.map(n => `#${n}`).join(", ")})` : ""}`);
  out.push(`Bugs filed by the owner's account: ${bug.filed}; tied to a pull request that merged before: ${bug.tied}${bug.tied ? ` (${KINDS.filter(k => bug.byKind[k]).map(k => `${k} ${bug.byKind[k]}`).join(", ")})` : ""}; not read: ${bug.unlined + bug.unmatched}`
    + (bug.unmatched ? ` (no line ${bug.unlined}, a line naming no pull request read that merged before it ${bug.unmatched})` : "")
    + (bug.others ? `; filed by other accounts, left out: ${bug.others}` : ""));
  out.push("A bug is tied by a line \"Brought in by: #N\", alone on its line, in its body or in a comment of the owner's account; one without it is not read, never none.");
  out.push("", ...twiceLines(pulls, since, twice, known));
  out.push("", ...jobLines(pulls, known));
  return out.join("\n");
}

// All merges matter even with --since (foundTwice). Keep the owner notes on bugs and any requested corrections.
export function commentsOf(repo, all, issues, owner, read = pages, observe, trial = false) {
  const pulls = new Set(all.map(m => m.number)), wanted = new Set([...pulls, ...issues.map(b => b.number)]);
  const disputed = new Set();
  const posts = trial ? issueIndex(issues, disputed) : null, finds = uniqueReviews("pull", disputed);
  const issueComments = read(`repos/${repo}/issues/comments?sort=created&direction=asc`,
    ".[] | {id, issue: (.issue_url | split(\"/\") | last | tonumber), created_at, at: .created_at, updated_at, login: .user.login, user: {login: .user.login, type: .user.type}, body} | @json",
    c => {
      observe?.(c);
      const keep = (pulls.has(c.issue) && codexs(c)) || (wanted.has(c.issue) && String(c.login ?? "").toLowerCase() === owner.toLowerCase());
      if (trial && !posts.visit(c, keep) && pulls.has(c.issue)) return null;
      return keep ? c : null;
    });
  const inline = read(`repos/${repo}/pulls/comments?sort=created&direction=asc`,
    ".[] | {id, pull: (.pull_request_url | split(\"/\") | last | tonumber), in_reply_to_id, at: .created_at, commit_id, original_commit_id, user: {login: .user.login, type: .user.type}, body} | @json",
    c => {
      const keep = pulls.has(c.pull) && Boolean(codexFind(c));
      return trial ? finds(c, keep) : keep ? c : null;
    });
  if (!trial) return { issueComments, inline };
  return { coverage: posts.complete, issueComments: issueComments.filter(c => !disputed.has(c.issue)), inline: inline.filter(c => !disputed.has(c.pull)) };
}

// IDs are unique within a channel. Remember a dropped version without retaining its text.
function uniqueReviews(key, disputed) {
  const seen = new Map();
  return (c, keep) => {
    const row = keep ? c : null;
    if (keep && (!validId(c.id) || !readable(c.body))) disputed.add(c[key]);
    if (!seen.has(c.id)) {
      seen.set(c.id, row);
      return row;
    }
    const previous = seen.get(c.id);
    if (!isDeepStrictEqual(previous, row)) {
      if (previous) disputed.add(previous[key]);
      if (row) disputed.add(row[key]);
    }
    return null;
  };
}

// A bug may also appear in the correction listing. Compare their shared fields
// before any choice of filer, link or observation window.
const account = login => recordLogin(login) ? login.toLowerCase() : null;
function conflictingFilings(issues) {
  const conflicts = new Map();
  for (const [number, rows] of Map.groupBy(issues, i => i.number)) {
    if (rows.length > 1 && !identical(rows.map(i => [account(i.login), timeOf(i.at), i.comments, i.body]))) {
      conflicts.set(number, rows);
    }
  }
  return conflicts;
}

// The host counts every author. Compare identities across the entire channel,
// retaining only the ID of an ignored row and counting an exact echo once.
function issueIndex(issues, disputed) {
  const counts = new Map(issues.map(i => [i.number, 0])), unique = uniqueReviews("issue", disputed);
  function visit(c, keep) {
    const tracked = counts.has(c.issue);
    if (!unique(c, tracked || keep)) return false;
    if (tracked) {
      if (!recordLogin(c.login)) disputed.add(c.issue);
      counts.set(c.issue, counts.get(c.issue) + 1);
    }
    return true;
  }
  const conflicts = conflictingFilings(issues);
  const complete = i => !conflicts.has(i.number) && !disputed.has(i.number) && counts.get(i.number) === i.comments;
  complete.conflicts = conflicts;
  return { visit, complete };
}

// Compare each listing with the other listing's labels only when available.
// A disputed bug does not invalidate an independently confirmed correction.
function membership(issues, filings, coverage) {
  const bugs = new Set(issues.map(i => i.number)), fixed = new Set(filings.map(i => i.number));
  const disputed = new Map();
  let consistent = true;
  for (const issue of issues) {
    if (issue.labels === undefined) continue; // earlier callers supplied the bug listing alone
    if (!Array.isArray(issue.labels) || !issue.labels.includes("bug")) disputed.set(issue.number, issue);
    if (!Array.isArray(issue.labels) || issue.labels.includes("correction") !== fixed.has(issue.number)) consistent = false;
  }
  for (const issue of filings) {
    if (Array.isArray(issue.labels) && issue.labels.includes("bug") !== bugs.has(issue.number)) {
      disputed.set(issue.number, issue);
    }
  }
  coverage.disputedBugs = disputed;
  return consistent;
}

// Share the single comment scan. An unread correction listing must not become a clean history.
export function reviewThreads(repo, all, issues, owner, withCorrections, read = pages) {
  let correctionIssues = null;
  if (withCorrections) {
    try {
      correctionIssues = read(`repos/${repo}/issues?state=all&labels=correction`,
        ".[] | {number, comments, created_at, body, user: {login: .user.login}, labels: [.labels[].name], pull_request} | @json",
        issue => issue.pull_request ? null : issue);
    } catch { /* Keep the other measures and report correction coverage as unknown. */ }
  }
  const filings = (correctionIssues ?? []).map(i => ({ number: i.number, comments: i.comments, at: i.created_at,
    login: i.user?.login, body: i.body, labels: i.labels }));
  const threads = commentsOf(repo, all, [...issues, ...filings], owner, read, undefined, withCorrections);
  if (withCorrections && !membership(issues, filings, threads.coverage)) correctionIssues = null;
  if (correctionIssues?.some(i => !threads.coverage(i) || !recordLogin(i.user?.login)
      || !Array.isArray(i.labels) || !i.labels.includes("correction") || i.body !== null && !readable(i.body))) correctionIssues = null;
  return { ...threads, correctionIssues };
}

// What the record reads, from the clone it is run in and from GitHub (gh): `all` the merged pull requests, `merged`
// those from `since` on, the comments, the bugs filed from `since` on, `shown` the moment the rule on a review's files
// reached the clone (shownSince), `of` what givenOf gives of a pull request, and `commitsOf` its commits (null where they cannot be read). `fail` is called with what went wrong.
export function gather(since, by, fail, withCorrections = false) {
  let rules;
  try { process.chdir(gitExec(["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim()); rules = rulesFor(repoOf()); } catch (e) { fail(`run it in a project that takes the core: ${e.message.split("\n")[0]}`); }
  let repo, all;
  try { ({ repo, merged: all } = mergedPulls(rules)); } catch (e) { fail(e.message); }
  if (!repo) fail("the repository is not known (GITHUB_REPOSITORY, or origin's address)");
  // (every merge is read for what was found twice, the first time often before --since; the counts read those from it)
  const merged = since ? all.filter(m => Date.parse(m.when) >= Date.parse(`${since}T00:00:00Z`)) : all;
  if (!merged.length) fail("no merged pull request found on the default branch's first-parent line");
  const owner = by ?? repo.split("/")[0];
  const labelled = pages(`repos/${repo}/issues?state=all&labels=bug`,
    ".[] | {number, comments, at: .created_at, login: .user.login, body, pull: (.pull_request != null)"
    + (withCorrections ? ", labels: [.labels[].name]" : "") + "} | @json").filter(b => !b.pull); // (pull requests are taken out after paging, so that a page's length is still GitHub's own)
  // For trials followUp checks each filing against the selected merges. Keeping
  // both versions here prevents a disputed date from hiding an in-range filing.
  const issues = withCorrections ? labelled : labelled.filter(b => !since || timeOf(b.at) === null || b.at >= `${since}T00:00:00Z`);
  let issueComments, inline, coverage, correctionIssues;
  try { ({ issueComments, inline, coverage, correctionIssues } = reviewThreads(repo, all, issues, owner, withCorrections)); } catch (e) { return fail(e.message); }
  const threads = Map.groupBy(issueComments, c => c.issue), finds = Map.groupBy(inline, c => c.pull);
  const shown = shownSince(all[0]?.sha), of = m => givenOf(m, threads.get(m.number) ?? [], finds.get(m.number) ?? [], owner, shown);
  const commitsOf = n => { try { return pages(`repos/${repo}/pulls/${n}/commits?`, ".[] | {sha, at: .commit.committer.date, parents: [.parents[] | {sha}]} | @json"); } catch { return null; } };
  const runsOf = runsReader(repo, pages);
  return { repo, all, merged, owner, issueComments, inline, issues, coverage, correctionIssues, labelled, shown, of, commitsOf, runsOf };
}

function main(args) {
  const fail = msg => { console.error(`FAIL: ${msg}`); process.exit(1); };
  const value = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const since = value("--since"), by = value("--owner");
  if (args.includes("--since") && !DAY.test(since ?? "")) fail("--since takes a day, YYYY-MM-DD");
  if (args.includes("--owner") && !/^[A-Za-z0-9][A-Za-z0-9-]*$/.test(by ?? "")) fail("--owner needs the owner's account after it");
  const { repo, all, merged, owner, issueComments, issues, shown, of, commitsOf, runsOf } = gather(since, by, fail);
  const named = new Map(all.map(m => [m.number, rulesNamed(...of(m))]));
  const pulls = merged.map(m => ({ number: m.number, kind: m.kind, reviews: perPull(...of(m)), rules: named.get(m.number), jobs: jobsNamed(...of(m)) }));
  const t = tally(pulls);
  const bug = bugs(issues, issueComments, new Map(merged.map(m => [m.number, m])), owner);
  const twice = foundTwice(all.map(m => ({ number: m.number, when: m.when, rules: named.get(m.number) })), since);
  console.log(print(repo, since, pulls, t, bug, twice, standing(), shown));
  const want = wanted(merged, all, since);
  const commits = new Map(all.filter(m => want.has(m.number)).map(m => [m.number, commitsOf(m.number)]));
  const rounds = new Map(all.filter(m => want.has(m.number)).map(m => [m.number, commits.get(m.number) && roundsOf(reviewEvents(...of(m)), commits.get(m.number))]));
  console.log(`\n${roundsLines(merged, all, since, rounds)}`);
  console.log(checksLines(checksRead(merged, commits, runsOf), KINDS));
}

if (started(import.meta.url)) main(process.argv.slice(2));
