// #2574: keep only what a comment reader needs, count a page before filtering it and never report partial coverage.
import assert from "node:assert/strict";
import { CODEX } from "../scripts/review-codex.mjs";
import * as reviews from "../scripts/review-record.mjs";
import * as prune from "../scripts/pruning-read.mjs";
import * as records from "../scripts/stand-in-record.mjs";
import { weakOf } from "../scripts/check-cost.mjs";
import { readPages } from "../scripts/gh-pages.mjs";
import { gitExec } from "../scripts/git-entry.mjs";
import { LIST, opens, pagesOf } from "../scripts/labels.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";
import { dueIssue, readFrom } from "../scripts/stand-in-missed.mjs";

const repo = "o/r", owner = "o", filed = "2026-10-10T00:00:00Z", at = "2026-10-11T00:00:00Z";
const idea = { number: 1, created_at: filed, user: { login: owner } };
const comment = { issue_url: "issues/2", created_at: at, user: { login: "O" }, body: "The stand-in's verdict: yes, sure." };
const full = JSON.stringify(Array(100).fill({ ...comment, body: "an unrelated comment" }));
const asked = [];
function gh(route) {
  asked.push(route);
  if (route.includes("/issues?")) return JSON.stringify([idea]);
  if (route.includes("/events?")) return "[]";
  if (route.endsWith("page=1")) return full;
  return JSON.stringify([{ ...comment, user: { login: "other" } }, comment]);
}

const read = readFrom(repo, owner, gh);
assert.equal(read.comments.length, 1, "drop unrelated and other accounts' comments, including a whole page");
assert.match(asked[1], /issues\/comments\?.*since=2026-10-09T23:59:59Z&per_page=100&page=1$/u);
assert.match(asked[2], /&page=2$/u);
assert.match(dueIssue({ repo, owner }, gh).body, /#1 .*missed by the call whose verdict stands on #2/u);
assert.equal(dueIssue({ repo, owner }, route => {
  assert.match(route, /issues\?/u);
  return "[]";
}).body, null, "no ideas need no comment history");
let count = 0;
const emptyPage = JSON.stringify(Array(100).fill(null));
const lastShort = pagesOf("comments", () => ++count < 500 ? emptyPage : JSON.stringify([...Array(98).fill(null), comment]), c => c);
assert.deepEqual(lastShort, [comment]);
count = 0;
const capped = dueIssue({ repo, owner }, route => {
  if (route.includes("/issues?")) return JSON.stringify([idea]);
  count++;
  return emptyPage;
});
assert.equal(count, 500);
assert.match(capped.unread, /500/u);
assert.equal(capped.body, null);
let projected = 0;
const rows = pagesOf("comments", route => {
  if (route === "comments?per_page=100&page=1") return full;
  assert.equal(route, "comments?per_page=100&page=2");
  assert.equal(projected, 100, "reduce each page before asking for another");
  return JSON.stringify([comment]);
}, c => { projected++; return c.body === comment.body ? c.created_at : null; });
assert.deepEqual(rows, [at]);
console.log("ok   comments reduced before the next page, partial history unread and only relevant dates read");
for (const bad of ["", "null", "{}", "<body>", "../page", JSON.stringify(Array(101).fill(null))]) {
  const failed = dueIssue({ repo, owner }, route => route.includes("/issues?") ? JSON.stringify([idea]) : bad);
  assert.ok(failed.unread && failed.body === null);
}
const unknown = readFrom(repo, owner, route => {
  assert.ok(!route.includes("since="));
  return JSON.stringify(route.includes("/issues?") ? [idea, { ...idea, number: 3, created_at: "../day" }] : [comment]);
});
assert.equal(unknown.comments.length, 1);

const record = open => records.recordOf(repo, owner, open, (route, jq, keep) => {
  if (route.includes("/issues?")) return [["1", "Missing", "O", false, filed], ["2", "Later", "o", false, at], ["3", "Pull", "o", true, at]];
  assert.equal(route.endsWith("since=2026-10-09T23:59:59Z"), open);
  return [["2", at, "o", "The stand-in's verdict matched"], ["2", filed, "O", "The stand-in's verdict: later, sure."],
    ["1", filed, "other", comment.body], ["4", at, "o", "unrelated"]].map(keep).filter(Boolean);
});
assert.match(record(false), /from 4 comments:[\s\S]*sure later 1[\s\S]*matched 1 \(sure: 1 of 1\)/u);
assert.match(record(true), /no verdict of the stand-in's: 1\n  #1 Missing[\s\S]*"later": 1\n  #2 Later$/u);

// #3381: a full page of reminders must not hide a real answer on the next page.
const pending = ["1", filed, "O", "The stand-in's verdict matched or missed: to be said later."];
const report = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? Array(100).fill(pending) : [
    ["1", at, "o", "From a builder session:\n\nThe stand-in's verdict missed: it was unsure."],
    ["1", filed, "other", comment.body],
    ["2", at, "O", "Answer:\nThe stand-in's verdict matched (yes, sure)."],
    ["2", filed, "o", "The stand-in's verdict, updated: yes (sure)."],
    ["2", at, "o", "The stand-in's verdict missed.\nThe stand-in's verdict matched."],
  ], keep));
assert.equal(report, "The stand-in's record in o/r, from 105 comments:\n  verdicts on ideas: 1 (sure yes 1)\n"
  + "  the owner's answers marked: 2, matched 1 (no verdict seen: 0 of 1; sure: 1 of 1)");

// A condition isn't a report. A listed opener introduces a report but never establishes authorship.
const later = "If the owner agrees, record:\nThe stand-in's verdict matched.";
const first = [["7", filed, "O", "The stand-in's verdict: no, sure."],
  ["1", filed, "o", "The stand-in's verdict: yes, unsure."], ...Array(98).fill(["1", at, "o", later])];
const explicit = LIST.openers.map(opener => {
  const body = `${opener}, on #7: The stand-in's verdict missed.`;
  assert.ok(opens(body));
  return ["7", at, "o", body];
});
const second = [...explicit, ["7", at, "other", explicit[0][3]], ["1", at, "O", "The stand-in's verdict missed."]];
const comments = [...first, ...second].map(([issue, at, login, body]) => ({ issue, at, body, writer: login !== "other" }));
const paged = records.recordOf(repo, owner, false, (route, jq, keep) =>
  readPages(route, page => page.endsWith("page=1") ? first : second, keep));
const expected = { comments: comments.length, verdicts: { "sure no": 1, "unsure yes": 1 },
  answers: { matched: {}, missed: { sure: explicit.length, unsure: 1 } } };
assert.deepEqual(records.tally(comments), expected);
assert.equal(paged, records.print(expected, repo));

// A wrapped reminder on page one cannot offset a real answer on page two.
const heading = "Record of the owner's answer:\nThe stand-in's verdict missed.";
const reminder = "Please record\nthis answer\nlater:\n\nThe stand-in's verdict matched.";
const wrapped = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? [first[1], ...Array(99).fill(["1", at, "o", reminder])] : [
    ["1", at, "O", heading], ["1", at, "other", heading],
    ["1", at, "o", `The stand-in's verdict matched. ${heading}`],
  ], keep));
assert.equal(wrapped, "The stand-in's record in o/r, from 103 comments:\n  verdicts on ideas: 1 (unsure yes 1)\n"
  + "  the owner's answers marked: 1, matched 0 (unsure: 0 of 1)");

// An unconfirmed result cannot create a mark or cancel the observed one.
const proposed = ["Possible answer: ", "Reminder to record the result: ", "Please report later:\n"]
  .map(lead => ["1", filed, "O", lead + "The stand-in's verdict matched."]);
const observed = "Observed answer: The stand-in's verdict missed.";
const qualified = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? [first[1], ...Array(33).fill(proposed).flat()] : [
    ["1", at, "other", observed], ["1", at, "O", proposed[0][3] + "\n\n" + observed],
  ], keep));
assert.equal(qualified, "The stand-in's record in o/r, from 102 comments:\n  verdicts on ideas: 1 (unsure yes 1)\n"
  + "  the owner's answers marked: 1, matched 0 (unsure: 0 of 1)");

// A quote's punctuation, not the line break after it, separates reports.
const possible = "“Possible”\nanswer: The stand-in's verdict matched.";
const correction = "“The stand-in's verdict matched.” Correction: The stand-in's verdict missed.";
const quoted = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? [first[1], ...Array(99).fill(["1", filed, "o", possible])] : [
    ["1", at, "other", correction], ["1", at, "O", correction],
  ], keep));
assert.equal(quoted, qualified);

// A blank line can sit inside the quotation or between its label and its text.
const mentions = ["Please record later:\n“The owner answered.\n\nThe stand-in's verdict matched.”",
  "Example:\n\n“The stand-in's verdict missed.” Please record later whether\n- The stand-in's verdict matched.",
  "The stand-in's verdict matched, if the owner agrees."].map(body => ["1", filed, "o", body]);
const corrected = `Example:\n\n${correction}`;
const paragraphs = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? [first[1], ...Array(33).fill(mentions).flat()] : [
    ["1", at, "other", corrected], ["1", at, "O", corrected],
  ], keep));
assert.equal(paragraphs, qualified);

// The source indentation determines whether the correction belongs to the list.
const examples = "Examples:\n- The stand-in's verdict matched.\n\n";
const conditional = "The stand-in's verdict matched only if the owner agrees tomorrow.";
const afterList = records.recordOf(repo, owner, false, (route, jq, keep) => readPages(route, page =>
  page.endsWith("page=1") ? [first[1], ...Array(99).fill(["1", filed, "o", conditional])] : [
    ["1", at, "o", examples + "  " + correction], ["1", at, "O", examples + correction],
  ], keep));
assert.equal(afterList, qualified);

const bot = { login: CODEX, type: "Bot" };
const find = { user: bot, body: "<!-- codex-security-review-finding:v1 -->\n![P1 Badge]\nRule: core/tasks/x.md: One" };
const review = { user: { login: "O" }, body: "Code review: read\nRule: tasks/x.md: Two" };
const pull = { number: 7, created_at: filed, merged_at: at };
const span = { owner, repo, from: filed, to: "2026-10-12T00:00:00Z" };
// #3163: the page reducer must retain the evidence for the reviewed range, even on an unmerged PR.
const path = ".github/workflows/x.yml", key = path + "#a", pulls = `https://api.github.com/repos/${repo}/pulls/`;
const { src } = scratchHistory("comment-pages-", [{
  day: "2026-10-10", subject: "reviewed", files: { [path]: "jobs:\n  test:\n    steps:\n      - name: a\n        run: echo a\n" },
}]);
const revision = gitExec(["rev-parse", "HEAD"], { cwd: src, encoding: "utf8" }).trim();
const inline = { ...find, pull_request_url: pulls + "8", created_at: at, path, subject_type: "line",
  original_commit_id: revision, original_start_line: 4, original_line: 5, start_side: "RIGHT", side: "RIGHT" };
const pruning = await prune.findingsOf({ ...span, gh: route => {
  if (route.includes("/pulls?")) return JSON.stringify([pull]);
  assert.ok(route.includes("?since=2026-10-09T23:59:59Z&sort=created&direction=asc&per_page=100&page=1"));
  if (route.includes("/issues/comments")) return JSON.stringify([null, { ...review, issue_url: "issues/7" }]);
  return JSON.stringify([{ ...inline, diff_hunk: "discard", user: { ...bot, id: 1 } }, { ...inline, pull_request_url: pulls + "7" }, { ...inline, in_reply_to_id: 4 }]);
} });
assert.deepEqual(pruning.findings, new Map([["tasks/x.md: one", 1], ["tasks/x.md: two", 1]]));
assert.equal(pruning.inline.length, 2);
assert.ok(!("diff_hunk" in pruning.inline[0]) && !("id" in pruning.inline[0].user));
for (const field of ["original_commit_id", "original_start_line", "original_line", "start_side", "side", "subject_type"]) {
  assert.equal(pruning.inline[0][field], inline[field], field);
}
const scope = { ...span, steps: await prune.stepsAt(src), known: new Set([key]), unreadInline: new Set() };
assert.deepEqual(weakOf(pruning.inline, scope), { [key]: 2 });
assert.equal(scope.unreadInline.size, 0);
const [unmerged, merged] = pruning.inline;
assert.deepEqual(weakOf([merged, merged, { ...unmerged, original_commit_id: null }], scope), { [key]: 1 });
assert.deepEqual([...scope.unreadInline], [8]);

const mark = { ...review, issue: 7, login: "O" }, bug = { ...mark, issue: 9 }, receipt = { issue: 7, ...find };
const result = reviews.commentsOf(repo, [pull], [{ number: 9 }], owner, (route, jq, keep) => {
  assert.match(jq, /@json$/u);
  const projected = route.includes("/issues/comments") ? [mark, receipt, bug, { ...mark, issue: 8 }, { ...mark, login: "other" }]
    : [{ ...find, pull: 7 }, { ...find, pull: 8 }, { ...find, pull: 7, in_reply_to_id: 1 }];
  return projected.map(keep).filter(Boolean);
});
assert.deepEqual(result, { issueComments: [mark, receipt, bug], inline: [{ ...find, pull: 7 }] });
console.log("ok   hostile pages unread, review threads retained, weak checks include unmerged pulls");
