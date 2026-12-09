// Tests the age of the open bugs (scripts/bug-age.mjs; #2222) through a stand-in for gh and scratch projects: the open
// issues labelled bug read with their age and state label, of the owner's account and GitHub's job alone, pull requests,
// numbers and labels in a hostile form read without a throw; a fix in flight only where an open pull request of the
// repository's own, into its default branch, closes it within GitHub's limit;
// those past the mark oldest first, the waiting ones apart; the mark read from the shape check's config; the files of
// an inbox that is its folder read for the bug form's heading, only where issues cannot be read, a link out of it or a
// file past its bound read as none; the look's issue opened past the mark and closed under it, left as it stands where
// the bugs or the pull requests could not be read; and the state report's line. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/bug-age-test.mjs
import fs from "node:fs";
import path from "node:path";
import { BUG_HEADING, bugsOf, dueIssue, fileBugs, inFlight, issueBugs, line, LISTED, markOf, OPENERS, pullsOf, reportLine, sorted, TITLE, WAITING, body } from "../scripts/bug-age.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { BUG_AGE } from "../scripts/shape-config.mjs";
import { DUE } from "../scripts/look.mjs";
import { writersAmong } from "../scripts/review-writers.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const D = 86400000, NOW = Date.UTC(2026, 11, 9, 12, 0);
const ago = d => new Date(NOW - d * D).toISOString();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(DUE.includes(dueIssue), "the scheduled look reads it among what is due");

// The open bugs through gh, oldest first: a pull request, an issue with no number, a number below 1 or no time left out,
// and one any account opened but an owner (the owner's account, or one the host lets write) or GitHub's job; the first
// state label kept.
const mine = { login: "O" }, job = { login: "github-actions[bot]" }, stranger = { login: "someone-else" };
const issues = [
  { number: 5, created_at: ago(20), labels: [{ name: "bug" }, { name: "queued" }], user: mine },
  { number: 6, created_at: ago(3), labels: [{ name: "bug" }], user: job },
  { number: 7, created_at: ago(12), labels: [{ name: "bug" }, { name: "on-hold" }], user: mine },
  { number: 8, created_at: ago(30), labels: [{ name: "bug" }], pull_request: {}, user: mine },
  { number: "9", created_at: ago(30), labels: [], user: mine },
  { number: 10, created_at: "not a time", labels: [], user: mine },
  null, "text",
  { number: 11, created_at: ago(9), labels: "bug", user: mine },
  { number: 0, created_at: ago(40), labels: [], user: mine },
  { number: -3, created_at: ago(40), labels: [], user: mine },
  { number: 12, created_at: ago(50), labels: [{ name: "bug" }], user: stranger },
  { number: 13, created_at: ago(50), labels: [{ name: "bug" }] },
];
let asked = [];
const gh = route => { asked.push(route); return JSON.stringify(route.startsWith("repos/o/n/issues") ? issues : []); };
const bugs = issueBugs("o/n", "", gh);
ok(asked[0].startsWith("repos/o/n/issues?state=open&labels=bug") && same(bugs.map(b => [b.key, b.state]), [["#5", "queued"], ["#7", "on-hold"], ["#11", null], ["#6", null]]),
  "the open issues labelled bug are read, each its key and first state label, a pull request, a number below 1 and one in no form left out", JSON.stringify(bugs));
ok(!bugs.some(b => b.key === "#12" || b.key === "#13"), "a bug another account opened, or one with no opener, counts toward nothing (floor rule 4)", JSON.stringify(bugs));
ok(same(issueBugs("o/n", "someone-else", gh).map(b => b.key), ["#12", "#6"]), "the owner's account the look names is trusted, beside GitHub's job, and the repository's account only where the host lets it write");

// In a team, or a repository an organisation holds, another owner's bug counts: an account whose right the host gives
// as write or above; one that only reads, one whose right could not be read, one past OPENERS, one whose login is no
// person's and one GitHub calls none of the repository's count toward nothing, the last two with no right read.
const right = (login, role) => ({ role_name: role, permission: role === "maintain" ? "write" : role, user: { type: "User", login, permissions: { push: role !== "read" } } });
const team = [
  { number: 20, created_at: ago(15), labels: [{ name: "bug" }], user: { login: "Ally" }, author_association: "MEMBER" },
  { number: 21, created_at: ago(14), labels: [{ name: "bug" }], user: { login: "reader" }, author_association: "COLLABORATOR" },
  { number: 22, created_at: ago(13), labels: [{ name: "bug" }], user: { login: "gone" }, author_association: "MEMBER" },
  { number: 23, created_at: ago(12), labels: [{ name: "bug" }], user: { login: "keeper" }, author_association: "OWNER" },
  ...["../../x", "a".repeat(40), "some-app[bot]", "", "a/b", "passer"].map((login, k) => ({ number: 50 + k, created_at: ago(40), labels: [{ name: "bug" }], user: { login }, author_association: k === 5 ? "NONE" : "MEMBER" })),
  { number: 56, created_at: ago(40), labels: [{ name: "bug" }], author_association: "MEMBER" },
  ...Array.from({ length: OPENERS }, (_, k) => ({ number: 30 + k, created_at: ago(11 - k / 100), labels: [{ name: "bug" }], user: { login: `late-${k}` }, author_association: "COLLABORATOR" })),
];
const rights = { ally: right("Ally", "write"), reader: right("reader", "read"), keeper: right("keeper", "maintain") };
let rightsRead = [];
const teamGh = route => {
  if (route.startsWith("repos/org/n/issues")) return JSON.stringify(team);
  const login = route.match(/^repos\/org\/n\/collaborators\/([^/]+)\/permission$/u)?.[1] ?? "";
  rightsRead.push(login);
  if (login === "gone") throw new Error("HTTP 404");
  return JSON.stringify(rights[login] ?? right(login, "write"));
};
const teamBugs = issueBugs("org/n", "", teamGh);
ok(same(teamBugs.map(b => b.key), ["#20", "#23", "#30", "#31", "#32", "#33", "#34", "#35"]),
  "a bug a writer or maintainer opened counts, in a repository an organisation holds too; a reader's, one whose right was not read and one past OPENERS do not", JSON.stringify(teamBugs));
ok(!teamBugs.some(b => Number(b.key.slice(1)) >= 50) && !rightsRead.some(l => /[^a-z0-9-]/u.test(l) || l.length > 39 || l === "" || l === "passer"),
  "an opener whose login is no person's (a path, past 39 characters, an app's, none) or whom GitHub calls none of the repository's has no right read, and its bug counts toward nothing (floor rule 4)", JSON.stringify(rightsRead));
ok(rightsRead.length === OPENERS && rightsRead[0] === "ally" && !rightsRead.includes("late-6"), "at most OPENERS rights are read, those whose bugs are oldest first", JSON.stringify(rightsRead));
const notRead = line(sorted(teamBugs, new Set(), 7, NOW), 7);
ok(teamBugs.unread === 5 && /; the rights of 5 of the repository's other openers were not read, so their bugs are not counted \(`bug-age\.mjs`\)\.$/u.test(notRead),
  "the openers whose right was not read, past OPENERS or with no answer, are counted, and the line says so", `${teamBugs.unread} ${notRead}`);
const crowd = [
  ...Array.from({ length: OPENERS + 2 }, (_, k) => ({ number: 60 + k, created_at: ago(60 - k), labels: [{ name: "bug" }], user: { login: `outsider-${k}` }, author_association: k % 2 ? "NONE" : "CONTRIBUTOR" })),
  { number: 80, created_at: ago(10), labels: [{ name: "bug" }], user: { login: "Ally" }, author_association: "MEMBER" },
];
const crowdBugs = issueBugs("org/n", "", route => (route.startsWith("repos/org/n/issues") ? JSON.stringify(crowd) : JSON.stringify(rights[route.split("/")[4]] ?? right("x", "read"))));
ok(same(crowdBugs.map(b => b.key), ["#80"]) && crowdBugs.unread === 0, "outsiders' older bugs, however many, take none of the OPENERS places, so a writer's newer bug still counts", JSON.stringify(crowdBugs));
const among = (logins, most, answers) => writersAmong(logins, login => { if (!(login in answers)) throw new Error("HTTP 404"); return answers[login]; }, most);
const fewer = among(["ally", "reader"], 10, { ally: right("ally", "write"), reader: right("reader", "read") });
ok(same([...fewer.writers], ["ally"]) && fewer.unread === 0, "writersAmong: fewer logins than its most, each read, a reader's answer not counted", JSON.stringify([...fewer.writers]));
const none = among(["ally", "keeper"], 0, { ally: right("ally", "write"), keeper: right("keeper", "maintain") });
ok(none.writers.size === 0 && none.unread === 2, "writersAmong: a most of 0 reads no right, and counts each login as not read");
const thrown = among(["gone", "ally", "lost"], 2, { ally: right("ally", "write") });
ok(same([...thrown.writers], ["ally"]) && thrown.unread === 2, "writersAmong: a read that fails counts once, as does a login past its most", String(thrown.unread));

// A fix in flight: an open pull request of the repository's own, into its default branch, closing it; a fork's, one
// into another branch and one with no base hide none.
const flight = inFlight([
  { own: true, base: "main", trunk: "main", body: "Fixes #5 and closes #6.\nNames inbox/broken-thing.md." },
  { own: false, base: "main", trunk: "main", body: "Fixes #7" },
  { own: true, base: "other", trunk: "main", body: "Resolves #11" },
  { own: true, base: "", trunk: "", body: "Fixes #11" },
  null, { own: true, base: "main", trunk: "main", body: null },
]);
ok(same([...flight].sort(), ["#5", "#6", "inbox/broken-thing.md"]), "a fix is in flight only from an open pull request of the repository's own into its default branch", JSON.stringify([...flight]));
ok(inFlight(null).size === 0 && inFlight("text").size === 0, "where the look could not list the pull requests, no fix is in flight");
ok(inFlight([{ own: true, base: "main", trunk: "main", body: `${"x".repeat(65536)} Fixes #5` }]).size === 0, "a closing word past GitHub's limit of a description hides no bug");
const shaped = pullsOf("o/n", () => JSON.stringify([{ head: { repo: { full_name: "O/N" } }, base: { ref: "main", repo: { default_branch: "main" } }, body: "Fixes #1" }, { head: null, base: null, body: null }, 3]));
ok(same(shaped, [{ own: true, base: "main", trunk: "main", body: "Fixes #1" }, { own: false, base: "", trunk: "", body: "" }]), "a run of its own reads the open pull requests in the same form, one in no form read as no one's", JSON.stringify(shaped));

// Against the mark: past it, oldest first, unless a fix is in flight; those whose state waits apart; the mark itself not past.
const s = sorted([
  { key: "#1", opened: NOW - 7 * D - 3600000, state: "queued" },
  { key: "#2", opened: NOW - 30 * D, state: null },
  { key: "#3", opened: NOW - 7 * D, state: "queued" },
  { key: "#4", opened: NOW - 40 * D, state: "queued" },
  ...WAITING.map((w, i) => ({ key: `#${20 + i}`, opened: NOW - (10 + i) * D, state: w })),
  { key: "#30", opened: NOW + D, state: "queued" },
], new Set(["#4"]), 7, NOW);
ok(same(s.past.map(b => b.key), ["#2", "#1"]) && same(s.waiting.map(b => b.key), ["#22", "#21", "#20"]) && s.open.length === 8 && s.open[0].key === "#4" && s.open.at(-1).days === 0,
  "past the mark, oldest first, none with a fix in flight, a bug of exactly the mark's days not past and one an hour beyond it past, the waiting ones apart", JSON.stringify(s));
ok(line(s, 7) === "- the open bugs: 8, a median age of 10.5 days, 2 past the mark of 7 days with no fix in flight (and 3 more whose state says they wait), the oldest #4 at 40 days (`bug-age.mjs`).",
  "the state report's line: the open bugs, their median age, how many past the mark and the oldest", line(s, 7));
ok(line(sorted([], new Set(), 7, NOW), 7) === "- the open bugs: none, against the mark of 7 days (`bug-age.mjs`).", "no open bug is said so");
const text = body(s, 7);
ok(text.indexOf("#2: 30 days, no state label") < text.indexOf("#1: 7 days, `queued`") && text.indexOf("#1: 7 days") < text.indexOf("count toward nothing") && /#22: 12 days, `needs-owner`/.test(text) && !/#4\b/.test(text),
  "the issue lists those past the mark oldest first, with age and state label, then the waiting ones apart", text);
const many = body({ past: Array.from({ length: LISTED + 3 }, (_, i) => ({ key: `#${i + 1}`, days: 9, state: "queued" })), waiting: [] }, 7);
ok(/^- #100: /m.test(many) && !/^- #101: /m.test(many) && /^- and 3 more$/m.test(many), "the issue lists at most LISTED of each kind, then how many more");

// The mark: the shape check's config's "bug-age", else BUG_AGE.
const project = (mark, files = {}) => {
  const root = scratchDir("bug-age-");
  if (mark !== undefined) {
    fs.mkdirSync(path.join(root, ".github"));
    fs.writeFileSync(path.join(root, ".github/shape.json"), JSON.stringify({ baseline: ".github/shape-baseline.json", code: ["scripts"], "bug-age": mark }));
  }
  for (const [name, body] of Object.entries(files)) { fs.mkdirSync(path.join(root, "inbox"), { recursive: true }); fs.writeFileSync(path.join(root, "inbox", name), body); }
  return root;
};
const manifest = "| *shape check* | `scripts/shape.mjs` with `.github/shape.json` |\n";
ok(markOf(project(), manifest) === BUG_AGE && BUG_AGE === 7, "with no config, the mark is 7 days");
ok(markOf(project(14), manifest) === 14, "the config's bug-age is the mark", String(markOf(project(14), manifest)));

// The inbox's files: a bug is a file with the bug form's heading, its age from the commit that added it, its state
// from its State: line; an idea, a README and a file no commit holds are none.
const inbox = project(undefined, {
  "broken.md": `State: queued\nBy: owner\n\n${BUG_HEADING}\n\nIt broke.\n`,
  "waits.md": `State: later\nBy: chat\n\n${BUG_HEADING}\n`,
  "odd-state.md": `State: whatever\nBy: chat\n\n${BUG_HEADING}\n`,
  "idea.md": "State: queued\nBy: owner\n\n**What it is**\n",
  "unheld.md": `State: queued\nBy: owner\n\n${BUG_HEADING}\n`,
  "README.md": `${BUG_HEADING}\n`,
});
const added = (root, file) => ({ "inbox/broken.md": NOW - 9 * D, "inbox/waits.md": NOW - 9 * D, "inbox/odd-state.md": NOW - 2 * D }[file] ?? null);
const filed = fileBugs(inbox, added);
ok(same(filed.map(b => [b.key, b.state]), [["inbox/broken.md", "queued"], ["inbox/odd-state.md", null], ["inbox/waits.md", "later"]]), "the inbox's bugs are its files with the bug form's heading, each its state", JSON.stringify(filed));
ok(fileBugs(project(), added).length === 0, "with no inbox folder, no file is a bug");
const outside = scratchDir("bug-age-out-");
fs.writeFileSync(path.join(outside, "far.md"), `State: queued\n\n${BUG_HEADING}\n`);
const hostile = project(undefined, { "big.md": `State: queued\n\n${BUG_HEADING}\n${"x".repeat(1100000)}\n` });
fs.symlinkSync(path.join(outside, "far.md"), path.join(hostile, "inbox", "far.md"));
ok(fileBugs(hostile, () => NOW - 9 * D).length === 0, "an inbox file that links out of the repository, or one past its bound, is read as none");
ok(same(bugsOf("o/n", project(undefined, { "README.md": "The inbox.\n" }), { gh }).map(b => b.key), ["#5", "#7", "#11", "#6"]), "where issues can be read, they are, though an inbox folder stands");
ok(bugsOf("o/n", project(), { issues: false, gh }).length === 0, "where issues cannot be read and the inbox is no folder, no bug is read");

// The look's issue: opened past the mark, closed under it or where every one past it has a fix in flight, left as it
// stands where the bugs could not be read, none where no repository is named and the inbox is no folder.
const read = list => () => list;
const old = [{ key: "#5", opened: NOW - 20 * D, state: "queued" }];
const open = dueIssue({ repo: "o/n", manifest, pulls: [] }, project(), read(old), NOW);
ok(open.title === TITLE && open.owner === false && /#5: 20 days/.test(open.body), "past the mark, the look keeps its issue open, queued", JSON.stringify(open));
const fixing = dueIssue({ repo: "o/n", manifest, pulls: [{ own: true, base: "main", trunk: "main", body: "Fixes #5" }] }, project(), read(old), NOW);
ok(fixing.body === null && !fixing.unread, "where the fix is in flight, the look closes its issue", JSON.stringify(fixing));
ok(dueIssue({ repo: "o/n", manifest, pulls: [] }, project(30), read(old), NOW).body === null, "under the project's own mark, the look closes its issue");
ok(dueIssue({ repo: "o/n", manifest, pulls: [] }, project(), read([{ ...old[0], state: "needs-owner" }]), NOW).body === null, "a bug past the mark whose state waits keeps no issue open");
const unreadNone = dueIssue({ repo: "o/n", manifest, pulls: [] }, project(), read(Object.assign([], { unread: 2 })), NOW);
ok(unreadNone.body === null && !unreadNone.unread, "where no bug that counts stands past the mark, the look closes its issue though an opener's right was not read, so no stale list stands", JSON.stringify(unreadNone));
const unreadPast = dueIssue({ repo: "o/n", manifest, pulls: [] }, project(), read(Object.assign([...old], { unread: 1 })), NOW);
ok(/#5: 20 days/u.test(unreadPast.body) && /\n\nNot counted: the rights of 1 of the repository's other openers were not read/u.test(unreadPast.body), "past the mark, the issue lists its bugs and says how many openers' rights were not read", JSON.stringify(unreadPast));
const refused = dueIssue({ repo: "o/n", manifest, pulls: [] }, project(), () => { throw new Error("HTTP 403"); }, NOW);
ok(refused.body === null && /could not be read: HTTP 403/.test(refused.unread), "where the bugs could not be read, the issue stands as it is", JSON.stringify(refused));
const unlisted = dueIssue({ repo: "o/n", manifest, pulls: null }, project(), read(old), NOW);
ok(unlisted.body === null && /pull requests could not be listed/.test(unlisted.unread), "where the look could not list the pull requests, the issue stands as it is", JSON.stringify(unlisted));
ok(dueIssue({ manifest, pulls: [] }, project(), read(old), NOW) === null && dueIssue({ repo: "o/..", pulls: [] }, project(), read(old), NOW) === null && dueIssue({ repo: "o/n", manifest, pulls: [], issues: false }, project(), read(old), NOW) === null,
  "no repository named in its form where issues are read, and no inbox folder where they cannot be, no issue");
const files = dueIssue({ manifest, pulls: [], issues: false }, inbox, () => fileBugs(inbox, added), NOW);
ok(/inbox\/broken\.md: 9 days, `queued`/.test(files?.body ?? "") && /count toward nothing:\n- inbox\/waits\.md/.test(files.body), "where issues cannot be read and the inbox is its folder, its files are read, with no repository named", JSON.stringify(files));

// The state report's line: read, and "not read" where GitHub did not answer or nothing can be read.
ok(/^- the open bugs: 4, /.test(reportLine("o/n", project(), manifest, [], { gh })), "the state report's line is read through gh", reportLine("o/n", project(), manifest, [], { gh }));
ok(/; the open pull requests could not be listed, so no fix in flight could be told\.$/.test(reportLine("o/n", project(), manifest, null, { gh })), "where the pull requests could not be listed, the line says so");
const no = reportLine("o/n", project(), manifest, null, { gh: () => { throw new Error("HTTP 403"); } });
ok(/^- the open bugs: not read \(GitHub did not answer .*`issues: read`\)\.$/.test(no), "where GitHub did not answer, the line says not read, and what the job needs", no);
ok(/not read \(no repository/.test(reportLine(undefined, project(), manifest, null, { gh })), "with no repository named, the line says not read");
ok(/not read \(issues cannot be read here, and the inbox is no folder\)/.test(reportLine("o/n", project(), manifest, [], { issues: false, gh })), "where issues cannot be read and the inbox is no folder, the line says not read");

console.log(`\n${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
