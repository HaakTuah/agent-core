// Tests the age of the open bugs (scripts/bug-age.mjs; #2222) through a stand-in for gh and scratch projects: the open
// issues labelled bug read with their age and state label, pull requests and labels in a hostile form read without a
// throw; a fix in flight only where an open pull request of the repository's own, into its default branch, closes it;
// those past the mark oldest first, the waiting ones apart; the mark read from the shape check's config; the files of
// an inbox that is its folder read for the bug form's heading, their age from the commit that added them; the look's
// issue opened past the mark and closed under it, left as it stands where the bugs could not be read; and the state
// report's line. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/bug-age-test.mjs
import fs from "node:fs";
import path from "node:path";
import { BUG_HEADING, dueIssue, fileBugs, inFlight, issueBugs, line, LISTED, markOf, pullsOf, reportLine, sorted, TITLE, WAITING, body } from "../scripts/bug-age.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { BUG_AGE } from "../scripts/shape-config.mjs";
import { DUE } from "../scripts/look.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500)}`}`); } };
const D = 86400000, NOW = Date.UTC(2026, 11, 9, 12, 0);
const ago = d => new Date(NOW - d * D).toISOString();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(DUE.includes(dueIssue), "the scheduled look reads it among what is due");

// The open bugs through gh: a pull request, an issue with no number or no time left out; the first state label kept.
const issues = [
  { number: 5, created_at: ago(20), labels: [{ name: "bug" }, { name: "queued" }] },
  { number: 6, created_at: ago(3), labels: [{ name: "bug" }] },
  { number: 7, created_at: ago(12), labels: [{ name: "bug" }, { name: "on-hold" }] },
  { number: 8, created_at: ago(30), labels: [{ name: "bug" }], pull_request: {} },
  { number: "9", created_at: ago(30), labels: [] },
  { number: 10, created_at: "not a time", labels: [] },
  null, "text",
  { number: 11, created_at: ago(9), labels: "bug" },
];
let asked = [];
const gh = route => { asked.push(route); return JSON.stringify(route.startsWith("repos/o/n/issues") ? issues : []); };
const bugs = issueBugs("o/n", gh);
ok(asked[0].startsWith("repos/o/n/issues?state=open&labels=bug") && same(bugs.map(b => [b.key, b.state]), [["#5", "queued"], ["#6", null], ["#7", "on-hold"], ["#11", null]]),
  "the open issues labelled bug are read, each its key and first state label, a pull request and one in no form left out", JSON.stringify(bugs));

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
const shaped = pullsOf("o/n", () => JSON.stringify([{ head: { repo: { full_name: "O/N" } }, base: { ref: "main", repo: { default_branch: "main" } }, body: "Fixes #1" }, { head: null, base: null, body: null }, 3]));
ok(same(shaped, [{ own: true, base: "main", trunk: "main", body: "Fixes #1" }, { own: false, base: "", trunk: "", body: "" }]), "a run of its own reads the open pull requests in the same form, one in no form read as no one's", JSON.stringify(shaped));

// Against the mark: past it, oldest first, unless a fix is in flight; those whose state waits apart; the mark itself not past.
const s = sorted([
  { key: "#1", opened: NOW - 8 * D, state: "queued" },
  { key: "#2", opened: NOW - 30 * D, state: null },
  { key: "#3", opened: NOW - 7 * D - 1000, state: "queued" },
  { key: "#4", opened: NOW - 40 * D, state: "queued" },
  ...WAITING.map((w, i) => ({ key: `#${20 + i}`, opened: NOW - (10 + i) * D, state: w })),
  { key: "#30", opened: NOW + D, state: "queued" },
], new Set(["#4"]), 7, NOW);
ok(same(s.past.map(b => b.key), ["#2", "#1"]) && same(s.waiting.map(b => b.key), ["#22", "#21", "#20"]) && s.open.length === 8 && s.open[0].key === "#4" && s.open.at(-1).days === 0,
  "past the mark, oldest first, none with a fix in flight, a bug of exactly the mark's days not past, the waiting ones apart", JSON.stringify(s));
ok(line(s, 7) === "- the open bugs: 8, a median age of 10.5 days, 2 past the mark of 7 days with no fix in flight (and 3 more whose state says they wait), the oldest #4 at 40 days (`bug-age.mjs`).",
  "the state report's line: the open bugs, their median age, how many past the mark and the oldest", line(s, 7));
ok(line(sorted([], new Set(), 7, NOW), 7) === "- the open bugs: none, against the mark of 7 days (`bug-age.mjs`).", "no open bug is said so");
const text = body(s, 7);
ok(text.indexOf("#2: 30 days, no state label") < text.indexOf("#1: 8 days, `queued`") && text.indexOf("#1: 8 days") < text.indexOf("count toward nothing") && /#22: 12 days, `needs-owner`/.test(text) && !/#4\b/.test(text),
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

// The look's issue: opened past the mark, closed under it or where every one past it has a fix in flight, left as it
// stands where the bugs could not be read, none where no repository is named and the inbox is no folder.
const read = list => () => list;
const old = [{ key: "#5", opened: NOW - 20 * D, state: "queued" }];
const open = dueIssue({ repo: "o/n", manifest }, project(), read(old), NOW);
ok(open.title === TITLE && open.owner === false && /#5: 20 days/.test(open.body), "past the mark, the look keeps its issue open, queued", JSON.stringify(open));
const fixing = dueIssue({ repo: "o/n", manifest, pulls: [{ own: true, base: "main", trunk: "main", body: "Fixes #5" }] }, project(), read(old), NOW);
ok(fixing.body === null && !fixing.unread, "where the fix is in flight, the look closes its issue", JSON.stringify(fixing));
ok(dueIssue({ repo: "o/n", manifest }, project(30), read(old), NOW).body === null, "under the project's own mark, the look closes its issue");
ok(dueIssue({ repo: "o/n", manifest }, project(), read([{ ...old[0], state: "needs-owner" }]), NOW).body === null, "a bug past the mark whose state waits keeps no issue open");
const refused = dueIssue({ repo: "o/n", manifest }, project(), () => { throw new Error("HTTP 403"); }, NOW);
ok(refused.body === null && /could not be read: HTTP 403/.test(refused.unread), "where the bugs could not be read, the issue stands as it is", JSON.stringify(refused));
ok(dueIssue({ manifest }, project(), read(old), NOW) === null && dueIssue({ repo: "o/.." }, project(), read(old), NOW) === null, "no repository named in its form and no inbox folder, no issue");
const files = dueIssue({ manifest }, inbox, () => fileBugs(inbox, added), NOW);
ok(/inbox\/broken\.md: 9 days, `queued`/.test(files?.body ?? "") && /count toward nothing:\n- inbox\/waits\.md/.test(files.body), "where the inbox is its folder, its files are read, with no repository named", JSON.stringify(files));

// The state report's line: read, and "not read" where GitHub did not answer or nothing can be read.
ok(/^- the open bugs: 4, /.test(reportLine("o/n", project(), manifest, [], gh)), "the state report's line is read through gh", reportLine("o/n", project(), manifest, [], gh));
const no = reportLine("o/n", project(), manifest, null, () => { throw new Error("HTTP 403"); });
ok(/^- the open bugs: not read \(GitHub did not answer .*`issues: read`\)\.$/.test(no), "where GitHub did not answer, the line says not read, and what the job needs", no);
ok(/not read \(no repository/.test(reportLine(undefined, project(), manifest, null, gh)), "with no repository and no inbox folder, the line says not read");

console.log(`\n${count - failed} of ${count} passed`);
process.exitCode = failed ? 1 : 0;
