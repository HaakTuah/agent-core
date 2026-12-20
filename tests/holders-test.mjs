// Tests rules.mjs (what counts as a rule, and its text) and holders.mjs (what holds each and what fails: the entries'
// files, the bound on reading, the list's form, the numbers, a rule moved to the hidden place), on rule files and holders written in a scratch folder, and
// on the core's own; the script as a check is run once on a copy with no packages. Its tests workflow runs it on every
// pull request here, after the core's install: the file's form is read by ajv (schemas.mjs). Split by the part of
// holders.mjs each case tests (#852): the archive's cases are in holders-archive-test.mjs, a project's own rules and the
// share a check holds in holders-own-test.mjs.
//
//   node tests/holders-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { KEY, LAST_NUMBERED } from "../scripts/archive.mjs";
import { counts, entryFile, holders, named, report } from "../scripts/holders.mjs";
import { mended } from "../scripts/mend.mjs";
import { fingerprint, rules, rulesOf } from "../scripts/rules.mjs";
import { installed } from "../scripts/packages.mjs";
import { shapeFaults } from "../scripts/schemas.mjs";
import { projectIn, text } from "../scripts/holders-scratch.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

// (the file's form is read by ajv, which the core's install brings; without it the cases that read the form could only
// fail on a message they never get, among the lines of the cases that ran, so the test stops and says what it lacks, #905)
if (!installed("ajv")) { console.error("FAIL: the core's packages are not installed, so the form of scripts/holders/ cannot be read (ajv). Mend: run `node scripts/install.mjs` first, then run this again"); process.exit(1); }

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1200)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = scratchDir("holders-test-");
const project = projectIn(tmp);

// ---- what counts as a rule ----
const r = rulesOf("tasks/x.md", text);
ok(JSON.stringify(r.map(x => x.lead)) === JSON.stringify(["1. A rule of a paragraph", "A rule inside it", "2. The next one", "Numbered", "Its own item", "The second numbered", "A last item"]),
  "a rule is each paragraph or item that opens with a bold lead, its stop or colon left out; none in running text or a fence", JSON.stringify(r.map(x => x.lead)));
ok(r[0].text.includes("and its own point") && r[0].text.includes("Running text") && !r[0].text.includes("2. The next one"), "a paragraph's rule runs to the next paragraph that opens one, its items in it");
ok(r[1].text === "- **A rule inside it:** said here.\n  - and its own point.", "an item's rule holds the lines indented under it, and stops at the next item at its depth", r[1].text);
ok(r[3].text.includes("on two lines") && r[3].text.includes("Its own item") && !r[3].text.includes("The second"), "a numbered item holds its own items");
ok(fingerprint("a  rule\nsaid") === fingerprint("a rule said") && fingerprint("a rule") !== fingerprint("a rules"), "a fingerprint changes with a word, not with spacing");
const mine = rules(root);
ok(mine.length > 100 && new Set(mine.map(x => x.key)).size === mine.length, `the core's floor and modules hold ${mine.length} rules, no two named alike`);
ok(rules(root, { agents: true }).some(x => x.key === "AGENTS.md: Reports from projects") && rules(root, { agents: true }).some(x => x.key === "core-changes/projects.md: Nothing locks a project") && !rules(root).some(x => x.file.startsWith("core-changes/")),
  "with agents, the core's own AGENTS.md and the files of core-changes/ are read too, and without, neither (#1202)");

// ---- what holds each, and what fails ----
// (the list as its entries stand: a file for each rule, named as entryFile names it)
const aCase = { name: "a-case", holds: ["tasks/x.md: The second numbered", "tasks/x.md: A last item"], inPart: ["tasks/x.md: A last item"] };
const good = holders(project({ "tasks/x.md: 1. A rule of a paragraph": "check: scripts/a-check.mjs", "tasks/x.md: A rule inside it": ["check: GitHub's ruleset, in part", "audit, in part"], "tasks/x.md: Numbered": "describes", "tasks/x.md: Its own item": "audit" }), [aCase]);
const c = counts(good);
ok(!good.wrong.length && c.check === 1 && c.case === 1 && c.audit === 1 && c.part === 2 && c.describes === 1 && JSON.stringify(c.none) === JSON.stringify(["tasks/x.md: 2. The next one"]),
  "each rule is counted by its holders, a staged case's own among them; one held only in part counts as in part; one with none is listed", JSON.stringify({ ...c, wrong: good.wrong }));
const withHooks = project({ "tasks/x.md: 1. A rule of a paragraph": "check: scripts/work-saved.sh, in part", "tasks/x.md: A rule inside it": ["check: scripts/helper-call.mjs", "describes"], "tasks/x.md: Numbered": ["check: scripts/work-saved.sh", "check: scripts/a-check.mjs, in part"] }, { "scripts/work-saved.sh": "", "scripts/helper-call.mjs": "" });
const hooked = counts(holders(withHooks, []));
ok(JSON.stringify(hooked.hooked) === JSON.stringify(["tasks/x.md: 1. A rule of a paragraph", "tasks/x.md: A rule inside it"]) && hooked.none.includes("tasks/x.md: A rule inside it") && hooked.check === 0 && hooked.part === 1,
  "only the non-hook check counts toward coverage (tasks/tools.md)", JSON.stringify(hooked));
ok(report(withHooks)[0].endsWith("6 have no holder, including 2 that rely on hooks alone (`scripts/holders.mjs`)."), "the report counts hook-only rules as unheld");
const bad = holders(project({ "tasks/x.md: Gone": "check: scripts/a-check.mjs", "tasks/x.md: Numbered": "check: scripts/missing.mjs", "tasks/x.md: A last item": "case: a-case", "tasks/x.md: The second numbered": "reviews" }), []);
ok(bad.wrong.length === 4 && bad.wrong.every(w => /Mend: /.test(w)), "a key that names no rule, a check not there, a staged case named here and a holder in no form each fail, saying the mend", bad.wrong.join("\n"));
ok(holders(project("{ not json"), []).wrong.length === 1, "an entry that cannot be read fails");
{
  // (the hidden place, #692 point 13's plan, step 4: a rule a trial's setup moved there keeps its key, its entry and its
  // holder, a whole file moved there among them, and its text is read for a pointer to the archive as its file's is)
  const moved = holders(project({ "tasks/x.md: Numbered": "check: scripts/a-check.mjs", "tasks/y.md: Moved whole": "check: scripts/a-check.mjs" }, {
    "tasks/x.md": text.replace(/^1\. \*\*Numbered[\s\S]*?(?=^2\.)/mu, ""), "hidden/tasks/x.md": "1. **Numbered** and its text.\n   - **Its own item,** indented.\n",
    "hidden/tasks/y.md": "# Y\n\n- **Moved whole** (core archive 1).\n" }), []);
  ok(moved.wrong.length === 1 && moved.wrong[0].startsWith("hidden/tasks/y.md:3 points to the archive") && counts(moved).check === 2 && moved.rules.some(r => r.key === "tasks/x.md: Its own item"),
    "a rule moved to the hidden place keeps its key and its holder, and its text is read for a pointer to the archive", JSON.stringify({ ...counts(moved), wrong: moved.wrong }));
}
ok(report(root).length >= 1 && /^- Of \d+ rules/.test(report(root)[0]), "the state report's lines begin with the counts");

// ---- each rule's entry stands in a file of its own, named from the rule (#750, point 1; #853) ----
{
  const dir = project({ "tasks/x.md: Numbered": "describes" }), at = f => path.join(dir, "scripts", "holders", f);
  fs.writeFileSync(at("a-misnamed.json"), JSON.stringify({ rule: "tasks/x.md: Its own item", holder: "audit" }));
  fs.writeFileSync(at("not-an-object.json"), "[]");
  fs.writeFileSync(at(entryFile("tasks/x.md: A last item")), JSON.stringify({ rule: "tasks/x.md: A last item", holders: "audit" }));
  fs.writeFileSync(at("notes.txt"), "no");
  const faults = named(dir).faults;
  ok(faults.length === 4 && faults.every(f => /Mend: /.test(f)) && faults.some(f => f.includes(`rename the file to ${entryFile("tasks/x.md: Its own item")}`)) && faults.some(f => /no object with a "rule"/.test(f)) && faults.some(f => /has "holders", which an entry does not read/.test(f)) && faults.some(f => f.includes("notes.txt")),
    "an entry in a file not named from its rule, one that is no object with a rule, one with a part it does not read and a file that is no entry each fail, saying the mend", faults.join("\n"));
  ok(holders(dir, []).wrong.length === 4, "and they fail the check once each", holders(dir, []).wrong.join("\n"));
  const twin = holders(project({}, { "tasks/z.md": "# Z\n\nRead when needed.\n\n**A rule.** a.\n\n**A rule!** b.\n" }), []).wrong;
  ok(twin.some(w => /would be the entry of "tasks\/z\.md: A rule" and "tasks\/z\.md: A rule!"\. Mend: reword the lead/.test(w)), "two rules whose entries would share a file fail, saying the mend", twin.join("\n"));
  const twinOwn = holders(project({}, { "AGENTS.md": "# A core\n\n**An own rule.** a.\n\n**An own rule!** b.\n" }), []).wrong;
  ok(twinOwn.some(w => /would be the entry of "AGENTS\.md: An own rule" and "AGENTS\.md: An own rule!"\. Mend: /.test(w)), "and so do two rules of the core's own AGENTS.md", twinOwn.join("\n"));
  const all = rules(root, { agents: true }), seen = new Map();
  for (const r of all) seen.set(entryFile(r.key), [...(seen.get(entryFile(r.key)) ?? []), r.key]);
  ok([...seen.values()].every(k => k.length === 1), "no two rules of the core share the file name their entry would stand in", [...seen.values()].filter(k => k.length > 1).join("\n"));
}

// ---- an entry and a rule file are read only as regular files of the checkout's own, to a bound (own-read.mjs's ownText) ----
{
  const dir = project({ "tasks/x.md: Numbered": "describes" }, { "tasks/y.md": `# Y\n\n- **A rule** (core archive 1).\n${" ".repeat(1 << 20)}\n` }), at = f => path.join(dir, "scripts", "holders", f);
  fs.writeFileSync(at("big.json"), `${JSON.stringify({ rule: "tasks/x.md: Its own item", holder: "audit" })}${" ".repeat(1 << 20)}`);
  let linked = true;
  try { fs.writeFileSync(path.join(tmp, "outside.json"), JSON.stringify({ rule: "tasks/x.md: A last item", holder: "audit" })); fs.symlinkSync(path.join(tmp, "outside.json"), at(entryFile("tasks/x.md: A last item"))); } catch { linked = false; }
  const faults = named(dir).faults, wrong = holders(dir, []).wrong;
  ok(faults.some(f => f.includes("big.json cannot be read") && /Mend: /.test(f)), "an entry past the bound is unread, and fails with its mend", faults.join("\n"));
  ok(!linked || faults.some(f => f.includes(`${entryFile("tasks/x.md: A last item")} cannot be read`) && /Mend: /.test(f)), "a tracked link in an entry's place is refused, with its mend", faults.join("\n"));
  ok(!wrong.some(w => w.includes("tasks/y.md:3 points to the archive")) && wrong.some(w => w.startsWith("tasks/y.md is no regular file") && /Mend: /.test(w)), "a rule file past the bound is unread, and fails with its mend", wrong.join("\n"));
}

// ---- the list's form, its schema's (#530) ----
const formOf = j => shapeFaults("holders", j, "", "scripts/holders");
const shapes = [null, [], { holders: [] }, { behind: "a" }, { numbers: 3 }, { holders: { a: 5 } }, { holders: { a: "" } }, { holders: { a: ["audit", ""] } }, { holders: { a: [4] } },
  { behind: { a: [] } }, { behind: { a: [0] } }, { behind: { a: [LAST_NUMBERED + 1] } }, { behind: { a: ["#"] } }, { behind: { a: ["#9.x"] } }, { behind: { a: [null] } }, { numbers: { a: "" } }, { numbers: { a: 3 } }, { moments: "start" }, { moments: { a: "" } }, { moments: { a: 3 } }];
const refused = shapes.map(j => formOf(j));
ok(refused.every(f => f.length === 1 && /^scripts\/holders.* Mend: \S/u.test(f[0])), "each part in no form the file holds is refused once, said of the file and where in it, with its mend",
  refused.map((f, i) => `${JSON.stringify(shapes[i])}: ${JSON.stringify(f)}`).join("\n"));
ok(JSON.stringify(formOf(named(root).json)) === "[]" && JSON.stringify(formOf({ holders: { a: [] }, behind: { a: [1, LAST_NUMBERED, "#9", "#9.2"] }, numbers: { a: "x" }, moments: { a: "x" }, other: 1 })) === "[]",
  "the core's own file holds its form, as do a number up to the last numbered item and keys by an issue or one point of it; a key the file does not name is let be, as the script let it");
const keyRule = JSON.parse(fs.readFileSync(path.join(root, "scripts", "schemas", "holders.json"), "utf8")).properties.behind.additionalProperties.items;
ok(keyRule.pattern === KEY.source && keyRule.maximum === LAST_NUMBERED && keyRule.mend.includes(`up to ${LAST_NUMBERED} `), "the schema's form of a key is the archive's own (archive.mjs's KEY and LAST_NUMBERED), its mend naming the last numbered item", JSON.stringify(keyRule));

// ---- the core's own, and the script as a check ----
const own = spawnSync(process.execPath, [path.join(root, "scripts", "holders.mjs")], { encoding: "utf8" });
const numbersBad = holders(project({ "tasks/x.md: Its own item": "check: scripts/a-check.mjs" }, { numbers: { "tasks/x.md: Gone": "findings; outcome: robust", "tasks/x.md: Numbered": "findings", "tasks/x.md: Its own item": "check fires; outcome: fast" } }), []);
ok(numbersBad.wrong.length === 2 && numbersBad.wrong.some(w => w.includes("(\"number\") names \"tasks/x.md: Gone\"")) && numbersBad.wrong.some(w => w.includes("tasks-x-md--numbered.json (\"number\"): \"findings\" is in no form")) && numbersBad.wrong.every(w => /Mend: /.test(w)),
  "numbers: a key that is no rule, and a number with no outcome, each fail, saying the mend; one in its form passes", numbersBad.wrong.join("\n"));
// (#692, point 8: the moment each rule reaches a session, and a check's firing only where a check can teach before the act)
const momentsBad = holders(project({ "tasks/x.md: Its own item": "check: scripts/a-check.mjs", "tasks/x.md: 2. The next one": "check: .github/workflows/x.yml", "tasks/x.md: The second numbered": "check: scripts/a-check.mjs, in part", "tasks/x.md: A last item": ["audit", "check: GitHub's ruleset"], "tasks/x.md: A rule inside it": ["describes", "check: scripts/tool-hooks.mjs"] },
  { "scripts/tool-hooks.mjs": "", ".github/workflows/x.yml": "", moments: { "tasks/x.md: Gone": "start", "tasks/x.md: Numbered": "later", "tasks/x.md: 1. A rule of a paragraph": "task", "tasks/x.md: Its own item": "fires before the push", "tasks/x.md: A rule inside it": "fires before the post", "tasks/x.md: 2. The next one": "fires before the push", "tasks/x.md: The second numbered": "fires before the post", "tasks/x.md: A last item": "fires before the push" } }), []);
const firesOf = key => momentsBad.wrong.filter(w => w.includes(`gives "${key}" the moment "fires before the p`) && w.includes("none of its holders is a check that holds it whole and can run before the act") && /Mend: name under "holder" that check/.test(w));
ok(momentsBad.wrong.length === 5 && momentsBad.wrong.some(w => w.includes("(\"moment\") names \"tasks/x.md: Gone\"")) && momentsBad.wrong.some(w => w.includes("tasks-x-md--numbered.json (\"moment\"): \"later\" is in no form") && w.includes("\"fires before the push\" or \"fires before the post\""))
  && ["2. The next one", "The second numbered", "A last item"].every(k => firesOf(`tasks/x.md: ${k}`).length === 1) && mended(momentsBad.wrong.map(w => `FAIL ${w}`).join("\n")),
  "moments: a key that is no rule, a moment in no form, and a check's firing held by a workflow, by a check in part or by the host's setting beside the audit each fail, saying the mend; \"task\", and a firing held whole by the core's own script or test, pass", momentsBad.wrong.join("\n"));
const momentsNone = holders(project({}, { moments: { "tasks/x.md: Numbered": "fires before the post" } }), []);
ok(momentsNone.wrong.length === 1 && momentsNone.wrong[0].includes("moment \"fires before the post\", but none of its holders"), "a check's firing fails for a rule with no holder at all", momentsNone.wrong.join("\n"));
const momentsWhen = holders(project({ "tasks/x.md: Numbered": "check: tests/a-test.mjs", "tasks/x.md: Its own item": "check: setup/a-check.mjs", "tasks/x.md: A last item": "audit" },
  { "tests/a-test.mjs": "", "setup/a-check.mjs": "", moments: { "tasks/x.md: Numbered": "fires before the post", "tasks/x.md: Its own item": "fires before the push", "tasks/x.md: A last item": "start" } }), []);
ok(momentsWhen.wrong.length === 1 && momentsWhen.wrong[0].includes("gives \"tasks/x.md: Numbered\" the moment \"fires before the post\""),
  "before the post only a hook on the tool that posts teaches, so a test alone fails there; before the push a setup file's check passes, and \"start\" passes whatever holds the rule", momentsWhen.wrong.join("\n"));
let momentsOdd;
try { momentsOdd = holders(project({}, { moments: { "tasks/x.md: Numbered": null, "tasks/x.md: Its own item": 3, "tasks/x.md: A last item": false } }), []); } catch (e) { momentsOdd = { wrong: [], threw: e }; }
ok(!momentsOdd.threw && momentsOdd.wrong.length === 3 && momentsOdd.wrong.every(w => /"moments", ".*" must be string\. Mend: /u.test(w)), "a moment that is no string, on a rule that stands, is refused once by the schema with its mend, and the check goes on", momentsOdd.threw ?? momentsOdd.wrong.join("\n"));
// (#1138, part 1: "check fires" where no holder is a check, a number the pruning can never move)
const fires = "check fires; outcome: robust";
const still = holders(project({ "tasks/x.md: 1. A rule of a paragraph": "audit", "tasks/x.md: A rule inside it": "describes", "tasks/x.md: Numbered": "check: scripts/a-check.mjs, in part", "tasks/x.md: Its own item": ["audit", "check: GitHub's ruleset"] },
  { numbers: { "tasks/x.md: 1. A rule of a paragraph": fires, "tasks/x.md: A rule inside it": `${fires}; rare harm`, "tasks/x.md: 2. The next one": fires, "tasks/x.md: The second numbered": fires, "tasks/x.md: Numbered": fires, "tasks/x.md: Its own item": fires, "tasks/x.md: A last item": "findings; outcome: robust" } }), [aCase]);
const stillOf = key => still.wrong.filter(w => w.includes(`gives "${key}" the number "check fires", but none of its holders is a check`) && /Mend: give the rule a number a holder of its own can move \("findings", or "correction: <kind>"\)/.test(w));
ok(["1. A rule of a paragraph", "A rule inside it", "2. The next one", "The second numbered"].every(k => stillOf(`tasks/x.md: ${k}`).length === 1) && still.wrong.length === 4 && mended(still.wrong.map(w => `FAIL ${w}`).join("\n")),
  "\"check fires\" fails where the rule is held by the audit, by what describes, by a staged case or by nothing, saying the mend; held by a check, whole or in part, or with another number, it passes", still.wrong.join("\n"));
ok(own.status === 0 && !own.stderr, "the core's own entries in scripts/holders/ name only rules that stand, and checks that are there", own.stderr);
const failing = project({ "tasks/x.md: Gone": "audit" });
fs.mkdirSync(path.join(failing, "scripts", "staged"));
fs.mkdirSync(path.join(failing, "scripts", "schemas"));
for (const f of ["archive.mjs", "core-address.mjs", "core-path.mjs", "guards.mjs", "own-mend.mjs", "holder-form.mjs", "hidden.mjs", "holders.mjs", "holders-own.mjs", "packages.mjs", "reading.mjs", "revision.mjs", "tool-hooks.mjs", "git-entry.mjs", "rule-files.mjs", "runs-by-itself.mjs", "rules.mjs", "schemas.mjs", "schemas/holders.json", "started.mjs", "mend.mjs", "own-read.mjs"]) fs.copyFileSync(path.join(root, "scripts", f), path.join(failing, "scripts", f));
fs.writeFileSync(path.join(failing, "scripts", "staged.mjs"), "export const CASES = [];\n");
fs.writeFileSync(path.join(failing, "scripts", "outcomes.mjs"), "export const NUMBER = /^$/u;\n");
const run = spawnSync(process.execPath, [path.join(failing, "scripts", "holders.mjs")], { encoding: "utf8" });
ok(run.status === 1 && mended(`${run.stdout}${run.stderr}`) && /^::warning::The form of scripts\/holders\/ was not checked: the package ajv is not installed in \S+ as \S+ names it\. Mend: run `if \[ -f \S*scripts\/install\.mjs \]; then node \S*scripts\/install\.mjs; fi`/mu.test(run.stdout),
  "where an entry is wrong the check fails, each failure saying its mend; on a copy with no packages its form goes unchecked, said as a warning with its mend, and the rest is read as ever", `${run.stdout}${run.stderr}`);

console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
process.exit(failed ? 1 : 0);
