// Tests the wait from ready to merge (scripts/merge-wait.mjs; #2217) through a stand-in for gh: the hours from each
// merged pull request's last marking ready (or opening) to its merge, their median and 90th percentile, the open ones
// ready and draft apart, the split of one's hours by what held it, each hour counted once in its order, the mark read
// from the shape check's config, the look's issue opened past the mark and closed under it, left as it stands where
// GitHub did not answer, and what GitHub answers in a hostile form read without a throw. Run by the core's tests
// workflow (.github/workflows/tests.yml).
//
//   node tests/merge-wait-test.mjs
import fs from "node:fs";
import path from "node:path";
import { checksSpan, dueIssue, heldBy, line, markOf, measure, medianOf, p90Of, split, TITLE } from "../scripts/merge-wait.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { MERGE_WAIT } from "../scripts/shape-config.mjs";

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
// review with a blocking finding at 3, a push at 4 with its checks from 4 to 4.5, a review with none at 5.
const review = n => `Code review: ${sha("a")}\n\nBlocking findings: ${n}.\n`;
const one = { number: 7, ready: T0, merged: T0 + 10 * H, before: T0 + 0.5 * H, hours: 10, rows: [
  { event: "labeled", label: { name: "needs-owner" }, created_at: at(1) },
  { event: "unlabeled", label: { name: "needs-owner" }, created_at: at(2) },
  { event: "commented", body: review(1), created_at: at(3) },
  { event: "committed", sha: sha("b"), committer: { date: at(4) } },
  { event: "commented", body: review(0), created_at: at(5) },
  { event: "commented", body: "a word in passing", created_at: at(6) },
] };
const spans = { [sha("b")]: [T0 + 4 * H, T0 + 4.5 * H] };
let s = split(one, x => spans[x] ?? null);
ok(JSON.stringify(s) === JSON.stringify({ owner: 1, fixes: 1, reviews: 3, checks: 0, turn: 0, rest: 5 }), "each hour goes to the first that holds it: the owner, the fixes, the reviews, then the checks and the turn", JSON.stringify(s));
// (no review: a commit's checks from before its marking ready to an hour after, its turn to 2 hours, the rest after)
const quiet = { ...one, before: T0 + 2 * H, rows: [{ event: "committed", sha: sha("c"), committer: { date: at(-1) } }] };
s = split(quiet, x => (x === sha("c") ? [T0 - 0.5 * H, T0 + H] : null));
ok(JSON.stringify(s) === JSON.stringify({ owner: 0, fixes: 0, reviews: 0, checks: 1, turn: 1, rest: 8 }), "a commit's checks before its turn, the turn to the merge before it, and the rest", JSON.stringify(s));
// (a review that asks for changes is a round of fixes to the next push, or to the merge where none came)
s = split({ ...quiet, before: null, rows: [{ event: "reviewed", state: "changes_requested", submitted_at: at(8) }] }, () => null);
ok(s.reviews === 8 && s.fixes === 2 && s.rest === 0, "a review that asks for changes holds it in fixes to the merge where no push came", JSON.stringify(s));
// (the label still on at the merge holds it to the merge)
s = split({ ...quiet, before: null, rows: [{ event: "labeled", label: { name: "needs-owner" }, created_at: at(9) }] }, () => null);
ok(s.owner === 1 && s.rest === 9, "a needs-owner never taken off holds it to the merge", JSON.stringify(s));

// (what GitHub answers in a hostile form: dates in no form, events of no kind, a sha in no form never asked, labels of
// no shape; it reads what it can and throws nothing)
const asked = [];
const hostile = { ...one, rows: [
  { event: "labeled", label: "needs-owner", created_at: at(1) }, { event: 42, created_at: "yesterday" },
  { event: "committed", sha: "../../x", committer: { date: at(4) } }, { event: "committed", sha: sha("d"), committer: "now" },
  { event: "commented", body: { toString: null }, created_at: at(2) }, { event: "reviewed", submitted_at: at(3) }, {},
] };
let threw = null;
try { s = split(hostile, x => { asked.push(x); return null; }); } catch (e) { threw = e; }
ok(threw === null && asked.length === 0 && s.reviews === 3 && s.rest === 7, "a hostile timeline is read without a throw, no commit in no form asked for its checks", String(threw?.message ?? JSON.stringify(s)));
ok(Object.values(heldBy(hostile, () => null)).every(Array.isArray), "the spans of a hostile timeline are lists");
const runs = { check_runs: [null, "x", { name: "a", app: { slug: "g" }, started_at: at(1), completed_at: at(2) }, { name: "a", app: { slug: "g" }, started_at: at(3), completed_at: at(4) },
  { name: "b", started_at: at(0), completed_at: at(5), conclusion: "skipped" }, { name: "c", started_at: "soon", completed_at: at(9) }] };
ok(JSON.stringify(checksSpan("o/n", sha("e"), () => JSON.stringify(runs))) === JSON.stringify([T0 + 3 * H, T0 + 4 * H]), "a commit's checks span the latest of each that ran, rows in no form and skipped ones passed over");
ok(checksSpan("o/n", sha("e"), () => JSON.stringify({ check_runs: "none" })) === null && checksSpan("o/n", sha("e"), () => "") === null, "no checks, or an answer in no form, give no span");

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

// The look's issue: closed under the mark, opened past it with what it holds back first, left as it stands where
// GitHub did not answer, and none where no repository is named.
const under = dueIssue({ repo: "o/n", manifest }, () => m, project(), () => null);
ok(under.title === TITLE && under.body === null && !under.unread, "under the mark (a median of 6 of 8 hours) the look closes its issue", JSON.stringify(under));
const past = dueIssue({ repo: "o/n", manifest }, () => m, project(4), () => null);
ok(past.title === TITLE && past.owner === false && /^While this issue stands open, the orchestrator starts no new lane/.test(past.body), "past the mark (6 of 4 hours) it opens one, queued, whose first line says the orchestrator starts no new lane", JSON.stringify(past));
ok(/the rest: 16 h/.test(past.body) && /The slowest:\n- #3: 10 h \(the rest 10 h\)\n- #2: 6 h/.test(past.body), "it gives where the hours of those past the mark went, and names the slowest first", past.body);
const unread = dueIssue({ repo: "o/n", manifest }, () => { throw new Error("HTTP 403"); }, project(), () => null);
ok(unread.title === TITLE && unread.body === null && /could not be read: HTTP 403/.test(unread.unread), "where GitHub did not answer, it leaves the issue as it stands", JSON.stringify(unread));
const noChecks = dueIssue({ repo: "o/n", manifest }, () => ({ ...m, pulls: [{ ...one, hours: 10 }] }), project(4), () => { throw new Error("HTTP 502"); });
ok(/checks .* could not be read: HTTP 502/.test(noChecks.unread ?? ""), "where a commit's checks could not be read, the same", JSON.stringify(noChecks));
ok(dueIssue({ manifest }, () => m) === null && dueIssue({ repo: "o/.." }, () => m) === null, "no repository named in its form, no issue");

console.log(`\n${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
