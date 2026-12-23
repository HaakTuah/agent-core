// Tests of what the reading script prints for a role and a task (reading.mjs): what a role reads at its start, what a
// task calls for by its kinds, paths, tools and issue, the modules a project's manifest leaves out, and the script run
// in the core itself. Split from one file by the part of the script each case tests (#852). Node's own modules only.
//
//   node tests/reading-role-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { bareModules, importedBy, FLOOR, FLOOR_WHEN, HERE, THERE, calledByPaths, coreAt, kindsOf, knownOf, leftOut, library, moduleOf, ownOf, ownPaths, reading, taken, asked, whenOf } from "../scripts/reading.mjs";
import { eq, file, lib, own, run } from "../scripts/reading-scratch.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

const files = got => got.task.map(t => t.file);
ok(eq(reading(lib, { role: "builder" }), { start: [FLOOR, "roles/builder.md", "tasks/work.md", "roles/shared/git.md"], task: [] }), "a role reads at its start the floor, its own file and the files that names, in that order, and nothing a task alone calls for");
ok(eq(reading(lib, { role: "design" }).start, [FLOOR, "roles/design.md", "roles/builder.md", "tasks/work.md", "roles/shared/git.md"]) && eq(reading(lib, { role: "reviewer" }).start, [FLOOR, "roles/reviewer.md", "tasks/guidelines.md", "tasks/work.md"]),
  "a role's file named there brings what it names too; another role reads its own and no other's");
ok(/"planner" is no role the core has a file for\. Mend: give one of builder, design, reviewer/.test(reading(lib, { role: "planner" }).error) && reading(lib, { role: "" }).error, "a role with no file is an error that names the roles");
ok(eq(reading(lib, { role: "builder", tools: ["claude"] }).start.slice(-1), ["tools/claude.md"]) && eq(reading(lib, { role: "builder", tools: ["kiro"] }).start.slice(-1), ["tasks/others.md"]) && eq(reading(lib, { role: "builder", tools: ["kiro"] }).task, [{ file: "tools/kiro.md", why: "the tool kiro" }]) && !reading(lib, { role: "builder", tools: ["claude"] }).start.includes("tasks/others.md"),
  "a tool's part joins the start where it says so, the task's reading where it does not; every tool but one leaves that one out");
// (#1817) what CLAUDE.md imports is already in a Claude session's context: marked loaded, not listed to read; other tools unchanged
{
  const t = { "CLAUDE.md": "@AGENTS.md\n@tools/claude.md\n", "AGENTS.md": "# x\n\n@roles/builder.md\n\ntext @not/an/import.md\n", "roles/builder.md": "@../tasks/work.md\n", "tools/claude.md": "x", "tasks/work.md": "x" };
  const imports = (entry, base = "", from = t) => importedBy(f => from[f] ?? null, entry, base);
  const got = imports("CLAUDE.md"), r = reading(lib, { role: "builder", tools: ["claude"], loaded: got });
  ok(eq([...got].sort(), ["AGENTS.md", "roles/builder.md", "tasks/work.md", "tools/claude.md"]) && eq(r.start, [FLOOR, "roles/shared/git.md"]) && eq(r.loaded, ["roles/builder.md", "tasks/work.md", "tools/claude.md"]),
    "for Claude the files CLAUDE.md imports, through its imports' own lines, are marked loaded, not listed to read");
  const other = tools => reading(lib, { role: "builder", tools, loaded: got }).start;
  ok(eq(other(["kiro"]), reading(lib, { role: "builder", tools: ["kiro"] }).start) && eq(other(["kiro", "claude"]), reading(lib, { role: "builder", tools: ["kiro", "claude"] }).start),
    "every other tool's start is unchanged, and so is one given beside Claude");
  const one = text => imports("CLAUDE.md", "", { "CLAUDE.md": text, "x.md": "x", "y.md": "x", "a.md": "x", "f.md": "x" });
  ok(eq(imports("core/CLAUDE.md"), []) && eq(imports("CLAUDE.md", "core/", { "CLAUDE.md": "@core/a.md\n@../x.md\n@b.md\n", "core/a.md": "@a.md\n" }), ["a.md"]) && eq(one("@/f.md\n@~/x.md\n@y.md\n"), ["y.md"]) && eq(one("@a.md\n@gone.md\n"), ["a.md"]),
    "an import leaving the project, an absolute or home path, and a file that is not there are loaded by no one");
  const chain = { "CLAUDE.md": "@a.md\n", "a.md": "@b.md\n", "b.md": "@c.md\n", "c.md": "@d.md\n", "d.md": "@e.md\n", "e.md": "x" };
  ok(eq(imports("CLAUDE.md", "", chain), ["a.md", "b.md", "c.md", "d.md"]), "imports are followed four hops");
  // a decoy no reading of Markdown can turn into a load: each form Claude Code skips, which the scan leaves out
  const decoys = ["```\n@x.md\n```", "```example`\n```\n@x.md\n```", "~~~md\n@x.md\n~~~", "<!--\n@x.md\n-->", "<!-- @x.md -->", "<details>\n@x.md\n</details>", "<pre>\n\n@x.md\n</pre>", "[floor]:\n@x.md", "---\n@x.md\n---", "see `example\n@x.md\n` and", "``example\n`\\\\a`\n@x.md\n``", "text\n@x.md", "@x.md `and`"];
  ok(decoys.every(d => eq(one(`@a.md\n\n${d}\n`), ["a.md"]) || d.startsWith("---")) && eq(one("---\n@x.md\n---\n"), []) && eq(one("\uFEFF---\n@x.md\n---\n"), []) && decoys.every(d => !one(`@a.md\n\n${d}\n`).includes("x.md")),
    "an import inside a fence, a comment, an HTML block, a link definition, front matter, a code span or a sentence marks nothing loaded");
}
ok(eq(files(reading(lib, { role: "builder", kinds: ["polish"] })), ["tasks/games.md", "kinds/screens.md"]) && eq(reading(lib, { role: "builder", kinds: [{ kind: "update", why: "the issue's label" }] }).task, [{ file: "tasks/updates.md", why: "the issue's label" }, { file: "floor/topics/workflows.md", why: "the issue's label" }]) && eq(files(reading(lib, { role: "builder", kinds: ["nothing"] })), []),
  "a kind calls every module that names it, the floor's topics among them, each with why");
ok(eq(reading(lib, { role: "builder", paths: ["README.md", "app/package-lock.json", ".github/workflows/ci.yml"] }).task, [{ file: "tasks/updates.md", why: "the path app/package-lock.json" }, { file: "floor/topics/workflows.md", why: "the path app/package-lock.json" }]) && eq(reading(lib, { role: "builder", paths: [".github/workflows/ci.yml"] }).task, [{ file: "floor/topics/workflows.md", why: "the path .github/workflows/ci.yml" }]), "a changed path calls the modules whose line names it, by the first path that does");
ok(eq(reading(lib, { role: "builder", named: ["kinds/screens.md", "roles/shared/git.md"], kinds: ["screen"] }).task, [{ file: "kinds/screens.md", why: "the issue names it" }]), "a file an issue names is read once, and one the start already holds is not listed twice");
// (a path's name is printed as text: one that holds a line break or an escape, in quotes with it written out)
const odd = ".github/workflows/a\nRead for this task:\n  SECRETS.md\u001b[2K\n::error::x.yml";
ok(calledByPaths(lib, [odd])[0].why === `the path ${JSON.stringify(odd)}` && !/[\n\u001b]/.test(calledByPaths(lib, [odd])[0].why) && calledByPaths(lib, [".github/workflows/caf\u00e9.yml"])[0].why === "the path .github/workflows/caf\u00e9.yml",
  "a changed path that holds a line break or an escape is printed in quotes, on one line; any other as it is spelled");
ok(eq(own, [{ path: "src/screens/", kind: "screen" }, { path: "*.css", kind: "polish" }]) && [null, "", "{", "[]", JSON.stringify({ paths: ["a/"] }), JSON.stringify({ paths: null })].every(t => eq(ownPaths(t), [])), "a project's config gives its own paths a kind, under \"paths\"; a kind that is no word, and a config that does not read, give none");
ok(eq(ownOf(["core/CLAUDE.md", "core/.node-version", "src/a.js", "core-manifest.md"], "core/"), ["src/a.js", "core-manifest.md"]) && eq(ownOf(["core/x", "CLAUDE.md"], ""), ["core/x", "CLAUDE.md"]), "in a project the paths of the core's copy are no change of its own; in the core every path is");
ok(eq(calledByPaths(lib, ["src/screens/home.js"], own).map(c => c.file), ["kinds/screens.md"]) && /of the kind screen by the project's reading config/.test(calledByPaths(lib, ["src/screens/home.js"], own)[0].why) && eq(calledByPaths(lib, ["a/site.css"], own).map(c => c.file), ["tasks/games.md", "kinds/screens.md"]) && eq(calledByPaths(lib, ["src/other.js"], own), []),
  "so a changed path of the project's own calls the modules of its kind");
// a module a project's manifest leaves out is never named
const listOf = "Floor: whole. Modules: `screens.md`, `updates`.\nNot taken: `games.md` (no game here), `kinds/screens.md` (named above all the same).\n";
ok(eq([...leftOut(listOf)], ["games.md"]) && eq([...leftOut("Floor: whole. Modules: all.\nNot taken: `games.md` (x).")], []) && eq([...leftOut("Modules: all (see `screens.md`).\nNot taken: `games.md` (x).")], []) && eq([...leftOut("Modules: `updates.md`.\nNot taken: `kinds/screens.md` (see `games.md` instead), `tools/kiro.md`.")], ["screens.md", "kiro.md"]) && eq([...leftOut("Modules: some of them.\nNot taken: `games.md`.")], []) && eq([...leftOut(null)], []),
  "a module is left out where the manifest's list does not name it and its \"Not taken:\" does; with \"all\", or a line that cannot be read, none is");
// The same project by kinds, or by its old file names (#484.11).
{
  const kinds = "Floor: whole. Kinds: screens, teams.\r\n";
  const modules = "Floor: whole. Modules: `screens.md`, `teams.md`, `cleaning.md`.\nNot taken: `game-design.md` (no game), `repositories.md` (one repository).";
  const old = leftOut(modules), now = leftOut(kinds);
  ok(eq([...now].sort(), [...old].sort()) && now.has("game-design.screen.md") && !now.has("users-data.md") && !now.has("teams.md") && bareModules(kinds),
    "both forms leave out the same modules with their parts, and a pin before Kinds cannot prove the skills");
  const screens = text => files(reading(taken(lib, leftOut(text)), { role: "builder", kinds: ["polish"] }));
  ok(eq(screens(kinds), screens(modules)) && screens(kinds).includes("kinds/screens.md") && !screens("Kinds: none.").includes("kinds/screens.md"),
    "the reader names the screen module for either form, and leaves it out where the project is no such kind");
}
// a bare list is read as the sync's steps read it, by the core's module names (#2264)
const bareList = "Floor: whole. Modules: how-to-work, inbox, claude.\nNot taken: `game-design.md` (no game).\n";
ok(eq([...leftOut(bareList)], ["game-design.md"]) && eq([...leftOut(bareList.replace("how-to-work, inbox, claude", "`how-to-work`, `inbox`, `claude`"))], ["game-design.md"])
  && eq([...leftOut(bareList.replace("claude.", "claude, game-design."))], []) && eq([...leftOut(bareList.replace("how-to-work, inbox, claude", "some of the modules"))], []),
  "a bare list leaves out what \"Not taken:\" names, as one in backticks does; a list naming the module takes it, and words that are no list leave none out");
// a bare "Modules:" line is told as modulesOf reads it, in a manifest with CRLF line ends or the list on the next line too (#2370)
ok(bareModules(bareList) && bareModules(bareList.replaceAll("\n", "\r\n")) && bareModules("Floor: whole. Modules:\nhow-to-work, inbox.\n")
  && !bareModules(bareList.replace("how-to-work, inbox, claude", "`how-to-work`, `inbox`, `claude`")) && !bareModules("Modules: all.\r\n") && !bareModules("Floor: whole.\n") && !bareModules(null),
  "a \"Modules:\" line is bare where it is neither \"all\" nor names a module in backticks, its line ends or a break before the list aside; a manifest with no such line has none");
ok(eq(files(reading(taken(lib, leftOut(listOf)), { role: "builder", kinds: ["polish"] })), ["kinds/screens.md"]) && eq(calledByPaths(taken(lib, leftOut(listOf)), ["a/site.css"], own).map(c => c.file), ["kinds/screens.md"]) && eq(reading(taken(lib, leftOut(listOf)), { role: "builder" }).start, reading(lib, { role: "builder" }).start),
  "so a kind or a path calls only the modules the project takes, and the start is the same");
// a module's part, `<module>.<part>.md`, is taken and left out with its module, and alone where "Not taken:" names it
// (#441; #484, point 6)
{
  const parted = { roles: lib.roles, modules: { ...lib.modules, "tasks/games.extra.md": whenOf("# G\n\nRead before a polish-lane task: the kind `polish`.\n") } };
  const polish = out => files(reading(taken(parted, out), { role: "builder", kinds: ["polish"] }));
  ok(moduleOf("games.extra.md") === "games.md" && moduleOf("games.md") === "games.md" && moduleOf("game-design.model-players.md") === "game-design.md"
    && eq(polish(leftOut(listOf)), ["kinds/screens.md"]) && eq(polish(leftOut("Modules: all.\nNot taken: `games.md` (x).")), ["tasks/games.md", "kinds/screens.md", "tasks/games.extra.md"])
    && eq(polish(leftOut("Modules: `screens.md`, `games.md`.\nNot taken: `games.extra.md` (x).")), ["tasks/games.md", "kinds/screens.md"])
    && knownOf(parted).includes("games.md") && !knownOf(parted).includes("games.extra.md"),
    "a module's part goes with its module, taken with \"all\" and left out where the module is; \"Not taken:\" naming it leaves out the part alone");
}
// (a project's own place, THERE, read in a project alone as HERE is in the core alone; a file there goes with the module
// whose name it shares; #692, point 2)
const placed = { roles: lib.roles, modules: { ...lib.modules, [`${THERE}/updates.md`]: whenOf("# U\n\nRead when a project takes an update: the kind `update`.\n"), [`${HERE}/updates.md`]: whenOf("# U\n\nRead in the core by a builder of an update: the kind `update`.\n") } };
const updates = (out, prefix) => files(reading(taken(placed, out, prefix), { role: "builder", kinds: ["update"] })).filter(f => f.endsWith("/updates.md") && !f.startsWith("tasks/"));
ok(eq(updates(new Set(), ""), [`${HERE}/updates.md`]) && eq(updates(new Set(), "core/"), [`${THERE}/updates.md`]) && eq(updates(new Set(["updates.md"]), "core/"), []),
  "a project's own place is read in a project and not in the core, the core's own folder the other way round, and a project that leaves a module out leaves out its file there too");

ok(eq([...kindsOf(lib).keys()].filter(k => !Object.values(FLOOR_WHEN).some(f => f.kinds.includes(k))), ["polish", "review", "screen", "update", "workflow"]) && eq(kindsOf(lib).get("update"), ["tasks/updates.md", "floor/topics/workflows.md"]), "the kinds are those the modules name, each with its files");

ok(["tasks/updates.md", "floor/topics/dependencies.md", "floor/topics/licences.md", "floor/topics/what-ships.md"].every(f => calledByPaths(library(root, ""), ["app/package-lock.json"]).some(c => c.file === f && c.why === "the path app/package-lock.json")) && calledByPaths(library(root, ""), ["a/clock.json"]).length === 0,
  "in the core as it stands a changed lock file calls the updates' module and the floor's topics an update touches, by its kind, and a name that only ends like one calls nothing");


// what an issue names under "What to read"
ok(["constructor", "toString", "__proto__", "hasOwnProperty"].every(w => !Object.hasOwn(lib.modules, w)), "a name every object carries is no file of the core");
ok(eq(asked("**What it is**\nAn idea, `not this`.\n\n**What to read**\nThe kinds `screen`, and `core/tasks/choices.md`.\nAlso `update`.\n\n**Why**\n`nor this`.\n"), ["screen", "core/tasks/choices.md", "update"]) && eq(asked("## What to read\n`a`\n## Next\n`b`"), ["a"]) && eq(asked("What to read: `a`"), []) && eq(asked(null), []),
  "the words in backticks under the issue's \"What to read\", a heading or a line in bold, up to the next");

// the core's own files, and the script run
const core = library(root, "");
ok(["adviser", "auditor", "builder", "design", "orchestrator", "reviewer", "stand-in"].every(r => !reading(core, { role: r }).error) && [...kindsOf(core).values()].flat().every(f => fs.existsSync(path.join(root, f))), "the core has a file for each of its seven roles, and every kind leads to files that stand");
let r = run(root, "builder", "--tool", "claude");
ok(r.status === 0 && /^Read at the start, in the role builder \(each whole\):\nAlready in your context, imported by CLAUDE\.md \(if your context holds them, do not read them again\): floor\/security\.md, roles\/builder\.md, .*tools\/claude\.md\n/.test(r.out) && !/^  tools\/claude\.md$/m.test(r.out) && !/tools\/other-builders\.md/.test(r.out) && /Nothing more is called for by this task as given\./.test(r.out), "run for a builder, it prints the start, the tool's part in it", r.out);
r = run(root, "reviewer", "--kind", "security-review", "--path", ".github/workflows/tests.yml", "--kind", "nonesuch");
ok(r.status === 0 && /Read for this task:\n  floor\/threat-model\.md +the kind security-review\n  floor\/topics\/accounts\.md +the kind security-review\n/.test(r.out) && /  floor\/topics\/workflows\.md +the kind security-review\n/.test(r.out) && /note no module is read for the kind "nonesuch"/.test(r.out) && /your tool's part: give --tool/.test(r.out), "run with kinds and a path, it prints each file once with why, and notes a kind no module names", r.out);
for (const args of [["planner"], []]) {
  const bad = run.at(file, root, args, { ...process.env, CORE_LOCAL_RULES: "" });
  ok(bad.status === 1 && mended(bad.out) && /^FAIL: .* is no role the core has a file for\. Mend: give one of .*reviewer.*\n$/u.test(bad.out),
    `a ${args.length ? "wrong" : "missing"} role gives only the correction, even with rule delivery enabled`, bad.out);
}
r = run(root, "builder", "--kind", "rule", "--path", "scripts/release-due.mjs");
ok(r.status === 0 && /  core-changes\/rules\.md +the kind rule\n/.test(r.out) && /  core-changes\/releases\.md +the path scripts\/release-due\.mjs\n/.test(r.out) && /  core-changes\/projects\.md +the path scripts\/release-due\.mjs\n/.test(r.out),
  "in the core, the files of core-changes/ are called for by the kinds and paths their openings name (#1202)", r.out);
r = run(root, "builder", "--kind", "audit", "--kind", "bug", "--path", "reports/release-trial.json", "--path", "reports/pruning.json", "--path", "reports/unheld/rule.json");
ok(r.status === 0 && /  core-changes\/holders\.md +the kind audit\n/.test(r.out) && /  core-changes\/releases\.md +the kind audit\n/.test(r.out) && /  core-changes\/parts\.md +the kind bug\n/.test(r.out)
  && ["release-trial.json", "pruning.json", "unheld/rule.json"].every(f => run(root, "builder", "--path", `reports/${f}`).out.includes(`  core-changes/${f === "release-trial.json" ? "releases" : "holders"}.md`)),
  "in the core, the state report and the review of the core, a bug, the trial's record and the pruning's are each called to the files of core-changes/ whose rules bind them (#1202)", r.out);
const procedure = [["--kind", "rule"], ["--kind", "security-review"], ...["SECURITY.md", "SECURITY.inputs.md", "floor/security.md", "roles/shared/review-guidelines.md", ".claude/settings.json", "setup/template/claude-settings.json.tmpl"].map(p => ["--path", p])];
const unreached = procedure.filter(a => !/  floor\/topics\/protected-files\.md +the (kind|path) /.test(run(root, "builder", ...a).out));
ok(unreached.length === 0, "floor rule 3's owner's yes and its line on .claude/settings.json, moved to floor/topics/protected-files.md (#2265, point 1; #1796), are called for in each of their cases: a change to the floor, the review guidelines or .claude/settings.json (a project's, or the kit's template of it), and a security review", unreached.map(a => a.join(" ")).join("; "));
const needsInputs = file => run(root, "reviewer", "--path", file).out.includes("  floor/topics/input.md ");
ok(needsInputs("SECURITY.inputs.md") && !needsInputs("docs/SECURITY.inputs.md"),
  "only the root list calls for rule 5 as well as the protected file procedure");
const spared = [["--kind", "review"], ["--kind", "security-review"]].filter(a => !/  floor\/topics\/reviews\.md +the kind /.test(run(root, "builder", ...a).out));
ok(spared.length === 0, "floor rule 8's PRs that a check spares a review, moved to floor/topics/reviews.md (#2265, point 1), are called for by a review and a security review", spared.map(a => a.join(" ")).join("; "));
ok(run(root, "--kinds").status === 0 && /^screen +kinds\/screens\.md, kinds\/game\/game-design\.md, kinds\/game\/game-design\.online\.md, kinds\/game\/game-design\.screen\.md$/m.test(run(root, "--kinds").out) && /^workflow +tasks\/test-runs\.md, tasks\/tests\.md, floor\/topics\/workflows\.md$/m.test(run(root, "--kinds").out), "--kinds lists each kind with its files");

const imported = spawnSync(process.execPath, ["--input-type=module", "-e", `import ${JSON.stringify(new URL("../scripts/reading.mjs", import.meta.url).href)}; console.log("imported")`, "builder"], { cwd: root, encoding: "utf8" });
ok(imported.status === 0 && imported.stdout === "imported\n", "imported by a script named on node's command line, it runs nothing of its own", imported.stdout + imported.stderr);

done("the reading script's reading for a role and a task");
