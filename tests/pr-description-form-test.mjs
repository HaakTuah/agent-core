// Checks the description check's line "Reading only:" (scripts/pr-form.mjs; #896, part 1): a rule a pull request adds
// or whose own text it changes, held by a reading alone, is named on that line under "What holds it" with why, and the
// rules it reads so from git, in a scratch repository whose rules and holders are made up when the test runs; and the
// line "Reads from:" (#593, point 11), asked where "What holds it" names a file of the core's checks the pull request
// adds or changes, read from git end to end, and the day it is asked from (pr-description.mjs's readsFromAsked). Run by the core's tests
// workflow (.github/workflows/tests.yml).
//
//   node tests/pr-description-form-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { checksChanged, formMend, fromBase, guideMend, ownLines, readingOnly, readingOnlyAt, readsFromMend } from "../scripts/pr-form.mjs";
import { READS_FROM_SINCE, readsFromAsked } from "../scripts/pr-description.mjs";
import { numberMend } from "../scripts/pr-number.mjs";
import { ROOT, rules, rulesOf } from "../scripts/rules.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0;
const ok = (cond, what, detail = "") => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) { failed++; if (detail) console.log(`     ${detail}`); } };

// The owner's page (#831). A number can stand in both the start file and a topic.
{
  const guide = "floor/owner-guide.md", page = fs.readFileSync(path.join(ROOT, guide), "utf8");
  const floor = rules().filter(r => r.file.startsWith("floor/"));
  const numbers = new Set(floor.map(r => /^(\d+)\. /u.exec(r.lead)?.[1]).filter(Boolean));
  const rows = [...page.matchAll(/^\| (\d+) \| [^|\r\n]+ \| [^|\r\n]+ \|$/gmu)].map(m => m[1]);
  ok(numbers.size && rows.join() === [...numbers].sort((a, b) => Number(a) - Number(b)).join() && !floor.some(r => r.file === guide),
    "each current floor number has one row in order and the guide itself contributes no rules");
  const sources = [...new Set(floor.filter(r => /^\d+\. /u.test(r.lead)).map(r => r.file))];
  const why = "Other text.\r\nFloor guide unchanged: Only the spelling changed.\r\n";
  ok(sources.length > 1 && sources.every(f => {
    const mend = guideMend("", [f]);
    return mend?.includes(guide) && mend.includes("Floor guide unchanged:") && mended(`FAIL ${mend}`)
      && guideMend(why, [f]) === null && guideMend("", [f, guide], ROOT) === null;
  }), "each real rule source asks for an edit or explanation, with both remedies given");
  ok(["Typo.", "誤字"].every(reason => guideMend(`Floor guide unchanged: ${reason}`, ["floor/security.md"]) === null),
    "a concise reason in any language counts without guessing how many words it needs");
  ok(guideMend("", ["floor/topics/new.md"]) && guideMend("", ["floor/threat-model.md", "core/floor/security.md", "roles/shared/review-guidelines.md"]) === null
    && guideMend("", [guide], ROOT) === null, "a new topic counts, a project copy, threat model, review guidelines or page alone asks nothing");
}

// ---- which rules are asked ----
const BASE = "# X\n\n- **Kept.** It stays.\n- **Changed.** It was so.\n  - **Its item.** Under it.\n- **Moved.** It goes elsewhere.\n";
const HEAD = "# X\n\n- **Kept.** It stays.\n- **Changed.** It is so now.\n  - **Its item.** Under it.\n- **Parent.** Over it.\n  - **Child.** Was one way.\n- **New.** It joins.\n- **Held.** By a check.\n- **Cased.** By a case.\n- **Hooked.** By a hook.\n- **Told.** It describes.\n";
const PARENT_BASE = "# Y\n\n- **Parent.** Over it.\n  - **Child.** Was another way.\n";
const by = { "tasks/x.md: Held": [{ kind: "check", by: "scripts/a.mjs", part: false }], "tasks/x.md: Cased": [{ kind: "case", by: "c", part: true }],
  "tasks/x.md: Hooked": [{ kind: "check", by: "scripts/merge-report.mjs", part: false }], "tasks/x.md: Told": [{ kind: "describes", by: "", part: false }], "tasks/x.md: New": [{ kind: "audit", by: "", part: false }] };
const asked = readingOnly({ head: [...rulesOf("tasks/x.md", HEAD)], base: [...rulesOf("tasks/x.md", BASE), ...rulesOf("tasks/y.md", PARENT_BASE), ...rulesOf("tasks/z.md", "- **Moved.** It goes elsewhere.\n")], heldBy: k => by[k] });
ok(JSON.stringify(asked.map(r => r.lead)) === JSON.stringify(["Changed", "Child", "New", "Hooked"]),
  "a rule changed, one new held by the audit alone, one whose item alone changed (the item asked, never its parent), and one held by a hook alone are asked; one kept, one moved unchanged between files, one held by a check or a staged case and one that describes are not", JSON.stringify(asked));

// ---- the line ----
const holds = (...lines) => `## What holds it\n${lines.join("\n")}\n## Readings taken\nReading only: Changed: a reason that stands outside the part\n`;
const two = [{ key: "tasks/x.md: Changed", lead: "Changed" }, { key: "tasks/x.md: New one", lead: "New one" }];
ok(formMend(holds("- **Reading only:** \"Changed\": a check would ask a line the work never writes.", "  Reading only: `new   ONE`: since only what a session does shows it"), two) === null
  && formMend("No part at all.", []) === null && formMend(holds("None"), []) === null,
  "a line for each rule, past a list's mark and bold, its lead in any case, spacing or quotes, with why, passes; so does a description where nothing is asked");
const other = formMend(holds("Reading only: Changed, and New one too: a reason that stands for both.", "Reading only: Also Changed: a reason for another rule."), two);
ok(/^2 rules .* "tasks\/x\.md: Changed"; "tasks\/x\.md: New one"\. Mend: /u.test(other ?? ""),
  "a line counts only for the rule whose lead opens it, followed by a colon: one that names a lead further on, or one written for another rule, counts for neither", String(other));
const lacking = formMend(holds("Reading only: Changed: a check would ask too much.", "Reading only: New one.", "Number: findings; outcome: fast"), two);
ok(/^1 rule this pull request adds or changes is held by a reading alone, with no line "Reading only:" under "What holds it" that opens with its lead and a colon, then why: "tasks\/x\.md: New one"\. Mend: /u.test(lacking ?? "") && mended(`FAIL ${lacking}`),
  "a line that names the lead with no reason fails, naming the rule, with the mend", String(lacking));
const outside = formMend(holds(), two), absent = formMend("## Readings taken\nReading only: Changed: why it is so here.\n", two);
ok(/2 rules .* "tasks\/x\.md: Changed"; "tasks\/x\.md: New one"\. Mend: /u.test(outside ?? "") && /Mend: .*add the heading "## What holds it" and, under/u.test(absent ?? "") && !/add the heading/u.test(outside),
  "a line outside \"What holds it\" stands for nothing, and where the part is missing the mend says to add it", `${outside}\n${absent}`);

// ---- the line "Reads from:" (#593, point 11) ----
{
  const changed = ["scripts/a.mjs", "tests/a-test.mjs"], part = (...lines) => `## What holds it\n${lines.join("\n")}\n## Readings taken\nReads from: a source outside the part, which counts for nothing\n`;
  ok(["a source the files git tracks, `git ls-files` counts them", "**an authority** git itself, on the projects the upgrade test builds", "No full set exists: no one defines every phrase a rule may use"].every(l => readsFromMend(part("Held by `scripts/a.mjs`.", `- Reads from: ${l}`), changed) === null),
    "a part naming a check the change touches passes with a line in each of the three forms, its answer then what or why, past a list's mark, bold or a capital");
  ok(readsFromMend(part("None"), []) === null && readsFromMend("No part at all.", []) === null, "nothing is asked where no file of a check changed");
  ok(readsFromMend(part("None"), changed) === null && readsFromMend(part("Held by `scripts/b.mjs`."), changed) === null && readsFromMend("## Readings taken\nNone\n", changed) === null,
    "nothing is asked where the part names none of the checks the change touches, or is not there: the line is asked where the heading names a check");
  // (the two lines of the part stand together: "None" with a line "Reads from:" asks no "Number:", and that line alone
  // names no rule; a rule beside it still asks its number)
  const together = "## What holds it\nNone\n- **Reads from:** a source the files git tracks, `git ls-files` counts them\n";
  ok(numberMend(together) === null && readsFromMend(together.replace("None", "Held by `scripts/a.mjs`."), changed) === null && numberMend("## What holds it\nReads from: a source the files git tracks\n") === null
    && /names no rule's number/u.test(numberMend("## What holds it\nReads from: a source the files git tracks\nA rule held by `scripts/a.mjs`.\n") ?? ""),
    "\"None\" beside a line \"Reads from:\" passes \"Number:\", as the line alone does; a rule written beside it still asks its number");
  const lacking = readsFromMend(part("- Held by `./scripts/a.mjs` and `tests/a-test.mjs`.", "Reads from: a source.", "Reads from: a sourced list of files", "Reads from: the files git tracks", "Reads from: no full set", "Reads from: no check written or widened: a comment alone"), changed);
  ok(/^the part "What holds it" names 2 files of the core's checks that this pull request adds or changes \(scripts\/a\.mjs, tests\/a-test\.mjs\), and has no line "Reads from:" in its form\. Mend: under "What holds it", add a line /u.test(lacking ?? "") && mended(`FAIL ${lacking}`),
    "named in any spelling, an answer with no what or why, a word that only opens with an answer's, a line that names none of the three, a fourth answer and lines cut short fail, naming the files, with the mend", String(lacking));
  const seven = ["scripts/a.mjs", "scripts/b.mjs", "scripts/c.mjs", "scripts/d.mjs", "scripts/e.mjs", "scripts/f.mjs", "scripts/g.mjs"];
  const many = readsFromMend(`## What holds it\n${seven.join(", ")}\n`, seven);
  ok(/\(scripts\/a\.mjs, scripts\/b\.mjs, scripts\/c\.mjs, scripts\/d\.mjs, scripts\/e\.mjs and 2 more\)/u.test(many ?? ""), "past five files, the mend names five and counts the rest", String(many));
  const git = r => args => (args[0] === "diff" ? r : { status: 1, stdout: "" });
  ok(JSON.stringify(checksChanged(".", git({ status: 0, stdout: "scripts/a.mjs\0tasks/x.md\0scripts/holders/x.json\0.github/workflows/w.yml\0setup/s.tmpl\0tests/a-test.mjs\0.github/ISSUE_TEMPLATE/bug.md\0scripts/README.MD\0" }))) === JSON.stringify(["scripts/a.mjs", ".github/workflows/w.yml", "setup/s.tmpl", "tests/a-test.mjs"])
    && checksChanged(".", git({ status: 128, stdout: "" })) === null,
    "from git, the files of checks changed are the scripts, tests, workflows and setup files the change adds or changes; an entry of scripts/holders/, a Markdown file and a rule file are not; where git cannot read the change, null");
  const base = "export const READS_FROM_SINCE = \"…\";";
  ok(readsFromAsked(READS_FROM_SINCE, base) && readsFromAsked("2026-12-07T09:00:00Z", base) && !readsFromAsked("2026-12-05T23:59:59Z", base) && !readsFromAsked("2026-12-07T09:00:00Z", "the copy before the line came") && !readsFromAsked("2026-12-07T09:00:00Z", null),
    "the line is asked of a pull request opened on or after its day whose base's copy held it, never of one opened before, nor where the base's copy lacked it or could not be read");
}

// ---- read from git: the merge commit against its base ----
// (a stand-in for git that answers rev-parse, ls-tree and show over the base's files, as rulesAt asks them, so no process is
// started; the head is the folder itself)
const dir = scratchDir("pr-form-"), write = (f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
const baseFiles = { "AGENTS.md": "# A\n\n- **Own.** It was.\n", "tasks/x.md": BASE };
const git = (...a) => {
  if (a[0] === "rev-parse") return `${"b".repeat(40)}\n`;
  if (a[0] === "ls-tree") { const asked = a.slice(a.indexOf("--") + 1); return Object.keys(baseFiles).filter(f => asked.some(x => f === x || f.startsWith(`${x}/`))).join("\n"); }
  if (a[0] === "show") return baseFiles[a[1].slice(a[1].indexOf(":") + 1)];
  throw new Error(`not asked: ${a.join(" ")}`);
};
try {
  ok(guideMend("", ["floor/security.md", "floor/owner-guide.md"], dir)?.includes("restore"), "deleting the page is no update");
  write("tasks/x.md", "# X\n\n- **Kept.** It stays.\n- **Changed.** It is so now.\n  - **Its item.** Under it.\n- **Held.** By a check.\n- **Set.** By a setting.\n- **Claimed.** By a text.\n");
  write("AGENTS.md", "# A\n\n- **Own.** It is.\n");
  write("scripts/a.mjs", "// a check\n");
  write("scripts/holders/tasks-x-md--held.json", JSON.stringify({ rule: "tasks/x.md: Held", holder: "check: scripts/a.mjs" }));
  write("scripts/holders/tasks-x-md--set.json", JSON.stringify({ rule: "tasks/x.md: Set", holder: "check: GitHub's ruleset on the default branch" }));
  write("scripts/holders/tasks-x-md--claimed.json", JSON.stringify({ rule: "tasks/x.md: Claimed", holder: "check: GitHub's setting that refuses it" }));
  write("tasks/x.md", `${fs.readFileSync(path.join(dir, "tasks/x.md"), "utf8")}- **Itself.** By its own file.\n`);
  write("scripts/holders/tasks-x-md--itself.json", JSON.stringify({ rule: "tasks/x.md: Itself", holder: "check: tasks/x.md" }));
  const read = readingOnlyAt(dir, git);
  ok(JSON.stringify(read?.map(r => r.key)) === JSON.stringify(["AGENTS.md: Own", "tasks/x.md: Changed", "tasks/x.md: Claimed", "tasks/x.md: Itself"]),
    "from git, a rule of AGENTS.md and one of a module the head changes are asked, and so are new ones whose entry names as its check a text that is no path nor a setting of holder-form.mjs's list, or a rule file's path (#1708, point 3); new ones held by a script's path or a setting of that list are not", JSON.stringify(read));
  write("scripts/holders/agents-md--own.json", JSON.stringify({ rule: "AGENTS.md: Own", noCheck: "the session decides" }));
  write("scripts/holders/tasks-x-md--changed.json", JSON.stringify({ rule: "tasks/x.md: Changed", noCheck: "..." }));
  ok(readingOnlyAt(dir, git)?.map(r => r.lead).join() === "Changed,Claimed,Itself",
    "only the valid noCheck answers its own rule's Reading only line");
  ok(readingOnlyAt(dir, () => { throw new Error("no base"); }) === null, "where the base cannot be read, nothing is asked");
} finally { fs.rmSync(dir, { recursive: true, force: true }); }

// ---- where the base cannot be read (#1708, point 2): in the core's own repository a failure with its mend, never "not asked" ----
// (a stand-in for git over the commits of a scratch repository, each the paths it tracks, answering as git does: a
// revision the checkout lacks, HEAD^1 of a single commit, fails; so no process is started)
{
  const gitOver = (commits) => (args) => {
    const rev = args[0] === "rev-parse" ? args.at(-1).replace("^{commit}", "") : args[2], files = { HEAD: commits.at(-1), "HEAD^1": commits.at(-2) }[rev];
    if (!files) return { status: 128, stdout: "" };
    if (args[0] === "rev-parse") return { status: 0, stdout: `${"c".repeat(40)}\n` };
    if (args[0] === "ls-tree") { const asked = args.slice(args.indexOf("--") + 1); return { status: 0, stdout: [...new Set(files.filter(f => asked.some(x => f === x || f.startsWith(`${x}/`))).map(f => asked.find(x => f === x || f.startsWith(`${x}/`))))].join("\n") }; }
    throw new Error(`not asked: ${args.join(" ")}`);
  };
  const CORE_FILES = ["roles/builder.md", "floor/security.md", "scripts/core-path.mjs"], PROJECT = ["core-manifest.md", ...CORE_FILES.map(f => `core/${f}`)];
  for (const [what, commits, want] of [
    ["a core of one commit", [CORE_FILES], "mend"],
    ["a core of two", [CORE_FILES, CORE_FILES], "read"],
    ["a project of one commit, its manifest naming its copy", [PROJECT], "none"],
    ["a project of two", [PROJECT, PROJECT], "none"],
    ["a repository of one commit with the rules at its root but not the core's own script", [CORE_FILES.slice(0, 2)], "none"],
    ["a repository of one commit with the core's files and a manifest at its root", [["core-manifest.md", ...CORE_FILES]], "none"],
  ]) {
    let calls = 0;
    const got = fromBase(".", () => (calls++, "the answer"), "the line asked", gitOver(commits));
    const as = got.mend ? "mend" : got.read === "the answer" ? "read" : "none";
    ok(as === want && calls === (want === "read" ? 1 : 0) && (want !== "mend" || (mended(`FAIL ${got.mend}`) && /^the line asked cannot be read in the core's own repository/u.test(got.mend))),
      `${what}: ${want === "mend" ? "fails with its mend, the reader not run" : want === "read" ? "the line is read from its base" : "nothing is asked, the reader not run"}`, JSON.stringify(got));
  }
  // (both lines the check asks there, as pr-description.mjs runs them: each fails in a core of one commit, and in a
  // project neither is read, each saying so)
  const both = { entries: true, form: true }, one = ownLines(".", "## What holds it\nNone\n", both, gitOver([CORE_FILES])), project = ownLines(".", "", both, gitOver([PROJECT, PROJECT]));
  ok(one.mends.length === 2 && /^the lines "Number:" under "What holds it" cannot be read/u.test(one.mends[0]) && /^the line "Reading only:" cannot be read/u.test(one.mends[1]) && one.mends.every(m => mended(`FAIL ${m}`)) && !one.said.length
    && !project.mends.length && project.said.length === 2 && project.said.every(l => /^ok {3}.*no core's own repository/u.test(l))
    && !ownLines(".", "", { entries: false, form: false }, gitOver([CORE_FILES])).mends.length,
    "the lines \"Number:\" and \"Reading only:\" each fail with its mend in a core of one commit, and are said unread in a project; neither is read where it is not asked", JSON.stringify({ one, project }));
  const reads = { readsFrom: true }, short = ownLines(".", "## What holds it\nHeld by `scripts/a.mjs`.\n", reads, gitOver([CORE_FILES])), elsewhere = ownLines(".", "", reads, gitOver([PROJECT, PROJECT]));
  ok(short.mends.length === 1 && /^the line "Reads from:" cannot be read in the core's own repository/u.test(short.mends[0]) && mended(`FAIL ${short.mends[0]}`) && !elsewhere.mends.length && /^ok {3}the line "Reads from:" is not asked here: .*no core's own repository/u.test(elsewhere.said.join("")),
    "the line \"Reads from:\" fails with its mend in a core of one commit, and is said unread in a project, whose own checks are asked nothing", JSON.stringify({ short, elsewhere }));
  // (end to end in a core of two: the base read, the change read from git's diff, the line asked where the part names a
  // check the change touches)
  const diffOf = paths => args => (args[0] === "diff" ? { status: 0, stdout: paths.map(p => `${p}\0`).join("") } : gitOver([CORE_FILES, CORE_FILES])(args));
  const widened = ownLines(".", "## What holds it\nHeld by `scripts/nuget.mjs`.\n", reads, diffOf(["scripts/nuget.mjs", "tests/nuget-test.mjs"]));
  const answered = ownLines(".", "## What holds it\nHeld by `scripts/nuget.mjs`.\nReads from: an authority the .NET SDK, on the projects the upgrade test builds\n", reads, diffOf(["scripts/nuget.mjs"]));
  const unnamed = ownLines(".", "## Readings taken\nNone\n", reads, diffOf(["scripts/nuget.mjs"]));
  const untouched = ownLines(".", "## Readings taken\nNone\n", reads, diffOf(["tasks/x.md"]));
  ok(widened.mends.length === 1 && /^the part "What holds it" names a file of the core's checks that this pull request adds or changes \(scripts\/nuget\.mjs\), and has no line/u.test(widened.mends[0]) && mended(`FAIL ${widened.mends[0]}`)
    && !answered.mends.length && /^ok {3}the line "Reads from:" stands in its form where "What holds it" names any of the 1 file of the core's checks/u.test(answered.said[0] ?? "")
    && !unnamed.mends.length && !untouched.mends.length && /^ok {3}the line "Reads from:" is not asked: this pull request adds or changes no file of the core's checks/u.test(untouched.said[0] ?? ""),
    "in a core of two, a part naming a check the change touches, with no line, fails with its mend; with its line it passes, saying so; one naming none is asked nothing; a change that touches no check's file is told it is not asked", JSON.stringify({ widened, answered, unnamed, untouched }));
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
