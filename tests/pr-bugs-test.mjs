// Checks the lines a pull request that closes a bug asks (scripts/pr-bugs.mjs; tasks/bugs.md; #308): asked only where an
// issue it closes is labelled `bug`; run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-bugs-test.mjs
import { bugCheck, bugMends, said, MOST } from "../scripts/pr-bugs.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { BUGS_SINCE, bugsAsked } from "../scripts/pr-description.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

const items = { "#1": { labels: ["bug"] }, "#2": { labels: ["enhancement"] }, "#3": { limited: true }, "#4": null };
const read = item => (item in items ? items[item] : { labels: [] });
const whole = ["Fixes #1", "", "Cause: a path read before it was made whole.", "- Siblings: scripts/, two found, #9 filed.", "", "## What let it through", "a.", "b.", "c."].join("\r\n");
const run = (body, tested = ["tests/x-test.mjs"]) => bugMends({ body, read, tested });

ok(run(whole).mends.length === 0, "a bug closed with each line, a test changed and the heading passes, lines that end both ways");
ok(run(whole, []).mends.length === 1 && /No test:/u.test(run(whole, []).mends[0]), "no test changed and no line \"No test:\" fails, the mend naming the line");
ok(run(`${whole}\nNo test: it lives in the host's settings; a run recorded instead.`, []).mends.length === 0, "the line \"No test:\" stands for a test");
ok(run(whole, null).mends.length === 0 && run(whole, null).notes.some(n => /could not be read/u.test(n)), "test files that cannot be read ask no test, and say so");
for (const line of ["Cause:", "Siblings:"]) {
  const without = whole.split("\r\n").filter(l => !l.includes(line)).join("\n");
  ok(run(without).mends.length === 1 && run(without).mends[0].includes(`"${line}"`), `a bug closed with no line "${line}" fails, naming it`);
  ok(run(whole.replace(new RegExp(`${line}[^\\r\\n]*`, "u"), line)).mends.length === 1, `the line "${line}" with no words after it fails`);
}
ok(run(whole.replace("## What let it through", "## What let it in")).mends.length === 1, "a bug closed without the heading \"What let it through\" fails");
ok(run(whole.replace("## What let it through", "### What let it through, in three lines")).mends.length === 0, "the heading at another depth, with words after it, passes");
ok(run(whole.replace("Fixes #1", "Closes #1")).mends.length === 0 && run("Closes #1", []).mends.length === 4, "\"Closes\" closes as \"Fixes\" does: with nothing, every line is asked");
ok(run("Fixes #2").mends.length === 0 && run("Fixes #2").bugs.length === 0, "an issue that is no bug asks nothing");
ok(run("Fixes #4").mends.length === 0 && run("Fixes #4").notes.length === 1, "an issue that cannot be read asks nothing and is named");
ok(run("Fixes #3").mends.length === 1 && /rate limit/u.test(run("Fixes #3").mends[0]) && run("Fixes #3").notes.length === 0, "one the rate limit refused fails, its mend to run the check again: an outsider can spend the limit");
ok(run("Fixes #2, fixes #1").bugs.join() === "#1", "of several, the bug among them is asked");
ok(run("Refs #1").mends.length === 0, "an issue named but not closed asks nothing");
ok(said("Cause:x", "Cause:") && said("  1. Cause: y", "Cause:") && !said("The Cause: y", "Cause:"), "a line opens with its mark, after a list's marker or none");
const many = Array.from({ length: MOST + 1 }, (_, i) => `Fixes #${i + 10}`).concat("Fixes #1").join("\n");
ok(run(many).mends.length === 1 && run(many).mends[0].includes(`more than the ${MOST}`) && run(many).bugs.length === 0, `more than ${MOST} issues closed fails, its mend to split the pull request: a bug placed past them would pass unasked`);
ok(run(many.split("\n").slice(-MOST).join("\n")).mends.length === 3, `${MOST} closed are each read`);
ok(bugMends({ body: "Fixes #3", read, tested: [], at: "core/" }).mends[0].includes("(core/tasks/bugs.md)"), "a mend points to the module where the copy holds it");


const mixed = run("Fixes #3, fixes #1", []);
ok(mixed.keys?.length === 5 && mixed.keys[0] === null && mixed.keys.slice(1).join() === ["A bug is mended at its cause", "A bug's siblings are looked for",
  "A bug is made to happen before it is mended", "What let a bug through is named"].map(lead => `tasks/bugs.md: ${lead}`).join(),
  "a refused read names no rule and each missing part of the bug report names its own");

// ---- what the description check does of a bug's lines (bugCheck); the test files it reads, in tests/weakened-test.mjs ----
const tmp = scratchDir("pr-bugs-test-");
const takes = { manifest: "Floor: whole. Modules: all.\n" }, leaves = { manifest: "Floor: whole. Modules: `a.md`.\nNot taken: `bugs.md` (no bugs filed here).\n" };
const check = (queue, more = {}) => bugCheck({ asked: true, why: "", queue, at: "core/", body: "Fixes #1", read, dir: tmp, ...more });
ok(check(leaves).line?.includes("leaves bugs.md out") && check(takes).mends.length === 3, "a project whose manifest leaves bugs.md out is asked none of its lines; one that takes every module is asked each (no test where the change cannot be read)");
ok(check(null).line?.includes("could not be read against its base") && check(takes, { asked: false, why: "opened before" }).line?.endsWith("opened before"), "a base that cannot be read, or a pull request the check is not asked of, is asked nothing and says why");

const holds = "export const BUGS_SINCE = \"x\";";
ok(bugsAsked("2026-12-01T00:00:00Z", holds) && bugsAsked(BUGS_SINCE, holds), "asked of a pull request opened on or after the day, its base's copy holding it");
ok(!bugsAsked("2026-11-29T23:59:59Z", holds) && !bugsAsked("2026-12-01T00:00:00Z", "an older copy") && !bugsAsked("2026-12-01T00:00:00Z", null), "not of one opened before, nor one whose base's copy lacked it or could not be read");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
