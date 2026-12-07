// Tests fresh.mjs (a project beside a fresh start, with steps.mjs's reading of what the project holds) on projects the
// starter kit of this commit writes in a scratch folder, each a git repository with nothing committed: each kind of
// difference listed and a declared file not compared, a project that lost its hooks' settings or its signature check, a
// path a project's own file names read only inside the project, a file of the project's own that is no regular file or
// is past its size, a NuGet project set up at its root, and the wording an earlier kit wrote. Node's own modules and git.
//
//   node tests/steps-fresh-test.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { differences, fresh, kind, mendOf, report as freshReport } from "../scripts/fresh.mjs";
import { TEMPLATES } from "../scripts/kit-files.mjs";
import { heldKitIn, declare } from "../scripts/steps-kit.mjs";
import { STEPS, notDone, project, report } from "../scripts/steps.mjs";
import { READ_MOST } from "../scripts/own-files.mjs";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";
import { CORE } from "../scripts/core-address.mjs";

const { ok, done } = tally();
const tmp = scratchDir("steps-fresh-");
const kit = heldKitIn(tmp, ok);

const dirs = { "an-npm-project": kit("an-npm-project", { packages: "." }, { held: false }), "a-game": kit("a-game", { packages: "web", game: true }, { held: false }) };

// ---- beside a fresh start: each kind of difference is listed, and a declared file is not compared ----
const game = dirs["a-game"];
const agents = path.join(game, "AGENTS.md");
fs.writeFileSync(agents, fs.readFileSync(agents, "utf8").replace(/\n## Starting a task\n[\s\S]*?\n## Commands/, "\n## Commands").replace("These whole", "these whole")
  .replace(/at\nthe start of every task\./, "at the start\n  of every task.").replace("@core/roles/shared/inbox.md\n", ""));
// (the project's own words in the files the one process never writes where they stand: no difference, #1361, point 27)
const security = path.join(game, "SECURITY.md");
fs.writeFileSync(security, fs.readFileSync(security, "utf8").replace(/FILL IN: who may change[^\n]*/, "The game's own words on who may change the protected files."));
fs.rmSync(path.join(game, "docs/threat-model.md"));
fs.rmSync(path.join(game, ".github/workflows/look.yml"));
const wf = path.join(game, ".github/workflows/copies.yml");
fs.writeFileSync(wf, fs.readFileSync(wf, "utf8").replace(/@[0-9a-f]{40}/g, `@${"b".repeat(40)}`));
const manifest = path.join(game, "core-manifest.md");
fs.writeFileSync(manifest, fs.readFileSync(manifest, "utf8").replace(/^\| \*large file\* \|.*\n/m, "").replace("| `docs/PROGRESS.md` |", "| `PLAN.md` |"));
const cfg = path.join(game, "checks/copies.json");
fs.writeFileSync(cfg, JSON.stringify({ baseline: "checks/copies-baseline.json", code: ["src"] }, null, 2));
let found = differences(project(game), fresh(project(game)));
const has = (file, what) => found.some(d => d.startsWith(`${file}:`) && d.includes(what));
ok(found.length === 4 && has("AGENTS.md", "lacks the line \"@core/roles/shared/inbox.md\"") && !has("AGENTS.md", "Starting a task") && has(".github/workflows/look.yml", "missing") && has("docs/threat-model.md", "missing") && has("checks/copies.json", "the key \"prose\""),
  "the core's part of a rule file, a file and a config's key that the project lacks are listed; a pin moved is no difference", found.join("\n"));
ok(!found.some(d => /^(core-manifest|SECURITY)\.md:/.test(d)),
  "the project's own words, outside the core's part of AGENTS.md and in the manifest and SECURITY.md, are no difference (#1361, points 27 and 28)", found.join("\n"));
declare(game, '"AGENTS.md": its own way of starting a task, on the owner\'s word.');
found = differences(project(game), fresh(project(game)));
ok(found.length === 4 && has("AGENTS.md", "declared in the manifest's \"Differences\", so the sync does not write the core's part") && has("AGENTS.md", "@core/roles/shared/inbox.md") && !has("AGENTS.md", "Starting a task"),
  "a file the manifest's \"Differences\" quotes is not compared, but the core's part of a rule file it declares, which the sync then leaves unwritten, is listed once, to take the declaration out (#1492, point 7)", found.join("\n"));
ok(/take the declaration of AGENTS\.md out of core-manifest\.md's "Differences"/.test(mendOf(found.find(d => d.startsWith("AGENTS.md:")))) && !/never declare the file/.test(mendOf("SECURITY.md: lacks its pointer to core/floor/security.md (x)")),
  "the declared rule file's mend is to take the declaration out, then to run the one process", mendOf(found.find(d => d.startsWith("AGENTS.md:"))));

// ---- the core's part by line, a pointer, a missing file, marks doubled, and what the report says each needs (#1492) ----
const lone = kit("a-lone-npm-project", { packages: "." }, { held: false });
const loneAt = f => path.join(lone, f), loneText = f => fs.readFileSync(loneAt(f), "utf8");
const mark = "<!-- The core's part: a sync writes it; write yours outside. -->";
// (the issue form's paragraph rewrapped and spaced otherwise is the kit's still: points 2 and 3)
const form = ".github/ISSUE_TEMPLATE/bug_report.md", formWas = loneText(form), reflowed = formWas.replace("**What happened**\nIn plain words, and what you did just before.", "**What happened** In plain words,\n   and what you did    just before.");
ok(reflowed !== formWas, "the issue form is rewrapped");
fs.writeFileSync(loneAt(form), reflowed);
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 0, "a paragraph of a whole Markdown file of the core's, rewrapped and spaced otherwise, is no difference", found.join("\n"));
fs.writeFileSync(loneAt(form), formWas.replace("In plain words, and what you did just before.", "In other words."));
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 1 && found[0].startsWith(`${form}: lacks the paragraph "**What happened** In plain words`), "a paragraph reworded is listed by its words", found.join("\n"));
fs.writeFileSync(loneAt(form), formWas);
// (the core's part: each import line named, so the rule that moved shows)
const agentsWas = loneText("AGENTS.md");
fs.writeFileSync(loneAt("AGENTS.md"), agentsWas.replace("@core/roles/builder.md\n", "").replace("@core/roles/shared/inbox.md\n", "@core/roles/shared/other.md\n"));
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 1 && found[0] === 'AGENTS.md: lacks the line "@core/roles/builder.md"; the line "@core/roles/shared/inbox.md"',
  "the lines of the core's part the project lacks are each named, not the part as one paragraph (#1492, point 1)", found.join("\n"));
fs.writeFileSync(loneAt("AGENTS.md"), agentsWas);
// (the pointers outside the part, which the one process never writes)
fs.writeFileSync(loneAt("AGENTS.md"), agentsWas.replace("core/roles/shared/review-guidelines.md", "docs/our-reviews.md"));
fs.writeFileSync(loneAt("SECURITY.md"), loneText("SECURITY.md").replace("`core/floor/security.md`", "the floor"));
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 2 && found.some(d => d.startsWith("AGENTS.md: lacks its pointer to core/roles/shared/review-guidelines.md")) && found.some(d => d.startsWith("SECURITY.md: lacks its pointer to core/floor/security.md")),
  "the pointer to the review guidelines and the one to the floor, which no other check reads, are each listed where the project's file lacks it (#1492, point 5)", found.join("\n"));
const mended = mendOf(found[0]);
ok(/outside the core's part/.test(mended) && !/converge/.test(mended) && /which also stops the sync writing the core's part/.test(mended) && !/which also stops/.test(mendOf(found[1])) && /declare SECURITY\.md/.test(mendOf(found[1])),
  "and a pointer's mend writes it back or declares the file, says that a declared AGENTS.md also stops the part's sync, and never runs the one process", mended);
fs.writeFileSync(loneAt("AGENTS.md"), agentsWas);
declare(lone, '"SECURITY.md": its own opening.');
fs.writeFileSync(loneAt("SECURITY.md"), "# Our own\n");
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 0, "a declared SECURITY.md is not read for its pointer", found.join("\n"));
// (a file that is not there: one line saying so, with the one process that writes it; and marks doubled, with how to keep one pair)
fs.rmSync(loneAt("CLAUDE.md"));
found = differences(project(lone), fresh(project(lone)));
const missing = found.find(d => d.startsWith("CLAUDE.md:"));
ok(found.length === 1 && missing === "CLAUDE.md: missing (the starter kit writes it today)" && /writes the file as the starter kit writes it/.test(mendOf(missing)) && !/the core's part between its marks/.test(mendOf(missing)),
  "a rule file that is not there is told so, its mend writing the file", `${found.join("\n")}\n${mendOf(missing)}`);
fs.writeFileSync(loneAt("CLAUDE.md"), `${mark}\n${mark}\n@AGENTS.md\n@core/tools/claude.md\n<!-- The core's part ends. -->\n`);
found = differences(project(lone), fresh(project(lone)));
const doubled = found.find(d => d.startsWith("CLAUDE.md:"));
ok(found.length === 1 && doubled.startsWith("CLAUDE.md: the core's part cannot be told apart (its marks stand more than once or apart") && /^keep one pair of the core's marks, the opening mark first/.test(mendOf(doubled)) && /, then run the copy's `scripts\/converge\.mjs --write`/.test(mendOf(doubled)),
  "the core's marks doubled are told so, the mend saying to keep one pair before the one process is run again (it leaves such a file as it is)", `${found.join("\n")}\n${mendOf(doubled)}`);
// (no marks, two runs of the kit's imports: the same cause, the same line; a declared file with doubled marks says to keep one pair before it says to take the declaration out)
fs.writeFileSync(loneAt("CLAUDE.md"), "@AGENTS.md\n\nown words\n\n@core/tools/claude.md\n");
found = differences(project(lone), fresh(project(lone)));
ok(found.length === 1 && found[0].startsWith("CLAUDE.md: the core's part cannot be told apart"), "no marks and two runs of the kit's imports are told apart the same way", found.join("\n"));
const own = kit("a-declaring-npm-project", { packages: "." }, { held: false });
fs.writeFileSync(path.join(own, "CLAUDE.md"), `${mark}\n${mark}\n@AGENTS.md\n<!-- The core's part ends. -->\n`);
declare(own, '"CLAUDE.md": its own first lines.');
found = differences(project(own), fresh(project(own)));
const both = mendOf(found.find(d => d.startsWith("CLAUDE.md: declared")));
ok(found.length === 1 && /^keep one pair of the core's marks[^]*, then take the declaration of CLAUDE\.md out[^]*, then run the copy's/.test(both),
  "a declared rule file whose marks are doubled is told to keep one pair, then to take the declaration out, then to run the one process", `${found.join("\n")}\n${both}`);

// (the report: the mend of each line that has one, said once, with what the process also writes)
const said = freshReport([doubled]);
ok(said.includes(`${doubled}. Mend: keep one pair`) && /rewrites or takes out every other file of the core's that differs from the kit's, workflows and settings among them/.test(said) && /floor rule 3's two security reviews/.test(said),
  "the report gives a rule file's line its mend, the one process alone, saying that it also rewrites the other files of the core's and what that asks", said);
ok(freshReport(["docs/threat-model.md: missing (the starter kit writes it today)"]).split("\n")[1] === "- docs/threat-model.md: missing (the starter kit writes it today)",
  "a line with no mend of its own is printed as it is, to be made as the kit writes it or declared");

// ---- a project that lost its hooks' settings or its signature check: listed, however little of it is left ----
const bare = kit("a-bare-npm-project", { packages: "." }, { held: false });
fs.writeFileSync(path.join(bare, "package-lock.json"), "{}\n");
fs.writeFileSync(path.join(bare, ".claude/settings.json"), '{"permissions": {}, "hooks": {}}\n');
fs.rmSync(path.join(bare, ".github/workflows/signatures.yml"));
found = differences(project(bare), fresh(project(bare)));
ok(found.some(d => d.startsWith(".claude/settings.json: lacks") && d.includes("Edit(//**/.git/**)")) && found.includes(".github/workflows/signatures.yml: missing (the starter kit writes it today)"),
  "hooks' settings emptied, and a signature check lost from an npm project, are listed (its packages read from its lock file too)", found.join("\n"));

// ---- the configs the kit writes beside its templates, and a workflow the core's reader cannot read ----
const plainProject = kit("a-plain-project", {});
fs.rmSync(path.join(plainProject, "checks/sizes.json"));
fs.writeFileSync(path.join(plainProject, "checks/copies-baseline.json"), "{}\n");
found = differences(project(plainProject), fresh(project(plainProject)));
ok(found.includes("checks/sizes.json: missing (the starter kit writes it today)") && found.some(d => d.startsWith("checks/copies-baseline.json: lacks the key \"windows\"")) && found.length === 2,
  "a config the kit writes beside its templates, missing or lacking a key, is listed", found.join("\n"));
// (the list of what holds the project's own rules, which the kit writes too: #1095, point 6)
const holders = path.join(plainProject, "checks/holders.json"), heldList = fs.readFileSync(holders, "utf8");
fs.rmSync(holders);
found = differences(project(plainProject), fresh(project(plainProject)));
const lost = found.includes("checks/holders.json: missing (the starter kit writes it today)");
fs.writeFileSync(holders, '{ "about": {} }\n');
found = differences(project(plainProject), fresh(project(plainProject)));
ok(lost && found.includes('checks/holders.json: lacks the key "holders"'), "the list of what holds the project's own rules, missing or lacking its key, is listed", found.join("\n"));
fs.writeFileSync(holders, heldList);
// (a game's previews and the versions check, read from the project's calls to the core's preview.yml and versions.yml,
// the build and the config's path taken from them, and compared with what the kit writes for them: #1095, point 6)
const base = differences(project(plainProject), fresh(project(plainProject))).join("\n");
const callsTo = { preview: path.join(plainProject, ".github/workflows/preview.yml"), versions: path.join(plainProject, ".github/workflows/versions.yml") };
fs.writeFileSync(callsTo.preview, `on:\n  workflow_run:\n    workflows: ["Build (web)"]\njobs:\n  preview:\n    uses: ${CORE}/.github/workflows/preview.yml@${"a".repeat(40)}\n`);
fs.writeFileSync(callsTo.versions, `on:\n  workflow_dispatch:\njobs:\n  versions:\n    uses: ${CORE}/.github/workflows/versions.yml@${"a".repeat(40)}\n    with:\n      config: tools/versions.json\n`);
const read = kind(project(plainProject)).o;
const kitted = Object.fromEntries(fresh(project(plainProject)).filter(([to]) => [...Object.values(callsTo), path.join(plainProject, "tools/versions.json")].includes(path.join(plainProject, to))));
found = differences(project(plainProject), fresh(project(plainProject)));
ok(read.pages === "Build (web)" && read.versions === "tools/versions.json" && found.includes("tools/versions.json: missing (the starter kit writes it today)") && found.some(d => d.startsWith(".github/workflows/preview.yml: lacks") && d.includes("pull-requests: write")) && found.some(d => d.startsWith(".github/workflows/versions.yml: lacks") && d.includes("issues: write")),
  "a project that calls the core's preview.yml or versions.yml is read as one, its build and config taken from the call, and a line of the kit's its call lacks, or the config it names, is listed", found.join("\n"));
for (const [to, text] of Object.entries(kitted)) { fs.mkdirSync(path.dirname(path.join(plainProject, to)), { recursive: true }); fs.writeFileSync(path.join(plainProject, to), text); }
fs.writeFileSync(path.join(plainProject, "tools/versions.json"), '{ "about": "" }\n');
found = differences(project(plainProject), fresh(project(plainProject)));
ok(found.includes('tools/versions.json: lacks the key "entries"'), "the versions config lacking the key its check reads is listed", found.join("\n"));
fs.writeFileSync(path.join(plainProject, "tools/versions.json"), '{ "entries": [{ "own": true }] }\n');
found = differences(project(plainProject), fresh(project(plainProject)));
ok(Object.keys(kitted).length === 3 && found.join("\n") === base && kitted[".github/workflows/versions.yml"].includes("config: tools/versions.json"), "and once it holds what the kit writes for them, nothing more is listed", found.join("\n"));
for (const f of [...Object.values(callsTo), path.join(plainProject, "tools")]) fs.rmSync(f, { recursive: true });
ok(differences(project(plainProject), fresh(project(plainProject))).join("\n") === base && kind(project(plainProject)).o.pages === undefined, "a project that calls neither is asked for neither");
const secWorkflow = path.join(plainProject, ".github/workflows/security-review.yml");
fs.writeFileSync(secWorkflow, fs.readFileSync(secWorkflow, "utf8").replace(/^jobs:/m, "env: [SAMPLE\n\njobs:"));
// (the copies baseline as the kit writes it, with its list: its step reads that file alone, never a workflow)
fs.writeFileSync(path.join(plainProject, "checks/copies-baseline.json"), '{ "windows": {}, "values": {} }\n');
const unread = notDone(plainProject);
const unreadSec = unread.find(m => m.lead.endsWith("the security review shown on every pull request"));
ok(unreadSec?.mend.includes("could not read the project") && unreadSec.mend.includes("security-review.yml") && unread.every(m => m.mend.includes("could not read the project")),
  "a workflow the core's reader cannot read, a flow sequence never closed, is reported as not read, never as a call that is missing or a step done", report(unread));

// ---- a path a project's own file names is read only inside the project ----
fs.writeFileSync(path.join(plainProject, "checks/copies.json"), JSON.stringify({ baseline: "../a-game/checks/copies-baseline.json", code: [], prose: [], proseFromSecurity: true }));
found = differences(project(plainProject), fresh(project(plainProject)));
ok(found.some(d => d.startsWith("the copies check's baseline not compared: ") && d.includes("../a-game/checks/copies-baseline.json, outside the project")) && !found.some(d => d.startsWith("../")) && project(plainProject).read("../a-game/AGENTS.md") === null,
  "a path that leads out of the project is said not compared, never read as another folder's file", found.join("\n"));

// ---- what the steps read is a regular file of the project's own, of a size a rule file or config keeps to (#362, #423):
// a link (in or out), a folder link that leads out or stays in and a file past the size read as missing, and the last
// is named in the report (a link to a folder in place of /dev/zero, which a mutant that drops the guard would read
// without end: #636; and a link to /dev/null, which reads empty at once) ----
{
  const dir = path.join(tmp, "links"), outside = path.join(tmp, "outside");
  fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: dir });
  fs.writeFileSync(path.join(dir, "AGENTS.md"), "# own\n");
  fs.writeFileSync(path.join(outside, "secret.md"), "outside\n");
  fs.writeFileSync(path.join(dir, "docs/big.md"), "x".repeat(READ_MOST + 1));
  const linked = [];
  // (and git's own folder and a file it ignores, a person's own, read neither by a link nor by name)
  fs.writeFileSync(path.join(dir, ".gitignore"), ".env\n");
  fs.writeFileSync(path.join(dir, ".env"), "# a person's own\n");
  for (const [at, to, type] of [["in.md", "AGENTS.md", "file"], ["gitcfg.md", ".git/config", "file"], ["env.md", ".env", "file"], ["out.md", path.join(outside, "secret.md"), "file"], ["far", outside, "dir"], ["folder.md", "docs", "dir"], ...(process.platform === "win32" ? [] : [["null.md", "/dev/null", "file"]])]) {
    try { fs.symlinkSync(to, path.join(dir, at), type); linked.push(at); } catch { /* (a system that makes no link here: that case is not run) */ }
  }
  execFileSync("git", ["add", "-A"], { cwd: dir });
  const p = project(dir);
  // (each part named, so that a system where one differs says which; a path through a file is no folder anywhere, and
  // Windows says there is nothing there, where others say it is no folder: neither is handed on)
  const parts = {
    own: p.read("AGENTS.md") === "# own\n",
    "links out or to a folder": linked.filter(at => at !== "in.md").every(at => p.read(at === "far" ? "far/secret.md" : at) === null),
    "a folder and a file past the size": p.read("docs") === null && p.read("docs/big.md") === null,
    "a link to a file of its own": !linked.includes("in.md") || p.read("in.md") === "# own\n",
    "git's own and an ignored file, by name": p.read(".env") === null && p.read(".git/config") === null,
    "safe: its own, nothing there, not the big file": p.safe("AGENTS.md") && p.safe("nothing-here.md") && !p.safe("docs/big.md"),
    "safe: a path through a file never throws": typeof p.safe("AGENTS.md/x") === "boolean" && (process.platform === "win32" || !p.safe("AGENTS.md/x")),
    "safe: no link out or to a folder": linked.filter(at => at !== "in.md" && at !== "far").every(at => !p.safe(at)),
  };
  const reads = Object.values(parts).every(Boolean);
  const said = report(Object.assign([], { unread: p.unread }));
  ok(reads && p.unread.join() === "docs/big.md" && said.includes(`Left unread, each past ${READ_MOST} bytes`) && said.includes("`docs/big.md`"),
    `the steps read a regular file of the project's own and nothing else: a link to one reads as it, a link out or to a folder (${linked.join(", ") || "none made here"}), a folder and a file past the size read as missing, the last named in the report`, `${said}\n${Object.entries(parts).filter(([, v]) => !v).map(([k]) => `not so: ${k}`).join("\n")}`);
  // (the size marks' step never hands the reading-size check a file the reader would not read: a tracked link to a
  // folder among the files its marks name is reported as not read, at once; a folder in place of /dev/zero, which a
  // mutant that drops the guard would read without end: #636)
  if (process.platform !== "win32") {
    const kitDir = dirs["an-npm-project"], agents = path.join(kitDir, "AGENTS.md"), was = fs.readFileSync(agents);
    const step = STEPS.filter(x => x.lead === "14 November 2026, the size marks' total counts the project's own files");
    // (a link to a folder, and one to /dev/null, a device outside the project that reads empty at once: both are refused, whichever guard refuses them)
    for (const to of ["docs", "/dev/null"]) {
      fs.rmSync(agents);
      fs.symlinkSync(to, agents);
      const said2 = notDone(kitDir, step);
      fs.rmSync(agents);
      fs.writeFileSync(agents, was);
      ok(said2.length === 1 && /names `AGENTS\.md`, which is no regular file of the project's own/.test(said2[0].mend), `the size marks' step hands the reading-size check no file the reader would not read (a link to ${to}), and says which`, said2[0]?.mend);
    }
  }
}

// ---- a NuGet project set up at its root, its project file nested; a difference declared: neither is a difference ----
const rootNuget = kit("a-root-nuget-project", { nuget: ".", private: true });
fs.mkdirSync(path.join(rootNuget, "src/App"), { recursive: true });
fs.writeFileSync(path.join(rootNuget, "src/App/App.csproj"), "<Project Sdk=\"Microsoft.NET.Sdk\" />\n");
ok(kind(project(rootNuget)).o.nuget === ".", "a NuGet project whose Dependabot directory is the root reads as one set up at its root", kind(project(rootNuget)).o.nuget);
declare(rootNuget, '"AGENTS.md": its own way of starting a task, on the owner\'s word.');
found = differences(project(rootNuget), fresh(project(rootNuget)));
ok(!found.length, "a manifest whose \"Differences\" declares something, in place of the kit's \"None.\", is no difference", found.join("\n"));

// ---- the wording an earlier kit wrote and the kit has left: listed where the project still holds it ----
const older = path.join(tmp, "older", "setup", "template");
fs.cpSync(path.join(root, TEMPLATES), older, { recursive: true });
const LEFT = "Every builder reads the old way of starting a task, which the core has since left.";
// (in a whole file of the core's, and in the core's part of a rule file, where the earlier part holds one import more: that
// one still held; the earlier kit's words outside the part, and in the manifest, are the project's)
const OLD_IMPORT = "@core/roles/shared/old-way.md\n";
const inPart = t => t.replace("<!-- The core's part ends. -->", `${OLD_IMPORT}<!-- The core's part ends. -->`);
const asEarlier = (at, edit) => { const was = fs.readFileSync(at, "utf8"), now = edit(was); ok(now !== was, `${path.relative(tmp, at)} is written as the earlier kit wrote it`); fs.writeFileSync(at, now); };
const earlier = to => [
  [to("AGENTS.md"), t => inPart(t).replace("## Commands", `${LEFT}\n\n## Commands`)],
  [to("bug_report"), t => t.replace("**Where**", `${LEFT}\n\n**Where**`)],
  [to("core-manifest.md"), t => t.replace("| *large file* |", "| *old slot* | gone |\n| *large file* |")],
];
for (const [at, edit] of earlier(f => path.join(older, f === "bug_report" ? "issue-bug.md.tmpl" : `${f}.tmpl`))) asEarlier(at, edit);
const another = kit("another-npm-project", { packages: "." }, { held: false });
const p0 = project(another), olderKit = fresh(p0, older);
ok(olderKit.length > 0 && !differences(p0, fresh(p0), [olderKit]).length, "an earlier kit whose wording the project does not hold adds no difference");
for (const [at, edit] of earlier(f => path.join(another, f === "bug_report" ? ".github/ISSUE_TEMPLATE/bug_report.md" : f))) asEarlier(at, edit);
const p1 = project(another);
found = differences(p1, fresh(p1), [olderKit, olderKit]);
ok(found.length === 2 && found.some(d => d.startsWith(".github/ISSUE_TEMPLATE/bug_report.md: still holds the paragraph \"Every builder reads") && d.includes("no longer writes"))
  && found.some(d => d.startsWith("AGENTS.md: still holds the line \"@core/roles/shared/old-way.md\"") && d.includes("no longer writes")) && !found.some(d => d.includes("Every builder reads") && d.startsWith("AGENTS.md") || d.startsWith("core-manifest.md")),
  "what an earlier kit wrote and the kit no longer writes, still in a file or part of the core's, is listed once; in the project's own words, not at all", found.join("\n"));
ok(!fresh(p1, path.join(tmp, "nowhere")).length, "an earlier copy with no starter kit gives no kit to compare");
fs.rmSync(path.join(older, "choices.md.tmpl"));
const lacks = fresh(p1, older);
ok(lacks.length === olderKit.length - 1 && !lacks.some(([to]) => to === "docs/choices.md") && differences(p1, fresh(p1), [lacks]).length === 2,
  "an earlier kit that lacks a template added since still gives its other files to compare", lacks.map(([to]) => to).join());

// ---- a paragraph or line the kit rewords past where its label is cut: one line that shows what differs (#1265, point 2) ----
const reworded = path.join(tmp, "reworded", "setup", "template");
fs.cpSync(path.join(root, TEMPLATES), reworded, { recursive: true });
const NOW_WORDS = "any other tool: open each file named):", OLD_WORDS = "any other tool: open each file, by name,):";
const NOW_LINE = "(core/tasks/updates.md)", OLD_LINE = "(core/tasks/updates.md, point 2)";
const reword = (at, from, to) => { const was = fs.readFileSync(at, "utf8"), now = was.replaceAll(from, to); ok(now !== was, `${path.basename(at)} is reworded as the earlier kit wrote it`); fs.writeFileSync(at, now); };
reword(path.join(reworded, "AGENTS.md.tmpl"), NOW_WORDS, OLD_WORDS);
for (const f of fs.readdirSync(reworded).filter(n => /^dependabot.*\.tmpl$/.test(n))) reword(path.join(reworded, f), NOW_LINE, OLD_LINE);
const third = kit("a-third-npm-project", { packages: "." }, { held: false });
reword(path.join(third, "AGENTS.md"), NOW_WORDS, OLD_WORDS);
reword(path.join(third, ".github/dependabot.yml"), NOW_LINE, OLD_LINE);
const p3 = project(third);
found = differences(p3, fresh(p3), [fresh(p3, reworded)]);
const differs = file => found.filter(d => d.startsWith(`${file}:`));
const [line] = differs(".github/dependabot.yml");
ok(found.length === 1 && /^\.github\/dependabot\.yml: differs in the line "update-types/.test(line) && line.includes("updates.md, point 2)") && line.includes("updates.md)"),
  "a line an earlier kit wrote, reworded past where a label is cut, gives one line showing the words that differ; outside the core's part of AGENTS.md, it is the project's", found.join("\n"));

done("steps-fresh");
