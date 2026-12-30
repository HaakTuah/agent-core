// Tests the manifest check (scripts/manifest-reads.mjs): on small texts made here, on a project staged with a
// copy of the core's own files, and on the core's own repository, where a slot's mark short of its part fails; in a
// project it only reports.
// Its tests workflow runs this on every pull request here. Node's own modules and git only.
//
//   node tests/manifest-reads-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import { constants } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIRM, factsOf, kindsOfProject, markGap, markGaps, modulesOf, moduleNames, notes, placed, placeOf, slotTable, toConfirm, toolSigns, toolsUsed, toPlace } from "../scripts/manifest-reads.mjs";
import { kindsLine, leftOut } from "../scripts/reading.mjs";
import { legacyManifest } from "../scripts/stage-helpers.mjs";
import step880, { proposal } from "../scripts/steps/880-the-kinds-of-a-project.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { mended } from "../scripts/mend.mjs";
import { parserLeftOut } from "../scripts/packages.mjs";
import { places, rewritten, writersGiven } from "../scripts/step-checks-modules.mjs";
import modules from "../scripts/steps/160-the-modules-a-project-takes.mjs";
import { writable } from "../scripts/step-writers.mjs";
import { REPORTS, writersAsked } from "../scripts/sync.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, more = "") => { count++; if (!cond) { failed++; console.error(`FAIL: ${what}${more ? `\n${more}` : ""}`); } };
const has = (list, part) => list.some(f => f.includes(part));

// the README's table and its marks (#481)
const README = rows => `# x\n\n## Slots\n\n| Slot | What the project fills in | Mark |\n| --- | --- | --- |\n${rows}\n\n## Next\n`;
const ROWS = "| *owner's account* | the login | read: the repository's own account (`scripts/a.mjs`) |\n| *follows* | `main` or `releases` | choice: left out, the releases |\n| *big file*, *tiny file* | a game's names | cannot be read: no script reads a game's names; left out, the module's own words |";
const stands = f => f === "scripts/a.mjs";
const table = slotTable(README(ROWS));
ok(table.size === 4 && table.get("tiny file").what === "a game's names" && table.get("follows").mark === "choice: left out, the releases", "the slots table is read, each with its mark, one row of several names shared", JSON.stringify([...table]));
ok(markGaps(README(ROWS), stands).length === 0, "each mark with its parts: no failure");
ok(markGap("read: the account (`scripts/a.mjs`, `.github/workflows/b.yml`)", f => true) === "" && markGap("choice: left out, none", stands) === "" && markGap("cannot be read: why; left out, none", stands) === "", "each of the three marks, whole, passes");
const gaps = markGaps(README(`${ROWS}\n| *pace* | the lines | none |\n| *dose* | a state | read: the baseline |\n| *large file* | a size | read: \`scripts/gone.mjs\` |\n| *report* | a place | choice: the description |\n| *audits* | a folder | cannot be read: left out, docs/ |\n| *milestone* | an issue | |`), stands);
const said = name => gaps.find(g => g.includes(`*${name}*`)) ?? "";
ok(gaps.length === 6 && /none of the three marks/.test(said("pace")) && /names no reader/.test(said("dose")) && /`scripts\/gone.mjs`, which the core does not hold/.test(said("large file")) && /no default/.test(said("report")) && /no reason/.test(said("audits")) && /none of the three marks/.test(said("milestone")), "a mark missing, a read with no reader or one gone, a choice with no default and a cannot-be-read with no reason each fail", gaps.join("\n"));
ok(gaps.every(g => mended(`FAIL: ${g}`)), "each failure says its mend");
ok(has(markGaps("# x\n\nno table\n", stands), "no \"## Slots\" table") && mended(`FAIL: ${markGaps("# x\n", stands)[0]}`), "a README with no table fails, saying its mend");
ok(markGap("read: `../etc/x.mjs`", f => !f.split("/").includes("..")) !== "", "a reader named outside the core is no reader");
ok(markGaps(README(ROWS).replace(/\n/g, "\r\n"), stands).length === 0, "line ends of Windows are read as Unix's");

// the manifest's modules
const MODULES = { "a.md": "x", "b.md": "y", "g.md": "z" };
const manifest = (modules, more = "") => `# Core manifest\n\nFloor: whole. Modules: ${modules}.\n${more}\n## Slots\n| Slot | Here |\n| --- | --- |\n\n## Differences\nNone.\n`;
const run = m => notes({ manifest: m, moduleTexts: MODULES });
ok(run(manifest("all")).length === 0, "all modules taken: no note, and no slot asked for a row");
let n = run(manifest("`a.md`, `b.md`, `g.md`"));
ok(n.length === 0, "a list naming every module: no note", n.join("\n"));
n = run(manifest("`a.md`, `b.md`"));
ok(n.length === 1 && has(n, "core/tasks/g.md is neither on") && has(n, "Not taken: `g.md` (<why"), "a module the list neither takes nor leaves out is named, with the line to add", n.join("\n"));
n = run(manifest("`a.md`, `b.md`", "Not taken: `g.md` (no game here).\n"));
ok(n.length === 0, "a module left out with its reason is no note", n.join("\n"));
n = run(manifest("`a.md`, `b.md`", "Not taken: `g.md`.\n"));
ok(n.length === 1 && has(n, "g.md is neither"), "a module left out with no reason is a note");
n = run(manifest("`a.md`, `zzz.md`, `b.md`, `g.md`"));
ok(n.length === 1 && has(n, "names zzz.md, which is no module"), "a name on the list that is no module is a note", n.join("\n"));
n = run(manifest("everything we like"));
ok(n.length >= 1 && has(n, "cannot be read"), "a Modules line neither all nor a list is a note, never a guess", n.join("\n"));
n = run(manifest("all").replace(/\n/g, "\r\n"));
ok(n.length === 0, `line ends of Windows are read as Unix's: ${n.join("; ")}`);
const m = modulesOf(manifest("`tasks/a.md`, `b`", "Not taken: `g.md` (no game; none).\n"));
ok(m.taken.has("a.md") && m.taken.has("b.md") && m.notTaken.get("g.md") === "no game; none", "names are read with or without the folder and the extension");

// The new and legacy forms select exactly the same modules (#484, point 11).
{
  const all = ["users-data.md", "codex.md", "tests.md", "game-design.md", "screens.md", "teams.md", "repositories.md"];
  const moduleTexts = Object.fromEntries(all.map(name => [name, ""]));
  const old = manifest("`users-data.md`, `codex.md`, `tests.md`, `screens.md`, `game-design.md`", "Not taken: `teams.md` (one writer), `repositories.md` (one repository).");
  const now = "Floor: whole. Kinds: screens, game.\r\n";
  const read = text => [...modulesOf(text, all).taken].sort().join();
  ok(read(now) === read(old) && !notes({ manifest: now, moduleTexts }).length && !toPlace(now, all, {}).length,
    "a game with screens gets the same modules in either form, and the new line has no missing module or confirmation");
  ok(read("Kinds: none.") === "codex.md,tests.md,users-data.md" && read("Kinds: game, screens, repositories, teams.") === [...all].sort().join(),
    "none still takes all general modules, and a project can name every kind");
  const broken = ["Kinds:", "Kinds: none, game.", "Kinds: screens, unknown.", "Kinds: game.\nKinds: teams.", "Kinds: __proto__."];
  ok(broken.every(text => !leftOut(text, all).size && has(notes({ manifest: text, moduleTexts }), "Kinds:")), "an unreadable line excludes nothing and the advisory names the mend");
  const held = `Core: ${CORE} at ${"a".repeat(40)}, copied whole under core/ (never edited here).`;
  const kinds = facts => kindsLine(kindsOfProject(facts));
  ok(kinds({ manifest: held, files: ["core/demo.html", "a/node_modules/app.tsx"], writers: 1 }) === "none" &&
    kinds({ manifest: held.replace("under core/", "under vendor/core/"), files: ["src/view.axaml"], game: true, writers: 2 }) === "screens, game, repositories, teams" &&
    kinds({ files: ["a.jsx"] }) === "screens", "read screen code outside the copy and dependencies, the copy's path and the host count, and take game only where given");
  const p = { manifest: old, files: ["a.html"] };
  ok(step880.check(p).includes("Kinds: screens, game.") && !proposal(p).write && !step880.check({ ...p, manifest: "Kinds: none." }),
    "the step reports the old choices, leaves a project's own words, and respects the owner's line even where a screen file stands");
  const below = legacyManifest("# Core manifest\n\n## Core\nFloor: whole. Kinds: none.\n");
  const moved = proposal({ manifest: below });
  ok(leftOut(below).has("game-design.md") && !moved.write && moved.mend.includes("before the first section"),
    "the old kit lines below a custom heading stay put where the new form would not be read");
  const legacy = manifest("all").replaceAll("\n", "\r\n");
  const full = proposal({ manifest: legacy }).write;
  ok(full === legacy.replace("Modules: all.", "Kinds: screens, game, repositories, teams.") && !proposal({ manifest: full }),
    "an old game's kit line is replaced exactly once and keeps Windows line ends");
  for (const name of ["users-data.md", "kiro.md", "game-design.online.md"]) {
    const text = manifest("`tests.md`, `game-design.md`", `Not taken: \`${name}\` (the owner's reason).`);
    const change = proposal({ manifest: text });
    ok(!change.write && change.mend.includes("Keep the old form") && change.mend.includes("--writers: game.") && leftOut(text).has(name), `the step leaves a project that excluded ${name} on its old form`);
  }
}

// the modules a list neither takes nor leaves out, placed from what is read exactly (#1094)
{
  const SHA = "a".repeat(40), GAME = ["computer players"];
  const kit = (list, more = "", core = `Core: ${CORE} at ${SHA}, copied whole under core/`) => `# Core manifest\n\n${core}\n\nFloor: whole. Modules: ${list}.\n${more}\n## Slots\n\n| Slot | Here |\n| --- | --- |\n| *progress file* | \`docs/PROGRESS.md\` |\n`;
  const game = text => text.replace("| *progress file*", "| *computer players* | `src/ai/` |\n| *progress file*");
  const facts = (text, files = []) => factsOf({ manifest: text, files, gameSlots: GAME });
  const plain = facts(kit("`a.md`"));
  const gameRow = "| *computer players* | `src/ai/` |";
  ok(facts(kit("all") + " " + gameRow).game && !facts(kit("all") + "    " + gameRow).game && !facts(kit("all") + `~~~\n${gameRow}\n~~~`).game,
    "an indented game's row counts, a code example does not");
  ok(facts(kit("all") + `  ${gameRow} <!-- game note | private -->`).game
    && !facts(kit("all") + gameRow.replace("computer players", "computer <!-- note -->players")).game,
    "a note outside the game row is ignored and one inside it cannot assemble the slot name");
  const example = "| Name | Example |\n| --- | --- |\n";
  ok(!facts(kit("all") + `\n${example}  ${gameRow}`).game && !facts(kit("all") + `\n- Example:\n  ${gameRow}`).game,
    "a second table or a list continuation under Slots gives no game choice");
  ok(!plain.game && plain.oneRepository === true && !plain.screen, "a project with no game's row, its copy whole under core/ and no screen's file reads so", JSON.stringify(plain));
  ok(facts(game(kit("`a.md`"))).game && facts(kit("`a.md`"), ["web/App.tsx"]).screen && !facts(kit("`a.md`"), ["src/a.ts"]).screen, "a game's row and a file a screen is made of are read");
  ok(facts(kit("`a.md`", "", `Core: ${CORE}, carried by lib/ under lib/core/`)).oneRepository === false && facts(kit("`a.md`", "", "Core: a line no reader knows")).oneRepository === null, "a library that carries the core reads as more than one repository, and a line in neither form as not read");
  ok(placeOf("game-design.md", plain).take === false && placeOf("game-design.md", { ...plain, game: true }).take === true && !placeOf("game-design.md", plain).choice, "a game's module is placed by the game's row, never asked");
  ok(placeOf("repositories.md", plain).take === false && placeOf("repositories.md", { ...plain, oneRepository: false }).take === true && placeOf("repositories.md", { ...plain, oneRepository: null }).choice === true, "the module of several repositories is placed by the Core line, and asked where it cannot be read");
  ok(placeOf("screens.md", { ...plain, screen: true }).take === true && placeOf("screens.md", plain).choice === true && placeOf("planning.md", plain).choice === true, "a screen's file takes the module of screens; with none, and for a module no fact decides, it is taken by choice and asked");
  // (a tool's module is placed by its folder, apart from the files the kit writes in every project; teams.md by who writes: #2265, point 2)
  const kitOnly = facts(kit("`a.md`"), [".kiro/steering/core.md", ".kiro/hooks/work-saved.json", ".agents/rules/core.md", ".kiro/skills/core-tasks-ways/SKILL.md", ".agents/skills/core-tasks-ways/SKILL.md"]);
  ok(kitOnly.tools.size === 0 && placeOf("kiro.md", kitOnly).take === false && !placeOf("kiro.md", kitOnly).choice && placeOf("copilot.md", kitOnly).take === false, "a project holding only the files the kit writes uses no tool: its tool modules are left out, never asked");
  const own = facts(kit("`a.md`"), [".kiro/specs/a.md", ".github/copilot-instructions.md", "GEMINI.md"]);
  ok(placeOf("kiro.md", own).take && placeOf("copilot.md", own).take && placeOf("antigravity.md", own).take && !placeOf("kiro.md", own).choice && [...facts(kit("`a.md`"), [".agents/skills/mine/SKILL.md"]).tools].join() === "antigravity.md", "a file of a tool's own folder takes its module, never asked");
  const toolsOf = files => [...facts(kit("`a.md`"), files).tools].join();
  ok(toolsOf(["pkg/.agent", "x.agents/a", "pkg/.agents-old/a", "app/GEMINI.md/a", "app/xGEMINI.md", "app/.github/hooks/h.json"]) === "",
    "a tool folder must be a whole folder, GEMINI.md a whole filename and Copilot's hooks at the root");
  ok(toolsOf(["app/GEMINI.md"]) === "antigravity.md" && toolsOf(["pkg/.agents/rules/a.md"]) === "antigravity.md" && toolsOf(["a/b/.agent/x.md"]) === "antigravity.md" && toolsOf([".kiro-x/a"]) === "" && toolsOf(["gemini.md"]) === "" && toolsOf(["src/.kiro/a.md"]) === "" && toolsOf([".kiro/skills/core-Foo/SKILL.md"]) === "kiro.md", "Antigravity's files count at any depth, as path parts; Kiro's and Copilot's at the root; a skill the kit does not write counts as the project's own");
  ok(toolsOf(["core/.agents/skills/core-tasks-reviews/SKILL.md", "core/GEMINI.md", "core/.kiro/x.md"]) === "" && toolsOf(["core/.agents/a.md", "app/GEMINI.md"]) === "antigravity.md" && toolsOf([".github/hooks/h.json"]) === "copilot.md", "the core's own copy holds no project's tool file; Copilot's hooks folder counts");
  // (the tools a project uses, by which the kit writes a tool's own parts: a file of its own, as above, or a row of the
  // manifest's "Tools" table naming the tool as a whole word, in any case; the list "Modules:" says nothing; #2370)
  const TOOLS = (...cells) => `\n## Tools\n\n| Role | Preferred | When it is not at hand |\n| --- | --- | --- |\n${cells.map(c => `| builder | ${c} | Claude |\n`).join("")}`;
  const used = (text, files = []) => [...toolsUsed({ manifest: text, files })].join();
  const toolRow = "| builder | Kiro | Claude |";
  ok(used(TOOLS() + "   " + toolRow) === "kiro.md" && !used(TOOLS() + "    " + toolRow) && !used(TOOLS() + `<!--\n${toolRow}\n-->`),
    "three spaces keep a tool's row, four or a hidden example do not");
  ok(used(TOOLS() + `  ${toolRow} <!-- owner preference | note -->`) === "kiro.md"
    && !used(TOOLS() + toolRow.replace("Kiro", "Ki<!-- join -->ro")), "a trailing note keeps a real tool row and an inside note cannot assemble a tool name");
  const nestedTools = TOOLS("Kiro").trimEnd().split("\n").slice(3).map(line => "  " + line).join("\n");
  ok(!used(TOOLS() + `\n- Example:\n  ${toolRow}`)
    && !used(TOOLS() + `\n- Example:\n\n${nestedTools}`),
    "a list continuation or a table nested in a list does not select a tool");
  ok(!used(TOOLS("Codex") + `\n${example}  ${toolRow}`), "a second table under Tools does not select a tool");
  ok(used(kit("`a.md`, `kiro.md`, `antigravity.md`"), [".kiro/steering/core.md", ".agents/rules/core.md"]) === "" && used(kit("`a.md`"), [".kiro/specs/a.md", "GEMINI.md"]) === "kiro.md,antigravity.md",
    "a project uses a tool where it holds a file of the tool's own; the kit's files and the manifest's list of modules say nothing");
  ok(used(kit("`a.md`", TOOLS("Kiro"))) === "kiro.md" && used(kit("`a.md`", TOOLS("KIRO, then Codex", "antigravity"))) === "kiro.md,antigravity.md" && used(kit("`a.md`", TOOLS("Claude"))) === "",
    "and where a row of its manifest's \"Tools\" table names the tool, in any case");
  ok(used(kit("`a.md`", TOOLS("kiro-cli"))) === "kiro.md" && used(kit("`a.md`", TOOLS("Antigravity-like"))) === "antigravity.md", "and where its name is followed by a hyphen, as a tool's command is named");
  ok(used(kit("`a.md`", TOOLS("kirotool", "a-kiro", "kiro_2"))) === "" && used(kit("`a.md`", "\n## Notes\n\n| Role | Preferred |\n| --- | --- |\n| builder | Kiro |\n")) === "" && used(`${kit("`a.md`")}\nKiro builds here.\n`) === "",
    "a longer word that holds the tool's name is not it, nor is a table under another heading or a line outside the table");
  const signs = toolSigns({ manifest: kit("`a.md`", TOOLS("Kiro")), files: [".agents/rules/own.md", ".agents/rules/core.md"] });
  ok(signs["kiro.md"].file === undefined && signs["kiro.md"].row === "builder | Kiro | Claude" && signs["antigravity.md"].file === ".agents/rules/own.md" && signs["antigravity.md"].row === undefined,
    "each tool's signs are the first file of its own and the first row naming it, each undefined where none is");
  ok(placeOf("codex.md", kitOnly).choice === true && placeOf("teams.md", plain).choice === true && placeOf("teams.md", { ...plain, writers: 1 }).take === false && placeOf("teams.md", { ...plain, writers: 3 }).take === true && !placeOf("teams.md", { ...plain, writers: 3 }).choice, "teams.md is placed by who can write where that is read, else asked; a module no fact decides is asked as before");
  // (the count the sync session passes: --writers <n>, a whole number, else none, never guessed)
  ok(writersGiven(["--writers", "1"]) === 1 && writersGiven(["x", "--writers", "4"]) === 4 && writersGiven([]) === null && writersGiven(["--writers"]) === null && writersGiven(["--writers", "0"]) === null && writersGiven(["--writers", "two"]) === null, "the writers' count is read from --writers where it is a whole number, and is none otherwise");
  const teamsAt = argv => { const was = process.argv; process.argv = [...was, ...argv]; try { return places({ manifest: kit("`a.md`"), files: [] }, { only: ["teams.md"] }); } finally { process.argv = was; } };
  const asked = teamsAt([]), one = teamsAt(["--writers", "1"]), many = teamsAt(["--writers", "3"]);
  ok(asked.length === 1 && asked[0].choice === true && one[0].take === false && !one[0].choice && many[0].take === true && !many[0].choice, "the step places teams.md: one writer leaves it out, more than one takes it, and with no count it is asked");
  // (the sync forwards the count to both runs of the steps, the report's and the writers', so the run that writes places teams.md)
  const steps = list => list.filter(([s]) => s === "steps.mjs").map(a => a.slice(1).join(" "));
  ok(writersAsked(["x", "--writers", "3"]).join() === "--writers,3" && !writersAsked(["x", "--writers", "0"]).length && !writersAsked([]).length && steps(REPORTS("k", null, writersAsked(["--writers", "3"]))).join("|") === "--writers 3|--write --aside --writers 3" && steps(REPORTS("k", null)).join("|") === "|--write --aside", "the sync passes --writers <n> to both runs of the steps, and nothing where no whole count is given");
  const names = ["a.md", "game-design.md", "planning.md", "repositories.md", "x.md"];
  const split = (list, more) => toPlace(kit(list, more), ["choices.md", "moves.md"], plain).map(l => `${l.name}:${l.take}:${!!l.choice}:${l.why}`).join();
  ok(split("`choices.md`") === "moves.md:true:false:split from choices.md, which it takes" && split("`a.md`", "Not taken: `choices.md`.\n") === "moves.md:false:false:split from choices.md, which it leaves out"
    && split("`a.md`") === "choices.md:true:true:undefined,moves.md:true:true:undefined", "a module split from one the list takes is taken with it, and left out with it, never asked; where that one is placed by neither, it is placed as any");
  ok(toPlace(kit("all"), names, plain).length === 0 && toPlace(kit("everything"), names, plain) === null, "a list that says all places nothing, and one that cannot be read gives null, never a guess");
  const left = toPlace(kit("`a.md`", "Not taken: `x.md`.\n"), names, plain);
  ok(left.map(l => l.name).join() === "game-design.md,planning.md,repositories.md", "a module the line Not taken names, with no reason too, is never placed", JSON.stringify(left));
  ok(toPlace(kit("`a.md`"), names, plain, ["planning.md"]).map(l => l.name).join() === "planning.md", "a step places only the modules it names");
  const text = placed(kit("`a.md`"), toPlace(kit("`a.md`"), names, plain));
  const read = modulesOf(text);
  ok(["a.md", "planning.md", "x.md"].every(n => read.taken.has(n)) && !read.taken.has("game-design.md") && read.notTaken.get("game-design.md") === "the project is no game: its manifest holds no game's row" && read.notTaken.has("repositories.md"),
    "placed, the list takes what it should and the line Not taken leaves out the rest with each reason, both read back by modulesOf", text);
  ok([...toConfirm(text)].sort().join() === "planning.md,x.md" && toPlace(text, names, plain).length === 0 && new RegExp(`^${CONFIRM} \`planning\\.md\`, \`x\\.md\`\\.$`, "m").test(text), "the modules taken by choice stand on the confirmation's line, and a second placing finds nothing", text);
  ok(/^Not taken: [^\n]*\n\nModules to confirm: /m.test(text), "the confirmation's line stands in a paragraph of its own, so the kit's paragraph of the module lines stays as the kit writes it", text);
  const p = { name: "planning.md", take: true, choice: true };
  ok(/Modules: `b\.md`, `planning\.md`, `z\.md`\.$/m.test(placed(kit("`b.md`, `z.md`"), [p])) && /Modules: `z\.md`, `b\.md`, `planning\.md`\.$/m.test(placed(kit("`z.md`, `b.md`"), [p])), "a list in order, as the kit writes it, stays in order, and one out of order gains the name at its end");
  const crlf = kit("`a.md`", "Not taken: `x.md` (none here).\n").replace(/\n/g, "\r\n"), again = placed(crlf, toPlace(crlf, names, plain));
  ok(!/[^\r]\n/.test(again) && /^Not taken: `x\.md` \(none here\), `game-design\.md` \(the project is no game[^)]*\), `repositories\.md` \([^)]*\)\.\r$/m.test(again) && modulesOf(again).notTaken.get("x.md") === "none here", "a line Not taken that stands is added to, its reasons kept, and Windows' line ends stay", again);
  // (a list of bare names, as the README's format writes the line, is read where each is a module, and gains names in
  // the form its names stand in: #1248, points 1 and 2)
  const bare = modulesOf(kit("tasks/a.md, planning and x"), names), words = modulesOf(kit("a, the rest"), names);
  ok([...bare.taken].sort().join() === "a.md,planning.md,x.md" && words.taken === null && modulesOf(kit("a, planning")).taken === null && toPlace(kit("a, planning"), names, plain).length === 3,
    "a bare list is read where each name is a module of the core, never where a name is no module or no module is known", JSON.stringify([...bare.taken ?? []]));
  ok(/Modules: a, planning, z\.$/m.test(placed(kit("a, z"), [p])) && /Modules: `a`, `planning`, `z`\.$/m.test(placed(kit("`a`, `z`"), [p])) && /Modules: a\.md, planning\.md\.$/m.test(placed(kit("a.md"), [p]))
    && /Modules: `z`, `a`, `planning`\.$/m.test(placed(kit("`z`, `a`"), [p])), "a name added takes the list's own form: bare or in backticks, with \".md\" only where a name there has it", placed(kit("a, z"), [p]));
  ok(notes({ manifest: kit("a, planning"), moduleTexts: { "a.md": "", "planning.md": "" } }).length === 0 && has(notes({ manifest: kit("a, whatever"), moduleTexts: { "a.md": "" } }), "or by its bare name"), "the notes read a bare list too, and say how a list is written where one cannot be read");
  // (the steps read it with the core's own modules, a module a step leaves aside among them; a line they cannot read is
  // quoted; and the writers' refusal of a manifest changed beyond its pin says what a sync's move is let through)
  const coreList = kit("cleaning, game-design.md and tasks/tests"), unread = e => { try { places({ manifest: e, files: [] }); } catch (err) { return err.message; } return ""; };
  ok(places({ manifest: coreList, files: [] }, { except: ["cleaning.md"] }).every(l => !["cleaning.md", "game-design.md", "tests.md"].includes(l.name))
    && /"Modules:" line of `core-manifest\.md` \("cleaning, whatever\."\) is neither "all" nor a list/.test(unread(kit("cleaning, whatever"))) && /has no "Modules:" line/.test(unread("# Core manifest\n")),
    "the steps read a bare list by the core's modules, a module left aside too, and quote a line they cannot read", unread(kit("cleaning, whatever")));
  // (a name the core moved out of its modules, in either form, is read and named with where its text went, and the step
  // that places the modules gives the line as it should read, the writer writing just that: the module its text went to
  // in its place, or no name where it went to no module; a name no reader knows is named where the line cannot be read: #1259, point 1)
  const MODS = { except: ["done-when.md", "planning.md", "repositories.md"] }, old = kit("cleaning, git and orchestrating"), ticked = kit("`cleaning.md`, `git.md`, `work-flow.md`");
  const said = modules.check({ manifest: old, files: [] }) ?? "", line = text => /^.*\bModules:.*$/mu.exec(text)?.[0] ?? "";
  const wrote = rewritten({ manifest: old, files: [] }, MODS), twice = rewritten({ manifest: ticked, files: [] }, MODS);
  ok(unread(old) === "" && /`git`[^;]*core\/roles\/shared\/work-flow\.md/u.test(said) && /`orchestrating`[^;]*core\/roles\/orchestrator\.md/u.test(said) && said.includes(`"${line(wrote)}"`),
    "a bare list holding names the core moved is read, the step naming each with where its text went and quoting the line as the writer writes it", said);
  ok(/\bwork-flow\b/u.test(line(wrote)) && !/\bgit\b|orchestrating/u.test(line(wrote)) && !/`git\.md`/u.test(line(twice)) && (line(twice).match(/work-flow/gu) ?? []).length === 1 && !/`git`/u.test(modules.check({ manifest: twice, files: [] }) ?? ""),
    "the writer puts the module a moved name's text went to in its place, once, and takes out one whose text went to no module, in backticks too", `${line(wrote)}\n${line(twice)}`);
  // (a moved name whose module the line "Not taken:" names is taken out, never put back in its place: the owner left it out)
  const outList = kit("`cleaning.md`, `git.md`", "Not taken: `work-flow.md` (the owner's reason).\n"), outSaid = modules.check({ manifest: outList, files: [] }) ?? "", outWrote = rewritten({ manifest: outList, files: [] }, MODS);
  ok(!/work-flow|`git\.md`/u.test(line(outWrote)) && /^Not taken: `work-flow\.md`/mu.test(outWrote) && /`git\.md`[^;]*"Not taken:"[^;]*the name goes/u.test(outSaid),
    "a moved name whose module the line \"Not taken:\" names goes, its module left out as it was", `${line(outWrote)}\n${outSaid}`);
  // (a list the move empties, its names all gone to a role or to a module left out, is read as taking none, and the writer
  // places each module on it: the step neither throws nor leaves "Modules: .")
  const emptied = l => { try { return line(rewritten({ manifest: l, files: [] }, MODS)); } catch (e) { return `threw: ${e.message}`; } };
  const roleOnly = emptied(kit("orchestrating")), outOnly = emptied(kit("`git.md`", "Not taken: `work-flow.md` (the owner's reason).\n"));
  ok([roleOnly, outOnly].every(l => /Modules: .*\bcleaning\b/u.test(l) && !/orchestrating|\bgit\b|threw/u.test(l)) && !/work-flow/u.test(outOnly),
    "a list the move empties is read as taking no module, and the writer places each module on it", `${roleOnly}\n${outOnly}`);
  ok(/`whatever`[^.]*no module of the core/u.test(unread(kit("cleaning, whatever"))), "a line that cannot be read names each name that is no module of the core", unread(kit("cleaning, whatever")));
  let refused = "";
  try { writable({ root: scratchDir("manifest-reads-writable-"), manifest: kit("all") }, "core-manifest.md", new Set(["core-manifest.md"])); } catch (e) { refused = e.message; }
  ok(refused.includes("has changes not yet committed beyond its `Core:` line, whose move by the sync alone is let through"), "the writers' refusal of a manifest changed beyond its pin says the sync's move of it is let through", refused);
  let threw = null;
  try { placed(kit("all"), [{ name: "a.md", take: true }]); } catch (e) { threw = e; }
  ok(threw && /names no module/.test(threw.message), "a Modules line with no module to add after is never written");
  const core = moduleNames(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
  ok(core.includes("game-design.md") && core.includes("claude.md") && core.includes("work-flow.md") && !core.some(n => !n.endsWith(".md")), "the core's modules are read from its folders", core.join());
}

// A collection error can accompany an expected exit and even matching output (#3459).
function failure(result, expected, valid = () => true) {
  if (result.error) {
    const { code } = result.error;
    return `process error ${typeof code === "string" && Object.hasOwn(constants.errno, code) ? code : "unknown"}`;
  }
  if (result.signal) return "terminated by signal";
  if (result.status === expected && valid(result)) return "";
  return `exit ${result.status}\n${JSON.stringify([result.stdout, result.stderr])}`;
}
for (const status of [0, 1]) {
  ok(failure({ status, error: { code: "EPERM" } }, status) === "process error EPERM", `a process error overrides exit ${status}`);
  ok(failure({ status, signal: "SIGTERM" }, status) === "terminated by signal", `a signal overrides exit ${status}`);
}

function checkNode(command, args, cwd, expected, what, valid) {
  const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
  const problem = failure(result, expected, valid);
  ok(!problem, what, `${command}: ${problem}`);
}
function checkCore(dir, expected, what, valid) {
  checkNode("manifest-reads.mjs --core", [path.join(dir, "scripts/manifest-reads.mjs"), "--core"], undefined, expected, what, valid);
}

const core = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The kit sees index paths too deep to check out. Holding every prefix of this one takes over 130 MiB (#2443).
checkNode("node --max-old-space-size=64 (toolsUsed)", ["--max-old-space-size=64", "--input-type=module", "-e", `
  import assert from "node:assert/strict";
  import { toolsUsed } from "./scripts/manifest-reads.mjs";
  const dir = "d/".repeat(12000);
  const used = name => [...toolsUsed({ files: [dir + name] })];
  assert.deepEqual(used(".agents/rules/a.md"), ["antigravity.md"]);
  assert.deepEqual(used("GEMINI.md"), ["antigravity.md"]);
  assert.deepEqual(used("other.md"), []);
`], core, 0, "the kit recognises tool files on deep index paths within a 64 MiB heap");

function copyFixture(to, folders) {
  for (const d of folders) fs.cpSync(path.join(core, d), path.join(to, d), { recursive: true, filter: d === ".packages" ? parserLeftOut : undefined });
}

// a project staged with the core's own files as its copy
const root = scratchDir("manifest-reads-");
try {
  fs.mkdirSync(path.join(root, "core"));
  copyFixture(path.join(root, "core"), ["scripts", ".packages", "roles", "tasks", "tools", "kinds", "floor"]);
  fs.copyFileSync(path.join(core, "README.md"), path.join(root, "core/README.md"));
  const git = (...a) => execFileSync("git", a, { cwd: root, stdio: "ignore" });
  git("init", "-q");
  const write = (modules, more = "") => fs.writeFileSync(path.join(root, "core-manifest.md"), manifest(modules, more));
  const check = (what, valid) => checkNode("core/scripts/manifest-reads.mjs", ["core/scripts/manifest-reads.mjs"], root, 0, what, valid);
  write("`how-to-work.md`, `inbox.md`");
  check("in a project it prints each note and exits 0, and asks no slot for a row",
    r => /^note core-manifest.md: core\/tools\/codex\.md is neither/m.test(r.stdout) && !/no row for/.test(r.stdout) && /nothing fails over them/.test(r.stdout));
  const others = moduleNames(core).filter(f => f !== "game-design.md").map(f => `\`${f}\``).join(", ");
  write(others, "Not taken: `game-design.md` (no game here).\n");
  check("a list of each module but one left out with its reason has no note",
    r => /^ok /m.test(r.stdout));
  write("all");
  check("a game that takes all, with no row, has no note: each slot is read or has a default",
    r => /^ok /m.test(r.stdout));
  write("`how-to-work.md`\r::error title=x::y");
  check("a control character in the manifest's text never starts a line of the log, so no workflow command is made of it",
    r => !/[\r]/.test(r.stdout) && !/^::/m.test(r.stdout) && /^note /m.test(r.stdout));
  fs.rmSync(path.join(root, "core-manifest.md")); fs.mkdirSync(path.join(root, "core-manifest.md"));
  check("a manifest that stands but cannot be read is said so, never read as one that takes nothing",
    r => /^note the manifest could not be read against the modules \(core-manifest\.md stands but/m.test(r.stdout));
  fs.rmdirSync(path.join(root, "core-manifest.md"));
  check("no manifest at all is a note, never a failure, naming the file from the project's root, never by its place on this machine",
    r => /^note the manifest could not be read/m.test(r.stdout) && !r.stdout.includes(root) && !r.stdout.includes(fs.realpathSync(root)));
} finally {
  removeScratch(root);
}

// the core's own repository
checkCore(core, 0, "each slot of the core's own README carries its mark");
{ // the core's own, with a slot's mark taken out: fails, saying its mend
  const dir = scratchDir("manifest-reads-core-");
  try {
    copyFixture(dir, ["scripts", ".packages"]);
    fs.writeFileSync(path.join(dir, "README.md"), fs.readFileSync(path.join(core, "README.md"), "utf8").replace(/^(\| \*large file\* \|[^|\n]*\|)[^|\n]*\|$/m, "$1 |"));
    execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
    checkCore(dir, 1, "the core's README with a slot's mark taken out fails, saying its mend",
      r => /\*large file\* carries none of the three marks/.test(r.stderr) && mended(r.stderr));
    const slots = path.join(dir, "scripts/slots.json");
    const check = (rows, expected, what, valid) => {
      fs.writeFileSync(slots, JSON.stringify(rows));
      checkCore(dir, expected, what, valid);
    };
    fs.writeFileSync(path.join(dir, "README.md"), README(ROWS));
    fs.writeFileSync(path.join(dir, "scripts/a.mjs"), "");
    const rows = [{ names: ["owner's account"], mark: "read", detail: "the repository's own account (`scripts/a.mjs`)" },
      { names: ["follows"], mark: "choice", default: "the releases" },
      { names: ["big file", "tiny file"], mark: "cannot be read", detail: "no script reads a game's names", default: "the module's own words" }];
    check(rows, 0, "the core checks the definitions with the human table, including a shared row");
    check(rows.with(1, { ...rows[1], default: "main" }), 1, "a valid default out of step with the reference fails with its mend",
      r => r.stderr.includes("*follows* differs") && mended(r.stderr));
    check(rows.with(1, { names: ["follows"], mark: "choice" }), 1, "a missing default fails despite a sound human table, saying the row and its mend",
      r => /default in slot row 2/.test(r.stderr) && mended(r.stderr));
    check(rows.with(0, { ...rows[0], detail: rows[0].detail + "; left out, unknown" }), 1, "putting a reader's fallback in its description cannot hide it from the resolver",
      r => /default in slot row 1/.test(r.stderr) && mended(r.stderr));
    check(rows.with(0, { ...rows[0], detail: "`scripts/gone.mjs`" }), 1, "an absent reader named only by the definitions fails with its mend",
      r => r.stderr.includes("scripts/slots.json: *owner's account*") && r.stderr.includes("gone.mjs") && mended(r.stderr));
  } finally { removeScratch(dir); }
}

{ // the core's own, its README no regular file of its own: fails, saying its mend, and reads nothing through it
  const dir = scratchDir("manifest-reads-core-");
  try {
    copyFixture(dir, ["scripts", ".packages"]);
    fs.copyFileSync(path.join(core, "README.md"), path.join(dir, "elsewhere.md"));
    let linked = true;
    try { fs.symlinkSync("elsewhere.md", path.join(dir, "README.md")); } catch { linked = false; } // (a platform that makes no link)
    execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
    if (linked) {
      checkCore(dir, 1, "the core's README that is a link fails, saying its mend, rather than read through it",
        r => /README\.md is no regular file/.test(r.stderr) && mended(r.stderr));
    } else console.log("ok   (not run here: this platform makes no link)");
    fs.rmSync(path.join(dir, "README.md"), { force: true }); fs.mkdirSync(path.join(dir, "README.md"));
    checkCore(dir, 1, "and so does one that is a folder",
      r => /README\.md is no regular file/.test(r.stderr) && mended(r.stderr));
  } finally { removeScratch(dir); }
}

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
