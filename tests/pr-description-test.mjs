// Checks the description check (scripts/pr-description.mjs): a part is there only as a heading that starts
// with its words, and what a description names that its head does not hold (#1136). Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/pr-description-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mended } from "../scripts/mend.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { asked, copyAtBase, doneAsked, DONE_SINCE, HEAD_SINCE, headAsked, heldAt, missing, PARTS } from "../scripts/pr-description.mjs";
import { bugMends } from "../scripts/pr-bugs.mjs";
import { costMend, NO_COST } from "../scripts/pr-cost.mjs";
import { HEAD_MEND, PLACE_MEND, SHOWN, headMends, headOf, keysAt, linksNote } from "../scripts/pr-head.mjs";
import { numberMend } from "../scripts/pr-number.mjs";
import { reasonsMend } from "../scripts/pr-reasons.mjs";
import { waitsMend, waitsOn } from "../scripts/pr-waits.mjs";
import * as facade from "../scripts/pr-description.mjs";
import { asLog } from "../scripts/printer.mjs";
import { context, find, fired, whole as ruleText } from "../scripts/rule.mjs";
import { ghStandIn, projectOf, root, scratchDir, scratchRepositories } from "../scripts/scratch-core.mjs";
import { config } from "../scripts/shape-scratch.mjs";
import { testConfig } from "../scripts/weakened.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const whole = "The change.\n\n## What the owner can try\n\nOpen it.\n\n## Readings taken\n\nNone.\n";

// the names pr-description.mjs exported before its split (#888)
ok(["CHANGED_SINCE", "COST_SINCE", "DONE_SINCE", "HEAD_SINCE", "HOLDS", "MANIFEST_MAX", "NO_COST", "NUMBER_SINCE", "PARTS", "PLAN_SINCE", "READS_SINCE", "REASONS", "REASONS_SINCE", "UNREADABLE", "WAITS", "WAITS_SINCE", "YES_SINCE", "asked", "calledFor", "copyAtBase", "costMend", "differencesAdded", "doneAsked", "headMends", "heldAt", "missing", "numberMend", "planAsked", "reasonsMend", "waitsMend", "waitsOn"].every(n => n in facade), "pr-description.mjs still exports each name it exported before its split");
ok(missing(whole).length === 0, "a description with both headings passes");
ok(missing("### What the owner can try\nx\n###### readings TAKEN (the unsure first)\nx\n").length === 0, "any level of heading, any case, and words after the part's own");
ok(missing("## What the owner can try: nothing yet\r\n## Readings taken, the unsure first\r\n").length === 0, "a mark after the part's words, and lines that end both ways");
ok(missing("The change.").join() === PARTS.join() && missing("").length === 2 && missing(undefined).length === 2 && missing(null).length === 2, "a description with neither, an empty one and none at all each miss both");
ok(missing("## What the owner can try\nx\n").join() === "Readings taken", "one missing part is named");
ok(missing("**What the owner can try:** x\n**Readings taken:** none\nWhat the owner can try\nReadings taken\n").length === 2, "bold words, or the words on a plain line, are no heading");
ok(missing("## What the owner can trying\n## Readings takenly\n## Not what the owner can try\n##Readings taken\n").length === 2, "a longer word, the words not at the start, and a # with no space after it do not count");
ok(missing("    ## What the owner can try\n\t## Readings taken\n").length === 2, "a line indented as code is no heading");
ok(missing("## Risks\n## Rollback\n", ["Risks", "Rollback", "Test plan"]).join() === "Test plan", "a project's own parts are asked for in place of the two");
ok(missing("## **What the owner can try**\n## _Readings\u00a0 taken_ \n").length === 0 && missing("## 1. What the owner can try\n## \u2705 Readings taken\n").join() === "What the owner can try", "bold or a sign before the words, and blanks of any kind between them, are read through; a number before them is not");
ok(missing("## \u0130stanbul notes\n## STRASSE: none\n", ["\u0130stanbul", "Strasse"]).length === 0 && missing("## \u0130stanbuls\n", ["\u0130stanbul"]).length === 1, "a part whose small letters are longer than its capitals is still matched whole");
ok(missing("```\n## What the owner can try\n```\n<!--\n## Readings taken\n-->\n").length === 0, "it reads no Markdown: a heading line in a code block or a comment counts (stated in the script's header)");
ok(asked().join() === PARTS.join() && asked("").join() === PARTS.join() && asked(" | ").join() === PARTS.join() && asked("+").join() === PARTS.join(), "no argument, an empty one and one of separators alone each ask for the two");
ok(asked("Risks| Rollback ").join() === "Risks,Rollback", "a project's own parts stand in place of the two");
ok(asked("+What holds it").join() === [...PARTS, "What holds it"].join() && asked(" +A|B").join() === [...PARTS, "A", "B"].join() && asked("+Readings taken").join() === PARTS.join(), "parts led by a + are added to the two, none of them twice");
ok(missing(whole, asked("+What holds it")).join() === "What holds it" && missing(`${whole}## What holds it\n\nNone.\n`, asked("+What holds it")).length === 0, "an added part is asked for, and found");
// the line that says what a pull request waits on
ok(["nothing", "a review", "checks", "#241"].every(w => waitsOn(`x\n\nWaits on: ${w}\n`)?.kind) && waitsOn("Waits on: the owner: may the old saves go?").kind === "the owner",
  "each form of the line is read: nothing, a review, checks, an item, and the owner with the question");
ok(waitsOn("x") === null && waitsOn("Waits on: soon").kind === null && waitsOn("Waits on: the owner").kind === null && waitsOn("Waits on: the owner: why").kind === null,
  "no line is none; one in no form, or the owner without a question in one sentence ending in a question mark, is no form");
ok(waitsOn("Waits on: the owner: a?\r\nWaits on: nothing").kind === "nothing" && waitsOn("  Waits on:   a review  ").said === "a review", "the last such line counts, trimmed");
// (#750, point 4: the check fails what is missing, never phrasing)
ok(waitsOn("Waits on: #724, then the orchestrator's word").kind === "item" && waitsOn("Waits on: Nothing").kind === "nothing" && waitsOn("Waits on: a review by Codex").kind === "a review"
  && waitsOn("Waits on: checks.").kind === "checks" && waitsOn("Waits on: The owner: may it go? Then #3.").kind === "the owner",
  "a line that begins with a form, in any case, is in it whatever follows");
ok(["nothingness", "a reviewer", "checksum", "#12a", "the owner: why", "soon, nothing"].every(w => waitsOn(`Waits on: ${w}`).kind === null),
  "  but a word that only starts like a form, the owner with no question, or a form that does not begin the line, is in none");
// (#692, point 12: a project's pull request waits on a bug it filed in the core)
ok(["An-Owner/the-core#1872", "a-b/c.d#3, then the owner's word"].every(w => waitsOn(`Waits on: ${w}`).kind === "item")
  && ["agent-core#1", "a/b#0", "a/.b#2", "/b#2", "a/b #2", "a/b/c#2"].every(w => waitsOn(`Waits on: ${w}`).kind === null),
  "an item of another repository, <owner>/<repo>#<n>, is an item; one with no owner, a nought, a name led by a dot, a space or a deeper path is in none");
ok(costMend("x\nSession so far: 1,204 answers (opus); tokens in 3, cache written 4, cache read 5, out 6.\n") === null && costMend(`x\r\n  ${NO_COST}\r\n`) === null,
  "the cost line, or the mark that the script printed none, on a line of its own, is enough");
ok([costMend("x"), costMend(`see ${NO_COST}`), costMend("No cost line."), costMend(null)].every(m => /Mend: run `node scripts\/session-cost\.mjs --usage`/.test(m ?? "") && m.includes(NO_COST)),
  "a description with neither, or the mark inside a line, is to mend, the mend naming the script (from the core's own folder) and the mark");
ok(numberMend("## What holds it\n\nNone\n") === null && numberMend("x") === null
  && numberMend("## What holds it\n- \"A rule\": held by its check.\n  Number: correction: misread; outcome: asked.\n## Readings taken\nNumber: x") === null,
  "the number is asked only where \"What holds it\" stands and holds more than None, and one line in its form is enough");
ok(numberMend("## What holds it\n- Number: check fires; outcome: robust; rare harm.") === null && numberMend("## What holds it\n- Number: check fires; outcome: robust; rare") === null
  && numberMend("## What holds it\n- Number: Check fires; outcome: fast (the statuses wait less)") === null,
  "a number may say that its rule guards against rare and severe harm, and a line that begins in the form passes whatever follows, in any case (#750, point 4)");
ok([numberMend("## What holds it\n- \"A rule\": held by its check.\n## Readings taken\nNumber: findings; outcome: robust"), numberMend("### What holds it\n- Number: findings; outcome: cost")].every(m => /Mend: under it, .*"Number: <findings \| check fires \| correction: <kind>>; outcome: <asked/.test(m ?? ""))
  && /it reads "findings; outcome: cost"/.test(numberMend("### What holds it\n- Number: findings; outcome: cost")),
  "a rule with no number under the heading, one under another heading, or one in no form, is to mend, the mend giving the form");
ok(waitsMend("Waits on: nothing") === null && /has no line "Waits on:"/.test(waitsMend("x")) && /"Waits on: soon" is in none of the forms/.test(waitsMend("Waits on: soon")) && /needs-owner/.test(waitsMend("")),
  "the mend names what is missing or wrong, and the forms, with the label for the owner");
const cs = [{ sha: "c", date: "2026-11-20T00:00:00Z" }, { sha: "b", date: "2026-11-18T00:00:00Z" }, { sha: "a", date: "2026-11-17T00:00:00Z" }];
const read = [];
ok(heldAt(cs, "2026-11-19T00:00:00Z", s => (read.push(s), s !== "a")) === true && read.join() === "b", "the line is asked where the copy's newest commit from before the pull request opened holds it, one file read");
ok(heldAt(cs, "2026-11-17T12:00:00Z", s => s !== "a") === false && heldAt(cs, "2026-11-01T00:00:00Z", () => true) === false && heldAt([], "2026-11-19T00:00:00Z", () => true) === false,
  "not where that commit's copy lacks it, where the copy changed only after the pull request opened, or where nothing changed it");
// how done will be judged (done-when.mjs): asked only of a pull request opened since the copy on its base held it
const holds = "export const DONE_SINCE = \"x\";";
ok(doneAsked("2026-11-18T00:00:00Z", holds) && doneAsked(DONE_SINCE, holds), "asked of a pull request opened on or after the day, its base's copy holding it");
ok(!doneAsked("2026-11-16T23:59:59Z", holds) && !doneAsked("2026-11-18T00:00:00Z", "an older copy") && !doneAsked("2026-11-18T00:00:00Z", null) && !doneAsked("", holds),
  "not of one opened before, one whose base's copy lacked it or could not be read, nor one with no day");
const slow = Date.now();
missing(`${"#".repeat(300000)} x\n${"## ".repeat(100000)}\n${" ".repeat(300000)}# Readings taken\n`.repeat(3));
numberMend(`## What holds it\n- Number: x${".".repeat(64000)}y${" ".repeat(64000)}\n`);
ok(Date.now() - slow < 2000, "a long description of signs and spaces is read in no time, its line \"Number:\" too");
// what the description names that its head does not hold (pr-head.mjs; #1136): an archive key, a placeholder
{
  const keys = new Set(["218", "262", "#733.2", "#1084"]);
  const fails = (body, own = true) => headMends(body, { keys, own }).mends;
  ok(fails("Behind it: core archive 218, Core archive #733.2 and archive item #1084; archive item 262.\n").length === 0, "a key the head's archive holds passes, by number or by issue, in any case");
  ok(fails("Adds archive item #1136, and core archive 263.\n\n`archive item 264`\n").map(m => /^line (\d+) .*"(.*)"/u.exec(m).slice(1).join(" ")).join() === "1 archive item #1136,1 core archive 263,3 archive item 264",
    "a key it does not hold fails, by line and as written, in code marks too");
  ok(fails("archive item 263", false).length === 0 && fails("core archive 263", false).length === 1, "in a project, whose own archive may key its items otherwise, only \"core archive N\" is read");
  ok(fails("> a finding: archive item 263 is taken\nIt read \"core archive 999\" and “core archive 998” as examples.\n<!-- core archive 997 -->\n<!--\nTBD\n-->\n").length === 0,
    "a quoted line, words in double quotes and an HTML comment, one over lines too, are not read");
  // (#2265, point 10: a description in another language under the core's English headings, with made-up text)
  const norsk = "Endrer sjekken slik at beskrivelsen leses riktig. Bygget av Sonnet.\n\n## What the owner can try\n\nÅpne en pull request og se at sjekken består. README er oppdatert.\n\n"
    + "## Readings taken\n\nIngen. Ordet «TODO», „TBD“ og «core archive 999» er eksempler, ikke rester.\n\n## What holds it\n\nNumber: findings; outcome: robust\n\nWaits on: nothing (ingenting)\n"
    + "Session so far: 12 answers (sonnet); tokens in 3, cache written 4, cache read 5, out 6.\n";
  ok(missing(norsk, asked("+What holds it")).length === 0 && costMend(norsk) === null && numberMend(norsk) === null && waitsOn(norsk)?.kind === "nothing" && fails(norsk).length === 0,
    "a description in Norwegian under the English headings passes each check that reads one, a word in «…» or „…“ being a mention as one in \"…\" is");
  ok(headMends("core archive 263", { keys: null }).mends.length === 0 && /not read here: no archive could be read/u.test(headMends("core archive 263", { keys: null }).notes.join()), "where no archive can be read, no key is asked, and it says so");
  ok(keysAt(".")?.has("218") && keysAt(".")?.has("#1084") && keysAt(scratchDir("pr-head-none-")) === null, "the keys are read from the archive at the root given, both its forms; none where it holds none");
  ok(["TBD", "TODO: the test", "XXX", "FIXME", "(to be added here)", "- to be added", "1. To be added", "Tests: to  be added", "Tests: to be\tadded"].every(t => fails(`The change.\n${t}\n`).length === 1),
    "a placeholder fails: a word of the list in capitals, and \"to be added\" where it opens a bracket, a line or a list item, or follows a colon");
  ok(["todo", "TODOs", "a line to be added to the list", "`TODO`", "```\nFIXME\n```", "a \"TODO\"", "\"TBD\" first", "`TODO` first", "` to be added"].every(t => fails(`The change.\n${t}\n`).length === 0),
    "  but not the word in small letters or in a longer word, \"to be added\" in a sentence or after a lone backtick, nor one in code marks or double quotes");
  const all = fails("core archive 263\nTBD\n");
  ok(all.length === 2 && all.every(m => mended(`FAIL ${m}`)) && all[0].includes(HEAD_MEND) && all[1].includes(PLACE_MEND), "each failure says its mend");
  ok(fails("TBD\n").join() === `line 1 of the description holds the placeholder "TBD". ${PLACE_MEND}` && fails("x (to be added)").join() === `line 1 of the description holds the placeholder "to be added". ${PLACE_MEND}` && fails("x\n\ncore archive 263").join() === `line 3 of the description names "core archive 263", which the head's archive does not hold. ${HEAD_MEND}`,
    "a failure names its line and what it holds, in its words");
  ok(fails("core archive 0218, core archive 00218 and core archive 0").length === 1 && headMends("archive item 263", { keys }).mends.length === 1 && headMends("", { keys }).mends.length === 0 && headMends(undefined, { keys }).mends.length === 0,
    "a number is read without its leading zeros; the core's own form is read where nothing says otherwise; an empty description fails nothing");
  const lines = body => fails(body).map(m => Number(/^line (\d+)/u.exec(m)[1])).join();
  ok(lines("```\nTODO\n```\nTODO\n~~~\nXXX\n~~~\nXXX\n") === "4,8" && lines("````\nTBD\n```\nTBD\n````\nTBD\n") === "6" && lines("```\nTBD\n``` not yet\nTBD\n```\nTBD\n") === "6"
    && lines("~~~\nTBD\n```\nTBD\n~~~\nTBD\n") === "6" && lines("```\nTBD\n```  \nTBD\n") === "4" && lines("x\n```\ncore archive 999\n```\n") === "3" && lines("x\n``` core archive 999\nTBD\n```\n") === "2" && lines("```js\nTBD\n```\nTBD\n") === "4" && lines("    ```\nTBD\n") === "2" && lines("x ```\nTBD\n") === "2" && lines("``\nTBD\n") === "2" && lines("~~\nTBD\n") === "2",
    "a fenced block, of three marks or more, is not read up to the fence that closes it: of its kind, as long or longer, with nothing after but blanks; one indented four or not at a line's start opens none; an archive key in it is read all the same, as one in code marks is");
  ok(lines("a <!-- TBD --> b TODO\n<!--\nFIXME\n-->XXX\nTBD<!-- x -->TBD\n<!-- a --> <!--\nTODO\n-->\n<!-- one\n``` -->TODO\n<!-- XXX-->\n") === "1,4,5,5,10" && lines("  > TBD\na > TBD\n") === "2" && lines("a\"x\"TBD\na`x`TBD\n``TBD``\n`` a ` TBD ``\n") === "1,2",
    "an HTML comment, on a line or over lines, is read around, its place a blank; a line quoted after blanks is not read, one with a \">\" inside is; what quotes and code marks hold, of any length, is not read, and a blank stands for it");
  ok(["  to be added", "-  to be added", "12. to be added", "To be added.", "* to be added", "2) to be added", "[to be added]", "<to be added>"].every(t => fails(`The change.\n${t}\n`).length === 1) && fails("x- to be added\nIt is to be added").length === 0,
    "  \"to be added\" after blanks, a list mark of any width, or an opening bracket fails; inside a line it does not");
  ok(headOf("TBD", "").mends.length === 1 && headOf("archive item 99999", "").mends.length === 1 && headOf("archive item 99999", "./").mends.length === 0 && headOf("core archive 99999", "./").mends.length === 1 && headOf("core archive 99999", null).mends.length === 0
    && /no archive could be read/u.test(headOf("core archive 99999", null).oks.join()) && headOf("core archive 218", "").oks.at(-1).startsWith("the description names no archive key") && headOf("TBD", "").oks.length === 0
    && headOf("core archive 99999", scratchDir("pr-head-at-") + "/").mends.length === 0,
    "where the copy lies says which archive is read and whether the core's own form is: the core's own here, a project's copy there, none where none is found");
  if (process.platform !== "win32") {
    const linked = scratchDir("pr-head-links-"), outside = scratchDir("pr-head-links-out-"), back = process.cwd();
    fs.mkdirSync(path.join(linked, "archive")); fs.mkdirSync(path.join(outside, "instructions"));
    fs.writeFileSync(path.join(outside, "instructions", "items-001.md"), "1. **A day**: an item.\n");
    fs.symlinkSync(path.join(outside, "instructions"), path.join(linked, "archive", "instructions"));
    let said;
    try { process.chdir(linked); said = headOf("core archive 1", "").oks; } finally { process.chdir(back); }
    ok(said.includes(`the archive's "archive/instructions" is a link or lies behind one, read as no file`) && /no archive could be read/u.test(said.join()), "a link where the archive stands is named, and read as no archive");
  }
  const many = linksNote(new Set(["a\u009b[31m", ...Array.from({ length: SHOWN + 2 }, (_, n) => `w${n}`)]));
  ok(many.startsWith(`the archive's "a\\u009b[31m", "w0"`) && many.includes(` and 3 more are links`) && !/[\u0080-\u009f]/u.test(many), "the links are named in quotes, a control character written out, the first ones and then the count of the rest");
  ok(headAsked(HEAD_SINCE, "export const HEAD_SINCE") && headAsked("2026-11-24T00:00:00Z", "export const HEAD_SINCE") && !headAsked("2026-11-22T23:59:59Z", "export const HEAD_SINCE") && !headAsked(HEAD_SINCE, "an older copy") && !headAsked(HEAD_SINCE, null) && !headAsked("", "export const HEAD_SINCE"),
    "the line is asked of a pull request opened on or after its day, its base's copy holding it");
}
// the copy whose history says which lines are asked: where the base's manifest puts the core, never the head's (#455)
const adopted = scratchDir("pr-description-copy-");
const unresolved = r => r.status === 0 && /::warning::Not verified.*Waits on:.*Mend: verify/u.test(r.stdout) && !r.stdout.includes("did not hold it");
let tip, parent, earlier, removeConfigAndFloor, checkLocations;
{
  const tmp = adopted;
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid", GIT_CONFIG_GLOBAL: path.join(tmp, "none"), GIT_CONFIG_NOSYSTEM: "1" };
  const git = (...a) => execFileSync("git", a, { cwd: tmp, env, stdio: ["ignore", "pipe", "pipe"] });
  const shaOf = ref => git("rev-parse", ref).toString().trim();
  const manifest = under => `# Core manifest\n\nCore: ${CORE} at ${"a".repeat(40)}, copied whole under ${under} (never edited here).\n`;
  const commit = text => { if (text === null) fs.rmSync(path.join(tmp, "core-manifest.md"), { force: true }); else fs.writeFileSync(path.join(tmp, "core-manifest.md"), text); git("add", "-A"); git("commit", "-q", "--allow-empty", "-m", "x"); };
  const place = under => {
    for (const file of ["floor/security.md", "roles/builder.md", "scripts/pr-description.mjs"])
      fs.cpSync(path.join(root, file), path.join(tmp, under, file));
  };
  git("init", "-q");
  place("core");
  commit(manifest("core/") + "Modules: `tests.md`.\nNot taken: `done-when.md`.\n");
  earlier = shaOf("HEAD");
  commit(manifest("vendor/core/"));
  ok(copyAtBase(tmp) === "core/scripts/pr-description.mjs", "a base using the usual copy path keeps it when the head moves the copy");
  commit(manifest("elsewhere/"));
  ok(copyAtBase(tmp) === "vendor/core/scripts/pr-description.mjs", "the copy is read where the base's manifest puts it, under another path than core/, whatever the head's manifest says");
  const project = manifest("vendor/core/") + "Modules: `tests.md`.\nNot taken: `planning.md` (no milestones).\n";
  commit(null);
  place("vendor/core");
  fs.mkdirSync(path.join(tmp, "checks"));
  fs.writeFileSync(path.join(tmp, "checks/shape.json"), config({ tests: [] }));
  commit(project);
  ok(copyAtBase(tmp) === "scripts/pr-description.mjs", "where the base holds no manifest, the core's own scripts/ are read, though the head adds one");
  commit(manifest("vendor/core/"));
  tip = git("rev-parse", "HEAD");
  parent = shaOf("HEAD^1");
  removeConfigAndFloor = () => {
    fs.unlinkSync(path.join(tmp, "checks/shape.json"));
    fs.unlinkSync(path.join(tmp, "vendor/core/floor/security.md"));
    commit(project);
    commit(project);
    parent = shaOf("HEAD^1");
  };
  checkLocations = (run, empty, imported) => {
    const usual = manifest("core/"), carried = lib => `Core: ${CORE}, carried by ${lib}/ under ${lib}/core/\n`;
    const compare = (base, head = base) => {
      commit(base);
      commit(head);
      return run(undefined, shaOf("HEAD^1"));
    };
    const known = r => r.status === 0 && r.stdout.includes("did not hold it") && !r.stdout.includes("Not verified");
    const unknown = r => r.status === 0 && /::warning::Not verified.*location.*Waits on:.*Mend:/u.test(r.stdout) && !r.stdout.includes("did not hold it");
    ok(known(compare(usual)), "a readable earlier copy at the declared default path keeps its exemption");
    const library = shaOf("HEAD");
    ok(unknown(compare(manifest("absent/"), usual)), "a path without a tracked script cannot prove the absence of earlier rules");
    ok(unknown(compare("Modules: all.\n", usual)) && unknown(compare(usual + manifest("vendor/core/"), usual)),
      "a default guessed from a missing or ambiguous declaration cannot excuse checks even with a script there");
    fs.cpSync(path.join(tmp, "core"), path.join(tmp, "lib/core"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "lib/core-manifest.md"), usual);
    ok(known(compare(carried("lib"))), "a library committed with its files keeps its readable earlier copy's exemption");
    empty();
    ok(unresolved(run(undefined, shaOf("HEAD^1"))), "even a tracked library now cannot establish absence at opening from an empty answer");
    fs.writeFileSync(path.join(tmp, "core-manifest.md"), carried("sub"));
    fs.writeFileSync(path.join(tmp, ".gitmodules"), '[submodule "sub"]\n  path = sub\n  url = https://example.invalid/library.git\n');
    git("add", "core-manifest.md", ".gitmodules");
    git("update-index", "--add", "--cacheinfo", `160000,${library},sub`);
    git("commit", "-q", "-m", "a carried submodule");
    git("commit", "-q", "--allow-empty", "-m", "change");
    fs.cpSync(path.join(tmp, "lib"), path.join(tmp, "sub"), { recursive: true });
    ok(unknown(run(undefined, shaOf("HEAD^1"))),
      "a checked out library behind a gitlink has its own history, so the project's empty answer cannot excuse checks");
    git("update-index", "--force-remove", "sub");
    fs.unlinkSync(path.join(tmp, ".gitmodules"));
    imported();
    ok(unresolved(compare(carried("sub"))), "importing the library at the same path after opening cannot excuse its earlier requirements");
  };
}
// Without the schema checker, the shape reader defaults malformed lists to [].
{
  const empty = () => ({ tests: [] });
  const parsed = tests => testConfig(config({ tests }), "checks/shape.json", empty);
  ok([null, "test/", ["x", 0], {}].every(t => parsed(t) === null)
    && [undefined, []].every(t => parsed(t)?.tests.length === 0),
    "a default after an unreadable test declaration cannot prove a valid empty or omitted list");
}
// A bug's missing test evidence is separate from a known absence of changes and from the old caller's note.
{
  const body = "Fixes #8\nCause: x\nSiblings: y\n## What let it through\n", read = () => ({ labels: ["bug"] });
  const result = (tested, reason = "", reportTests = true) => bugMends({ body: body + reason, read, tested, reportTests });
  const blank = result(null, "No test:  "), old = result(null, "", false);
  ok(blank.unreadTests && !blank.notes.length && !blank.mends.length && old.unreadTests && old.notes.length === 1
    && !result(null, "No test: manual check").unreadTests, "only a reason settles an unknown test and only the old caller gets the note");
  const missing = result([]), changed = result(["tests/a.mjs"]);
  ok(missing.mends.length === 1 && !missing.unreadTests && !result([], "No test: manual check").mends.length
    && !changed.mends.length && !changed.unreadTests, "a known missing test requires a reason and a changed test needs none");
}
// an item the run could not read, as on a private repository every issue to a token that reads contents alone, is said
// as a warning, never passed in silence (#2275, #2289); one read, or rate-limited, which fails on its own, is not named
{
  const warned = facade.unreadWarning(new Map([["#3", null], ["#4", { body: "" }], ["#5", { limited: true }], ["o/r#6", null]]));
  ok(/^::warning::The description check could not read [^\n]*: #3, o\/r#6\. [^\n]*Mend: /u.test(warned ?? "") && !/#4|#5/u.test(warned ?? "")
    && facade.unreadWarning(new Map([["#4", { body: "" }]])) === null && facade.unreadWarning(new Map()) === null,
  "an item no check could read is named in a warning with its mend; one read, rate-limited or none read, never", String(warned));
}
// run, each failure says its mend (no pull request's date given, so the line is not asked of it here)
const run = body => spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/pr-description.mjs", import.meta.url))], { env: { ...process.env, PR_BODY: body, PR_CREATED: "" }, encoding: "utf8" });
const none = run("The change, and nothing else.");
ok(none.status === 1 && /has no heading "Readings taken"\. Mend: add "## Readings taken"/.test(none.stdout) && mended(none.stdout) && run(whole).status === 0, "run, a description without its headings fails, each failure saying its mend, and one with them passes");
ok(mended(`FAIL ${waitsMend("x")}`) && mended(`FAIL ${waitsMend("Waits on: soon")}`) && mended(`FAIL ${costMend("x")}`) && mended(`FAIL ${numberMend("## What holds it\n- a rule")}`) && mended(`FAIL ${reasonsMend("x", ["- a"], "")}`), "so do the lines' own failures, as the script prints them");
// The remedy depends on the whole change, even with a current design statement on each merge checkout.
{
  const { tmp, env, fresh, git, run } = scratchRepositories("pr-approval-"), dir = fresh("core");
  const { env: offline, ghData } = ghStandIn(env, tmp, dir);
  const script = "scripts/pr-description.mjs", floor = "floor/security.md", opening = "export const YES_SINCE";
  const write = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  const commit = () => {
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "change");
    return git(dir, "rev-parse", "HEAD");
  };
  const tree = ref => ({ truncated: false, tree: [{ path: floor, type: "blob", sha: git(dir, "rev-parse", `${ref}:${floor}`) }] });
  const check = () => {
    const base = git(dir, "rev-parse", "HEAD"), head = commit();
    git(dir, "checkout", "-q", "--detach", base);
    git(dir, "merge", "-q", "--no-ff", "-m", "merge", head);
    const body = `Design check: ${head}\nMeaning unchanged: ${floor}`;
    fs.writeFileSync(ghData, JSON.stringify({
      "/commits": [{ sha: base, commit: { committer: { date: "2026-11-01T00:00:00Z" } } }],
      "/contents/": { content: Buffer.from(opening).toString("base64") },
      "/issues/5$": {}, "/issues/9$": {}, "/issues/9/comments": [],
      "/issues/5/comments": [{ user: { login: "boss" }, body, node_id: "C_5" }],
      "/permission": { role_name: "admin", user: { type: "User" } },
      graphql: { data: { nodes: [{ id: "C_5", lastEditedAt: null }] } },
      "/compare/": { merge_base_commit: { sha: base } },
      [`/git/trees/${head}`]: tree(head), [`/git/trees/${base}`]: tree(base)
    }));
    Object.assign(env, offline, { BASE_SHA: base, GITHUB_REPOSITORY: CORE, GITHUB_REF: "refs/pull/5/merge",
      PR_CREATED: "2026-12-15T00:00:00Z", PR_BODY: whole + "Part of #9\nFloor guide unchanged: Same instruction.\n" });
    return run(dir, path.join(root, script));
  };
  for (const folder of ["scripts", "floor", "roles"]) fs.mkdirSync(path.join(dir, folder));
  write(script, opening);
  write("scripts/old.mjs", "example");
  write("roles/builder.md", "Build.");
  write(floor, "Reed `scripts/old.mjs`.");
  commit();
  write("roles/builder.md", "Build it.");
  const unrelated = check(), untouched = "touches neither the floor nor the review guidelines";
  ok(unrelated.status === 0 && unrelated.out.includes(untouched), "an unrelated edit still reports no floor or guideline change");
  git(dir, "mv", "scripts/old.mjs", "scripts/new.mjs");
  write(floor, "Reed `scripts/new.mjs`.");
  const moved = check();
  ok(moved.status === 0 && /floor\/security\.md: only paths that follow/u.test(moved.out) && !moved.out.includes(untouched),
    "a proven move gets credit without claiming the floor was untouched");
  write(floor, "Read `scripts/new.mjs`.");
  const kept = check();
  ok(kept.status === 0 && /floor\/security\.md: the design check states/u.test(kept.out) && !kept.out.includes(untouched),
    "a reviewed spelling correction gets credit without claiming the floor was untouched");
  // Try the same change and eligible statement on either side of the history limits.
  const answers = JSON.parse(fs.readFileSync(ghData, "utf8")), [statement] = answers["/issues/5/comments"];
  delete answers["/issues/5/comments"];
  const history = (count, reviewed, edits = 0, id = "C_5") => {
    const comments = Array(count).fill({});
    if (reviewed) comments[0] = statement;
    const data = { ...answers };
    for (let start = 0; start < count; start += 100)
      data[`/issues/5/comments.*page=${start / 100 + 1}$`] = comments.slice(start, start + 100);
    if (!count) data["/issues/5/comments"] = [];
    if (edits) {
      const nodes = Array(Math.min(100, edits)).fill({ editor: statement.user });
      const records = [{ id, lastEditedAt: "later", userContentEdits: { totalCount: edits, nodes } }];
      if (id === "I_5") {
        data["/issues/5$"] = { user: statement.user, node_id: id, body: env.PR_BODY };
        if (reviewed) records.push(...answers.graphql.data.nodes);
      }
      data.graphql = { data: { nodes: records } };
    }
    fs.writeFileSync(ghData, JSON.stringify(data));
    return run(dir, path.join(root, script));
  };
  const remedy = result => result.status === 1 ? result.out.split("\n").find(line => line.startsWith("FAIL ") && mended(line)) ?? "" : "";
  const limited = line => /Mend:.*quote.*## The owner's word/u.test(line)
    && !/ask an independent reviewer|Meaning unchanged:|did not answer|changes the approval proof/u.test(line);
  ok(/ask an independent reviewer.*Meaning unchanged:/u.test(remedy(history(298, false))),
    "a fresh statement can still count with 298 comments");
  const last = history(299, true);
  ok(last.status === 0 && /the design check states/u.test(last.out),
    "a current statement still counts with 299 comments");
  for (const count of [299, 300, 301]) {
    const line = remedy(history(count, count >= 300));
    ok(limited(line) && /300 comments/u.test(line),
      `at ${count} comments the check explains the limit instead of requesting an unusable review`);
  }
  const verified = history(1, true, 100);
  ok(verified.status === 0 && /the design check states/u.test(verified.out), "a statement with a hundred eligible edits still counts");
  const edited = remedy(history(1, true, 101));
  ok(limited(edited) && /100 edits/u.test(edited), "a longer edit history rules out another review as a remedy");
  const beforeReview = remedy(history(0, false, 100, "I_5"));
  ok(/ask an independent reviewer.*Meaning unchanged:.*if .*rerun.*without editing/iu.test(beforeReview)
    && !/then edit the description/u.test(beforeReview),
    "at 100 description edits the advice explains how to pick up a review without another edit");
  for (const edits of [99, 100]) {
    const reviewed = history(1, true, edits, "I_5");
    ok(reviewed.status === 0 && /the design check states/u.test(reviewed.out),
      `the new statement counts with the description left at ${edits} edits`);
  }
  const over = remedy(history(1, true, 101, "I_5"));
  ok(limited(over) && /100 edits/u.test(over), "editing the description a 101st time prevents credit for the same statement");
  write(floor, "See `scripts/new.mjs`.");
  write(script, opening + "\n// changed");
  const refused = check(), failure = refused.out.split("\n").find(line => line.startsWith("FAIL "));
  ok(refused.status === 1 && failure && mended(failure) && /quotes nothing.*Mend:.*quote/u.test(failure)
    && /proof/u.test(failure) && !/ask an independent reviewer|Meaning unchanged:/u.test(failure),
    "changing the proof prevents credit for the same design statement and rules out suggesting it as a remedy");
}
// The printer gets the rule from the failed part, never from what the description says (#1912).
{
  const tmp = scratchDir("pr-fired-"), { env, ghData } = ghStandIn(process.env, tmp, tmp);
  const sha = "a".repeat(40), held = "export const WAITS_SINCE; export const COST_SINCE; export const NUMBER_SINCE; export const HEAD_SINCE";
  const change = date => ({ sha, commit: { committer: { date } } });
  const past = change("2026-11-01T00:00:00Z");
  const answer = (commits, file) => fs.writeFileSync(ghData, JSON.stringify({ "/commits": commits, "/contents/": file }));
  const baseWith = text => answer([past], { content: Buffer.from(text).toString("base64") });
  baseWith(held);
  env.GITHUB_REPOSITORY = CORE; // the core always keeps its own history at the root, even with an older event base
  env.BASE_SHA = sha;
  const printed = (body, created = "", ...args) => spawnSync(process.execPath,
    ["scripts/printer.mjs", process.execPath, "scripts/pr-description.mjs", ...args], { cwd: root, encoding: "utf8",
      env: { ...env, PR_BODY: body, PR_CREATED: created, GITHUB_ACTIONS: "false" } });
  const ctx = context(root), then = "2026-12-15T00:00:00Z";
  const only = (r, ...leads) => r.status === 1 && mended(r.stdout)
    && r.stderr.match(/^From `/gmu)?.length === leads.length && leads.every(lead => r.stderr.includes(asLog(ruleText(find(ctx.all, lead), ctx), "")))
    && r.stderr.includes("What the session scripts/pr-description.mjs stopped does") && r.stderr.includes("The check's failures stand above:");
  const current = printed(whole + NO_COST + "\nWaits on: nothing", then);
  ok(current.status === 0 && current.stdout.includes("the description has its cost line") && !current.stdout.includes("Not verified"),
    "a readable copy still checks the lines it held");
  baseWith("an older copy");
  const older = printed(whole, then);
  ok(older.status === 0 && older.stdout.includes("the copy on its base did not hold it") && !older.stdout.includes("Not verified"),
    "a known older copy excuses missing lines without a warning about history");
  const newer = Array(100).fill(change("2026-12-21T00:00:00Z"));
  const opening = change(then), fileAtOpening = { content: Buffer.from(held).toString("base64") };
  for (const [rows, reason] of [
    [[opening, { sha }], "an incomplete older row cannot undo the selected copy"],
    [[{ commit: newer[0].commit }, opening], "a change dated after opening needs no hash"]
  ]) {
    answer(rows, fileAtOpening);
    const result = printed(whole, then);
    ok(only(result, "Nothing waits silently", "An exemption leaves a mark") && !result.stdout.includes("Not verified"), reason);
  }
  for (const [row, reason] of [
    [{ sha }, "an unknown date before the match leaves the choice unresolved"],
    [{ commit: opening.commit }, "a missing hash at opening cannot fall back to an older copy"]
  ]) {
    answer([row, past], fileAtOpening);
    const result = printed(whole, then);
    ok(result.status === 0 && /::warning::Not verified.*Waits on:.*Mend:/u.test(result.stdout), reason);
  }
  answer([...newer.slice(1), past], { content: Buffer.from(held).toString("base64") + "\n", encoding: "base64", size: held.length });
  ok(only(printed(whole, then), "Nothing waits silently", "An exemption leaves a mark"),
    "a complete answer at the page boundary still enforces the opening copy");
  answer(newer.slice(1));
  const absent = printed(whole, then);
  ok(absent.status === 0 && absent.stdout.includes("did not hold it") && !absent.stdout.includes("Not verified"), "a short page of later changes establishes no opening copy at the core's fixed root");
  for (const [commits, file] of [[newer], [{ wrong: true }], [[{ sha }]], [[past], {}], [[past], { content: "!" }],
    [[past], { content: "eA==", size: 9 }], [[past], { content: "eA==", encoding: "none" }]]) {
    answer(commits, file);
    const incomplete = printed(whole, then);
    ok(incomplete.status === 0 && /::warning::Not verified.*Waits on:.*Mend:/u.test(incomplete.stdout)
      && !incomplete.stdout.includes("did not hold it"), "incomplete history or contents cannot establish an exemption");
  }
  for (const key of ["GITHUB_REPOSITORY", "BASE_SHA"]) {
    const saved = env[key];
    env[key] = "";
    const missing = printed(whole, then);
    ok(missing.status === 0 && /::warning::Not verified.*Mend:.*run/u.test(missing.stdout) && missing.stdout.includes(key),
      `a dated PR with no ${key} gives recovery guidance`);
    env[key] = saved;
  }
  ok(!printed(whole).stdout.includes("Not verified"), "a standalone heading check requires no history");
  answer();
  const unknown = printed(whole, facade.FOLLOW_UP_SINCE);
  const warning = unknown.stdout.split("\n").filter(line => line.startsWith("::warning::Not verified"));
  ok(unknown.status === 0 && warning.length === 1 && warning[0].includes("could not read") && warning[0].includes("Mend: verify")
    && ["Waits on:", "follow-up", "changed paths", "done", "milestones", "outline", "bug", "line's issue", "speed", "cost", "tests",
      "Reading only:", "Reads from:", "byte counts", "Reasons read:", "archive", "owner's yes"].every(name => warning[0].includes(name))
    && !/Hardens against:|Number:|^ok .*not asked/mu.test(unknown.stdout),
    "one warning names the unverified checks, why and what to do, with no false successes");
  env.PR_HARDENING = "true";
  const linked = printed(whole + "- **Taken as obvious:** https://github.com/a/b/issues/1#issuecomment-2", then);
  ok(linked.status === 0 && /Not verified.*Taken as obvious:/u.test(linked.stdout) && linked.stdout.includes("links a comment")
    && !/takes no yes|Hardens against:|speed comparison|follow-up issues/u.test(linked.stdout),
    "a linked verdict verifies only its link and an earlier opening excludes later duties");
  const first = printed(whole, facade.WAITS_SINCE);
  ok(first.status === 0 && /Not verified.*Waits on:.*changed paths/u.test(first.stdout) && !/cost|milestones|owner's yes/u.test(first.stdout),
    "only the first day's checks need recovery on that day");
  const broken = printed("## What holds it\nTaken as obvious: private-example\nFloor guide unchanged: No owner action changes.", facade.HARDENING_SINCE, "+What holds it");
  ok(only(broken, "Each PR has the headings", "A yes whose answer is obvious is taken, not asked")
    && /Not verified.*Hardens against:.*Number:/u.test(broken.stdout) && !broken.stdout.includes("private-example")
    && broken.stdout.includes("speed comparison") && !broken.stdout.includes("follow-up issues")
    && broken.stdout.includes('Mend: add "## Readings taken"') && broken.stdout.includes("Mend: link, on each such line"),
    "conditional checks stay visible alongside the separate heading and obvious-answer failures and remedies");
  delete env.PR_HARDENING;
  const inProject = (body = whole + "## What holds it\nNone", base = parent) => spawnSync(process.execPath, [path.join(root, "scripts/pr-description.mjs"), "+What holds it"],
    { cwd: adopted, encoding: "utf8", env: { ...env, GITHUB_REPOSITORY: "someone/project", BASE_SHA: base, PR_BODY: body, PR_CREATED: facade.FOLLOW_UP_SINCE } });
  const copy = inProject();
  ok(copy.status === 0 && /Not verified.*Waits on:.*number under/u.test(copy.stdout)
    && !/Number:|Reading only:|Reads from:|byte counts|owner's yes|milestones|outline|line's issue/u.test(copy.stdout),
    "a project retains its heading's number check without core-only checks or planning excluded at the base");
  const projectCopy = text => fs.writeFileSync(ghData, JSON.stringify({
    "/commits[?]path=scripts/pr-description[.]mjs&": [],
    [`/commits[?]path=core/scripts/pr-description[.]mjs&sha=${earlier}&`]: [past],
    "/contents/core/scripts/pr-description[.]mjs[?]": { content: Buffer.from(held).toString("base64") },
    [`/commits[?]path=vendor/core/scripts/pr-description[.]mjs&sha=${earlier}&`]: [],
    "/commits[?]path=vendor/core/scripts/pr-description[.]mjs&": [past],
    "/contents/vendor/core/scripts/pr-description[.]mjs[?]": { content: Buffer.from(text).toString("base64") },
    "/issues/8$": { labels: [{ name: "bug" }], body: "" }, "/issues/8/comments": []
  }));
  answer([newer[0]]);
  const moved = inProject();
  ok(unresolved(moved) && !moved.stdout.includes("milestones"), "a later move to a new path cannot excuse earlier rules or undo a real module exclusion");
  const removed = { ...change(then), sha: "b".repeat(40) };
  fs.writeFileSync(ghData, JSON.stringify({ "/commits": [newer[0], removed, past], [`/contents/.*[?]ref=${sha}$`]: fileAtOpening }));
  ok(unresolved(inProject()), "an intervening removal at opening cannot fall back to an older script at the same path");
  answer([newer[0], past], fileAtOpening);
  const required = inProject();
  ok(required.status === 1 && required.stdout.includes('has no line "Waits on:"') && !required.stdout.includes("Not verified"),
    "a readable earlier requirement still fails a description that omits it even with a later change");
  projectCopy("an older copy");
  const oldProject = inProject();
  ok(oldProject.status === 0 && oldProject.stdout.includes("did not hold it") && !oldProject.stdout.includes("Not verified"),
    "a project with a known older copy at the base's path keeps its exemption");
  const stale = inProject(undefined, earlier);
  ok(stale.status === 0 && /Not verified.*location.*Waits on:.*done.*Mend:/u.test(stale.stdout)
    && !/did not hold it|Not verified.*milestones/u.test(stale.stdout),
    "a different event revision cannot prove the project path, but only the tested parent excludes planning");
  // An opening copy alone cannot establish what changed in the checkout (#2965).
  const checks = ["READS", "DONE", "PLAN", "OUTLINE", "BUGS", "LINE", "SPEED", "CHANGED", "REASONS", "YES"].map(k => `export const ${k}_SINCE`).join("\n");
  projectCopy(checks);
  const compared = inProject();
  ok(compared.status === 0 && !compared.stdout.includes("Not verified") && compared.stdout.includes("changed paths call for")
    && compared.stdout.includes("leaves planning.md out") && compared.stdout.includes("names no tests"),
    "a readable comparison keeps actual answers and genuine exclusions for planning and tests");
  fs.writeFileSync(path.join(adopted, ".git", "shallow"), tip);
  const unknownPath = inProject(undefined, sha);
  ok(unknownPath.status === 0 && /::warning::Not verified.*location.*Waits on:.*owner's guide.*Mend:.*first parent/u.test(unknownPath.stdout)
    && !/did not hold it|could not read the base copy/u.test(unknownPath.stdout),
    "an empty root history cannot establish an exemption when the base copy may be elsewhere");
  for (const event of [parent, earlier]) {
    const hidden = inProject(undefined, event);
    ok(hidden.status === 0 && /Not verified.*location.*Waits on:.*done.*milestones.*outline.*line's issue.*owner's guide/u.test(hidden.stdout)
      && !/did not hold it|leaves .* out/u.test(hidden.stdout),
      "a locally available event revision cannot establish the missing parent's path or module exclusions");
  }
  baseWith(checks);
  const shallow = inProject(), notices = shallow.stdout.split("\n").filter(l => l.startsWith("::warning::Not verified"));
  ok(shallow.status === 0 && notices.length === 1 && /base.*Mend:.*first parent/u.test(notices[0])
    && ["changed paths", "done", "milestones", "outline", "bug", "line's issue", "speed", "tests", "Reasons read:", "owner's yes", "owner's guide"].every(n => notices[0].includes(n))
    && !/not asked here: the change|could not read the base copy/u.test(shallow.stdout),
    "without the local parent, one warning names the unverified comparisons and how to restore them");
  const partial = inProject("Taken as obvious: https://github.com/a/b/issues/1#issuecomment-2\nprivate-example");
  ok(partial.status === 1 && mended(partial.stdout) && /Not verified.*Taken as obvious:/u.test(partial.stdout)
    && partial.stdout.includes("links a comment") && !/takes no yes|private-example/u.test(partial.stdout),
    "heading failures and verified links stand while approval remains unresolved");
  fs.unlinkSync(path.join(adopted, ".git", "shallow"));
  removeConfigAndFloor();
  projectCopy("export const CHANGED_SINCE; export const BUGS_SINCE; export const YES_SINCE");
  const bug = whole + "## What holds it\nNone\nFixes #8\nCause: x\nSiblings: y\n## What let it through\n";
  const noConfig = inProject(bug), explained = inProject(bug + "No test: recorded manually\n");
  ok(/Not verified.*owner's guide.*owner's yes/u.test(noConfig.stdout),
    "a declared project copy without the floor there or at the root cannot exempt the guide or approval");
  ok(noConfig.status === 0 && /Not verified.*test for the bug.*tests this pull request edits.*Mend:.*shape config/u.test(noConfig.stdout)
    && !/names no tests|a test is not asked|the lines of tasks\/bugs.md are there/u.test(noConfig.stdout)
    && explained.status === 0 && /Not verified.*tests this pull request edits/u.test(explained.stdout)
    && !explained.stdout.includes("test for the bug"),
    "a missing config leaves both test decisions open unless a bug's description supplies its own answer");
  baseWith("an older copy");
  checkLocations(inProject, () => answer([]), () => answer([newer[0]]));
  baseWith(held);
  const heading = printed("");
  ok(only(heading, "Each PR has the headings") && heading.stdout.includes('has no heading "Readings taken". Mend:'),
    "two absent headings give their one whole rule and the session's next step, with the breach and mend intact");
  const waits = printed(whole + NO_COST + "\nWaits on: ::rules::An exemption leaves a mark", then);
  ok(only(waits, "Nothing waits silently") && waits.stdout.includes("in none of the forms"),
    "an invalid wait gives its own whole rule despite another rule in the description");
  ok(only(printed(whole, then), "Nothing waits silently", "An exemption leaves a mark"),
    "missing wait and cost lines give both rules once");
  // Floor rule 9 (#1527): the event supplies the label, never the description.
  const opened = "2026-12-17T00:00:00Z", ready = whole + NO_COST + "\nWaits on: nothing\n";
  env.PR_HARDENING = "true";
  ok(printed(ready, opened).status === 0, "a base without the hardening check asks nothing");
  baseWith("export const HARDENING_SINCE");
  const rule = "A weakness fixed twice is fixed at its root";
  ok(only(printed(ready, opened), rule), "a labelled pull request without the line fails with the floor rule and its mend");
  const missingKind = printed("## Custom\n> Hardens against: quoted\nHardens against: \t\r\nprivate-example", opened, "Custom");
  ok(only(missingKind, rule) && missingKind.stdout.includes("Hardens against:")
    && !missingKind.stdout.includes("private-example"), "a quoted or empty line on a labelled PR fails with its own rule and mend even with custom headings");
  const named = ready + "  Hardens against: a general kind\r\n";
  ok(printed(named, opened).status === 0 && printed(ready, then).status === 0, "a named kind passes and a PR opened before the check is spared");
  env.PR_HARDENING = "false";
  ok(printed(ready + "hardening", opened).status === 0 && printed(named, opened).status === 0, "neither the word nor the line obliges a label");
  delete env.PR_HARDENING;
  const since = "2026-12-20T00:00:00Z", report = ready + "## Left\nThe export defect is not filed.\n";
  ok(printed(report, since).status === 0, "an older copy does not ask for follow-up issues");
  baseWith("export const FOLLOW_UP_SINCE");
  const follow = printed(report, since);
  ok(only(follow, "Bugs don't wait") && follow.stdout.includes('Mend: file the bug and name its issue under "Left"') &&
    !follow.stdout.includes("export defect"), "an unfiled bug gives just the filing rule and its mend, without echoing the description");
  ok(printed(report, then).status === 0 && printed(report + "Filed as #14.", since).status === 0,
    "an earlier opening is spared and an issue in the part satisfies the current check");
  const filed = "- Export left for a follow-up.\n    - Filed as #42.\n## Left\nThe expected error is “This bug is\nnot filed”.\nNothing was left for a follow-up.";
  ok(printed(ready + filed, since).status === 0, "a nested reference, a wrapped quotation and an explicit negative need no mend");
  baseWith(held);
  // Asking for this heading also checks the guide against the checkout's actual floor changes.
  ok(only(printed(whole + NO_COST + "\nFloor guide unchanged: No owner action changes.\nWaits on: nothing\n## What holds it\nA rule", then, "+What holds it"), "Every rule says what holds it"),
    "the number missing from What holds it gives the rule for the number");
  ok(only(printed(whole + NO_COST + "\nWaits on: nothing\nTaken as obvious: missing\nTODO", then),
    "A yes whose answer is obvious is taken, not asked", "No description left untrue"), "rules held by the parts themselves are found together");
  const badTime = printed(whole, "invalid");
  ok(badTime.status === 1 && mended(badTime.stdout) && !badTime.stderr && only(printed("", "invalid"), "Each PR has the headings"),
    "a time that prevented the lines from being checked gives no rule and cannot mask a heading failure");
  const script = "scripts/pr-description.mjs", all = fired(script, root);
  ok(all.includes("Nothing waits silently") && ["[", JSON.stringify(["tasks/reviews.md: Each PR has the headings", "unknown"])].every(report => fired(script, root, report) === all),
    "a malformed or partly unknown report keeps the full lookup");
  const cwd = projectOf();
  fs.writeFileSync(path.join(cwd, "core-manifest.md"), "# Core manifest\n\nFloor: whole. Kinds: none.\n");
  const project = spawnSync(process.execPath, ["core/scripts/printer.mjs", process.execPath, "core/" + script],
    { cwd, encoding: "utf8", env: { ...env, PR_CREATED: "", PR_BODY: whole.replace("## Readings taken", "") } });
  ok(project.status === 1 && project.stderr.match(/^From `/gmu)?.length === 1 && project.stderr.includes("From `core/tasks/reviews.md`")
    && project.stderr.includes("Each PR has the headings") && project.stderr.includes("What the session core/scripts/pr-description.mjs stopped does"),
    "a project gets the selected rule and next step under the copy's own paths");
}
process.exit(failed ? 1 : 0);
