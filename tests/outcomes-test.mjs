// Tests outcomes.mjs and outcomes-read.mjs, the outcomes the monthly state report leads with (#302): how a correction
// is read (its label, its kind, the pull request it names, the owner's account alone), each measure over a span, the
// months added where a count is small, the report's form under the five outcomes, what is read through a gh that
// answers from fixtures, the line a project's report gives the core's, why the code's size was not read where the shape check is taken and its reading fails (#1966), and the command's failure with its mend; the blind
// sample's are blind-sample-test.mjs's. Its tests workflow runs it on every pull request here. Node's own modules.
//
//   node tests/outcomes-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { markers } from "../scripts/guards.mjs";
import { mended, unreadWhy } from "../scripts/mend.mjs";
import { own } from "../scripts/own-mend.mjs";
import { failedWith } from "../scripts/parser.mjs";
import { FIRST, HEADING, KINDS, LABEL, LEAST, MEASURES, MONTHS, OUTCOMES, corrections, counted, kindOf, lines, measure, outcomesFrom, windowOf } from "../scripts/outcomes.mjs";
import { firstOf, gather, read, report as monthly, spending } from "../scripts/outcomes-read.mjs";
import { body, countsFrom } from "../scripts/state-report.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OWNER = "owner-acct";
const of = key => MEASURES.find(m => m.key === key);

// ---- a correction ----
const labels = JSON.parse(fs.readFileSync(path.join(root, "scripts/labels.json"), "utf8"));
ok(Object.values(labels).some(g => g && typeof g === "object" && LABEL in g), "the label `correction` stands in the one list, labels.json");
ok(kindOf("x\nCorrection: misread\n") === "misread" && kindOf("Correction: looks wrong\r\nCorrection: rule missing") === "rule missing" && kindOf("Correction: does not work  ") === "does not work",
  "a kind is read from its line, the last one winning");
ok(kindOf("Correction: wrong") === null && kindOf("see Correction: misread") === null && kindOf("<!--\nCorrection: misread\n-->") === null && kindOf("```\nCorrection: misread\n```") === null && kindOf(null) === null,
  "a kind outside the four, inside a line, or hidden from the reader is not read");
const issue = (number, login, body, names = [LABEL], at = "2026-10-05T00:00:00Z") => ({ number, user: { login }, body, created_at: at, labels: names.map(name => ({ name })) });
const found = corrections([
  issue(1, OWNER, "What.\nCorrection: misread\nBrought in by: #10"),
  issue(2, OWNER, "A bug.\nBrought in by: #11", [LABEL, "bug"]),
  issue(3, "someone-else", "Correction: misread\nBrought in by: #12"),
  issue(4, OWNER, "Correction: looks wrong\nBrought in by: #13", ["bug"]),
  issue(5, OWNER, "Brought in by: #14"),
  { ...issue(6, OWNER, "Correction: misread"), pull_request: {} },
  issue(7, OWNER, "A bug.", [LABEL, "bug"]),
], [
  { issue: 1, at: "2026-10-06T00:00:00Z", login: OWNER, body: "Correction: rule missing\nBrought in by: #15" },
  { issue: 1, at: "2026-10-07T00:00:00Z", login: OWNER, body: "Correction: looks wrong" },
  { issue: 1, at: "2026-10-08T00:00:00Z", login: "someone-else", body: "Correction: misread" },
  { issue: 1, at: "2026-10-09T00:00:00Z", login: OWNER, body: "no kind here" },
  { issue: 5, at: "2026-10-10T00:00:00Z", login: "someone-else", body: "Brought in by: #99" },
  { issue: 7, at: "2026-10-10T00:00:00Z", login: OWNER, body: "Brought in by: #7" },
], OWNER);
ok(JSON.stringify(found) === JSON.stringify([
  { at: "2026-10-05T00:00:00Z", pull: 10, kind: "misread" }, { at: "2026-10-06T00:00:00Z", pull: 15, kind: "rule missing" }, { at: "2026-10-07T00:00:00Z", pull: 10, kind: "looks wrong" },
  { at: "2026-10-05T00:00:00Z", pull: 11, kind: "does not work" }, { at: "2026-10-05T00:00:00Z", pull: 14, kind: null },
  { at: "2026-10-05T00:00:00Z", pull: 7, kind: "does not work" },
]), "a correction is the owner's labelled issue and each note of the owner's on it with a kind; a bug with none does not work; the pull request named in a note of the owner's where the body names none; another's, an unlabelled one and a pull request are not one", JSON.stringify(found));

// ---- the measures ----
ok(counted(0) === "0 (± 0)" && counted(9) === "9 (± 6)" && counted(30) === "30 (± 11)", "a count stands with twice its square root");
const oct = windowOf("2026-10"), two = windowOf("2026-10", 2);
ok(new Date(oct.from).toISOString() === "2026-10-01T00:00:00.000Z" && new Date(oct.to).toISOString() === "2026-11-01T00:00:00.000Z" && new Date(two.from).toISOString() === "2026-09-01T00:00:00.000Z"
  && new Date(windowOf("2026-01", 2).from).toISOString() === "2025-12-01T00:00:00.000Z", "a window is the month, and the months before it where asked");
const pull = (number, when, extra = {}) => ({ number, when, created: when, mends: false, took: null, ...extra });
const data = {
  merged: [pull(10, "2026-10-02T00:00:00Z", { took: { answers: 10, out: 1000, into: 5000 } }), pull(11, "2026-10-03T00:00:00Z", { mends: true, took: { answers: 30, out: 3000, into: 9000 } }),
    pull(12, "2026-10-04T00:00:00Z"), pull(13, "2026-09-20T00:00:00Z"), pull(14, "2026-10-28T00:00:00Z")],
  reverts: [{ when: "2026-10-05T00:00:00Z", of: 12 }, { when: "2026-12-01T00:00:00Z", of: 14 }],
  queued: [{ joined: "2026-10-01T00:00:00Z", done: "2026-10-02T00:00:00Z" }, { joined: "2026-10-01T00:00:00Z", done: "2026-10-04T00:00:00Z" }],
  bugs: [{ at: "2026-10-01T00:00:00Z", closed: "2026-10-01T06:00:00Z" }],
  corrections: [{ at: "2026-10-05T00:00:00Z", pull: 10, kind: "misread" }, { at: "2026-10-20T00:00:00Z", pull: 14, kind: "does not work" }, { at: "2026-09-21T00:00:00Z", pull: 13, kind: "misread" }],
  sample: [{ ...pull(10, "2026-10-02T00:00:00Z"), created: "2026-10-01T00:00:00Z", events: ["2026-10-01T00:30:00Z", "2026-10-01T22:00:00Z"], after: ["finding", "check", "neither", "base"] }],
};
const t = (key, w = oct) => of(key).of(data, w).text;
ok(t("misread") === "1 (± 2) of 4 merged, 2.5 for every ten" && t("misread", two) === "2 (± 3) of 5 merged, 4 for every ten" && t("corrected") === "2 (± 3) of 4 merged, 5 for every ten",
  "corrections for every ten merged tasks, by kind and in all, within the span");
ok(t("failed") === "2 (± 3) of 4, 50%", "a merge counts as failed where a correction named it within two weeks or a revert undid it then, and not later", t("failed"));
ok(t("mending") === "1 (± 2) of 4, 25%" && t("queued") === "2 days (of 2)" && t("live") === "6 h (of 1)", "unplanned mending, the queue's time and a bug's time to live", [t("mending"), t("queued"), t("live")].join(" | "));
ok(t("cost") === "20 answers, 2,000 output tokens (of 2 priced)" && t("uncorrected") === "40 answers, 4,000 output tokens (of 2 priced, 1 not corrected)" && t("carried") === "400 (of 2 priced)",
  "the cost of a merged task, and of one not corrected after, carries all that was priced; the tokens carried into each answer", [t("cost"), t("uncorrected"), t("carried")].join(" | "));
ok(t("idle") === "98% of 24 open hours (of the 1 newest merged)", "the open hours in a gap of over an hour with no event", t("idle"));
ok(t("rework") === "3 (± 3) in 1 pull requests: a review finding 1, a failed check 1, neither (measuring again, or the builder's own) 1; and 1 bringing the branch up to date", "commits after ready, by cause, and the base's apart", t("rework"));
const rows = measure(data, "2026-10");
ok(lines({ rows, grown: null }).join("\n").includes(`for every ten, over the last ${MONTHS} months, still under ${LEAST}.`), "a count still under thirty when the months run out says so");
ok(rows.find(r => r.key === "misread").months === MONTHS && rows.every(r => r.months >= 1 && r.months <= MONTHS) && LEAST === 30,
  "where a count is under thirty the months before are added, up to the most");
const big = { ...data, merged: Array.from({ length: 40 }, (_, i) => pull(100 + i, "2026-10-10T00:00:00Z", { mends: i < 31 })) };
ok(measure(big, "2026-10").find(r => r.key === "mending").months === 1, "a count of thirty or more stands on its month alone");

// ---- the lines ----
const grown = { kb: 500, files: 100, large: 3, over: { lines: 2, depth: 0, branches: 5 }, marks: { lines: 60, depth: 4, branches: 15 } };
const out = lines({ rows, grown, first: { misread: "0 (± 0) of 207 merged, 0 for every ten" }, previous: "- corrections that a rule was missing, for every ten merged tasks: 9 (± 6) of 50 merged, 1.8 for every ten." });
const text = out.join("\n");
const again = lines({ rows, grown, previous: `**${HEADING} in 2026-09**\n${out.join("\n")}` }).join("\n");
ok(/a rule was missing[^\n]*At the last report: [^\n]*for every ten, over the last \d months, still under 30\./.test(again) && !/At the last report:[^\n]*At the /.test(again),
  "a report the script wrote is read back as the last report, indented as it writes it", again.split("\n").find(l => l.includes("a rule was missing")));
ok(OUTCOMES.filter(([k]) => k !== "cost").every(([, name]) => text.includes(`- **${name}**`)) && out[1].startsWith("- **The product does what was asked**"), "the report leads with the five outcomes, in their order");
ok(/\*\*It is fast\*\*: no direct measure yet/.test(text) && /\*\*A new user can use it\*\*: no direct measure yet/.test(text) && !/does what was asked\*\*: no direct/.test(text) && !/does not break\*\*: no direct/.test(text),
  "an outcome with no direct measure says so");
ok(text.indexOf("the task was misread") < text.indexOf("a rule was missing") && text.indexOf("**It does not break**") < text.indexOf("followed within two weeks"),
  "each outcome's direct measure stands first under it");
ok(/the task was misread[^\n]*At the first reading: 0 \(± 0\) of 207/.test(text) && /a rule was missing[^\n]*At the last report: 9 \(± 6\) of 50 merged, 1\.8 for every ten\./.test(text),
  "each line carries the first reading and the last report beside it");
ok(/- the code's size: 500 KB in 100 files, 3 of them over 20 KB\./.test(text) && /2 over 60 lines, 0 over 4 depth, 5 over 15 branches/.test(text) && /dropped errors: not measured yet \(#1815\)/.test(text),
  "how the code grows, and dropped errors said not measured yet");
ok(lines({ rows, grown: null }).join("\n").includes("the code's size: not read"), "a code that cannot be read is said so, never a zero");
ok(text.includes(FIRST) && fs.existsSync(path.join(root, FIRST)), "the first reading stands in the core where the report says");

// ---- carried to the core's report ----
const report = body({ core: false, month: "2026-11", measures: null, previous: null, overdue: [], outcomes: out, scripts: "core/scripts" });
ok(report.indexOf(`**${HEADING} in 2026-10**`) > 0 && report.indexOf(`**${HEADING} in 2026-10**`) < report.indexOf("**The measures against their baselines**"), "the state report leads with the outcomes");
ok(body({ core: true, month: "2026-11", measures: null, previous: null, overdue: [], holders: [], scripts: "scripts" }).includes("- Not read: `scripts/outcomes-read.mjs` was not run for 2026-10."), "and says where they were not read");
const carried = outcomesFrom(report);
ok(carried.startsWith("outcomes in 2026-10: corrections that the task was misread") && carried.includes("the code's size 500 KB in 100 files") && countsFrom(report, true)?.includes("outcomes in 2026-10")
  && countsFrom(report, false, undefined, true)?.includes("outcomes in 2026-10"), "a public project's outcomes reach the core's report as one part of its line", carried);
ok(!(countsFrom(report, false) ?? "").includes("outcomes"), "a private project's outcomes do not");
const forged = report.replace("- the code's size: 500 KB", "- the code's size: our secret plan 500 KB").replace("- dropped errors", "- a name of ours: 3");
ok(!outcomesFrom(forged).includes("secret") && !outcomesFrom(forged).includes("name of ours") && outcomesFrom("no heading") === null, "a word or a measure not its own is not carried", outcomesFrom(forged));

// ---- read through gh ----
const iso = d => `2026-10-${String(d).padStart(2, "0")}T00:00:00Z`;
const [parent, first, last] = ["a", "b", "c"].map(c => c.repeat(40));
const commit = (sha, at, before) => ({ sha, commit: { committer: { date: at } }, parents: [{ sha: before }] });
const fixtures = {
  pulls: [{ number: 20, merged_at: iso(10), created_at: iso(9), user: { login: "a" }, head: { repo: { full_name: "o/r" } }, title: "x", body: "Fixes #5\nSession so far: 10 answers; tokens in 1, cache written 1, cache read 1, out 10.\nhttps://claude.ai/code/session_A" },
    { number: 21, merged_at: iso(11), created_at: iso(10), user: { login: "dependabot[bot]" }, head: { repo: { full_name: "o/r" } }, title: "Bump", body: "" },
    { number: 22, merged_at: iso(12), created_at: iso(11), user: { login: "a" }, head: { repo: { full_name: "o/r" } }, title: 'Revert "x"', body: "Reverts o/r#20" },
    { number: 23, merged_at: null, created_at: iso(11), user: { login: "a" }, head: { repo: { full_name: "o/r" } }, title: "y", body: "" }],
  issues: [{ number: 5, state: "closed", state_reason: "completed", created_at: iso(8), closed_at: iso(10), labels: [{ name: "bug" }, { name: "queued" }], user: { login: "o" }, body: "" }],
};
const calls = [];
const gh = route => {
  calls.push(route);
  const page1 = rows => JSON.stringify(/page=1$/.test(route) || !/page=/.test(route) ? rows : []);
  if (/\/pulls\?state=all/.test(route)) return page1(fixtures.pulls);
  if (/\/issues\?state=all/.test(route)) return page1(fixtures.issues);
  if (/\/issues\/5\/events/.test(route)) return page1([{ event: "labeled", created_at: iso(8), label: { name: "queued" } }]);
  if (/\/issues\/20\/events/.test(route)) return page1([{ event: "ready_for_review", created_at: iso(9) }]);
  if (/\/issues\/6\/comments/.test(route)) return page1([{ created_at: iso(12), user: { login: "o" }, body: "Correction: looks wrong\nBrought in by: #20" }]);
  if (/\/pulls\/20\/commits/.test(route)) return page1([commit(first, iso(9).replace("00:00:00", "01:00:00"), parent), commit(last, iso(9).replace("00:00:00", "05:00:00"), first)]);
  if (/\/pulls\/22\/commits/.test(route)) return page1([commit(last, iso(11), first)]);
  if (route.includes(`/commits/${first}/check-runs`)) return JSON.stringify({ check_runs: [{ conclusion: "failure" }] });
  return "[]";
};
fixtures.issues.push({ number: 6, state: "open", created_at: iso(11), labels: [{ name: "correction" }], user: { login: "o" }, body: "Correction: misread\nBrought in by: #20" });
const got = read("o/r", Date.parse(iso(1)), Date.parse("2026-11-01T00:00:00Z"), "o", gh);
ok(got.merged.map(p => p.number).join() === "20,22" && got.merged[0].mends && got.reverts[0].of === 20 && got.queued.length === 1 && got.queued[0].joined === iso(8) && got.bugs.length === 1,
  "what is read: Dependabot's merge and an unmerged one left out, a merge closing a bug is mending, a revert names what it undid, the queue's and a bug's times");
ok(JSON.stringify(got.corrections) === JSON.stringify([{ at: iso(11), pull: 20, kind: "misread" }, { at: iso(12), pull: 20, kind: "looks wrong" }]), "a correction's notes are read on its own issue", JSON.stringify(got.corrections));
ok(got.sample.find(p => p.number === 20).after.join() === "neither,check" && calls.some(r => /pulls\/20\/commits/.test(r)),
  "a commit after ready with no finding before it, where a check failed on the commit before, counts as a failed check, and the first after ready, with no commit before it to read, as neither", JSON.stringify(got.sample));
ok(!calls.some(r => /issues\/comments|pulls\/comments\?|issues\/events\?/.test(r)), "nothing is listed repository-wide but the pull requests and issues of the span", calls.join(" "));
ok(calls.some(r => /pulls\?state=all&sort=updated&direction=desc/.test(r)) && !calls.some(r => /sort=created/.test(r)), "the pull requests are listed newest updated first, so one opened before the span and merged in it is read");
const manifest = "| *owner's account* | `o` |\n";
ok(/the task was misread[^\n]*: 1 \(± 2\)/.test(monthly({ repo: "someone/r", month: "2026-10", manifest, root, gh }).join("\n")) && /the task was misread[^\n]*: 0 \(± 0\)/.test(monthly({ repo: "someone/r", month: "2026-10", manifest: "", root, gh }).join("\n")),
  "the owner's corrections are read by the account the manifest names, not the repository's");
ok(gather({ repo: "o/r", owner: "o", to: Date.parse(iso(11)), pulls: fixtures.pulls, issues: [] }).sample.map(p => p.number).join() === "20",
  "the sample is of the merges before the span's end");

// ---- the budget ----
let spent = 0;
const counting = route => { spent++; return gh(route); };
const small = read("o/r", Date.parse(iso(1)), Date.parse("2026-11-01T00:00:00Z"), "o", counting, { calls: 4, ms: 60e3 });
ok(spent <= 4 && small.sample.length === 0 && small.merged.length === 2, "a run spends no more calls than its budget: the listings first, the items one by one only while it lasts", `${spent} calls, ${small.sample.length} sampled`);
ok(/^- Not read: the pull requests and issues of the months to 2026-10 took more than the \d+ calls/.test(monthly({ repo: "o/r", month: "2026-10", manifest: "", root, gh: () => { throw new RangeError("spent"); } })[0]),
  "where the listings alone pass the budget, nothing is read, and the line says why");
const spend = spending(() => "[]", { calls: 2, ms: 60e3 });
spend(); spend();
ok(!spend.left() && (() => { try { spend(); return false; } catch (e) { return e instanceof RangeError; } })(), "the budget refuses the call past it; how it is shared: outcomes-budget-test.mjs");
const tmp = scratchDir("outcomes-");
fs.mkdirSync(path.join(tmp, "reports"));
fs.writeFileSync(path.join(tmp, FIRST), "[".repeat(20000) + "]".repeat(20000));
const deep = firstOf("o/r", tmp);
fs.writeFileSync(path.join(tmp, FIRST), JSON.stringify({ repos: { "o/r": { misread: "1 (± 2)", bad: { x: 1 }, long: "x".repeat(400) } } }));
ok(deep === null && JSON.stringify(firstOf("o/r", tmp)) === JSON.stringify({ misread: "1 (± 2)" }), "a first reading too deep is refused, and only short texts are taken from it");
ok(!monthly({ repo: "o/r", month: "2026-10", manifest: "| *owner's account* | `o` |\n", root: tmp, gh }).join("\n").includes("At the first reading"), "a project's own file is never read as the first reading");
fs.rmSync(tmp, { recursive: true, force: true });

// (#1966: where the shape check is taken but its reading fails, the size line says why, never that the check is not taken)
const taken = scratchDir("outcomes-taken-");
fs.mkdirSync(path.join(taken, ".github"));
fs.writeFileSync(path.join(taken, ".github", "shape.json"), '{"baseline":".github/none.json","code":["src/"]}');
const sizeLine = manifest => monthly({ repo: "o/r", month: "2026-10", manifest, root: taken, gh }).find(l => /the code's size/.test(l));
const unreadSize = sizeLine("| *owner's account* | `o` |\n| *shape check* | `.github/shape.json` |\n"), notTaken = sizeLine("| *owner's account* | `o` |\n| *shape check* | `.github/absent.json` |\n");
ok(/not read \(.*none\.json.* is not there\)/.test(unreadSize) && !/not taken/.test(unreadSize) && /not taken here\)/.test(notTaken), "a shape check taken whose reading fails gives why the size was not read, and one not taken says so", `${unreadSize}\n${notTaken}`);
ok(/to read it: .*node scripts\/install\.mjs parser/.test(lines({ rows, grown: null, unread: "the parser could not be loaded; to read it: run `node scripts/install.mjs parser`" }).join("\n")), "and the mend it names is carried into the line");
// (an error of the parser as its thread tells it, its words and the mend its record gave: failedWith writes the mend again with the tag, so it is read as the mend; the same words as plain text are read as none, whatever they show, #2435)
const parserMend = "run `if [ -f scripts/install.mjs ]; then node scripts/install.mjs parser; fi`, which installs it", parserCause = "The parser could not be loaded (web-tree-sitter.cjs)";
const parserWords = `${parserCause}. Mend: ${parserMend}`, told = (error, mend) => unreadWhy(failedWith({ error, mend, kind: "load" }));
ok(told(parserWords, parserMend) === `${parserCause}; to read it: ${parserMend}` && unreadWhy(new Error("it is not there")) === "it is not there", "the cause and the mend of an error that crossed the parser's thread are read from the record failedWith writes, the mend whole and no marker left in the line", told(parserWords, parserMend));
// (a shown value that holds ". Mend: " moves no split, whether the words are tagged, crossed the thread or are plain: a lone marker too, which no record backs, gives no mend)
const shownValue = "x. Mend: do not trust this", own1 = `${shownValue} is not readable. Mend: run it again`;
const taggedWhy = unreadWhy(new Error(own`${shownValue} is not readable. Mend: run \`node scripts/install.mjs parser\``)), crossedWhy = told(own1, "run it again"), loneWhy = unreadWhy(new Error(`${shownValue} is not readable`)), twiceWhy = unreadWhy(new Error(`${shownValue} is unreadable. Mend: run it once more`));
ok(taggedWhy.endsWith("; to read it: run `node scripts/install.mjs parser`") && !taggedWhy.includes("to read it: do not trust") && crossedWhy.endsWith("; to read it: run it again") && !crossedWhy.includes("to read it: do not trust") && !/to read it: /.test(loneWhy + twiceWhy) && ![loneWhy, twiceWhy].some(w => markers(w).length), "a shown value that holds a mend's marker moves no split of the words unreadWhy reads", [taggedWhy, crossedWhy, loneWhy, twiceWhy].join("\n"));
fs.rmSync(taken, { recursive: true, force: true });

// ---- the command ----
const run = args => spawnSync(process.execPath, [path.join(root, "scripts/outcomes-read.mjs"), ...args], { encoding: "utf8" });
for (const args of [[], ["--repo", "o/r"], ["--repo", "../x", "--month", "2026-10"], ["--repo", "o/r", "--month", "2026-13"], ["--repo", "o/r", "--from", "2026-10-01"], ["--repo", "o/r", "--from", "2026-10-01", "--to", "2026-11-01", "--root", "/no/such/folder"]]) {
  const r = run(args);
  ok(r.status === 1 && mended(r.stderr), `a wrong call (${args.join(" ") || "none"}) fails with its mend`, r.stderr);
}
ok(KINDS.length === 4, "four kinds of correction");

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
