// Checks the milestones of the progress file (scripts/milestones.mjs; tasks/planning.md; #322): the headings
// read, the form's faults, what a pull request that adds, reaches or takes out a milestone is asked, that what stood
// before fails nothing, and that every failure says its mend. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/milestones-test.mjs
import { MOST } from "../scripts/done-when.mjs";
import { mended } from "../scripts/mend.mjs";
import { ownMendOf } from "../scripts/own-mend.mjs";
import { formFaults, milestoneMends, milestonesOf, under } from "../scripts/milestones.mjs";
import { planAsked, PLAN_SINCE } from "../scripts/pr-description.mjs";

let failed = 0;
const ok = (cond, what, got) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}${cond || got === undefined ? "" : `\n     got: ${JSON.stringify(got).slice(0, 400)}`}`); if (!cond) failed++; };

const file = ["# Progress", "", "## The queue", "", "### Milestone #10: the main thing from start to finish", "",
  "| Issue | Who | Waits on |", "| --- | --- | --- |", "| #11 | builder | |", "| #12 | builder | #11 |", "",
  "### **Milestone** #20: the second", "1. #21, the next", "", "## Beside any line", "- #30", ""].join("\n");

// the headings read
const ms = milestonesOf(file);
ok(ms.length === 2 && ms[0].item === "#10" && ms[0].lines.join() === "#11,#12" && ms[1].item === "#20" && ms[1].lines.join() === "#21",
  "a heading beginning \"Milestone\" names its issue and holds the lines under it, up to the next heading of its level or above", ms);
ok(milestonesOf("## The queue\n- #1\n## Milestones ahead\n- #2\n####Milestone #3\n- #4\n").length === 0, "no other heading is a milestone's, \"Milestones\" and a heading with no blank after its signs among them");
ok(milestonesOf("## Milestone #1\n#### Its part\n- #2\n## Next\n- #3\n")[0].lines.join() === "#2", "a lower heading under it keeps its lines; one of its level ends them");
ok(milestonesOf("## Milestone inbox/first-whole.md\r\n- inbox/a-task.md\r\n")[0].lines.join() === "inbox/a-task.md", "an inbox file stands for an issue, and a file of Windows line ends reads the same");

// the form
const where = "(core/tasks/planning.md)";
ok(formFaults(file, where).length === 0, "two milestones, each naming its issue, each with its lines: in the form", formFaults(file, where));
const bad = formFaults("## The queue\n### Milestone: the first whole\n- #1\n### Milestone #20\n## Beside\n- #3\n", where);
ok(bad.length === 2 && /names no issue/.test(bad[0].what) && /#20 has no line/.test(bad[1].what), "a heading naming no issue and one with no line under it are faults", bad);
ok(bad.every(f => mended(`FAIL ${f.what}`)), "each fault says its mend");
const TRIED = "What the owner can try";
ok(bad[0].what === `the milestone's heading "Milestone: the first whole" names no issue. Mend: name in it the milestone's issue ("#<n>"), filing one that says the state the owner can use and try there and what is judged there ${where}`
  && bad[1].what === `the milestone #20 has no line under its heading. Mend: where this pull request takes out its last line, it reaches the milestone: take the heading out too, close its issue here ("Fixes #20") and name it under "${TRIED}"; where lines still lead to it, put them under it ${where}`,
  "each fault's words are as they always were, a space and where after its mend, the heading that names no issue and the one with no line alike", bad.map(f => f.what));
ok(bad.every(f => ownMendOf(f.what)?.endsWith(` ${JSON.stringify(where)}`)) && ownMendOf(bad[0].what)?.startsWith("name in it the milestone's issue") && ownMendOf(bad[1].what)?.startsWith("where this pull request takes out"),
  "each keeps its field: the check's own words, then where quoted as data, whatever the heading holds", bad.map(f => ownMendOf(f.what)));
const nameless = formFaults("## Milestone \u0000a ::set-env ##[group]x\n- #1\n", where)[0];
ok(!ownMendOf(nameless.what).includes("set-env") && ownMendOf(nameless.what)?.endsWith(` ${JSON.stringify(where)}`), "the heading an outsider wrote is never in the field", ownMendOf(nameless.what));
const hostile = formFaults("## Milestone \u0000a\u2028::set-env ##[group]x\n- #1\n", where).map(f => f.what).join("\n");
ok(!/[\u0000\u2028]/u.test(hostile) && !hostile.includes("##[") && hostile.split("\n").every(l => !l.startsWith("::")), "a heading an outsider wrote is shown with no control character and no command to the runner", hostile);

// a pull request: `states` the items' states, as GitHub would give them
const run = (before, after, body = "## What the owner can try\nNothing.\n", states = {}) => {
  const asked = [];
  const got = milestoneMends({ body, queue: { before, after }, read: item => (asked.push(item), item in states ? states[item] : null), at: "core/" });
  return { ...got, asked };
};
const none = run(file, file.replace("| #12 | builder | #11 |\n", ""));
ok(none.mends.length === 0 && none.asked.length === 0, "a pull request that takes out one line of several asks nothing, and reads nothing", none);
const last = file.replace("1. #21, the next\n", "");
const empty = run(file, last);
ok(empty.mends.length === 1 && /#20 has no line under its heading/.test(empty.mends[0]) && /Fixes #20/.test(empty.mends[0]) && /core\/tasks\/planning\.md/.test(empty.mends[0]),
  "taking out a milestone's last line and leaving its heading fails, saying that it reaches it", empty.mends);
const emptyField = ownMendOf(empty.mends[0]);
ok(emptyField?.startsWith("where this pull request takes out") && emptyField.endsWith('planning.md)"') && empty.mends[0].endsWith("(core/tasks/planning.md)"),
  "a form fault's mend that a pull request's text passes on keeps its field, the rule's place after it as quoted data", emptyField);
const unnamed2 = run(file, `${file}### Milestone: nameless\n- #40\n`), nameField = ownMendOf(unnamed2.mends[0]);
ok(unnamed2.mends.length === 1 && /names no issue/.test(unnamed2.mends[0]) && unnamed2.mends[0].endsWith("(core/tasks/planning.md)") && nameField?.startsWith("name in it the milestone's issue") && nameField.endsWith('planning.md)"'),
  "the fault of a heading that names no issue is passed on the same way, its field kept", unnamed2.mends);
const reached = last.replace("### **Milestone** #20: the second\n", "");
const good = run(file, reached, "Fixes #21 and fixes #20.\n## What the owner can try\nThe second milestone, #20: use it from start to finish.\n## Readings taken\nNone\n");
ok(good.mends.length === 0 && good.asked.length === 0, "the pull request that takes out the last line and the heading, closes the issue and names it under \"What the owner can try\" passes", good.mends);
const unnamed = run(file, reached, "Fixes #20.\n## What the owner can try\nNothing new.\n## Readings taken\n#20 is reached.\n");
ok(unnamed.mends.length === 1 && /does not name it under "What the owner can try"/.test(unnamed.mends[0]), "closing a milestone's issue without naming it under \"What the owner can try\" fails; named elsewhere counts not", unnamed.mends);
ok(run(file, reached, "Fixes #20.\n## What the owner can try\nSee #200.\n").mends.length === 1, "a longer number is no name of the milestone's");
const kept = run(file, file, "Fixes #10.\n## What the owner can try\n#10 is ready.\n");
ok(kept.mends.length === 1 && /leaves its heading/.test(kept.mends[0]), "closing a milestone's issue and leaving its heading fails", kept.mends);
const dropped = run(file, reached, "## What the owner can try\nNothing.\n", { "#20": { state: "open" } });
ok(dropped.mends.length === 1 && /stays open/.test(dropped.mends[0]) && dropped.asked.join() === "#20", "taking out a heading whose issue stays open fails, its issue read once", dropped.mends);
ok(run(file, reached, "", { "#20": { state: "closed" } }).mends.length === 0, "taking out the heading of a milestone whose issue is closed already passes");
const added = file.replace("## Beside any line", "### Milestone #40: the third\n- #41\n\n## Beside any line");
ok(run(file, added, "", { "#40": { state: "open" } }).mends.length === 0, "adding a milestone that names an open issue passes");
const shut = run(file, added, "", { "#40": { state: "closed" } });
ok(shut.mends.length === 1 && /names #40, which is closed/.test(shut.mends[0]), "adding a milestone that names a closed issue fails", shut.mends);
const unread = run(file, added);
ok(unread.mends.length === 0 && /#40 could not be read/.test(unread.notes.join()), "an issue that cannot be read is asked nothing, and that is said", unread);
const limited = run(file, added, "", { "#40": { limited: true } });
ok(limited.mends.length === 1 && /rate limit/.test(limited.mends[0]), "a read the rate limit refused fails, saying to run the check again", limited.mends);
const many = Array.from({ length: MOST + 1 }, (_, i) => `## Milestone #${100 + i}\n- #${200 + i}\n`).join("");
const flood = run(file, `${file}${many}`);
ok(flood.mends.length === 1 && /more than the 12/.test(flood.mends[0]) && flood.asked.length === 0, "a pull request that adds more headings than the check reads fails before any is read", flood);
const most = run(file, `${file}${many.split("## ").slice(2).map(m => `## ${m}`).join("")}`);
ok(most.mends.length === 0 && most.asked.length === MOST, "as many as the check reads are each read once, and pass", most);
const away = run(`${file}${many}`, file);
ok(away.mends.length === 1 && /adds or takes out 13/.test(away.mends[0]) && away.asked.length === 0, "taking out more headings than the check reads fails too, the two counted together", away);
const both = run(`${file}${many.split("## ").slice(1, 7).map(m => `## ${m}`).join("")}`, `${file}${many.split("## ").slice(7).map(m => `## ${m}`).join("")}`);
ok(both.mends.length === 1 && /adds or takes out 13/.test(both.mends[0]), "six taken out and seven added are thirteen", both);

const shared = run(file, added, "", { "#40": { state: "open" } });
const withDone = milestoneMends({ body: "", queue: { before: file, after: added }, read: () => ({ state: "open" }), already: new Set(Array.from({ length: MOST }, (_, i) => `#${300 + i}`)) });
ok(shared.mends.length === 0 && withDone.mends.length === 1 && /with the 12 items it queues or closes/.test(withDone.mends[0]) && mended(`FAIL ${withDone.mends[0]}`),
  "the dozen is one for the run: headings to read beyond the items the done-when check read fail, saying to split", withDone.mends);
ok(milestoneMends({ body: "", queue: { before: file, after: added }, read: () => ({ state: "open" }), already: new Set(["#40", ...Array.from({ length: MOST - 1 }, (_, i) => `#${300 + i}`)]) }).mends.length === 0,
  "an item the done-when check already read is counted once");

// what stood before fails nothing
const old = "## Milestone: the first whole\n- #1\n## Milestone #5\n";
ok(run(old, `${old}- #9 a note below\n`.replace("- #9 a note below\n", "")).mends.length === 0, "a fault the base already held fails nothing");
ok(run("", file).mends.length === 0 && run("", "").mends.length === 0, "a file with no milestones, or none at all, asks nothing");
ok(run("## The queue\n- #1\n- #2\n", "## The queue\n- #2\n", "Fixes #1.\n").mends.length === 0, "a pull request that closes an issue no heading names is no milestone's");

// every failure says its mend
const all = [empty, unnamed, kept, dropped, shut, limited, flood].flatMap(r => r.mends);
ok(all.length > 0 && all.every(m => mended(`FAIL ${m}`)), "every failure says its mend", all.filter(m => !mended(`FAIL ${m}`)));

// the text under a heading
ok(under("## What the owner can try\n#4", "What the owner can try") === "#4" && under("# A\nx\n## What the owner can try (now)\ny #3\n## Next\nz\n", "What the owner can try") === "y #3" && under("no heading", "What the owner can try") === null, "the text under a heading runs to the next");

ok(under("## What the owner can try\n### Milestone #10\nUse it from start to finish.\n#### Its parts\nx\n## Readings taken\n#11\n", "What the owner can try") === "### Milestone #10\nUse it from start to finish.\n#### Its parts\nx"
  && run(file, reached, "Fixes #20.\n## What the owner can try\n### Milestone #20\nUse it.\n## Readings taken\nNone\n").mends.length === 0, "a subsection under the heading is part of it; a heading of its level ends it");

ok(["## \u2705 What the owner can try", "## What  the owner can try", "## **What the owner can try**", "### what the owner can try (now)"].every(h => under(`${h}\nUse #20.\n## Next\n`, "What the owner can try") === "Use #20.")
  && under("## What the owner can trying\n#20\n", "What the owner can try") === null, "the heading is found as the description check finds a part: marks before it, blanks as one, any case, its words whole");

const formRule = "tasks/planning.md: Milestones, named in order";
const reachRule = "tasks/planning.md: The pull request that takes out a milestone's last line reaches it";
ok([empty, unnamed2, shut].every(result => result.keys?.join() === formRule) &&
  [kept, dropped, unnamed].every(result => result.keys?.join() === reachRule),
  "new heading faults and closed issues on addition have the form rule, dropping or closing a milestone the rule for reaching it");
ok([limited, flood].every(result => result.keys?.length === 1 && result.keys[0] === null) && unread.keys?.length === 0,
  "neither read limit names a rule and an unread item only gives a note");
const mixed = run(file, `${file}### Milestone: nameless\n- #1\n${many}`);
ok(mixed.keys?.length === 2 && mixed.keys[0] === formRule && mixed.keys[1] === null,
  "the read limit leaves the new form failure intact", mixed);

// asked only of a pull request opened since the copy on its base held it
const holds = "export const PLAN_SINCE = \"x\";";
ok(planAsked("2026-11-18T00:00:00Z", holds) && planAsked(PLAN_SINCE, holds), "asked of a pull request opened on or after the day, its base's copy holding it");
ok(!planAsked("2026-11-16T23:59:59Z", holds) && !planAsked("2026-11-18T00:00:00Z", "an older copy") && !planAsked("2026-11-18T00:00:00Z", null), "not of one opened before, nor one whose base's copy lacked it or could not be read");

// a long file of signs and spaces is read in no time
const slow = Date.now();
milestonesOf(`${"#".repeat(300000)} x\n${"## Milestone ".repeat(100000)}\n${" ".repeat(300000)}#1\n`.repeat(3));
under(`${"#".repeat(300000)} x\n${" ".repeat(300000)}\n`, "What the owner can try");
ok(Date.now() - slow < 2000, "a long progress file or description is read in no time");

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
