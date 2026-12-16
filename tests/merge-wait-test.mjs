// Tests the wait from ready to merge (scripts/merge-wait.mjs; #2217) through a stand-in for gh: the hours from each
// merged pull request's last marking ready (or opening) to its merge, their median and 90th percentile, the open ones
// ready and draft apart, the split of one's hours by what held it, each hour counted once in its order, the mark read
// from the shape check's config, the reviews' answers read as the review rounds read them (the owner's posted reviews,
// Codex's finds inline), each check's own run, the look's issue opened past the mark and closed under it, left as it
// stands where GitHub did not answer, and what GitHub answers in a hostile form read without a throw. Run by the core's tests
// workflow (.github/workflows/tests.yml).
//
//   node tests/merge-wait-test.mjs
import fs from "node:fs";
import path from "node:path";
import { checksSpans, dueIssue, heldBy, inlineOf, line, markOf, measure, medianOf, p90Of, reportLine, split, TITLE } from "../scripts/merge-wait.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { MERGE_WAIT } from "../scripts/shape-config.mjs";
import { CODEX } from "../scripts/review-codex.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const H = 3600000, T0 = Date.UTC(2026, 11, 1, 0, 0);
const at = h => new Date(T0 + h * H).toISOString();
const sha = letter => letter.repeat(40);

// (the median and the 90th percentile by the nearest rank, each to a tenth; none of nothing)
ok(medianOf([4, 1, 3, 2]) === 2.5 && medianOf([5, 1, 3]) === 3 && medianOf([]) === null, "the median of an even and an odd count, and of none");
ok(p90Of([1, 2, 3, 4]) === 4 && p90Of(Array.from({ length: 10 }, (_, i) => i + 1)) === 9 && p90Of([]) === null, "the 90th percentile by the nearest rank, and of none");

// The measure: #1, #2, #3 merged into main, oldest first, #9 into another branch left out; #2 marked ready twice, the
// last counting; #3 never a draft, counted from its opening; two open, one a draft.
const pulls = [
  { number: 3, merged_at: at(30), created_at: at(20), base: { ref: "main" } },
  { number: 9, merged_at: at(25), created_at: at(0), base: { ref: "other" } },
  { number: 2, merged_at: at(12), created_at: at(0), base: { ref: "main" } },
  { number: 1, merged_at: at(4), created_at: at(1), base: { ref: "main" } },
];
const timelines = { 1: [], 2: [{ event: "ready_for_review", created_at: at(2) }, { event: "ready_for_review", created_at: at(6) }], 3: [{ event: "commented", created_at: at(21) }] };
const open = [{ number: 5, draft: true }, { number: 6, draft: false }, null, "x"];
const gh = route => {
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main" });
  if (route.includes("pulls?state=closed")) return JSON.stringify(pulls);
  if (route.includes("pulls?state=open")) return JSON.stringify(open);
  const t = /issues\/(\d+)\/timeline/.exec(route);
  if (t) return JSON.stringify(timelines[t[1]] ?? []);
  throw new Error(`no such route: ${route}`);
};
const m = measure({ repo: "o/n", count: 3, gh });
ok(m.read === 3 && m.pulls.map(p => `${p.number}:${p.hours}`).join() === "1:3,2:6,3:10", "each one's hours run from its last marking ready, or its opening where it was never a draft", JSON.stringify(m.pulls.map(p => [p.number, p.hours])));
ok(m.median === 6 && m.p90 === 10, "their median and 90th percentile", `${m.median} ${m.p90}`);
ok(m.open.ready === 1 && m.open.draft === 1, "the open ones, ready and draft apart, a row in no form passed over", JSON.stringify(m.open));
ok(m.pulls[0].before === null && m.pulls[1].before === T0 + 4 * H, "each knows the merge before it, the oldest none", JSON.stringify(m.pulls.map(p => p.before)));
const two = measure({ repo: "o/n", count: 2, gh });
ok(two.read === 2 && two.pulls[0].number === 2 && two.pulls[0].before === T0 + 4 * H, "with one more read than counted, the oldest gives only the merge before the next", JSON.stringify(two.pulls.map(p => [p.number, p.before])));
let said = "";
try { measure({ repo: "o/..", gh: () => { throw new Error("no call is made"); } }); } catch (e) { said = e.message; }
ok(/names no repository\. Mend: name it as <owner>\/<name>$/.test(said), "a repository in no form is refused before any call, with its mend", said);
ok(/of the last 3 merged pull requests, a median of 6\.0 h and a 90th percentile of 10\.0 h .* against the mark of 8 h; open when read, 1 ready and 1 draft/.test(line(m, 8)) && /not read/.test(line({ read: 0 }, 8)), "the state report's line, and with nothing read, that", line(m, 8));

// The split: ready at 0 and merged at 10 hours; the merge before it at 0.5; the label needs-owner from 1 to 2; a code
// review with a blocking finding at 3, a push at 4 with its checks from 4 to 4.5, a review with none at 5, each posted
// by the owner's account "o".
const review = n => `Code review: ${sha("a")}\n\nBlocking findings: ${n}.\n`;
const owner = { login: "o", type: "User" };
const one = { number: 7, ready: T0, merged: T0 + 10 * H, before: T0 + 0.5 * H, hours: 10, rows: [
  { event: "labeled", label: { name: "needs-owner" }, created_at: at(1) },
  { event: "unlabeled", label: { name: "needs-owner" }, created_at: at(2) },
  { event: "commented", user: owner, body: review(1), created_at: at(3) },
  { event: "committed", sha: sha("b"), committer: { date: at(4) } },
  { event: "commented", user: owner, body: review(0), created_at: at(5) },
  { event: "commented", body: "a word in passing", created_at: at(6) },
] };
const spans = { [sha("b")]: [[T0 + 4 * H, T0 + 4.5 * H]] };
let s = split(one, x => spans[x] ?? null, "o");
ok(JSON.stringify(s) === JSON.stringify({ owner: 1, fixes: 1, reviews: 3, checks: 0, turn: 0, rest: 5 }), "each hour goes to the first that holds it: the owner, the fixes, the reviews, then the checks and the turn", JSON.stringify(s));
// (no review: a commit's checks from before its marking ready to an hour after, its turn to 2 hours, the rest after)
const quiet = { ...one, before: T0 + 2 * H, rows: [{ event: "committed", sha: sha("c"), committer: { date: at(-1) } }] };
s = split(quiet, x => (x === sha("c") ? [[T0 - 0.5 * H, T0 + H]] : null), "o");
ok(JSON.stringify(s) === JSON.stringify({ owner: 0, fixes: 0, reviews: 0, checks: 1, turn: 1, rest: 8 }), "a commit's checks before its turn, the turn to the merge before it, and the rest", JSON.stringify(s));
// (a find of Codex's, P1, inline, is a round of fixes to the next push, or to the merge where none came; a P2 is an
// answer that does not block)
const codex = { login: CODEX, type: "Bot" };
const find = (badge, h) => ({ in_reply_to_id: null, at: at(h), user: codex, body: `**<sub><sub>![${badge} Badge](https://img.shields.io/badge/${badge}-orange)</sub></sub> A point**` });
s = split({ ...quiet, before: null, rows: [], inline: [find("P1", 8)] }, () => null, "o");
ok(s.reviews === 8 && s.fixes === 2 && s.rest === 0, "an inline P1 of Codex's holds it in fixes to the merge where no push came", JSON.stringify(s));
s = split({ ...quiet, before: null, rows: [], inline: [find("P2", 8)] }, () => null, "o");
ok(s.reviews === 8 && s.fixes === 0 && s.rest === 2, "an inline P2 of Codex's answers its reviews and starts no round", JSON.stringify(s));
// (a posted review counts only from the owner's account; anyone else's is a word in passing, and so is a review on
// GitHub's own form)
s = split({ ...quiet, before: null, rows: [{ event: "commented", user: { login: "someone", type: "User" }, body: review(3), created_at: at(3) }, { event: "reviewed", state: "changes_requested", submitted_at: at(4) }] }, () => null, "o");
ok(s.reviews === 0 && s.fixes === 0 && s.rest === 10, "another account's posted review, and a review on GitHub's own form, hold nothing", JSON.stringify(s));
// (each check's own run: a check run again late, as the description's are on an edit, holds only its run, the turn
// the hours between)
s = split({ ...quiet, before: T0 + 9.5 * H }, x => (x === sha("c") ? [[T0, T0 + 0.2 * H], [T0 + 8.9 * H, T0 + 9 * H]] : null), "o");
ok(s.checks === 0.3 && s.turn === 9.2 && s.rest === 0.5, "a check run again late holds only its own run", JSON.stringify(s));
// (the label still on at the merge holds it to the merge)
s = split({ ...quiet, before: null, rows: [{ event: "labeled", label: { name: "needs-owner" }, created_at: at(9) }] }, () => null, "o");
ok(s.owner === 1 && s.rest === 9, "a needs-owner never taken off holds it to the merge", JSON.stringify(s));

// (what GitHub answers in a hostile form: dates in no form, events of no kind, a sha in no form never asked, labels of
// no shape; it reads what it can and throws nothing)
const asked = [];
const hostile = { ...one, rows: [
  { event: "labeled", label: "needs-owner", created_at: at(1) }, { event: 42, created_at: "yesterday" },
  { event: "committed", sha: "../../x", committer: { date: at(4) } }, { event: "committed", sha: sha("d"), committer: "now" },
  { event: "commented", body: { toString: null }, created_at: at(2) }, { event: "reviewed", submitted_at: at(3) }, {},
  { event: "commented", user: { login: { toString: null }, type: [] }, body: review(2), created_at: at(3) },
], inline: [null, "x", { user: codex, body: 7, at: "soon" }, { ...find("P0", 1), at: "x" }] };
let threw = null;
try { s = split(hostile, x => { asked.push(x); return null; }, "o"); } catch (e) { threw = e; }
ok(threw === null && asked.length === 0 && s.reviews === 0 && s.turn === 0.5 && s.rest === 9.5, "a hostile timeline is read without a throw, no commit in no form asked for its checks", String(threw?.message ?? JSON.stringify(s)));
ok(Object.values(heldBy(hostile, () => null, "o")).every(Array.isArray), "the spans of a hostile timeline are lists");
const runs = { check_runs: [null, "x", { name: "a", app: { slug: "g" }, started_at: at(1), completed_at: at(2) }, { name: "a", app: { slug: "g" }, started_at: at(3), completed_at: at(4) },
  { name: "b", started_at: at(0), completed_at: at(5), conclusion: "skipped" }, { name: "c", started_at: "soon", completed_at: at(9) }, { name: "d", started_at: at(6), completed_at: at(7) }] };
ok(JSON.stringify(checksSpans("o/n", sha("e"), () => JSON.stringify(runs))) === JSON.stringify([[T0 + 3 * H, T0 + 4 * H], [T0 + 6 * H, T0 + 7 * H]]), "a commit's checks are the latest run of each that ran, each its own, rows in no form and skipped ones passed over");
ok(checksSpans("o/n", sha("e"), () => JSON.stringify({ check_runs: "none" })).length === 0 && checksSpans("o/n", sha("e"), () => "").length === 0, "no checks, or an answer in no form, give no span");
// (the inline comments, in the form the review rounds read, of pages that end short, rows and fields in no form left out)
const pages = [];
const inl = inlineOf("o/n", 7, route => { pages.push(route); return JSON.stringify(route.endsWith("page=1") ? [...Array(99).fill(null), { in_reply_to_id: "x", created_at: 5, user: { login: [] }, body: null }, find("P1", 1)].slice(0, 100) : [{ ...find("P1", 2), created_at: at(2), in_reply_to_id: 4 }]); });
ok(pages.length === 2 && pages[0] === "repos/o/n/pulls/7/comments?per_page=100&page=1" && inl.length === 2 && JSON.stringify(inl[0]) === JSON.stringify({ in_reply_to_id: null, at: "", user: { login: "", type: "" }, body: "" }) && inl[1].in_reply_to_id === 4 && inl[1].at === at(2), "the inline comments are read page by page, fields in no form made empty", JSON.stringify(inl));
ok(inlineOf("o/n", 7, () => "[]").length === 0, "an empty page gives no inline comment");
let badPage;
try { inlineOf("o/n", 7, () => "{}"); } catch (e) { badPage = e.message; }
ok(/no list/.test(badPage), "an answer in no form cannot prove there were no inline comments");
let asks = 0;
const full = inlineOf("o/n", 7, () => { asks++; return JSON.stringify(Array(100).fill(find("P2", 1))); });
ok(asks === 10 && full.length === 1000, "the inline comments are read to 10 pages and no further, every page full", String(asks));
// (an owner that is no account's login counts no posted review, so a comment with no login is no one's)
const loginless = { ...quiet, before: null, rows: [{ event: "commented", user: null, body: review(2), created_at: at(3) }] };
ok(["", undefined, "a b"].every(o => split(loginless, () => null, o).fixes === 0), "with no owner's login, a comment with no login holds nothing");

// The mark: the shape check's config's "merge-wait", else MERGE_WAIT.
const project = mark => {
  const root = scratchDir("merge-wait-");
  if (mark !== undefined) {
    fs.mkdirSync(path.join(root, ".github"));
    fs.writeFileSync(path.join(root, ".github/shape.json"), JSON.stringify({ baseline: ".github/shape-baseline.json", code: ["scripts"], "merge-wait": mark }));
  }
  return root;
};
const manifest = "| *shape check* | `scripts/shape.mjs` with `.github/shape.json` |\n";
ok(markOf(project(), manifest) === MERGE_WAIT && MERGE_WAIT === 8, "with no config, the mark is 8 hours");
ok(markOf(project(12), manifest) === 12, "the config's merge-wait is the mark", String(markOf(project(12), manifest)));
const refused = reportLine("o/n", project(), manifest, () => { throw new Error("HTTP 403"); });
ok(/^- the wait from ready to merge: not read \(GitHub did not answer .*`pull-requests: read`\)\.$/.test(refused), "where GitHub did not answer, the state report's line says not read, and what the look's job needs", refused);

// The look's issue: closed under the mark, opened past it with what it holds back first, left as it stands where
// GitHub did not answer, and none where no repository is named.
const none = () => [];
const under = dueIssue({ repo: "o/n", manifest }, () => m, project(), none, none);
ok(under.title === TITLE && under.body === null && !under.unread, "under the mark (a median of 6 of 8 hours) the look closes its issue", JSON.stringify(under));
const past = dueIssue({ repo: "o/n", manifest }, () => m, project(4), none, none);
ok(past.title === TITLE && past.owner === false && /^While this issue stands open, the orchestrator starts no new lane except for urgent defects under the lane rules/.test(past.body), "past the mark (6 of 4 hours) it opens one, queued, whose first line states the lane hold and its urgent defect exception", JSON.stringify(past));
ok(/the rest: 16 h/.test(past.body) && /The slowest:\n- #3: 10 h \(the rest 10 h\)\n- #2: 6 h/.test(past.body), "it gives where the hours of those past the mark went, and names the slowest first", past.body);
const unread = dueIssue({ repo: "o/n", manifest }, () => { throw new Error("HTTP 403"); }, project(), none, none);
ok(unread.title === TITLE && unread.body === null && /could not be read: HTTP 403/.test(unread.unread), "where GitHub did not answer, it leaves the issue as it stands", JSON.stringify(unread));
const noChecks = dueIssue({ repo: "o/n", manifest }, () => ({ ...m, pulls: [{ ...one, hours: 10 }] }), project(4), () => { throw new Error("HTTP 502"); }, none);
ok(/checks or comments .* could not be read: HTTP 502/.test(noChecks.unread ?? ""), "where a commit's checks could not be read, the same", JSON.stringify(noChecks));
const noInline = dueIssue({ repo: "o/n", manifest }, () => ({ ...m, pulls: [{ ...one, hours: 10 }] }), project(4), none, () => { throw new Error("HTTP 504"); });
ok(/could not be read: HTTP 504/.test(noInline.unread ?? ""), "and where its inline comments could not be read", JSON.stringify(noInline));
// (the reviews counted are the look's owner's, the repository's owner where none is named)
const owned = (o, ctx) => dueIssue({ repo: "o/n", manifest, ...ctx }, () => ({ ...m, read: 1, median: 10, pulls: [{ ...one, rows: [{ event: "commented", user: { login: o, type: "User" }, body: review(1), created_at: at(3) }], hours: 10 }] }), project(4), none, none).body;
ok(/rounds of fixes: 7 h/.test(owned("o", {})) && /rounds of fixes: 7 h/.test(owned("x", { owner: "x" })) && /rounds of fixes: 0 h/.test(owned("x", {})), "a posted review counts from the look's owner, else the repository's", owned("x", {}));
ok(dueIssue({ manifest }, () => m) === null && dueIssue({ repo: "o/.." }, () => m) === null, "no repository named in its form, no issue");

// The lane median (#2343) uses each PR's own label intervals, including below the mark. The display stays elapsed.
const label = (h, event = "labeled") => ({ event, label: { name: "needs-owner" }, created_at: at(h) });
const off = h => label(h, "unlabeled");
const root = project();
const issue = (sample, inline = none) => dueIssue({ repo: "o/n", manifest }, () => sample, root, none, inline);
const calls = [];
const sample = (hours, rows) => measure({ repo: "o/n", gh: route => {
  if (route.includes("state=closed")) return JSON.stringify(hours.map((h, i) => ({ ...pulls[0], number: i + 1, created_at: at(0), merged_at: at(h) })));
  const n = /issues\/(\d+)\/timeline/.exec(route)?.[1];
  if (!n) return gh(route);
  calls.push(n);
  return JSON.stringify(rows[n] ?? []);
} });
const adjusted = sample([7, 9, 11], { 2: [label(1), off(3)] });
ok(adjusted.median === 9 && adjusted.p90 === 11 && adjusted.laneMedian === 7 && calls.join() === "1,2,3" && !issue(adjusted).body && !issue(adjusted).unread,
  "7, 9, 11 h with 2 h labeled on the middle PR closes at 7 h with one timeline apiece", line(adjusted, 8));
const clipped = sample([12], { 1: [label(2), label(3), ...timelines[2], off(7), label(9), off(14), label(20)] });
ok(clipped.median === 6 && clipped.laneMedian === 2, "only the union after the last ready and before merge counts");
const held = sample([7, 9, 11, 15], { 1: [label(2)], 4: [label(11.5), label(12)] });
const detail = issue(held).body;
ok(held.laneMedian === 10 && /lane median of 10.0 h/.test(detail) && /#4: 15 h \(waiting on the owner .* 3.5 h/.test(detail), "an ongoing label counts once to merge and remains in the elapsed breakdown", detail);
const many = sample(Array(30).fill(9), Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, [off(4), label(1), label(3), label(5), off(6)]])));
ok(many.read === 30 && many.laneMedian === 7 && many.median === 9, "sort label events, union repeated adds and count two intervals on each of half of 30 PRs");
const near = sample([9], { 1: [label(0), off(0.99)] });
const justOver = sample([9], { 1: [label(0), off(0.949)] });
ok(near.laneMedian === 8 && !issue(near).body && justOver.laneMedian === 8.1 && /lane median of 8.1 h/.test(issue(justOver).body),
  "deduct precise intervals, then round the median to tenths before comparing it to the mark");
const unlabeledNear = sample([8.01], {});
ok(unlabeledNear.laneMedian === unlabeledNear.median && !issue(unlabeledNear).body && !issue(sample([9], { 1: [label(0), off(1)] })).body,
  "a wait that rounds to the mark closes the issue with and without owner time");
const reranked = sample([7, 9, 11, 13], { 1: [label(2)], 3: [label(4)] });
ok(reranked.laneMedian === 6.5, "subtract on every observation before ranking, including waits below the mark");
const afterMerge = sample([10], { 1: [label(1), off(3), { event: "unlabeled", label: { name: 42 }, created_at: at(12) }] });
ok(afterMerge.laneMedian === 8 && afterMerge.pulls[0].ownerSpans?.length === 1 && !issue(afterMerge).body,
  "a malformed label after merge does not spoil the valid owner interval during the wait");
const ready = { event: "ready_for_review", created_at: at(2) };
const beforeOpen = sample([11], { 1: [label(-1), ready] });
ok(beforeOpen.laneMedian === 9 && /incomplete.*#1/i.test(issue(beforeOpen).body),
  "an impossible label transition before opening leaves owner time unknown and keeps elapsed time");
const duringDraft = sample([11], { 1: [label(1), ready] });
ok(duringDraft.laneMedian === 0 && !issue(duringDraft).body,
  "a label applied during the draft counts from ready through merge");

for (const rows of [[label(1), { ...off(2), created_at: "soon" }], [label(1), null], [label(1), { event: "unlabeled" }],
  [label(1), { event: "ready_for_review" }], [off(1), label(3)], Array(100).fill(label(1))]) {
  const uncertain = sample([9], { 1: rows });
  ok(uncertain.laneMedian === 9 && /incomplete.*#1/i.test(issue(uncertain).body), "an incomplete timeline keeps elapsed time and names the PR");
}
const oversized = [...Array(98).fill({ event: "commented", created_at: at(22) }), label(21), off(25), { event: "ready_for_review", created_at: at(25) }];
const timelineReads = [];
const overfull = measure({ repo: "o/n", count: 1, gh: route => {
  if (!route.includes("issues/3/timeline")) return gh(route);
  timelineReads.push(route);
  return JSON.stringify(route.endsWith("page=1") ? oversized : []);
} });
ok(timelineReads.length === 1 && overfull.median === 10 && overfull.laneMedian === 10 && /incomplete.*#3/i.test(issue(overfull).body),
  "an overfull timeline page contributes no ready mark or label events and keeps the elapsed wait");
for (const route of ["o/n", "state=open", "timeline"]) {
  const read = repo => measure({ repo, gh: r => (route === "o/n" ? r === "repos/o/n" : r.includes(route)) ? "{}" : gh(r) });
  ok(dueIssue({ repo: "o/n", manifest }, read, root, none, none).unread, `no list or branch at ${route} leaves the issue alone`);
}
const withClosed = (rows, read = gh) => measure({ repo: "o/n", gh: route => route.includes("state=closed") ? JSON.stringify(rows) : read(route) });
for (const rows of [[{}], [pulls[0], { merged_at: "soon" }]]) {
  const unreadClosed = dueIssue({ repo: "o/n", manifest }, () => withClosed(rows), root, none, none);
  ok(unreadClosed.body === null && unreadClosed.unread, "a malformed closed pull request row leaves the issue alone");
}
ok(withClosed([]).read === 0 && !issue(withClosed([])).body && !issue(withClosed([])).unread,
  "a genuinely empty closed pull request list allows the issue to close");
const firstSlow = { ...pulls[0], number: 1, created_at: at(0), merged_at: at(11) };
const secondSlow = { ...firstSlow, number: 2, merged_at: at(12) };
const waitHistory = route => route.includes("timeline") ? JSON.stringify(route.includes("issues/1/") ? [label(1), off(4)] : []) : gh(route);
const bothSlow = withClosed([firstSlow, secondSlow], waitHistory);
ok(bothSlow.laneMedian === 10 && issue(bothSlow).body, "both default-branch waits are required to establish the ten-hour hold");
for (const bad of [{ number: undefined }, { number: 0 }, { number: -1 }, { number: 1.5 }, { base: undefined }, { base: { ref: " " } },
  { base: { ref: 42 } }, { base: { ref: "feature..broken" } }]) {
  const indeterminate = dueIssue({ repo: "o/n", manifest }, () => withClosed([firstSlow, { ...secondSlow, ...bad }], waitHistory), root, none, none);
  ok(indeterminate.body === null && indeterminate.unread, "an unknown pull request identity or target leaves the hold alone", JSON.stringify(bad));
}
const firstOnly = withClosed([firstSlow, { ...secondSlow, base: { ref: "feature/next" } }, { merged_at: null }], waitHistory);
ok(firstOnly.laneMedian === 8 && firstOnly.read === 1 && !issue(firstOnly).body && !issue(firstOnly).unread,
  "a valid other branch and an explicitly unmerged pull request leave the sample");
const missingOpening = labels => withClosed([{ ...firstSlow, created_at: "soon" }],
  route => route.includes("timeline") ? JSON.stringify([ready, ...labels]) : gh(route));
const unknownDraft = missingOpening([label(1)]);
ok(unknownDraft.laneMedian === 9 && /incomplete.*#1/i.test(issue(unknownDraft).body),
  "an unreadable opening prevents deduction for a pre-ready label");
const knownReadySpan = missingOpening([label(3), off(5)]);
ok(knownReadySpan.laneMedian === 7 && !issue(knownReadySpan).body,
  "a sound interval with both events after the known ready time can still count");
const redrafted = withClosed([{ ...firstSlow, created_at: "soon", merged_at: at(14) }], route => route.includes("timeline")
  ? JSON.stringify([{ event: "ready_for_review", created_at: at(1) }, { event: "convert_to_draft", created_at: at(2) },
    label(3), { event: "ready_for_review", created_at: at(5) }, off(7)])
  : gh(route));
ok(redrafted.median === 9 && redrafted.laneMedian === 7 && !issue(redrafted).body && !issue(redrafted).unread,
  "with opening unreadable, the first ready mark validates a label during a later draft and the last starts the wait");
const broken = issue(held, n => inlineOf("o/n", n, r => r.endsWith("page=1") ? JSON.stringify(Array(100).fill({})) : "{}"));
ok(/checks or comments/.test(broken.unread), "an unread second inline page leaves the issue alone");

console.log(`\n${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
