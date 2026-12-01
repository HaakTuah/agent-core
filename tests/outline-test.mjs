// Checks the form of a queue planned from an outline (scripts/outline.mjs; tasks/planning.md, "From an outline to a
// queue, one procedure"; #325): the purpose page's parts and milestones, the progress file's one milestone and its
// tasks' "Done when" lines, a feature's milestone beside the project's own, the page the manifest or --page names, a
// run from a project's root, and that every failure says its mend. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/outline-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { listed, outlineMends, PAGE, pageFaults, pageOf, READ, run as runHere } from "../scripts/outline.mjs";

let failed = 0;
const ok = (cond, what, got) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || got === undefined ? "" : `\n     got: ${JSON.stringify(got).slice(0, 400)}`}`); if (!cond) failed++; };

const page = ["# What it is for", "", "## Who uses it", "Two people at one table.", "", "## What it does", "It keeps score.", "",
  "## What it is not", "No online play.", "", "## What is not known", "- Whether a round fits in ten minutes: a trial, #12.", "",
  "## Milestones", "1. #10: one round from start to finish, plain.", "2. #20: saved games.", ""].join("\n");
const queue = ["# Progress", "", "## The queue", "", "### Milestone #10: one round from start to finish", "", "1. #12, the trial",
  "2. #13, the rules with no screen", "", "## Beside any line", "- #30", ""].join("\n");
const done = ["## Done when", "- When a round ends, it shows the score. Proof: a test written first.",
  "- If a player leaves, then the round stops. Proof: a test written first.", "- Out of scope: saving.", ""].join("\n");
const none = "## Done when\n- None: measure how long one round takes.\n";
const run = (p, q, issues = { "#12": { body: none }, "#13": { body: done } }) => {
  const asked = [];
  return { ...outlineMends({ page: p, queue: q, read: item => (asked.push(item), item in issues ? issues[item] : null), at: "core/" }), asked };
};

// in the form
const good = run(page, queue);
ok(good.mends.length === 0 && good.notes.length === 0, "a page with its parts, one milestone listed on it and its tasks each with its lines: in the form", good);
ok(good.asked.join() === "#12,#13", "the tasks of the first milestone are read, and nothing beside them", good.asked);
ok(listed(page).map(m => `${m.item}:${m.said}`).join() === "#10:true,#20:true", "the page's milestones are read in order, each with its issue", listed(page));

// the page
const noPage = run(null, queue);
ok(noPage.mends.length === 1 && /not there/.test(noPage.mends[0]), "a page that is not there fails once, not once a part", noPage.mends);
const thin = pageFaults(page.replace("## What it is not\nNo online play.\n", "").replace("It keeps score.", ""), PAGE);
ok(thin.length === 2 && /nothing under "What it does"/.test(thin[0]) && /no heading "What it is not"/.test(thin[1]), "a part left out and a part left empty each fail", thin);
const loose = pageFaults(page.replace("1. #10: one round from start to finish, plain.", "1. the first whole").replace("2. #20: saved games.", "2. #20"), PAGE);
ok(loose.length === 2 && /names no issue/.test(loose[0]) && /#20 .*says nothing beside its issue/.test(loose[1]), "a milestone naming no issue and one saying nothing beside it each fail", loose);
ok(pageFaults(page.replace(/## Milestones[\s\S]*$/u, "## Milestones\nLater.\n"), PAGE).some(f => /lists no milestone/.test(f)), "a page whose milestones are no list fails");
const notDo = pageFaults(page.replace("## What it does\n", "## What it does not do\n"), PAGE);
ok(notDo.length === 1 && /no heading "What it does"/.test(notDo[0]), "a heading that only begins with a part's words is not that part", notDo);
ok(pageFaults(page.replace("## What it does\nIt keeps score.", "## **What it does:**\n### Scoring\nIt keeps score."), PAGE).length === 0, "a part is matched whatever its marks, and its text may stand under its subheadings");
ok(listed("## Milestones\n1. Milestone #40\n2. Milestone #41: saved games.\n").map(m => m.said).join() === "false,true", "an entry that says only \"Milestone\" beside its issue says nothing");

// the progress file
const noHead = run(page, "# Progress\n\n## The queue\n\n1. #13\n");
ok(noHead.mends.length === 1 && /no heading of a milestone the purpose page .* lists/.test(noHead.mends[0]) && !noHead.asked.length, "a progress file with no milestone's heading fails, and no task is read", noHead);
const two = run(page, queue.replace("## Beside any line", "### Milestone #20: saved games\n1. #21\n\n## Beside any line"));
ok(two.mends.length === 1 && /headings of 2 milestones .*\(#10, #20\)/.test(two.mends[0]) && !two.asked.includes("#21"), "a second milestone of the page cut into tasks fails, and only the first's tasks are read", two);
const offPage = run(page, queue.replace("Milestone #10", "Milestone #11"));
ok(offPage.mends.length === 1 && /no heading of a milestone the purpose page/.test(offPage.mends[0]) && !offPage.asked.length, "a milestone the page does not list is not the outline's: none of the page's is cut", offPage);
const feature = run(page, ["### Milestone #5: the project's own", "1. #6", "1. #7", "", queue].join("\n"));
ok(feature.mends.length === 0 && feature.asked.join() === "#12,#13", "a feature's milestone beside the project's own: only the page's milestone and its tasks are read", feature);
const ownEmpty = run(page, ["### Milestone #5: the project's own", "", queue].join("\n"));
ok(ownEmpty.mends.length === 0, "a fault of the project's own milestone is not this check's (the description check reads it)", ownEmpty.mends);
const empty = run(page, "## The queue\n### Milestone #10: one round\n## Beside\n- #30\n");
ok(empty.mends.some(m => /#10 has no line under its heading/.test(m)), "a milestone with no line under it fails, as milestones.mjs reads it", empty.mends);
const emptyField = ownMendOf(empty.mends.find(m => /#10 has no line under its heading/.test(m)));
ok(emptyField?.startsWith("where this pull request takes out") && emptyField.endsWith('planning.md, \\"From an outline to a queue, one procedure\\")"'),
  "a milestone's mend that outline.mjs passes on keeps its field, the rule's place after it as quoted data", emptyField);

// the tasks
const noLines = run(page, queue, { "#12": { body: "Measure a round." }, "#13": { body: done.replace("- If a player leaves, then the round stops. Proof: a test written first.\n", "") } });
ok(noLines.mends.length === 3 && /#12, a task of the first milestone, has no "Done when"/.test(noLines.mends[0]) && noLines.mends.slice(1).every(m => m.startsWith("#13: ")), "a task with no lines and one whose lines are out of form fail, each naming it", noLines.mends);
const unread = run(page, queue, { "#12": { limited: true } });
ok(unread.mends.length === 1 && /rate limit/.test(unread.mends[0]) && unread.notes.length === 1 && /#13 could not be read/.test(unread.notes[0]), "a read the rate limit refused fails; one that cannot be read is noted and asked nothing", unread);
const many = Array.from({ length: READ + 2 }, (_, i) => `- #${100 + i}`).join("\n");
const capped = run(page, `### Milestone #10: one round\n${many}\n`, {});
ok(capped.asked.length === READ && capped.notes.some(n => /; 50 were read, and #150, #151 asked nothing/.test(n)), "no more than READ tasks are read in one run, and it names those it did not read", capped.notes);

// every failure says its mend, and where the rule stands
const all = [...noPage.mends, ...thin, ...notDo, ...loose, ...noHead.mends, ...two.mends, ...offPage.mends, ...empty.mends, ...noLines.mends, ...unread.mends];
ok(all.every(m => mended(`FAIL ${m}`)) && all.every(m => /tasks\/(planning|done-when)\.md/.test(m)), "every failure says its mend and names its rule's file", all.filter(m => !mended(`FAIL ${m}`)));

// the page the manifest names
ok(pageOf(null) === PAGE && pageOf("| *purpose page* | `docs/game.md` |") === "docs/game.md" && pageOf("the *purpose page*: `plan/what.md`; the next") === "plan/what.md", "the page is the manifest's row, the core's line, else the kit's");
ok(pageOf("| *purpose page* | `../out.md` |") === null && pageOf("| *purpose page* | `/etc/x` |") === null, "a page outside the project is no page");

// a run from a project's root, with no repository to read issues from
const dir = scratchDir("outline-"), was = process.cwd();
try {
  fs.writeFileSync(path.join(dir, "core-manifest.md"), "# Core manifest\n\n## Slots\n| Slot | Here |\n| --- | --- |\n| *purpose page* | `plan/for.md` |\n");
  fs.mkdirSync(path.join(dir, "plan")); fs.mkdirSync(path.join(dir, "docs"));
  fs.writeFileSync(path.join(dir, "plan", "for.md"), page);
  fs.writeFileSync(path.join(dir, "docs", "PROGRESS.md"), queue);
  process.chdir(dir);
  const r = runHere({ repo: null }), text = r.lines.join("\n");
  ok(r.code === 0 && /no issue was read/.test(text) && /plan\/for\.md/.test(text), "a run reads the page the manifest names and the kit's progress file, and says it read no issue", r);
  fs.rmSync(path.join(dir, "plan", "for.md"));
  const gone = runHere({ repo: null });
  ok(gone.code === 1 && gone.lines.some(l => /^FAIL the purpose page plan\/for\.md is not there\. Mend: /.test(l)), "a run with no page fails, saying its mend", gone);
  fs.writeFileSync(path.join(dir, "docs", "feature.md"), page);
  const given = runHere({ repo: null, page: "docs/feature.md" });
  ok(given.code === 0 && given.lines.some(l => /docs\/feature\.md/.test(l)), "a run given --page reads that page in place of the project's", given);
  const outside = runHere({ repo: null, page: "../feature.md" });
  ok(outside.code === 1 && /^FAIL: the page given with --page is no plain path .* Mend: /.test(outside.lines[0]), "a --page outside the project is refused, saying its mend", outside);
} finally { process.chdir(was); }

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exitCode = failed ? 1 : 0;
