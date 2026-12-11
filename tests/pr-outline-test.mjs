// Checks what the description check asks of a queue planned from an outline (scripts/pr-outline.mjs; tasks/planning.md,
// "From an outline to a queue, one procedure"; #1867, point 1): outline.mjs's reading, asked only of a pull request that
// adds the first heading of a milestone the purpose page at its head lists, the page's path read from the base's
// manifest. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-outline-test.mjs
import { addsFirst, outlineCheck, pageAtHead } from "../scripts/pr-outline.mjs";
import { root } from "../scripts/scratch-core.mjs";
import { PAGE_MOST, SHOWN } from "../scripts/outline.mjs";
import { timed } from "../scripts/hostile.mjs";
import { OUTLINE_SINCE, outlineAsked } from "../scripts/pr-description.mjs";

let failed = 0;
const ok = (cond, what, got) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || got === undefined ? "" : `\n     got: ${JSON.stringify(got).slice(0, 400)}`}`); if (!cond) failed++; };

const page = ["## Who uses it", "Two people at one table.", "## What it does", "It keeps score.", "## What it is not", "No online play.",
  "## What is not known", "- Whether a round fits in ten minutes: a trial, #12.", "## Milestones", "1. #10: one round from start to finish, plain.",
  "2. #20: saved games.", ""].join("\n");
const own = "# Progress\n\n## The queue\n\n### Milestone #5: the project's own, before any outline\n\n1. #6\n";
const first = "# Progress\n\n## The queue\n\n### Milestone #10: one round from start to finish\n\n1. #12, the trial\n2. #13, the rules\n";
const done = ["## Done when", "- When a round ends, it shows the score. Proof: a test written first.",
  "- If a player leaves, then the round stops. Proof: a test written first.", "- Out of scope: saving.", ""].join("\n");
const issues = { "#12": { body: done }, "#13": { body: "No heading here." } };
const read = item => (item in issues ? issues[item] : null);

// ---- which pull request adds the first milestone's heading (addsFirst) ----
ok(addsFirst({ page, before: "", after: first }), "a heading of a milestone the page lists, where the base's queue held none, is the first");
ok(addsFirst({ page, before: own, after: `${own}\n${first}` }), "the project's own milestones, which the page does not list, do not count as one before");
ok(!addsFirst({ page, before: first, after: `${first}\n- #14\n` }), "a pull request after the first milestone's heading stood asks nothing again");
ok(!addsFirst({ page, before: "", after: own }), "a milestone the page does not list is none planned from the outline");
ok(!addsFirst({ page: null, before: "", after: first }), "no purpose page, no queue planned from an outline");
ok(!addsFirst({ page, before: "", after: "# Progress\n\n- #10\n" }), "an issue of the page named on a line, under no milestone's heading, adds none");

// ---- what the description check does (outlineCheck), the pages at the head given by name ----
// (a page elsewhere, lacking a part, so that a run that reads it shows it)
const head = { "docs/purpose.md": page, "elsewhere.md": page.replace("## What it is not\nNo online play.\n", "") };
const pageAt = file => head[file] ?? null;
const takes = "Floor: whole. Modules: all.\n";
const check = (queue, more = {}) => outlineCheck({ asked: true, why: "", queue: { before: "", after: first, manifest: takes, ...queue }, at: "core/", read, pageAt, ...more });
const got = check({});
ok(got.mends?.length === 1 && got.mends[0].includes("#13") && got.mends[0].includes("Done when") && got.mends[0].includes("Mend:"), "the first milestone's heading added: outline.mjs's reading runs, a task with no \"Done when\" failing with its mend", got);
ok(got.mends?.[0]?.includes("core/tasks/planning.md"), "its mend points to the module where the copy holds it", got.mends);
const unread = check({}, { read: () => null });
ok(unread.mends?.length === 0 && unread.notes.length === 2 && unread.notes.every(n => n.includes("could not be read")), "a task it cannot read is asked nothing and named", unread);
const limited = check({}, { read: () => ({ limited: true }) });
ok(limited.mends?.length === 2 && limited.mends.every(m => /rate limit/u.test(m)), "one GitHub's rate limit refused fails: an outsider can spend the limit", limited);
ok(check({}, { read: () => ({ body: done }) }).mends?.length === 0, "a first milestone whose tasks each say how done is judged passes, the page in its form");
ok(check({ before: first }).line?.includes("adds no first heading"), "a pull request whose base already held the heading is asked nothing, and says so");
const there = check({ manifest: "| *purpose page* | `elsewhere.md` |\n" }, { read: () => ({ body: done }) });
ok(there.mends?.length === 1 && there.mends[0].includes("elsewhere.md") && there.mends[0].includes("What it is not"), "the page the base's manifest names is read in place of the default", there);
ok(check({ manifest: "| *purpose page* | `missing.md` |\n" }).line?.includes("no purpose page stands at missing.md"), "a page the base's manifest names that the head does not hold asks nothing, and says so");
ok(check({ manifest: "| *purpose page* | `../out.md` |\n" }).line?.includes("no plain path"), "a page named outside the project is read nowhere, and says so");
ok(check({ manifest: "Floor: whole. Modules: `a.md`.\nNot taken: `planning.md` (one milestone only).\n" }).line?.includes("leaves planning.md out"), "a project whose manifest leaves planning.md out is asked nothing");
ok(outlineCheck({ asked: true, why: "", queue: null, read, pageAt }).line?.includes("could not be read against its base"), "a base that cannot be read asks nothing, and says so");
ok(outlineCheck({ asked: false, why: "opened before", queue: null, read, pageAt }).line?.endsWith("opened before"), "a pull request the check is not asked of says why");
// (the items it reads count with those the run's other lines read, MOST at most between them; those read before are
// read again at no cost)
const asked = [], counted = item => { asked.push(item); return { body: done }; };
const before11 = new Set(Array.from({ length: 11 }, (_, i) => `#${200 + i}`));
const capped = check({}, { read: counted, already: before11 });
ok(asked.join() === "#12" && capped.notes.some(n => /; 1 were read, with the 11 items this run read before, 12 at most, and #13 asked nothing/u.test(n)), "past the check's dozen with the items the run read before, a task is not read, and it says so", { asked, notes: capped.notes });
asked.length = 0;
const twelve = new Set([...before11, "#13"]);
check({}, { read: counted, already: twelve });
ok(asked.includes("#13") && !asked.includes("#12"), "a task the run read before is read again at no cost, and counts in the dozen", asked);

// ---- the purpose page at the head is untrusted input (security/inputs.md), each case refused with nothing of it used ----
const hostile = (text, what, wanted) => {
  const [r, ms] = timed(() => check({}, { read: () => ({ body: done }), pageAt: () => text }));
  ok(ms < 5000 && wanted(r), `${what}, within 5 s (${ms} ms)`, r);
};
hostile(`${"x".repeat(PAGE_MOST)}\n${page}`, "a page past PAGE_MOST is refused unread, failing with its mend",
  r => r.mends?.length === 1 && r.mends[0].includes(`past ${PAGE_MOST} bytes`) && r.mends[0].includes("Mend:"));
hostile(`## ${"-".repeat(PAGE_MOST - 200)}x\n${page}`.slice(0, PAGE_MOST), "a page of one heading near the bound, its marks a long run, is read in time",
  r => Boolean(r.line?.includes("adds no first heading")));
hostile(`## Milestones ${" !".repeat(200000)}\n1. #10: one round.\n`, "a heading whose marks run long is matched in time",
  r => Array.isArray(r.mends) && r.mends.some(m => m.includes("Who uses it")));
hostile("\u0000\u0001�\u0007binary\u0000", "a binary page asks nothing: no milestone it lists", r => Boolean(r.line?.includes("adds no first heading")));
hostile("<script>alert(1)</script>\n## Milestones\n1. #10 <b>x</b>\n", "markup is read as plain text, never run, its missing parts failed",
  r => Array.isArray(r.mends) && r.mends.some(m => m.includes("Who uses it")));
hostile("../../etc/passwd\n## Milestones\n1. #10: ../../x\n", "a path in the page is text, no file read from it",
  r => Array.isArray(r.mends) && r.mends.some(m => m.includes("What it does")));
hostile(`${page}${"   - x\n".repeat((PAGE_MOST - page.length) / 7 - 1)}`, "a page that lists many milestones prints a dozen of their faults and counts the rest",
  r => r.mends?.length === SHOWN + 1 && /has \d+ more faults of the kinds above, not printed\. Mend:/u.test(r.mends[SHOWN]));
{
  const big = `${"x".repeat(PAGE_MOST)}\n${page}`;
  const stood = check({ before: first, after: `${first}3. #14, the score\n` }, { pageAt: () => big });
  ok(Boolean(stood.line?.includes("adds no milestone heading")) && !stood.mends, "a page past PAGE_MOST that stood before asks nothing of a pull request that adds no milestone heading, and says why", stood);
}
hostile("", "an empty page lists no milestone, so asks nothing", r => Boolean(r.line?.includes("adds no first heading")));

// (the page at the head of a checkout, read in the core's own: one there is text, one not there is null)
ok(typeof pageAtHead(root, "AGENTS.md") === "string" && pageAtHead(root, "no-such-page.md") === null, "the page is read at the head of the checkout, null where it is not there");

const holds = "export const OUTLINE_SINCE = \"x\";";
ok(outlineAsked("2026-12-02T00:00:00Z", holds) && outlineAsked(OUTLINE_SINCE, holds), "asked of a pull request opened on or after the day, its base's copy holding it");
ok(!outlineAsked("2026-11-30T23:59:59Z", holds) && !outlineAsked("2026-12-02T00:00:00Z", "an older copy") && !outlineAsked("2026-12-02T00:00:00Z", null), "not of one opened before, nor one whose base's copy lacked it or could not be read");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
