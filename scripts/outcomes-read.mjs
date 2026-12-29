// The outcomes' reading (outcomes.mjs, beside this file, holds the measures and says what each reads): what GitHub
// gives of a repository, through gh, page by page, as the measures take it, and the lines the monthly state report
// (state-report.mjs) leads with. Of the SAMPLE newest merged tasks of the span it reads each one's commits, and, for a
// commit after the pull request was ready that no finding came before, the checks of the commit before it. It reads
// only. gh and Node's own modules.
//
//   node scripts/outcomes-read.mjs --repo owner/name --month YYYY-MM     the lines for a month (the state report's)
//   node scripts/outcomes-read.mjs --repo owner/name --from YYYY-MM-DD --to YYYY-MM-DD [--corrections file.json]
//                                       a fixed span, as the first reading took it, the corrections given as
//                                       [{ at, pull, kind }] where they were found by reading, and with
//                                       --root <folder> how the code grows in that checkout
import fs from "node:fs";
import path from "node:path";
import { blockingOf, codexFind, otherOf, postedKind } from "./review-record.mjs";
import { priced, readings } from "./core-cost.mjs";
import { reading as shapeReading, rulesOf } from "./dose.mjs";
import { parseBounded } from "./guards.mjs";
import { ghApi, pagesOf } from "./labels.mjs";
import { unreadWhy } from "./mend.mjs";
import { sinceIncluding, timeOf } from "./moment.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { FIRST, LABEL, LEAST, MEASURES, MONTHS, SAMPLE, corrections, growth, lines, measure, same, windowOf } from "./outcomes.mjs";
import { ownerOf } from "./releases.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { attemptLines, commitSequence, correctionEvidence, descriptionRequestGroups, reviewWork } from "./usage-attempts.mjs";

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?) #(\d{1,9})\b/giu;

// What is read of `repo` from `from` to `to` (ms), through gh, as the measures take it: the pull requests and issues of
// the span, listed, and item by item only what the measures need, so that the calls stay bounded however busy the
// repository is (the look's token has an hourly limit): the notes on each issue labelled `correction`, the events of
// the LEAST newest issues closed as done (for when each joined the queue), and the sample's own reads.
//
// The look's job stops after five minutes, and its token has an hourly limit of 1,000 calls: a run of `read` spends at
// most CALLS of gh's calls and SECONDS of time (`budget`), under half of each; the span's two listings must fit in it,
// or nothing is read. What they leave is shared among the parts read item by item, the corrections' notes, the
// queue's events and the sample, in proportion to the calls each needs (`shares`), so that none is left only what the
// parts before it did not spend (#1970); what a part leaves unspent goes to the others, after and then before it. Each
// line says how many it read, and a part cut short is named (`shortLine`). EACH is about what one pull request of the
// sample takes: its notes, its line comments, its events, its commits, and the checks of about one commit (the first
// reading's 93 commits after ready in 60 pull requests, a third of them after a finding, which reads none).
export const CALLS = 400, SECONDS = 120, EACH = 5;
// (the run's budget, which a run given none spends and its "Not read" line names)
export const BUDGET = Object.freeze({ calls: CALLS, ms: SECONDS * 1000 });
export const spending = (gh, budget = BUDGET) => {
  const until = Date.now() + budget.ms;
  let left = budget.calls;
  const spend = (...a) => { if (left <= 0 || Date.now() > until) throw new RangeError("the budget is spent"); left--; return gh(...a); };
  // (whether more is left than `keep`, what the parts after this one are to have)
  spend.left = (keep = { calls: 0, ms: 0 }) => left > keep.calls && Date.now() + keep.ms <= until;
  spend.room = () => ({ calls: left, ms: until - Date.now() });
  return spend;
};

export function read(repo, from, to, owner = repo.split("/")[0], ghRaw = ghApi, budget = undefined) {
  const gh = spending(ghRaw, budget);
  const iso = new Date(from).toISOString().replace(/\.\d{3}Z$/u, "Z");
  const pulls = [];
  // (newest updated first: a pull request merged in the span was updated in it, however long before it was opened)
  for (let page = 1; page <= 200; page++) {
    const rows = parseBounded(gh(`repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=${page}`) || "[]");
    pulls.push(...rows);
    if (rows.length < 100 || rows.every(p => String(p.updated_at) < iso)) break;
  }
  const issues = pagesOf(`repos/${repo}/issues?state=all&since=${sinceIncluding(from)}`, gh).filter(i => !i.pull_request);
  const notes = n => pagesOf(`repos/${repo}/issues/${n}/comments`, gh).map(c => ({ issue: n, id: c.id, at: c.created_at, created_at: c.created_at, updated_at: c.updated_at, login: c.user?.login, user: c.user, body: c.body ?? "" }));
  const events = n => pagesOf(`repos/${repo}/issues/${n}/events`, gh).map(e => ({ event: e.event, at: e.created_at, number: n, label: e.label?.name ?? null }));
  // Keep the PR tips already listed, including unmerged work, for the pruning's direct findings.
  const heads = new Map(pulls.map(p => [p.number, p.head?.sha]));
  return { ...gather({ repo, owner, to, pulls, issues, notes, events, gh }), heads };
}

const labelsOf = i => (i.labels ?? []).map(l => (typeof l === "string" ? l : l.name));
const newest = (list, key, n = SAMPLE) => [...list].sort((a, b) => String(b[key]).localeCompare(String(a[key]))).slice(0, n);

// The data the measures read, from what GitHub gave: `notes(n)` and `events(n)` read an item's comments and events,
// and `gh` the sample's commits and checks; the sample is the SAMPLE newest merged tasks before `to` (ms), and the
// queue's time is read of the LEAST newest issues closed as done before it. `short` names each part cut short.
export function gather({ repo, owner, to = Infinity, pulls, issues, notes = () => [], events = () => [], gh = null }) {
  const labelled = new Map(issues.map(i => [i.number, labelsOf(i)]));
  const { merged, reverts } = merges(repo, pulls, labelled);
  const done = issues.filter(i => i.state === "closed" && i.state_reason === "completed");
  const bugs = done.filter(i => labelled.get(i.number).includes("bug")).map(i => ({ at: i.created_at, closed: i.closed_at }));
  // Reserve a share for each part. Read a repeated issue's notes only once.
  const parts = {
    corrections: [...new Map(issues.filter(i => labelled.get(i.number).includes(LABEL) && i.comments !== 0).map(i => [i.number, i])).values()],
    queued: newest(done.filter(i => Date.parse(i.closed_at) < to), "closed_at", LEAST),
    sample: newest(merged.filter(p => p.created !== null && Date.parse(p.when) < to), "when"),
  };
  const one = {
    corrections: i => notes(i.number),
    queued: i => ({ joined: events(i.number).filter(e => e.event === "labeled" && e.label === "queued").map(e => e.at).sort()[0], done: i.closed_at }),
    sample: p => sampled(p, { repo, owner, gh, notes, events }),
  };
  const keys = Object.keys(parts), keeps = shares(gh, [parts.corrections.length, parts.queued.length, parts.sample.length * EACH]);
  const got = Object.fromEntries(keys.map((k, n) => [k, whileLeft(parts[k], one[k], gh, keeps[n])]));
  // (what the later parts left unspent goes back to those cut before them, each going on where it stopped, so that no
  // part is said cut short while the budget has calls left)
  for (const k of keys) if (got[k].length < parts[k].length) got[k].push(...whileLeft(parts[k].slice(got[k].length), one[k], gh, NONE));
  const short = keys.map(part => ({ part, read: got[part].length, of: parts[part].length })).filter(s => s.read < s.of);
  const correctionNotes = got.corrections.flat(), unlinked = [];
  const evidence = correctionEvidence(issues, correctionNotes, owner, unlinked);
  const observed = [...evidence.records, ...corrections(unlinked, [], owner)];
  const incomplete = evidence.invalidOrConflicting > 0 || got.corrections.length < parts.corrections.length
    || got.corrections.some((rows, n) => parts.corrections[n].comments !== undefined && parts.corrections[n].comments !== new Set(rows.map(c => c.id)).size);
  return { merged, reverts, queued: got.queued.filter(q => q.joined), bugs, sample: got.sample, corrections: corrections(issues, correctionNotes, owner),
    correctionEvidence: { ...evidence, observed, incomplete }, short };
}

// What each part read item by item is to leave for the parts after it, { calls, ms }: what the budget of `gh`
// (spending's) has left now, shared in proportion to `needs`, the calls each part needs; nothing kept where it has none,
// nor of a bound it has none of (a reading with no budget, as the pruning's, reads every part whole; #1970).
const NONE = { calls: 0, ms: 0 };
function shares(gh, needs) {
  const room = gh?.room?.(), all = needs.reduce((s, n) => s + n, 0);
  const part = (have, after) => (Number.isFinite(have) && all ? (have * after) / all : 0);
  return needs.map((_, i) => {
    const after = needs.slice(i + 1).reduce((s, n) => s + n, 0);
    return room ? { calls: Math.floor(part(room.calls, after)), ms: part(room.ms, after) } : NONE;
  });
}

// Each of `items` read by `one` while the budget of `gh` (spending's) has more left than `keep`; an item the budget ran
// out within is left out.
function whileLeft(items, one, gh, keep) {
  const out = [];
  for (const item of items) {
    if (gh?.left && !gh.left(keep)) break;
    try { out.push(one(item)); } catch (e) { if (e instanceof RangeError) break; throw e; }
  }
  return out;
}

// The line that names each part `short` (gather's) cut short, with how many it read of how many; null where none was.
const SAID = {
  corrections: (r, of) => `the notes of ${r} of ${of} issues labelled correction, so their counts may be low`,
  queued: (r, of) => `the queue's times of ${r} of ${of} issues`,
  sample: (r, of) => `the sample's ${r} of ${of} merges`,
};
export const shortLine = short => (short?.length ? `- Read in part, the run's budget spent: ${short.map(s => SAID[s.part](s.read, s.of)).join("; ")}.` : null);
// (the lines `out`, with that line after their opening where any part was cut short)
function withShort(out, { short, merged }) {
  const conflicts = merged.filter(p => p.when === null || p.created === null).length;
  const dates = conflicts ? `- ${conflicts} merged task${conflicts === 1 ? "" : "s"} with conflicting dates omitted from measures needing those dates.` : null;
  return [out[0], ...[shortLine(short), dates].filter(Boolean), ...out.slice(1)];
}

// The merged tasks, Dependabot's left out, each with whether it closes a bug or a correction (`labelled`: each issue's
// label names) and what it was priced at; and the reverts, each with the pull request it undid.
function merges(repo, pulls, labelled) {
  const bodies = new Map(), took = priced(readings(pulls.map(p => [p.number, p.head?.repo?.full_name, p.body]), repo, 1), new Set(), bodies);
  const mends = body => [...String(body ?? "").matchAll(CLOSES)].some(m => (labelled.get(Number(m[1])) ?? []).some(l => l === "bug" || l === LABEL));
  // One merge can cross a page boundary. An edit can change the closing words in either direction.
  const tasks = new Map();
  for (const p of pulls) {
    if (!p.merged_at || same(p.user?.login, "dependabot[bot]")) continue;
    const prior = tasks.get(p.number), closes = mends(p.body);
    if (!prior) tasks.set(p.number, { number: p.number, when: p.merged_at, created: p.created_at, mends: closes, took: took.get(p.number) ?? null,
      requestGroups: descriptionRequestGroups(bodies.get(p.number)) });
    else {
      if (prior.mends !== closes) prior.mends = null;
      if (prior.when !== p.merged_at) prior.when = null;
      if (prior.created !== p.created_at) prior.created = null;
    }
  }
  return { merged: [...tasks.values()], reverts: revertsOf(pulls) };
}

// A revert, even by a bot or from a fork, is evidence about a different merge. Keep competing
// versions together until the two-week test can tell whether the disagreement matters.
function revertsOf(pulls) {
  const out = [], revert = p => /^Revert "/u.test(p.title ?? "");
  for (const rows of Map.groupBy(pulls.filter(p => p.merged_at), p => p.number).values()) {
    if (!rows.some(revert)) continue;
    const versions = rows.map(p => ({ when: p.merged_at, of: revert(p)
      ? Number(/\bReverts [\w.-]+\/[\w.-]+#(\d{1,9})\b/u.exec(p.body ?? "")?.[1] ?? NaN) : null }));
    const first = versions[0];
    out.push(versions.every(v => v.of === first.of && v.when === first.when) ? first : { versions });
  }
  return out;
}

function sampleCommits(repo, number, gh) {
  if (!gh) return null;
  let rows;
  try {
    rows = pagesOf(`repos/${repo}/pulls/${number}/commits`, gh,
      c => ({ sha: c?.sha, at: c?.commit?.committer?.date, parents: c?.parents }));
  } catch (e) { if (e instanceof RangeError) throw e; return null; }
  return commitSequence(rows);
}

// Events and commits after ready for one sampled PR. An unread sequence gives null.
function sampled(p, { repo, owner, gh, notes, events }) {
  const lines = gh ? pagesOf(`repos/${repo}/pulls/${p.number}/comments`, gh).map(c => ({ at: c.created_at, user: c.user, body: c.body ?? "", in_reply_to_id: c.in_reply_to_id ?? null })) : [];
  const posted = notes(p.number), mine = [...posted, ...lines], own = events(p.number);
  const ready = own.filter(e => e.event === "ready_for_review" && e.at <= p.when).map(e => e.at).sort().at(-1) ?? p.created;
  const commits = sampleCommits(repo, p.number, gh);
  const found = mine.filter(c => codexFind(c) || (same(c.user?.login, owner) && ["security", "code", "design"].includes(postedKind(c.body)) && ((blockingOf(c.body) ?? 0) + (otherOf(c.body) ?? 0)) > 0)).map(c => c.at);
  const after = [];
  let checksUnread = 0, precedingFailures = 0;
  commits?.forEach((c, i) => {
    if (!(c.at > ready)) return;
    if (Array.isArray(c.parents) && c.parents.length > 1) { after.push("base"); return; }
    const before = i ? commits[i - 1] : null, since = before && before.at > ready ? before.at : ready;
    if (found.some(at => at > since && at <= c.at)) { after.push("finding"); return; }
    const check = before ? checkEvidence(repo, before, c, gh) : null;
    if (check?.timely === null) checksUnread++;
    if (check?.timely === true) precedingFailures++;
    after.push(check?.failed ? "check" : "neither");
  });
  return { ...p, events: [...mine.map(c => c.at), ...own.map(e => e.at), ...(commits ?? []).map(c => c.at)].filter(Boolean),
    after: commits ? after : null, checksUnread, precedingFailures, reviewWork: reviewWork(posted, owner, Date.parse(p.when), commits ?? []) };
}

function beforeCommit(run, before, commit) {
  const ended = timeOf(run.completed_at), earlier = timeOf(before.at), later = timeOf(commit.at);
  if (run.head_sha !== before.sha || ended === null || earlier === null || later === null || ended < earlier || ended === later) return null;
  return ended < later;
}

// Keep the historical rework measure and read timing separately for the activity report.
function checkEvidence(repo, before, commit, gh) {
  const unknown = { failed: false, timely: null };
  try {
    const { check_runs: runs, total_count: total } = parseBounded(gh(`repos/${repo}/commits/${before.sha}/check-runs?per_page=100`));
    if (!Array.isArray(runs)) return unknown;
    const failures = runs.filter(r => r?.conclusion === "failure");
    const timing = failures.map(run => beforeCommit(run, before, commit));
    const complete = total === runs.length && runs.every(r => typeof r?.conclusion === "string" && r.conclusion);
    return { failed: failures.length > 0, timely: timing.includes(true) ? true : complete && !timing.includes(null) ? false : null };
  } catch (e) { if (e instanceof RangeError) throw e; return unknown; }
}

// The first reading's texts for `repo`, by key, from the core's own file (a project's copy holds no reports/, and a file
// of a project's is never read for it); null where it holds none for it, or none in its form.
export function firstOf(repo, root = ".") {
  try {
    const got = parseBounded(readOwn(`${root}/${FIRST}`, { root })).repos?.[repo];
    return got && typeof got === "object" ? Object.fromEntries(Object.entries(got).filter(([, v]) => typeof v === "string" && v.length <= 300)) : null;
  } catch { return null; }
}

// The lines for the state report of `repo` for `month`, the owner's account its manifest's (`manifest`; null in the
// core, whose account is its own); one line that says why where GitHub did not answer.
export function report({ repo, month, manifest = null, root = ".", previous = null, share = null, blind = null, gh = ghApi, budget = BUDGET }) {
  let data;
  try { data = read(repo, windowOf(month, MONTHS).from, windowOf(month).to, ownerOf(manifest ?? "") ?? repo.split("/")[0], gh, budget); }
  catch (e) { return [e instanceof RangeError ? `- Not read: the pull requests and issues of the months to ${month} took more than the ${budget.calls} calls and ${budget.ms / 1000} seconds a run may spend.` : `- Not read: GitHub did not answer for the pull requests, issues and events of ${month} (the look's job needs \`issues: read\` and \`pull-requests: read\`).`]; }
  const { grown, unread } = growthOf(manifest, root);
  return [...withShort(lines({ rows: measure(data, month), grown, unread, share, first: manifest ? null : firstOf(repo, root), previous, blind }), data),
    ...attemptLines(data, windowOf(month))];
}

// How the code grows in the project at `root` (its manifest's shape check, or the core's AGENTS.md where it has no
// manifest): { grown } as growth gives it, null where the check is not taken; where its reading fails, `unread`
// instead, the cause and its mend in one line, so that the report never says the check is not taken where it is (#1966).
function growthOf(manifest, root) {
  try { return { grown: growth(shapeReading(rulesOf(manifest, root).rules, root), root), unread: null }; }
  catch (e) { return { grown: null, unread: unreadWhy(e) }; }
}

export function grownAt(root) {
  const manifest = ownText(`${root}/core-manifest.md`, { root }); // (none in the core's own)
  return growthOf(manifest, root);
}

if (started(import.meta.url)) {
  const args = process.argv.slice(2), at = f => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
  const repo = at("--repo"), month = at("--month"), from = at("--from"), to = at("--to"), given = at("--corrections"), dir = at("--root");
  const day = /^\d{4}-\d\d-\d\d$/u;
  if (!/^[\w-]+\/(?!\.+$)[\w.-]+$/u.test(repo ?? "") || !(month ? /^\d{4}-(?:0[1-9]|1[0-2])$/u.test(month) : day.test(from ?? "") && day.test(to ?? "")) || (args.includes("--root") && !fs.existsSync(dir ?? ""))) {
    console.error(ownMend`FAIL: it takes --repo owner/name and either --month YYYY-MM or --from and --to YYYY-MM-DD, and --root only with a folder that stands. Mend: name the repository and the span, as \`node scripts/outcomes-read.mjs --repo owner/name --month 2026-10\``);
    process.exitCode = 1;
  } else if (month) console.log(report({ repo, month }).join("\n"));
  else {
    const w = { from: Date.parse(`${from}T00:00:00Z`), to: Date.parse(`${to}T00:00:00Z`) };
    const data = read(repo, w.from, w.to, undefined, ghApi, { calls: 20000, ms: 3600e3 }); // (a session's one reading of history, no job's run)
    if (given) data.corrections = parseBounded(readOwn(given, { root: path.dirname(given) }));
    const rows = MEASURES.map(m => ({ key: m.key, outcome: m.outcome, direct: m.direct, label: m.label, text: m.of(data, w).text, months: 1 }));
    const { grown = null, unread = null } = dir ? grownAt(dir) : {};
    console.log([...withShort(lines({ rows, grown, unread }), data), ...attemptLines(data, w)].join("\n"));
    console.log(JSON.stringify(Object.fromEntries([...rows.map(r => [r.key, r.text]), ...(grown ? [["size", `${grown.kb} KB in ${grown.files} files, ${grown.large} of them over 20 KB`], ["functions", Object.entries(grown.over).map(([k, n]) => `${n} over ${grown.marks[k]} ${k}`).join(", ")]] : [])])));
  }
}
