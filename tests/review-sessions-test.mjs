// Tests the count of review sessions a revision (scripts/review-sessions.mjs; tasks/reviews.md, point 1; #2048, #2466)
// through stand-ins for GitHub's comments: one combined verdict plus one focused where needed. In paired mode one code and one security verdict a revision pass; a second of a kind is
// named where Codex gave a sign of that kind on the revision (its summary, a receipt for its code review, a find), and
// given to the fallback reviewer where it gave none, a third named all the same; only the owner's posted reviews count,
// a note that none is needed, a quoted line and a review that names no commit not; a design check after one that found
// nothing blocking is named, after a blocking one not; the inline comments are read only where needed; the look's
// reader reads the merges of its window into the default branch alone, says none, and says where GitHub did not answer.
// Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/review-sessions-test.mjs
import { TITLE, body, codexSigned, dueIssue, mergedSince, pastOne } from "../scripts/review-sessions.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };

const A = "a".repeat(40), B = "b".repeat(40), C = "c".repeat(40);
const owner = { login: "owner", type: "User" }, codex = { login: "chatgpt-codex-connector[bot]", type: "Bot" };
let minute = 0;
const at = () => new Date(Date.UTC(2026, 11, 10, 12, minute++)).toISOString();
const post = (first, rest = "Blocking findings: 0.\nOther findings: 0.\nScore: 9 of 10.", user = owner) => ({ user, created_at: at(), body: `${first}\n${rest}` });
const code = sha => post(`Code review: ${sha}`), security = sha => post(`Security review: ${sha}`);
const summary = (codeSha, securitySha) => ({ user: codex, created_at: at(), body: `<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: codeSha, status: "completed" }, security_review: { commit_sha: securitySha, status: "completed" } })} -->\n<details>the table</details>` });
const receipt = sha => ({ user: codex, created_at: at(), body: `<!-- codex-review-receipt:v1 -->\n\nCodex Review: no major issues.\n\n**Reviewed commit:** \`${sha}\`` });
const find = (sha, security = false) => ({ user: codex, created_at: at(), original_commit_id: sha, in_reply_to_id: null, body: `${security ? "<!-- codex-security-review-finding:v1 -->\n" : ""}**![P2 Badge](https://img.shields.io/badge/P2-yellow)** a find` });

const combined = (sha, effects = "none", base = C) => post(`Code review: ${sha}`, `Base: ${base}\nEffects: ${effects}\nDesign: checked.`);
const focused = sha => post(`Code review: ${sha}`, `Base: ${C}\nFocus: authority`);
const pair = [combined(A, "authority"), focused(A)];
const legitimate = pastOne([...pair, summary(A, A), combined(B)], "owner");
ok(!legitimate.revisions.length && !legitimate.designs, "an automatic start adds no duplicate to a combined and focused reading", JSON.stringify(legitimate));
const changedBase = pastOne([...pair, combined(A, "none", B)], "owner");
ok(!changedBase.revisions.length, "the same head on a changed base can need fresh judgment", JSON.stringify(changedBase));
for (const [posts, kind] of [
  [[combined(A), combined(A)], "combined"],
  [[...pair, focused(A)], "focused"],
  [[focused(A), combined(A)], "focused"],
]) {
  const repeated = pastOne(posts, "owner", () => { throw new Error("no hosted sign needed"); });
  ok(repeated.revisions.length === 1 && repeated.revisions[0][kind] > repeated.revisions[0].allowed[kind],
    "a second full reading, repeated focus and focus with no material effect are flagged", JSON.stringify(repeated));
  const text = body([{ number: 9, ...repeated }]);
  ok(text.includes(kind + " verdict") && text.includes("on cccccccccccc") && !text.includes("Codex"), "explain combined assignments without assuming a host", text);
}

// One of each a revision, on two revisions: nothing.
let got = pastOne([code(A), security(A), code(B), security(B), summary(B, B)], "owner");
ok(!got.revisions.length && !got.designs, "one code and one security verdict a revision pass", JSON.stringify(got));

// A second security verdict on a revision Codex's summary names for its security review: named, one given.
got = pastOne([summary(A, A), code(A), security(A), security(A)], "owner");
ok(got.revisions.length === 1 && got.revisions[0].sha === A && got.revisions[0].security === 2 && got.revisions[0].allowed.security === 1, "a second security verdict where Codex gave a sign of its security review is named", JSON.stringify(got));

// A second code verdict on a revision a receipt names short: named.
got = pastOne([receipt(B.slice(0, 7)), code(B), code(B), security(B)], "owner");
ok(got.revisions.length === 1 && got.revisions[0].code === 2 && got.revisions[0].allowed.code === 1, "a second code verdict where a receipt of Codex's names the revision short is named", JSON.stringify(got));

// A receipt is a sign of Codex's code review alone: a second security verdict there is the fallback reviewer's.
got = pastOne([receipt(A), code(A), security(A), security(A)], "owner");
ok(!got.revisions.length, "a receipt signs Codex's code review alone: a second security verdict is the fallback reviewer's", JSON.stringify(got));

// No sign of Codex's at all: the fallback reviewer's second of each passes, a third is named with two given.
got = pastOne([code(C), code(C), security(C), security(C)], "owner");
ok(!got.revisions.length, "where Codex gave no sign, a second of each is the fallback reviewer's", JSON.stringify(got));
got = pastOne([code(C), code(C), code(C), security(C)], "owner");
ok(got.revisions.length === 1 && got.revisions[0].code === 3 && got.revisions[0].allowed.code === 2, "a third code verdict is named, two given", JSON.stringify(got));

// A find inline signs its kind; the inline comments are read only where a revision is past one with no sign above.
let reads = 0;
const early = find(A, true);
got = pastOne([code(A), security(A), security(A)], "owner", () => { reads++; return [early]; });
ok(reads === 1 && got.revisions.length === 1 && got.revisions[0].allowed.security === 1, "a security find of Codex's inline signs its security review on that revision", JSON.stringify(got));
const earlyCode = find(A);
got = pastOne([code(A), security(A), security(A)], "owner", () => { reads++; return [earlyCode]; });
ok(reads === 2 && !got.revisions.length, "a code find signs only Codex's code review", JSON.stringify(got));
reads = 0;
pastOne([code(A), security(A)], "owner", () => { reads++; return []; });
pastOne([summary(A, A), security(A), security(A)], "owner", () => { reads++; return []; });
ok(reads === 0, "the inline comments are not read where no revision is past one, or a sign above already stands");

// Only evidence earlier than the second post of this kind on this revision can displace a fallback.
got = pastOne([security(A), security(A), summary(A, A)], "owner");
ok(!got.revisions.length, "a later summary leaves a fallback security verdict alone", JSON.stringify(got));
const edited = summary(A, A);
const fallback = [code(A), code(A)];
got = pastOne([{ ...edited, updated_at: at() }, ...fallback, receipt(A)], "owner", () => [find(A)]);
ok(!got.revisions.length, "a late edit to an old summary, late receipt and late inline finding are no earlier sign", JSON.stringify(got));
got = pastOne([...fallback, { ...receipt(A), created_at: fallback[1].created_at }, { ...find(A), created_at: null }], "owner");
ok(!got.revisions.length, "a tie or an unknown time cannot establish an earlier sign", JSON.stringify(got));
got = pastOne([code(A), security(A), security(A), summary(A, A), code(A), security(A)], "owner");
ok(got.revisions.length === 1 && got.revisions[0].allowed.code === 1 && got.revisions[0].allowed.security === 2,
  "the same summary precedes the second code verdict but only the third security verdict", JSON.stringify(got));
got = pastOne([security(A), security(A), summary(null, A)], "owner", () => [early]);
ok(got.revisions.length === 1 && got.revisions[0].allowed.security === 1, "a late summary still leaves an earlier inline finding to read", JSON.stringify(got));
got = pastOne([combined(A), combined(A), code(B), code(B), receipt(B), code(B)], "owner");
ok(got.revisions.length === 2 && got.revisions.some(r => r.sha === A && r.base === C && r.combined === 2) &&
  got.revisions.some(r => r.sha === B && r.code === 3 && r.allowed.code === 2),
  "a combined repeat and a third paired verdict both appear, with the late receipt excluded", JSON.stringify(got));

// Only the owner's posted reviews count: another account's, a note that none is needed, a quoted line and a review
// that names no commit do not.
got = pastOne([summary(A, A), code(A), security(A), { ...security(A), user: { login: "someone", type: "User" } }, post(`Security review: none needed, ${A}`), post(`> Security review: ${A}`), post("Security review: on the head"), { ...code(A), user: codex }], "owner");
ok(!got.revisions.length, "another account's review, a note that none is needed, a quoted line and a review naming no commit are not counted", JSON.stringify(got));
got = pastOne([summary(A, A), post(`Code review: ${A}`, "", { login: "Owner", type: "User" }), code(A)], "owner");
ok(got.revisions.length === 1, "the owner's login is read in any case", JSON.stringify(got));

// Design checks: a second after one that found nothing blocking is named; after a blocking one, it is the fix's check.
got = pastOne([post(`Design check: ${A}`, "Blocking findings: 1.\nOther findings: 0."), post(`Design check: ${B}`, "No blocking finding.\nOther findings: 1.")], "owner");
ok(got.designs === 0, "a design check after a blocking one is the fix's check, not named", JSON.stringify(got));
got = pastOne([post(`Design check: ${A}`, "No blocking finding.\nOther findings: 1."), post(`Design check: ${B}`, "No blocking finding.\nOther findings: 0."), post(`Design check: ${C}`, "No blocking finding.\nOther findings: 0.")], "owner");
ok(got.designs === 2, "each design check after one that found nothing blocking is named", JSON.stringify(got));
const blocked = post(`Design check: ${A}`, "Blocking findings: 1.\nOther findings: 0.");
got = pastOne([post(`Design check: ${B}`), blocked], "owner");
ok(got.designs === 0, "design checks returned in reverse order still count by posting time", JSON.stringify(got));

ok(!codexSigned([summary(A.slice(0, 6), null)], [])("code", A) && codexSigned([summary(A.slice(0, 7), null)], [])("code", A),
  "the summary's own commit filter rejects six characters and accepts seven");

ok(codexSigned([summary(A, null)], [])("code", A) && !codexSigned([summary(A, null)], [])("security", A) && !codexSigned([receipt("abc")], [])("code", "abc".padEnd(40, "0")),
  "Codex's summary signs each kind by its own commit, and a commit named shorter than 7 is no sign");

// The issue's body names each revision past the rule, by its pull request, with its count and what was given.
const text = body([{ number: 7, revisions: [{ sha: A, code: 1, security: 2, allowed: { code: 1, security: 1 } }], designs: 1 }]);
ok(text.includes("before the second posted verdict of that kind") && text.includes("last edit"), "the report explains how it dates a sign", text);
ok(/^- #7, revision aaaaaaaaaaaa: 2 security verdicts \(1 given: Codex gave a sign\)$/mu.test(text) && /^- #7: 1 design check after one that found nothing blocking$/mu.test(text) && !/code verdict/.test(text),
  "the issue names each revision past the rule, its kind past it alone, and each design check repeated", text);

// A receipt covers only code. The third security post can be a correction, so the count alone cannot settle duplication.
const mixed = pastOne([receipt(A), code(A), code(A), security(A), security(A), post(`Security review: ${A}`, "Blocking findings: 0.\nOther findings: 0.\nScore: 8 of 10.\nCorrection to the preceding post.")], "owner");
const report = body([{ number: 8, ...mixed }]);
ok(TITLE === "Reviews past one session a revision" && report.startsWith("**Possible repeated verdicts**"),
  "name what was counted while retaining the scheduled issue's existing key", report);
ok(/2 code verdicts .*1 given: Codex gave a sign.*3 security verdicts .*2 given: Codex gave no sign.*direct or fallback second/u.test(report),
  "the report explains both allowances on one revision when only the code review has a hosted sign", report);
ok(/measure posted verdicts.*briefs show which sessions/u.test(report) && /direct readings, fallback and late results before judging duplication/u.test(report),
  "the report distinguishes verdict counts from the sessions behind them and asks what ran before judging duplication", report);
ok(/mended by posting it anew.*counts here as a second.*passes over/u.test(report),
  "a reposted correction raises the count but the investigator passes over it", report);

// mergedSince and the look's reader, through a stand-in for gh: of the closed pull requests, #3 merged in the window
// into main, #2 into another branch, #4 not merged, the rest before the window; no page is read past one that ends older.
const NOW = "2026-12-10T20:00:00Z";
const closed = [
  { number: 3, merged_at: "2026-12-10T18:00:00Z", updated_at: "2026-12-10T18:00:00Z", base: { ref: "main" } },
  { number: 2, merged_at: "2026-12-10T17:00:00Z", updated_at: "2026-12-10T17:00:00Z", base: { ref: "other" } },
  { number: 4, merged_at: null, updated_at: "2026-12-10T16:00:00Z", base: { ref: "main" } },
  ...Array.from({ length: 96 }, (_, i) => ({ number: 100 + i, merged_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z", base: { ref: "main" } })),
  { number: 1, merged_at: "2026-12-08T10:00:00Z", updated_at: "2026-12-08T10:00:00Z", base: { ref: "main" } },
];
const routes = [];
const gh = comments => route => {
  routes.push(route);
  if (route === "repos/o/n") return JSON.stringify({ default_branch: "main" });
  if (route.startsWith("repos/o/n/pulls?state=closed")) return JSON.stringify(/&page=1$/.test(route) ? closed : []);
  if (/issues\/3\/comments/.test(route)) return JSON.stringify(comments);
  if (/pulls\/3\/comments/.test(route)) return JSON.stringify([]);
  throw new Error(`no such route: ${route}`);
};
ok(mergedSince("o/n", "main", Date.parse("2026-12-09T18:00:00Z"), gh([])).map(p => p.number).join() === "3" && routes.filter(r => r.includes("state=closed")).length === 1,
  "only the merges of the window into the default branch are read, and no page past one that ends older");
let d = dueIssue({ repo: "o/n", owner: "owner", at: NOW }, gh([summary(A, A), code(A), security(A), security(A)]));
ok(d.title === TITLE && d.owner === false && /#3, revision aaaaaaaaaaaa: 2 security verdicts/.test(d.body), "the look's reader names a merged pull request's revision past the rule", JSON.stringify(d));
d = dueIssue({ repo: "o/n", owner: "owner", at: NOW }, gh([code(A), security(A)]));
ok(d.title === TITLE && d.body === null && !d.unread, "none past the rule: the body is null, so the look closes the issue", JSON.stringify(d));
// The existing comment feed cannot establish which of two identical posts followed a ready mark.
const draft = combined(A);
routes.length = 0;
d = dueIssue({ repo: "o/n", owner: "owner", at: NOW }, gh([{ ...draft, id: 31 }, { ...draft, id: 32, created_at: at() }]));
ok(routes.length === 3 && /2 combined verdicts/u.test(d.body) && /Exclude.*required confirmation.*draft.*after readiness/u.test(d.body),
  "keep the count, exclude required confirmations from follow-up and request no timeline", JSON.stringify(d));
d = dueIssue({ repo: "o/n", owner: "owner", at: NOW }, () => { throw new Error("HTTP 502"); });
ok(d.body === null && /could not be read: HTTP 502/.test(d.unread), "GitHub not answering is said as unread, so the issue stands as it is", JSON.stringify(d));
for (const bad of ["{}", '{"default_branch":""}', '{"default_branch":false}']) {
  d = dueIssue({ repo: "o/n", at: NOW }, route => route === "repos/o/n" ? bad : "[]");
  ok(d.body === null && /default branch/.test(d.unread), `an unread default branch leaves the issue open: ${bad}`, JSON.stringify(d));
}
for (const bad of ["{}", "null", ""]) {
  d = dueIssue({ repo: "o/n", at: NOW }, route => route.includes("state=closed") ? bad : gh([])(route));
  ok(d.body === null && d.unread, `a closed pull request page that is no list leaves the issue open: ${bad}`, JSON.stringify(d));
}
ok(dueIssue({ repo: "", owner: "owner", at: NOW }, gh([])) === null, "no repository named: no issue at all");

console.log(`${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
