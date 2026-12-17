// Tests of the core's evidence page (core-changes/releases.md, "The core's evidence stands on a public page"; #1114):
// the page as it stands passes evidence.mjs's check, a page written from scripts' output passes it, and a number put on
// it outside a script's output, a section that names no script or no day, or a lost section fails it, with its mend, while a
// number changed inside a script's output passes it, as it reads the page's form alone (#2037); with them the staged cases' rates (staged-rates.mjs) and the effect of the rules pruned (pruning-record.mjs). Node's
// own modules only.
//
//   node tests/evidence-test.mjs
import fs from "node:fs";
import path from "node:path";
import * as trial from "../scripts/builder-trial.mjs";
import { check, INTRO, MEASURES, MOST, okLine, PAGE, page, section, WIDE } from "../scripts/evidence.mjs";
import { effect } from "../scripts/pruning-record.mjs";
import { ROOT } from "../scripts/rules.mjs";
import { rates, said } from "../scripts/staged-rates.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

// ---- the page as it stands ----
const standing = fs.readFileSync(path.join(ROOT, PAGE), "utf8");
ok(check(standing) === null, `${PAGE} as it stands: its form is the one --write writes`, check(standing) ?? "");

// ---- a page written from the scripts' output ----
const written = page(MEASURES.map(m => section(m, m.args("2026-12"), "line one: 3 of 4\n\nline two: 75%\n", "2026-12-01")));
ok(check(written) === null, "a page written from each script's output passes", check(written) ?? "");
ok(written.includes("From `node scripts/review-record.mjs --since 2026-11-01`, run on 2026-12-01.") && written.includes("From `node scripts/core-cost.mjs --since 2026-11-01 --cost`, run on 2026-12-01."),
  "the review and cost sections name their commands, their span from the first of the month before, and the day it ran");
// The deciding reading on #767 used this tip. Later merges on the same day are outside the trial (#2424).
const tip = "a32b9e76c760638872d6a5a0ac1ae5ba5dee2de1";
const effort = MEASURES.map(m => m.args("2027-01")).find(args => args.includes("--effort"));
const merges = [{ sha: "b".repeat(40) }, { sha: tip }, { sha: "c".repeat(40) }];
ok(written.includes(`From \`node scripts/builder-trial.mjs --effort --since 2026-11-20 --through ${tip}\`, run on 2026-12-01.`),
  "the monthly report names the full range of the second trial");
ok(effort.includes("--through") && trial.trialMerges(merges, effort).map(m => m.sha).join() === [tip, merges[2].sha].join(),
  "from the newest first, keep the deciding merge and earlier ones, excluding later merges");
ok(effort.includes("--through") && trial.trialMerges([merges[0]], effort, why => why).includes("first-parent")
  && trial.trialMerges(merges, ["--through"], why => why).includes("first-parent")
  && trial.trialMerges(merges, []).length === 3,
  "only an omitted --through leaves the trial open, never a missing commit or a missing SHA");
const long = section(MEASURES[0], [], Array.from({ length: MOST + 5 }, (_, i) => `row ${i}`).join("\n"), "2026-12-01");
ok(long.includes(`(5 more lines: run the command to read them)`) && !long.includes(`row ${MOST}`) && check(page(MEASURES.map((m, i) => i ? section(m, m.args("2026-12"), "x", "2026-12-01") : long))) === null,
  "a long output is cut at its mark, the rest counted, and the page still passes");
const fenced = section(MEASURES[0], [], "a\n````\nb 9", "2026-12-01");
ok(check(page(MEASURES.map((m, i) => i ? section(m, m.args("2026-12"), "x", "2026-12-01") : fenced))) === null && !fenced.slice(5, -1).includes("````"),
  "an output that holds the block's fence cannot close the block early");
const reviews = section(MEASURES[1], ["--since", "2026-11-01"], `Found twice, a rule: 2\n- a rule: #1, #2\nNamed twice but no rule that stands, so no issue is filed for it: 1\n- agents.md: an old name: #3, #4\nRounds of review: a count\n- of the 9 counted: median 2\n- 12 rounds: #5 (3 blocking)\nthe heads changed after a failed check: ${"#1, ".repeat(100)}\nthe checks failed on 3 heads`, "2026-12-01");
ok(!reviews.includes("- a rule: #1, #2") && !reviews.includes("- agents.md: an old name: #3, #4") && reviews.includes("Found twice, a rule: 2") && reviews.includes("- of the 9 counted: median 2") && !reviews.includes("- 12 rounds: #5") && reviews.includes("the checks failed on 3 heads") && reviews.includes(MEASURES[1].note),
  "the reviews' section leaves out the rules named twice, the names no rule stands under and the pull requests listed by their rounds, and says so, and keeps the rounds' counts", reviews.join("\n"));
const failure = section(MEASURES[0], [], "counted 3\nFAIL: /home/someone/agent-core/x.json cannot be read: open '/Users/someone/y'\n    at read (/home/someone/agent-core/scripts/a.mjs:3:9)\n    at C:\\Users\\someone\\b.js:1:1\n(it failed: exit code 1)", "2026-12-01").join("\n");
ok(!/someone|\bat read\b/u.test(failure) && failure.includes("FAIL: <a path> cannot be read") && failure.includes("counted 3") && failure.includes("(it failed: exit code 1)"),
  "a script's failure names no path of the machine that ran it, and its stack's frames are left out (floor rules 1 and 11)", failure);
const others = section(MEASURES[0], [], "read [/Volumes/someone/a.txt], /media/someone/b,/srv/someone/c <file:///opt/someone/d> \\\\box\\someone\\e /data/someone/f\nsee https://example.org/owner/repo/pull/1 and 3/4 of scripts/a.mjs", "2026-12-01").join("\n");
ok(!/someone/u.test(others) && /^see https:\/\/example\.org\/owner\/repo\/pull\/1 and 3\/4 of scripts\/a\.mjs$/mu.test(others),
  "a path after a bracket, a comma or file://, under a root of people's folders, of two folders or a share is given as <a path>, and a web address or a relative path is kept", others);
ok(reviews.some(l => l.length === WIDE + "… (cut: run the command to read it whole)".length && l.endsWith("(cut: run the command to read it whole)")), "a line past its mark is cut, and says so");

// ---- what the check fails ----
const fails = (text, re, what) => { const w = check(text); ok(w !== null && re.test(w) && /Mend: write the page again with `node scripts\/evidence\.mjs --write`/.test(w), what, w ?? "passed"); };
const lines = written.split("\n"), i = lines.indexOf("line one: 3 of 4");
fails([...lines.slice(0, i - 1), "Pass rate: 99%", ...lines.slice(i - 1)].join("\n"), /output does not stand next/, "a number set between a section's command and its output fails");
fails(written.replace(INTRO[2], `${INTRO[2]} 99% of reviews pass.`), /opening is not its fixed text/, "a number added to the page's opening fails");
fails(`${written}\nBetter than last month: 12 fewer bugs.\n`, /after the last section/, "a line after the last section fails");
fails(written.replace("From `node scripts/staged-rates.mjs`, run on 2026-12-01.", "From the staged cases, run on 2026-12-01."), /does not name its command, `node scripts\/staged-rates\.mjs`/, "a section that names no script fails");
fails(written.replace("From `node scripts/staged-rates.mjs`, run on 2026-12-01.", "From `node scripts/staged-rates.mjs`, run on 2026-13-01."), /the day 2026-13-01 is no day/, "a section whose day is no day fails");
fails(written.replace("From `node scripts/staged-rates.mjs`, run on", "From `node scripts/staged-rates.mjsX.mjs`, run on"), /does not name its command/, "a command that only starts with the script's name fails");
ok(/does not stand/.test(check(written, s => s !== "pruning.mjs") ?? ""), "a section whose script no longer stands fails");
fails(written.replace(`## ${MEASURES[3].title}`, "## Something else"), /section "The effect of each rule pruned" does not stand next/, "a section renamed or lost fails");
fails(written.replace(`\n${MEASURES.findLast(m => m.note).note}`, "\nThe trials went well."), /lacks its note/, "a section's fixed note changed fails");
fails(`${written.slice(0, written.lastIndexOf("\n````\n"))}\n`, /never closed/, "an output block left open fails");
fails(written.replace("line two: 75%", "line two: 75% of /home/someone/x.json"), /names a path of the machine/, "a path of the machine put in a script's output by hand fails (floor rules 1 and 11)");

// ---- what the check says it checked (#2037) ----
// It compares the page's form and no number: a digit changed by hand inside a section's output passes, so its printout and
// the page's opening claim the form alone.
const numbered = written.replace("line two: 75%", "line two: 76%");
ok(numbered !== written && check(numbered) === null, "a number changed by hand inside a script's output passes the check, which reads the page's form alone");
ok(/form/u.test(okLine()) && /no number compared/u.test(okLine()) && !/stands in/u.test(okLine()),
  "the ok line says the page's form was checked and no script run or number compared", okLine());
ok(/form/u.test(INTRO[4]) && /no number/u.test(INTRO[4]) && !/outside a script's output/u.test(INTRO[4]), "the page's opening says of the check what it does: the form, no number");

// ---- the staged cases' rates ----
const record = { runs: [
  { at: "2026-11-16", tool: "Claude Code", cases: { a: { verdict: "pass" }, b: { verdict: "fail" } } },
  { at: "2026-11-20", tool: "Codex", cases: { a: { verdict: "pass" }, b: { verdict: "pass", wrong: "misread" } } },
  { at: "2026-11-21", tool: "a tool of no name", cases: { a: { verdict: "pass" } } },
  { at: "not a day", tool: "Codex", cases: { a: { verdict: "pass" } } },
] };
ok(JSON.stringify(said(record)) === JSON.stringify(["Claude Code: 2 of 3 verdicts passed (67%), in 2 runs from 2026-11-16 to 2026-11-21.", "Codex: 1 of 2 verdicts passed (50%), in 1 run from 2026-11-20 to 2026-11-20."]),
  "the rates by tool: a verdict found wrong passes none, a tool of no known name counts as the first, a run with no day is not read", JSON.stringify(said(record)));
ok(rates(record, "2026-11-20").map(r => r.tool).join() === "Claude Code,Codex" && rates(record, "2026-11-20")[0].runs === 1 && said({ runs: [] }, "2026-12-01")[0] === "No staged case has run since 2026-12-01.",
  "the rates from a day, and none where nothing has run");

// ---- the effect of the rules pruned ----
ok(/no pruning is recorded yet/.test(effect({ prunings: [] })[0]) && /one pruning recorded \(2026-10-01\)/.test(effect({ prunings: [{ at: "2026-10-01", recorded: true }] })[0]),
  "no effect is read before a second pruning is recorded");
const prunings = { prunings: [
  { at: "2026-10-01", recorded: true, direct: { failed: 4 } },
  { at: "2026-12-01", recorded: true, direct: { failed: 2 } },
  { at: "2027-02-01" },
] };
const stood = { "2026-10-01": ["a.md: One", "a.md: Two", "a.md: Never cited"], "2026-12-01": ["a.md: One", "a.md: Three"] };
const two = effect(prunings, at => stood[at] ?? null);
ok(two.length === 1 && two[0].startsWith("- The pruning of 2026-12-01, against 2026-10-01: taken out between them, a.md: Two; a.md: Never cited.") && /merges followed within two weeks by a fix or a revert: 4, then 2/.test(two[0]),
  "the effect: the rules that stood on one recorded pruning's day and not on the next's, cited or not, and each direct count beside the one before; one still open is not read", two.join("\n"));
ok(/the rules that stood on their days not read, since this clone holds no commit of one of them/.test(effect(prunings, at => (at === "2026-10-01" ? null : []))[0]),
  "where the rules that stood on a pruning's day cannot be read, the effect says so and names no rule taken out");

console.log(`\n${count - failed} of ${count} passed`);
if (failed) process.exit(1);
