// Tests the share a check holds in a project and a project's own rules (holders.mjs --own, heldThere; state-report.mjs's heldHere), on scratch projects and on the core's own. Split from one file by the part of holders.mjs each case tests (#852).
//
//   node tests/holders-own-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { OWN, counts, heldThere, holders, ownHolders, ownReport, report, shareLine } from "../scripts/holders.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { rules } from "../scripts/rules.mjs";
import { installed } from "../scripts/packages.mjs";
import { leftOut } from "../scripts/reading.mjs";
import { heldHere } from "../scripts/state-report.mjs";
import { projectIn } from "../scripts/holders-scratch.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { processFailure } from "./scratch-core-test.mjs";

// (the file's form is read by ajv, which the core's install brings; without it the cases that read the form could only
// fail on a message they never get, among the lines of the cases that ran, so the test stops and says what it lacks, #905)
if (!installed("ajv")) { console.error("FAIL: the core's packages are not installed, so the form of scripts/holders/ cannot be read (ajv). Mend: run `node scripts/install.mjs` first, then run this again"); process.exit(1); }

const { ok, done } = tally();
const tmp = scratchDir("holders-own-test-");
const project = projectIn(tmp);

// ---- the share a check holds in a project (#459, point 3) ----
{
  const all = heldThere(root, []), shape = heldThere(root, ["scripts/shape.mjs"]), floorOnly = heldThere(root, [], new Set(holders(root).rules.map(r => path.posix.basename(r.file)).filter(f => f !== "security.md")));
  ok(all.held > shape.held && shape.all === all.all && floorOnly.all < all.all && floorOnly.all === holders(root).rules.filter(r => r.file.startsWith("floor/")).length,
    "the core's rules a check holds in a project leave out those whose every check read nothing there, and count only the modules it takes, the floor's always", JSON.stringify({ all, shape, floorOnly }));
  ok(shareLine({ all: 7, check: 2 }, { held: 9, all: 40 }) === "- rules held by a check: the project's own 2 of 7, the core's 9 of 40.", "the share's line holds the counts alone");
  const coreLine = report(root).find(l => l.startsWith("- rules held by a check: the floor's")) ?? "";
  const h = holders(root), ownCount = rules(root, { agents: true }).filter(r => r.file === "AGENTS.md" || r.file.startsWith("core-changes/")).length, cc = counts(h), oc = counts(h.own);
  ok(ownCount > 0 && oc.all === ownCount && oc.check > 0 && cc.all === h.rules.length && !h.rules.some(r => r.file === "AGENTS.md" || r.file.startsWith("core-changes/"))
    && coreLine === `- rules held by a check: the floor's and the modules' ${cc.check} of ${cc.all}; the core's own ${oc.check} of ${ownCount}, those of \`AGENTS.md\` and \`core-changes/\`.`,
    "the core's own report gives its share of the floor's and the modules' rules and, counted apart, of its own AGENTS.md's and core-changes/'s (#925, #1202)", coreLine);
  // (a scratch core whose AGENTS.md holds two rules: the count of its own held by a check rises once an entry names one,
  // the floor's and the modules' unchanged; one held in part, or by a check that is not there, does not raise it)
  const own = (h2, extra = {}) => holders(project(h2, { "AGENTS.md": "# A core\n\n- **An own rule.** a.\n- **Another.** b.\n", ...extra }), []);
  const before = own({}), after = own({ "AGENTS.md: An own rule": "check: tests/a-test.mjs" }, { "tests/a-test.mjs": "" });
  const partly = own({ "AGENTS.md: An own rule": "check: scripts/a-check.mjs, in part" }), gone = own({ "AGENTS.md: An own rule": "check: tests/gone-test.mjs" });
  ok(!before.wrong.length && !after.wrong.length && counts(before.own).check === 0 && counts(after.own).check === 1 && counts(after.own).all === 2
    && counts(after).check === counts(before).check && counts(after).all === counts(before).all && counts(partly.own).check === 0 && counts(partly.own).part === 1
    && counts(gone.own).check === 0 && gone.wrong.some(w => /"AGENTS\.md: An own rule" is held by "tests\/gone-test\.mjs", which is not there\. Mend: /u.test(w)),
    "an entry of AGENTS.md that names a check raises the core's own count, apart from the floor's and the modules'; one in part counts in part, and a check not there fails with its mend",
    JSON.stringify({ before: counts(before.own), after: counts(after.own), gone: gone.wrong }));
}

// (the share read in a project as the monthly report reads it (state-report.mjs, heldHere): one with no shape config and no mutation tool, whose
// core's count leaves out the rules those two checks hold, and its own rule counted)
{
  const proj = fs.mkdtempSync(path.join(tmp, "held-here-")), was = process.cwd();
  const manifest = "Core: x at " + "a".repeat(40) + ".\n\n| *mutation tool* | `none` |\n";
  fs.writeFileSync(path.join(proj, "core-manifest.md"), manifest);
  fs.writeFileSync(path.join(proj, "AGENTS.md"), "# A project\n\n- **Keep it short.** Words.\n");
  spawnSync("git", ["init", "-q"], { cwd: proj });
  spawnSync("git", ["add", "-A"], { cwd: proj });
  let got;
  try { process.chdir(proj); got = heldHere(manifest); } finally { process.chdir(was); }
  const all = heldThere(root, [], leftOut(manifest)), less = heldThere(root, ["scripts/shape.mjs", "scripts/strength.mjs"], leftOut(manifest));
  ok(got && got.own.all === 1 && got.there.all === all.all && got.there.held === less.held && less.held < all.held,
    "a project's share is read there: its own rules, and the core's less those whose every check read nothing there", JSON.stringify({ got, all, less }));
}

// ---- a project's own rules (#662) ----
// (a scratch project: its AGENTS.md with one rule held and one not, the file it pulls in, its SECURITY.md with the rule
// file it adds, and a copy of the core whose rules are none of its own)
const proj = fs.mkdtempSync(path.join(tmp, "own-"));
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), t); };
put("AGENTS.md", "# A game\n\n@core/floor/security.md\n@docs/play.md\n\n- **Each computer player keeps its style.** A test plays each.\n- **Name things plainly.** Words.\n");
put("docs/play.md", "# Play\n\n- **A turn ends on a move.** Rules of play.\n");
put("SECURITY.md", "# Security\n\n3. **The protected files,** besides:\n   - **the rule files:** `docs/design.md`;\n");
put("docs/design.md", "# Design\n\n**Saves are small.** Read on need.\n");
put("core/floor/security.md", "# The floor\n\n**1. Nothing secret.** The core's.\n");
put("tests/style.test.js", "");
// (a tool's own file of the project's, and a copy of the core where its manifest places it, under shared/core/)
const copied = fs.mkdtempSync(path.join(tmp, "own-"));
const put2 = (f, t) => { fs.mkdirSync(path.dirname(path.join(copied, f)), { recursive: true }); fs.writeFileSync(path.join(copied, f), t); };
put2("AGENTS.md", "# A tool\n\n@shared/core/floor/security.md\n\n- **Keep it short.** Words.\n");
put2("SECURITY.md", "# Security\n");
put2("core-manifest.md", "Core: " + CORE + " at " + "a".repeat(40) + ", copied whole under shared/core/ (never edited here).\n");
put2("shared/core/floor/security.md", "# The floor\n\n**1. Nothing secret.** The core's.\n");
put2("GEMINI.md", "# Gemini\n\n- **Ask before a big change.** Words.\n");
spawnSync("git", ["init", "-q"], { cwd: copied });
spawnSync("git", ["add", "-A"], { cwd: copied });
const tooled = ownHolders(copied).rules.map(r => r.key);
ok(tooled.includes("GEMINI.md: Ask before a big change") && tooled.includes("AGENTS.md: Keep it short") && !tooled.some(k => k.startsWith("shared/core/")),
  "a tool's own file of the project's is read for its rules, and the core's copy is left out where the manifest places it", tooled.join("; "));
function ownFailure(args, result) {
  const failure = processFailure(result, 0, r => `${r.stdout}${r.stderr}`);
  return failure && `holders.mjs ${args.join(" ")}: ${failure}`;
}
const denied = { status: 0, signal: null, error: { code: "EPERM" }, stdout: "", stderr: "" };
ok(ownFailure(["--own", "--write"], denied) === "holders.mjs --own --write: process error EPERM", "an errored rewrite fails even on exit zero (#3461)");

function ownCli(...extra) {
  const args = ["--own", ...extra];
  const result = spawnSync(process.execPath, [path.join(root, "scripts", "holders.mjs"), ...args], { cwd: proj, encoding: "utf8" });
  const failure = ownFailure(args, result);
  // A previous write may have left exactly the entries the next assertion expects.
  if (failure) { console.error(`FAIL ${failure}`); process.exit(1); }
  return result;
}
const unlisted = ownHolders(proj);
ok(JSON.stringify(unlisted.rules.map(r => r.key).sort()) === JSON.stringify(["AGENTS.md: Each computer player keeps its style", "AGENTS.md: Name things plainly", "SECURITY.md: The protected files", "SECURITY.md: the rule files", "docs/design.md: Saves are small", "docs/play.md: A turn ends on a move"]) && !unlisted.list
  && unlisted.start.has("docs/play.md: A turn ends on a move") && !unlisted.start.has("docs/design.md: Saves are small"),
  "a project's own rules are those of its rule files, what its AGENTS.md pulls in and what its SECURITY.md adds, none of the core's copy; those pulled in are read at the start", unlisted.rules.map(r => r.key).join("; "));
const firstWrite = ownCli("--write");
const written = JSON.parse(fs.readFileSync(path.join(proj, OWN), "utf8")).holders;
ok(Object.keys(written).length === 6 && Object.values(written).every(v => v === "none") && /6 have no holder/.test(firstWrite.stdout),
  "--write writes the first list, each rule named as held by none, and fails nothing", `${firstWrite.stdout}${firstWrite.stderr}`);
fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ holders: { ...written, "AGENTS.md: Each computer player keeps its style": "check: tests/style.test.js", "docs/design.md: Saves are small": "check: tests/saves.test.js", "AGENTS.md: Gone": "audit", "docs/play.md: A turn ends on a move": "check: the code review" } }));
const held = ownHolders(proj), lines = ownReport(proj);
ok(counts(held).check === 1 && counts(held).none.length === 5 && held.wrong.length === 3 && held.wrong.some(w => w.includes("a review, which holds no rule")) && held.wrong.every(w => /Mend: /.test(w)),
  "the list names one rule's check, which is there; one that is not there, a review named as a check, and a rule that is gone, are wrong, each with its mend", held.wrong.join("\n"));
const listed = lines.find(l => l.startsWith("- No holder")) ?? "";
// (#484, point 9: the report asks of every rule, held or not, whom it is about, until the list's "about" answers it)
const askedOf = lines.find(l => l.startsWith("- Whom a rule is about, 0 of 6 answered")) ?? "";
ok(askedOf.includes("whether it is about this project, its kind or every project") && askedOf.includes("Each computer player keeps its style") && !lines.some(l => l.startsWith("- About a kind")),
  "a project's report asks of every own rule, one a check holds among them, whether it is about the project, its kind or every project, until the list answers it", lines.join("\n"));
ok(/^- Of 6 rules of the project's own .*: 1 held whole by a check, .* 5 have no holder/.test(lines[0]) && listed.indexOf("docs/play.md: A turn ends on a move") < listed.indexOf("docs/design.md: Saves are small") && !listed.includes("Each computer player") && lines.filter(l => /Mend: /.test(l)).length === 3,
  "the report's lines: the counts, the rules with no holder, those read at a session's start first, and each wrong line of the list", lines.join("\n"));
// (holders that are no text, or empty, as no schema reads a project's list: named wrong once for their key, and the
// report still made)
fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ holders: { ...written, "AGENTS.md: Name things plainly": [3, "", { by: "x" }], "docs/design.md: Saves are small": null } }));
const untyped = ownHolders(proj);
ok(untyped.wrong.length === 2 && untyped.wrong.every(w => w.includes("no text or an empty one") && /Mend: /.test(w)) && ownReport(proj)[0].startsWith("- Of 6 rules"),
  "a holder in the project's list that is no text, or an empty one, is named wrong once for its key, saying the mend, and the report is still made", untyped.wrong.join("\n"));
// (a key and a value of the list, and a rule's lead, holding a line break, a workflow command and a mention: each goes
// into the report on one line, in a code span)
fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ holders: { "x\n::error::key @ghost": "audit", "AGENTS.md: Name things plainly": "weird\n::warning::v" } }));
put("docs/play.md", "# Play\n\n- **A turn ends on a move.** Rules of play.\n- **Ask `@octocat` first.** Words.\n");
const hostile = ownReport(proj);
ok(hostile.every(l => !l.includes("\n")) && !hostile.some(l => /(?:^|[^`'])@(?:ghost|octocat)/u.test(l.replace(/`[^`]*`/gu, ""))) && hostile.some(l => l.includes("`x?::error::key @ghost`")),
  "text from the project's files goes into the report on one line, in code spans, so no workflow command or mention acts (floor rule 5)", hostile.join("\n"));
fs.writeFileSync(path.join(proj, OWN), '{"holders": @ghost }');
const unreadable = ownReport(proj).join("\n");
ok(/cannot be read \(`unexpected character at line 1, column 13`\)/u.test(unreadable) && !/@ghost/u.test(unreadable), "a list that cannot be read is named by the fault's kind and place alone, in a code span, so nothing of the list, a mention among it, reaches the report", unreadable);
put("docs/play.md", "# Play\n\n- **A turn ends on a move.** Rules of play.\n");
fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ holders: { ...written, "AGENTS.md: Each computer player keeps its style": "check: tests/style.test.js", "docs/design.md: Saves are small": "check: tests/saves.test.js", "AGENTS.md: Gone": "audit", "docs/play.md: A turn ends on a move": "check: the code review" } }));
// (the answers, in the list's "about": those about a kind or every project named to be filed, naming the kind; a key
// that is no rule and an answer in no form wrong, each with its mend; a rule answered is no longer asked)
{
  const listNow = JSON.parse(fs.readFileSync(path.join(proj, OWN), "utf8"));
  fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ ...listNow, about: { "AGENTS.md: Each computer player keeps its style": "its kind: a game with computer players", "AGENTS.md: Name things plainly": "every project", "docs/play.md: A turn ends on a move": "this project", "docs/design.md: Saves are small": "the game", "AGENTS.md: Gone": "this project" } }));
  const answered = ownHolders(proj), said = ownReport(proj), wider = said.find(l => l.startsWith("- About a kind")) ?? "", asked = said.find(l => l.startsWith("- Whom a rule is about")) ?? "";
  ok(answered.about.size === 3 && answered.wrong.filter(w => w.includes('"about"') || w.includes("is said to be about")).length === 2 && answered.wrong.every(w => /Mend: /.test(w))
    && wider.includes("`AGENTS.md: Each computer player keeps its style`, `its kind: a game with computer players`") && wider.includes("`AGENTS.md: Name things plainly`, `every project`") && !wider.includes("A turn ends")
    && asked.startsWith("- Whom a rule is about, 3 of 6 answered") && !asked.includes("Each computer player") && asked.includes("Saves are small"),
    "the list's answers name the rules about a kind or every project to be filed, naming the kind; a key that is no rule and an answer in no form are wrong, each with its mend", `${said.join("\n")}\n${answered.wrong.join("\n")}`);
  fs.writeFileSync(path.join(proj, OWN), JSON.stringify({ ...listNow, about: ["x"] }));
  ok(ownHolders(proj).wrong.some(w => w.includes('its "about" is no object') && /Mend: /.test(w)), "an \"about\" that is no object is wrong, with its mend");
  ownCli("--write");
  ok(JSON.stringify(JSON.parse(fs.readFileSync(path.join(proj, OWN), "utf8")).about) === '["x"]', "--write keeps the list's \"about\" as it stands");
  fs.writeFileSync(path.join(proj, OWN), JSON.stringify(listNow));
}
const wrongList = ownCli();
ok(/No holder/.test(wrongList.stdout), "--own fails nothing, a wrong list included", `${wrongList.stdout}${wrongList.stderr}`);
ownCli("--write");
const kept = JSON.parse(fs.readFileSync(path.join(proj, OWN), "utf8")).holders;
ok(kept["AGENTS.md: Each computer player keeps its style"] === "check: tests/style.test.js" && kept["AGENTS.md: Name things plainly"] === "none", "--write again keeps what the list names", JSON.stringify(kept));

done("a project's own rules and the share a check holds");
