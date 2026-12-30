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
import { FIRST, LEAST, MONTHS, SAMPLE, growth, lines, measure, same, windowOf } from "./outcomes.mjs";
import { ownerOf } from "./releases.mjs";
import { started } from "./started.mjs";
import { own as ownMend } from "./own-mend.mjs";
import { issueFacts, noteIndex, reconcile } from "./outcome-issues.mjs";
import { attemptLines, commitSequence, descriptionRequestGroups, reviewWork } from "./usage-attempts.mjs";

const CLOSES = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?) #(\d{1,9})\b/giu;

// Both listings must fit within the budget, under half the look's five minutes and 1,000 hourly calls.
// Share the rest by estimated need (#1970), reassign spare calls and report shortfalls (shortLine).
// EACH estimates one sampled merge's notes, line comments, events, commits and one check lookup.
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

// Different pages can describe different populations. Check every listed identity, including
// items outside the sample, before filtering. Keep all versions for per-item decisions.
function overlap(rows) {
  const pages = new Map();
  for (const [index, row] of rows.entries()) {
    const page = Math.floor(index / 100);
    if (pages.has(row.number) && pages.get(row.number) !== page) return true;
    pages.set(row.number, page);
  }
  return false;
}

function pullList(repo, from, gh) {
  const iso = new Date(from).toISOString().replace(/\.\d{3}Z$/u, "Z");
  const pulls = [];
  let invalid = false;
  // (newest updated first: a pull request merged in the span was updated in it, however long before it was opened)
  for (let page = 1; page <= 200; page++) {
    const rows = parseBounded(gh(`repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=${page}`));
    if (!Array.isArray(rows) || rows.length > 100) throw new Error("Invalid pull request page");
    for (const row of rows) {
      if (Number.isSafeInteger(row?.number) && row.number > 0) pulls.push(row);
      else invalid = true;
    }
    if (rows.length < 100 || rows.every(p => String(p?.updated_at) < iso)) return { pulls, pullGap: invalid || overlap(pulls) };
  }
  return { pulls, pullGap: true };
}

export function read(repo, from, to, owner = repo.split("/")[0], ghRaw = ghApi, budget = undefined) {
  const gh = spending(ghRaw, budget);
  const { pulls, pullGap } = pullList(repo, from, gh);
  const issues = pagesOf(`repos/${repo}/issues?state=all&since=${sinceIncluding(from)}`, gh, row => row ?? {});
  const index = noteIndex();
  const notes = n => pagesOf(`repos/${repo}/issues/${n}/comments`, gh, c => {
    index.add(n, c?.id);
    return { issue: n, id: c?.id, at: c?.created_at, created_at: c?.created_at, updated_at: c?.updated_at, login: c?.user?.login, user: c?.user, body: c?.body ?? "" };
  });
  const events = n => pagesOf(`repos/${repo}/issues/${n}/events`, gh).map(e => ({ event: e.event, at: e.created_at, number: n, label: e.label?.name ?? null }));
  // Keep the PR tips already listed, including unmerged work, for the pruning's direct findings.
  const heads = new Map(pulls.map(p => [p.number, p.head?.sha]));
  const data = gather({ repo, owner, to, pulls, issues, notes, events, gh, index }), issueGap = overlap(issues);
  if (issueGap) data.correctionEvidence.incomplete = true;
  return { ...data, heads, pullGap, issueGap };
}

const newest = (list, key, n = SAMPLE) => [...list].sort((a, b) => String(b[key]).localeCompare(String(a[key]))).slice(0, n);

// The data the measures read, from what GitHub gave: `notes(n)` and `events(n)` read an item's comments and events,
// and `gh` the sample's commits and checks; the sample is the SAMPLE newest merged tasks before `to` (ms), and the
// queue's time is read of the LEAST newest issues closed as done before it. `short` names each part cut short.
export function gather({ repo, owner, to = Infinity, pulls, issues, notes = () => [], events = () => [], gh = null, index = noteIndex() }) {
  const { groups, byIssue, done, bugs, threads, unread } = issueFacts(issues);
  const { merged, reverts } = merges(repo, pulls, byIssue);
  const parts = {
    corrections: threads,
    queued: newest(done.filter(i => Date.parse(i.closed_at) < to), "closed_at", LEAST),
    sample: newest(merged.filter(p => p.created !== null && Date.parse(p.when) < to), "when"),
  };
  const one = {
    corrections: notes,
    queued: i => ({ joined: events(i.number).filter(e => e.event === "labeled" && e.label === "queued").map(e => e.at).sort()[0], done: i.closed_at }),
    sample: p => sampled(p, { repo, owner, gh, notes, events, index }),
  };
  const keys = Object.keys(parts), keeps = shares(gh, [parts.corrections.length, parts.queued.length, parts.sample.length * EACH]);
  const got = Object.fromEntries(keys.map((k, n) => [k, whileLeft(parts[k], one[k], gh, keeps[n])]));
  // (what the later parts left unspent goes back to those cut before them, each going on where it stopped, so that no
  // part is said cut short while the budget has calls left)
  for (const k of keys) if (got[k].length < parts[k].length) got[k].push(...whileLeft(parts[k].slice(got[k].length), one[k], gh, NONE));
  const short = keys.map(part => ({ part, read: got[part].length, of: parts[part].length })).filter(s => s.read < s.of);
  const missed = new Set(threads.slice(got.corrections.length));
  const { raw, filings, evidence } = reconcile(groups, got.corrections.flat(), owner, missed, index);
  return { merged, reverts, queued: got.queued.filter(q => q.joined), bugs, unread, sample: got.sample.map(finish => finish()),
    corrections: raw, correctionEvidence: evidence, filings, short };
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

// One confirmed closing reference suffices even if another is in doubt.
function mends(body, byIssue) {
  let result = false;
  for (const [, number] of String(body ?? "").matchAll(CLOSES)) {
    const fix = byIssue.get(Number(number));
    if (fix) return true;
    if (fix !== false) result = null;
  }
  return result;
}

function merges(repo, pulls, byIssue) {
  const bodies = new Map(), took = priced(readings(pulls.map(p => [p.number, p.head?.repo?.full_name, p.body]), repo, 1), new Set(), bodies);
  // One merge can cross a page boundary. An edit can change the closing words in either direction.
  const tasks = new Map();
  for (const p of pulls) {
    if (!p.merged_at || same(p.user?.login, "dependabot[bot]")) continue;
    const prior = tasks.get(p.number), closes = mends(p.body, byIssue);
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
function sampled(p, { repo, owner, gh, notes, events, index }) {
  const lines = gh ? pagesOf(`repos/${repo}/pulls/${p.number}/comments`, gh).map(c => ({ at: c.created_at, user: c.user, body: c.body ?? "", in_reply_to_id: c.in_reply_to_id ?? null })) : [];
  const posted = notes(p.number), mine = [...posted, ...lines], own = events(p.number);
  for (const c of posted) index.add(c.issue ?? p.number, c.id);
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
  // Later threads can dispute a post already read. Resolve review identities after the last lookup.
  const times = [...mine.map(c => c.at), ...own.map(e => e.at), ...(commits ?? []).map(c => c.at)].filter(Boolean);
  return () => {
    const cutoff = Date.parse(p.when);
    const disputed = posted.some(c => index.shared.has(c.id) && (timeOf(c.at) ?? -Infinity) <= cutoff);
    const work = reviewWork(posted, owner, cutoff, commits ?? [], index.shared);
    return { ...p, events: disputed ? [] : times, after: commits && !disputed ? after : null,
      checksUnread, precedingFailures, reviewWork: work, disputed };
  };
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

// Explicit historical filings replace the host census, including an explicit empty list.
export function fixedRows(data, span, given) {
  return measure(given === undefined ? data : { ...data, corrections: given, correctionEvidence: null }, span);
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
    const rows = fixedRows(data, w, given ? parseBounded(readOwn(given, { root: path.dirname(given) })) : undefined);
    const { grown = null, unread = null } = dir ? grownAt(dir) : {};
    console.log([...withShort(lines({ rows, grown, unread }), data), ...attemptLines(data, w)].join("\n"));
    console.log(JSON.stringify(Object.fromEntries([...rows.map(r => [r.key, r.text]), ...(grown ? [["size", `${grown.kb} KB in ${grown.files} files, ${grown.large} of them over 20 KB`], ["functions", Object.entries(grown.over).map(([k, n]) => `${n} over ${grown.marks[k]} ${k}`).join(", ")]] : [])])));
  }
}
