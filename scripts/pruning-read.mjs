// What a pruning reads from the host (split from pruning.mjs, #888; core-changes/holders.md, "Rules are pruned by their numbers";
// #303): git, the workflows' steps, the entries of scripts/holders/, and through gh the findings, outcomes, failed steps,
// citations, picks, bugs and corrections of the span since the last pruning. pruning.mjs, beside this file, says what each is for and exports the names it exported before the split.
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { noteIndex } from "./outcome-issues.mjs";
import { KINDS, NUMBER, noteDeclaration, same } from "./outcomes.mjs";
import { rulesIn } from "./review-comments.mjs";
import { sinceIncluding, timeOf } from "./moment.mjs";
import { DIRECT } from "./pruning-record.mjs";
import { ROOT } from "./rules.mjs";
import { checkRun, jobsOf, runsOf } from "./pruning-pages.mjs";
import { jobConclusion, retryIntervals } from "./ci-observations.mjs";
import { aCommit } from "./guards.mjs";
import { dayOf, shallowGap } from "./shallow.mjs";
import { readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { installed, notInstalled } from "./packages.mjs";
import { gitExec } from "./git-entry.mjs";
import { reviewedBlobs, runBlobs, stepHistory } from "./pruning-history.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { currentFiles, uncertainStep } from "./pruning-questions.mjs";
import { pullNumberOf } from "./pull-number.mjs";
guardProcess();

export const git = (args, cwd = ROOT) => gitExec(args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 });

// How many merged pull requests came under the rule `r` since it joined, read from git at `root`; null where the
// commit that first wrote its lead in bold cannot be found. It throws, with the mend, where the clone is shallow and
// the commit found is no later than its boundary: that commit is then the boundary's own, which holds every line the
// history behind it wrote, so every rule would seem to join there (#1422).
export function joinedIn(r, root = ROOT) {
  let first;
  try {
    first = git(["log", "--reverse", "--format=%cI", "-S", `**${r.lead}`, "HEAD"], root).split("\n").find(Boolean);
    if (!first) return null;
  } catch { return null; }
  const gap = shallowGap(dayOf(first), root, `the day the rule joined (${dayOf(first)})`);
  if (gap) throw new Error(gap);
  try { return git(["log", "--first-parent", "--format=%P%x09%s", `--since=${first}`, "HEAD"], root).split("\n").filter(l => pullNumberOf(l.split("\t").slice(1).join("\t"), l.split("\t")[0]) !== null).length; } catch { return null; }
}

// The day of the core's first commit, from git at `root`, from which the checks' fires counted reach back (#2407); null
// where the clone is shallow, whose first commit is its boundary's, or git cannot say.
export function startOf(root = ROOT) {
  try {
    if (git(["rev-parse", "--is-shallow-repository"], root).trim() !== "false") return null;
    return git(["log", "--max-parents=0", "--format=%cs", "HEAD"], root).split("\n").filter(Boolean).sort()[0] ?? null;
  } catch { return null; }
}

// `joinedIn` for a whole list of rules: { joined: (r) => count or null, gap: () => the first reason a count was refused, or null }.
export function joinedCounter(root = ROOT) {
  let gap = null;
  return { joined: r => { try { return joinedIn(r, root); } catch (e) { gap ??= e.message; return null; } }, gap: () => gap };
}

// Keep the span's batch reader beside the workflows without making it a workflow itself.
const blobsOf = Symbol("blobsOf");

// The workflows' named steps at `root`, with shared lookup of a recorded name in each workflow's history.
// A workflow it cannot read has no steps. A missing YAML package prevents reading any of them.
export async function stepsAt(root = ROOT, run) {
  if (!installed("yaml")) throw new Error(`no step of any workflow was read: ${notInstalled("yaml")}`);
  const { stepLines, inlineBlobs } = await import("./check-cost.mjs"), dir = path.join(root, ".github", "workflows"), out = {};
  const history = stepHistory(root, out, run);
  out[inlineBlobs] = positions => reviewedBlobs(root, out, positions, run);
  out[blobsOf] = runs => runBlobs(root, out, runs, run);
  for (const f of fs.readdirSync(dir).filter(x => /\.ya?ml$/u.test(x))) {
    let yaml = {}, text = "";
    try { text = readOwn(path.join(dir, f), { root }); yaml = parseYaml(text); } catch { /* (none read) */ }
    const list = Object.values(yaml.jobs ?? {}).flatMap(j => (Array.isArray(j?.steps) ? j.steps : [])).filter(st => typeof st?.name === "string").map(st => ({ name: st.name, run: st.run ?? "" }));
    const file = `.github/workflows/${f}`, spans = stepLines(text, list);
    out[file] = list.map((st, i) => ({ ...st, lines: spans[i] }));
    out[file].resolve = history(file, text);
  }
  return out;
}
export const holdersAt = async root => (await import("./holders.mjs")).holders(root);

// Each rule's findings from `from` on: `findings`, a Map ruleOf-key -> the merged pull requests whose reviews name it on
// a line "Rule:" (review-record.mjs); `inline`, the inline comments read for it; and `merged`, those pull requests.
// Offer owner posts to the check counter before filtering for merges. No second pass over the host.
export async function findingsOf({ repo, from, to, owner, gh, directReview, checkIssueComment }) {
  const { pagesOf } = await import("./labels.mjs"), { mergedIn } = await import("./cited.mjs"), { codexFind, rulesNamed } = await import("./review-record.mjs");
  // A finding belongs to the merge, but its review can predate the span. Inline check costs
  // still need the whole span, including comments on unmerged PRs. GitHub's since is exclusive.
  const merged = mergedIn(repo, from, to, gh);
  let earliest = Date.parse(from);
  for (const m of merged) {
    const opened = timeOf(m.created_at);
    if (opened === null) throw new Error(`pull request ${m.number} has no readable created_at`);
    earliest = Math.min(earliest, opened);
  }
  const since = sinceIncluding(earliest);
  const numberOf = url => Number(/\/(\d+)$/u.exec(String(url ?? ""))?.[1]), route = r => `repos/${repo}/${r}?since=${since}&sort=created&direction=asc`;
  const pulls = new Set(merged.map(m => m.number)), out = new Map();
  const userOf = c => ({ login: c.user?.login, type: c.user?.type });
  const issueComments = pagesOf(route("issues/comments"), gh, c => {
    checkIssueComment?.(c);
    const issue = numberOf(c?.issue_url);
    const ours = typeof c?.user?.login === "string" && c.user.login.toLowerCase() === owner.toLowerCase();
    if (ours && owner) directReview?.(issue, c);
    if (!pulls.has(issue) || !(codexFind(c) || ours)) return null;
    return { issue, user: userOf(c), body: c.body, in_reply_to_id: c.in_reply_to_id };
  });
  // A weak check can be named even on a pull request that did not merge in this span (check-cost.mjs).
  const inline = pagesOf(route("pulls/comments"), gh, c => {
    if (typeof c?.body !== "string" || !codexFind(c)) return null;
    const { pull_request_url, created_at, body, path, line, original_line } = c;
    const { commit_id, original_commit_id, start_line, original_start_line, side, start_side, subject_type } = c;
    return { pull_request_url, created_at, body, path, line, original_line, user: userOf(c),
      commit_id, original_commit_id, start_line, original_start_line, side, start_side, subject_type };
  });
  const threads = Map.groupBy(issueComments, c => c.issue), finds = Map.groupBy(inline, c => numberOf(c.pull_request_url));
  for (const m of merged) {
    const named = rulesNamed(threads.get(m.number) ?? [], finds.get(m.number) ?? [], owner);
    for (const rule of named) out.set(rule, (out.get(rule) ?? 0) + 1);
  }
  return { findings: out, inline, merged };
}

// What the three questions of pruning-questions.mjs read beyond the numbers (#2407), from the merged pull requests
// `merged`, the bugs `bugs` and the issues labelled `correction`: `merged`, their count; `picked`, by file, how many
// named it on their line "Read for it:" (reading.mjs's listed, a copy's `core/` read past); `bugs`, by path of `files`
// (the rules' checks and their tests), the numbers of the span's bugs from the owner's account, not closed as not
// planned, that name it in their title or text, so that one naming a check and its test counts once against a rule, as check-cost.mjs's wronglyOf reads them; `rounds`, by rule key,
// the merged pull requests whose review findings named it (findingsOf's), each a round of review at least; and
// `prevented`, by rule key, the corrections of the span from the owner's account, not closed as not planned, whose
// text names it on a line "Rule:".
export async function questionsOf({ from, to, owner, filings, all, files, merged, bugs, findings }) {
  const { listed } = await import("./reading.mjs"), { ruleOf } = await import("./review-record.mjs");
  const picked = {};
  for (const m of merged) for (const f of new Set((listed(m.body) ?? []).map(f => f.replace(/^core\//u, "")))) picked[f] = (picked[f] ?? 0) + 1;
  const ours = ownIn({ from, to, owner });
  const keyOf = new Map(all.map(r => [ruleOf(r.key), r.key])), byKey = m => Object.fromEntries([...m].map(([k, n]) => [keyOf.get(k), n]).filter(([k]) => k));
  const named = new Map();
  // A second, filtered listing can lose a filing the outcome census just verified.
  if (!Array.isArray(filings)) throw new Error("Correction coverage incomplete. Supply the verified filings");
  for (const c of filings) {
    if (!ours(c)) continue;
    for (const k of new Set(rulesIn(c.body ?? ""))) named.set(k, (named.get(k) ?? 0) + 1);
  }
  return { merged: merged.length, picked, bugs: bugsNaming(bugs.filter(ours), files), rounds: byKey(findings), prevented: byKey(named) };
}

// Whether an issue was filed from `from` to `to` by the owner's account `owner`, no pull request and not closed as not
// planned (floor rule 4; as check-cost.mjs's wronglyOf reads them).
function ownIn({ from, to, owner }) {
  const span = bounds(from, to);
  return x => within(span, x.created_at) && !x.pull_request && x.state_reason !== "not_planned"
    && String(x.user?.login ?? "").toLowerCase() === owner.toLowerCase();
}

// Different spellings of a boundary instant must put a filing and its citation in the same span.
const bounds = (from, to) => ({ from: Date.parse(from), to: Date.parse(to) });
function within({ from, to }, value) {
  const at = timeOf(value);
  return at !== null && at >= from && at < to;
}

// For each path of `files`, the numbers of the bugs `filed` that name it in their title or text.
const bugsNaming = (filed, files) => Object.fromEntries(files.map(f => [f, filed.filter(b => `${b.title ?? ""}\n${b.body ?? ""}`.includes(f)).map(b => b.number)]));

// Compare the declaration, so unrelated edits and equivalent instants can agree.
function declaration(at, body) {
  const { pull, kind } = noteDeclaration(body);
  return { at: timeOf(at), pull, kind, rules: kind ? new Set(rulesIn(body)) : null };
}

function sameNote(prior, c, owner) {
  const login = c.user?.login;
  if (typeof login !== "string" || !login.trim()) return false;
  if (!same(login, owner)) return !prior;
  const body = c.body ?? "";
  return prior && typeof body === "string" && isDeepStrictEqual(prior, declaration(c.created_at, body));
}

// The outcomes' direct measures and the corrections of each kind, from `from` to `to`, as outcomes-read.mjs reads
// them: { direct: { key: count }, corrections: { kind: count } }. Read whole, with no budget: the look's job has one
// for its five minutes, and a reading it cuts short would count what it left unread as none; a pruning runs once in
// two months, in a session.
async function outcomesOf({ repo, from, to, owner, gh }) {
  const { read } = await import("./outcomes-read.mjs"), w = bounds(from, to);
  const declarations = new Map(), noteFilings = [];
  const index = noteIndex((issue, notes) => {
    for (const note of notes) {
      const facts = declaration(note.at, note.body);
      declarations.set(note.id, facts);
      // A correction inherits the issue's eligibility, but has its own author, date and citations.
      if (facts.kind) noteFilings.push({ state_reason: issue.state_reason, user: note.user, created_at: note.at, body: note.body });
    }
  });
  const data = read(repo, w.from, w.to, owner, gh, { calls: Infinity, ms: Infinity }, index);
  const inSpan = data.correctionEvidence.records.filter(c => within(w, c.at));
  if (data.correctionEvidence.incomplete || inSpan.some(c => c.unknownKind)) throw new Error("Correction coverage incomplete. Retry with a complete issue and comment listing before recording the span");
  data.corrections = data.correctionEvidence.records;
  const corrections = Object.fromEntries(KINDS.map(k => [k, inSpan.filter(c => c.kind === k).length]));
  // Pruning needs the raw count of misreads, independent of the rate's merge denominator.
  const direct = Object.fromEntries(DIRECT.map(m => [m.key, m.key === "misread" ? corrections.misread : m.of(data, w).n]));
  // Later repository listings include unsampled threads. Check before author and month filters.
  const verified = new Set(data.filings.map(i => i.number));
  function checkIssueComment(c) {
    const id = c?.id, url = c?.issue_url;
    const prior = index.issueOf(id);
    const issue = typeof url === "string" ? Number(/(?:^|\/)issues\/([1-9]\d*)$/u.exec(url)?.[1]) : null;
    if (!verified.has(prior) && !verified.has(issue)) return;
    if (issue !== prior || !sameNote(declarations.get(id), c, owner)) {
      throw new Error("Correction coverage incomplete. Retry with consistent comment identities and declarations");
    }
  }
  return { heads: data.heads, direct, corrections, filings: data.filings.concat(noteFilings), checkIssueComment };
}

// The steps that failed on a pull request from `from` to `to`, each "<workflow>#<step's name>": { step: count }, read
// from the jobs of every attempt (filter=all), page by page, of each run that did not succeed (a failure, or one cancelled after a step
// failed, as a newer push cancels one) or was run again, so that no failure a later attempt or push hid is lost; only those of `known` (the core's own steps), so that no name a fork's own workflow gives its
// steps reaches the record.
export const firedOf = span => runsRead(span).fired;

// A later span will never revisit a run created in this one. Refuse a partial snapshot before
// --record writes its end, even if a rerun started between reading the run and its jobs.
const active = row => row.status !== undefined && row.status !== "completed";
function requireFinal(run, row, what) {
  if (active(row) || !row.conclusion) throw new Error(`run ${run.id} has no final ${what} result. Retry --record once the run and its jobs finish`);
}

function checkJob(run, job) {
  if (aCommit(run.head_sha) && job.head_sha != null && run.head_sha !== job.head_sha)
    throw new Error(`run ${run.id} has conflicting job revisions. Check the run head before --record`);
  const conclusion = jobConclusion(job);
  // With no job metadata, only a finished run with final step results supplies evidence.
  if (!job.steps?.length || ["status", "conclusion", "created_at", "started_at", "completed_at"].some(key => key in job))
    requireFinal(run, { status: job.status, conclusion }, "job");
  return conclusion;
}

function stepsIn(run, gh, repo, requireTotals, jobIds) {
  const jobs = jobsOf(repo, run, gh, requireTotals, jobIds);
  const intervals = retryIntervals(jobs);
  return jobs.flatMap(job => {
    const conclusion = checkJob(run, job);
    const interval = intervals.get(job.id);
    const incomplete = run.run_attempt > 1 && conclusion === "success" && interval && !interval.timedSuccess;
    if (interval?.ambiguous || job.steps?.length && (incomplete || interval?.unverifiedSteps))
      throw new Error(`run ${run.id} has uncertain retry intervals. Check job creation times and step results before --record`);
    return interval?.copied ? [] : job.steps ?? [];
  });
}

// The same runs read once for the checks' cost too (check-cost.mjs). Save the version at which each workflow's
// keys were assigned, plus the workflows with failures whose attribution remains unknown. Keep `ran` by step,
// for each step of `known` the run read: the heads and the pull requests it failed on, and how long it ran each time
// it passed or failed (a step skipped after a failure ran no time).
export function runsRead({ repo, from, to, gh, known, steps, requireTotals }) {
  const start = Date.parse(from), end = Date.parse(to);
  const fireRevisions = {}, unreadFires = new Set();
  const fired = {}, ran = {}, jobIds = new Set();
  const runs = runsOf(repo, start, end, gh, requireTotals).filter(run => {
    // GitHub's query has whole-second precision. Assign all attempts by the run's creation time.
    const created = timeOf(run.created_at);
    if (created === null) throw new Error(`run ${run.id} has no readable created_at`);
    if (!(created >= start && created < end)) return false;
    if (requireTotals) checkRun(run);
    requireFinal(run, run, "workflow");
    return !["success", "skipped"].includes(run.conclusion) || run.run_attempt > 1;
  });
  const blobs = steps?.[blobsOf]?.(runs);
  for (const run of runs) {
    for (const x of stepsIn(run, gh, repo, requireTotals, jobIds)) {
      requireFinal(run, x, "step");
      const match = runStep(steps, run, x?.name, blobs);
      if (x?.conclusion === "failure") {
        if (match === null) unreadFires.add(run.path);
        if (match?.revision && known.has(match.key)) fireRevisions[run.path] = match.revision;
      }
      const id = match?.key;
      if (known.has(id)) tally(ran[id] ??= { heads: [], prs: [], seconds: [] }, fired, id, run, x);
    }
  }
  return { fired, ran, fireRevisions, unreadFires: [...unreadFires] };
}

// Keep path and name separate while reading the run. A Git-backed workflow needs proof of what ran.
// A job from an unknown workflow cannot donate a key by putting part of a known path in its step name.
function runStep(steps, run, name, blobs) {
  const list = steps?.[run.path];
  if (!list && blobs) return undefined;
  if (typeof name !== "string") return null;
  if (!list?.resolve) return { key: `${run.path}#${name}` };
  const blob = blobs?.get(run);
  if (!blob) return null;
  const match = list.resolve(name, undefined, blob);
  if (!match || currentFiles(match.key, steps).length !== 1) return null;
  return match;
}

// One known step `x` of the run `run` added to its counts `r` and to `fired`.
function tally(r, fired, id, run, x) {
  const took = (Date.parse(x.completed_at) - Date.parse(x.started_at)) / 1000;
  if (["success", "failure"].includes(x.conclusion) && took >= 0) r.seconds.push(took);
  if (x.conclusion !== "failure") return;
  fired[id] = (fired[id] ?? 0) + 1;
  const pr = run.pull_requests?.[0]?.number ?? run.head_branch ?? run.head_sha;
  if (run.head_sha && !r.heads.includes(run.head_sha)) r.heads.push(run.head_sha);
  if (pr != null && !r.prs.includes(pr)) r.prs.push(pr);
}

// Each rule's citations from `from`'s month to `to`'s (cited.mjs): { key: count }.
async function citedOf({ repo, from, to, gh, all, checkIssueComment }) {
  const { texts, count, matchers, after } = await import("./cited.mjs");
  const out = {}, m = matchers(all);
  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = after(month)) {
    for (const [, s] of count(texts(repo, month, gh, checkIssueComment).items, m)) for (const [k, x] of s.by) out[k] = (out[k] ?? 0) + x;
  }
  return out;
}

// The counts of `repo` from `from` to `to` (ISO times), through `gh` (labels.mjs's ghApi form): { numbers, direct,
// corrections, fired, fireRevisions, unreadFires, cited, checks, merged, picked, bugs, rounds, prevented }, the last five questionsOf's, `bugs` by
// each path of `files`; `checks` each check's cost (check-cost.mjs's costs, from the workflows' `steps`), each rule's number as `numbers` (an entry's) names it: its findings, its check's
// fires (of the steps `stepsOfRule(key)` gives), or the corrections of a kind; the failed steps only of `known`.
export async function counts({ repo, from, to, owner, gh, all, numbers, stepsOfRule, known, steps = {}, files = [], root = ROOT, requireTotals }) {
  const span = { repo, from, to, owner, gh }, { ruleOf } = await import("./review-record.mjs"), cost = await import("./check-cost.mjs"), { pagesOf } = await import("./labels.mjs");
  const { fired, ran, fireRevisions, unreadFires } = runsRead({ ...span, known, steps, requireTotals });
  const { checkFindings } = await import("./check-findings.mjs"), { direct, corrections, heads, filings, checkIssueComment } = await outcomesOf(span);
  const posted = checkFindings({ ...span, heads, steps, root });
  const { findings, inline, merged } = await findingsOf({ ...span, directReview: posted.read, checkIssueComment });
  const cited = await citedOf({ ...span, all, checkIssueComment });
  const bugs = pagesOf(`repos/${repo}/issues?labels=bug&state=all&since=${sinceIncluding(Date.parse(from))}`, gh);
  const unreadInline = new Set();
  const weak = cost.weakOf(inline, { ...span, steps, known, posted: posted.locations, unreadInline, fireRevisions });
  const checks = cost.costs({ fired, ran, wrongly: cost.wronglyOf(bugs, { ...span, known, steps }), weak });
  const of = {
    findings: key => findings.get(ruleOf(key)) ?? 0,
    "check fires": key => {
      const ids = [...new Set(stepsOfRule(key))];
      if (ids.some(id => uncertainStep(id, unreadFires))) return null;
      return ids.reduce((sum, x) => sum + (fired[x] ?? 0), 0);
    },
  };
  const nums = Object.fromEntries(Object.entries(numbers).filter(([, n]) => NUMBER.test(n)).map(([key, n]) => {
    const what = NUMBER.exec(n)[1];
    return [key, of[what] ? of[what](key) : corrections?.[what.slice("correction: ".length)] ?? null];
  }));
  return { numbers: nums, direct, corrections, fired, fireRevisions, unreadFires, cited, checks, unreadWeak: [...posted.unread], unreadInline: [...unreadInline], ...await questionsOf({ ...span, filings, all, files, merged, bugs, findings }) };
}
