// Tests the hidden place (scripts/hidden.mjs; #692, point 13's plan, step 4): a file's own text and its hidden part read
// apart and joined, a folder's files read where they stand, in the hidden place or both, a link at either place read as
// nothing; and the check that fails where the place holds anything, a file, a folder of files or anything standing in
// its stead, saying its mend, and passes where it is not there or an empty folder; and that a reader of the core's own
// slots adds a file's hidden part in the core's own repository alone. On scratch folders alone, never the core's own
// checkout, so that it passes on a trial's branch whose place holds rules as on main. Node's own modules.
//
//   node tests/hidden-test.mjs
import fs from "node:fs";
import path from "node:path";
import { HIDDEN, andHidden, filesWithHidden, held, namesWithHidden, partsOf, readWithHidden, report, run, withHidden } from "../scripts/hidden.mjs";
import { mended } from "../scripts/mend.mjs";
import { rulesHere, toolOf } from "../scripts/strength.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const made = scratchDir("hidden-test-");
const put = (f, t) => { fs.mkdirSync(path.dirname(path.join(made, f)), { recursive: true }); fs.writeFileSync(path.join(made, f), t); };

// ---- what the scripts read ----
ok(HIDDEN === "hidden" && withHidden(made, "tasks/a.md") === null && partsOf(made, "tasks/a.md").length === 0, "where neither part stands there is no text");
let thrown = null;
try { readWithHidden(made, "tasks/a.md"); } catch (e) { thrown = e; }
ok(thrown?.code === "ENOENT", "and the reader that stands in for readOwn throws as it does", thrown?.message);
put("tasks/a.md", "- **Rule one.** Here.\n");
ok(withHidden(made, "tasks/a.md") === "- **Rule one.** Here.\n" && readWithHidden(made, "tasks/a.md") === withHidden(made, "tasks/a.md"), "a file with no hidden part reads as it stands");
put(`${HIDDEN}/tasks/a.md`, "- **Rule two.** Moved.\n");
ok(JSON.stringify(partsOf(made, "tasks/a.md")) === JSON.stringify(["- **Rule one.** Here.\n", "- **Rule two.** Moved.\n"]), "its parts are its own text, then the hidden place's, apart");
ok(withHidden(made, "tasks/a.md") === "- **Rule one.** Here.\n\n\n- **Rule two.** Moved.\n", "and joined, its own first, by a blank line", JSON.stringify(withHidden(made, "tasks/a.md")));
put(`${HIDDEN}/tasks/b.md`, "**Alone.** Only here.\n");
ok(withHidden(made, "tasks/b.md") === "**Alone.** Only here.\n", "a file that stands in the hidden place alone reads as its part there");
put("tasks/c.txt", "no"); put(`${HIDDEN}/tasks/sub/d.md`, "a folder's, not the folder's own");
ok(JSON.stringify(filesWithHidden(made, "tasks")) === JSON.stringify(["a.md", "b.md"]), "a folder's Markdown files are those standing there and in the hidden place, each once, sorted", JSON.stringify(filesWithHidden(made, "tasks")));
let linked = true;
try { put("outside.md", "**Outside.** A link's.\n"); fs.symlinkSync(path.join(made, "outside.md"), path.join(made, HIDDEN, "tasks", "e.md")); } catch { linked = false; }
ok(!linked || (withHidden(made, "tasks/e.md") === null && !filesWithHidden(made, "tasks").includes("e.md")), "a link in the hidden place reads as nothing, as reading.mjs reads one where the rules stand");
ok(!linked || namesWithHidden(made, "tasks").includes("e.md"), "and is named among the names a check that refuses a link lists, so that it meets it", JSON.stringify(namesWithHidden(made, "tasks")));

// ---- the check that the place stands empty ----
const empty = scratchDir("hidden-test-empty-");
ok(held(empty).length === 0 && report(empty).status === 0 && report(empty).out[0] === "the hidden place, hidden/, stands empty", "where the place is not there it passes");
fs.mkdirSync(path.join(empty, HIDDEN));
ok(report(empty).status === 0, "and where it is an empty folder");
fs.rmSync(path.join(empty, HIDDEN), { recursive: true }); fs.writeFileSync(path.join(empty, HIDDEN), "a file in its stead");
ok(JSON.stringify(held(empty)) === JSON.stringify([HIDDEN]) && report(empty).status === 1, "a file standing in its stead fails");
const full = report(made);
ok(full.status === 1 && full.out.length === 0 && full.err.length === 1 && full.err[0].startsWith("FAIL: ") && mended(full.err[0])
  && ["hidden/tasks", "hidden/tasks/a.md", "hidden/tasks/sub/d.md"].every(p => full.err[0].includes(p)), "a place holding files fails, naming what it holds and saying its mend", full.err[0]);
ok(held(made, 2).length === 2, "and names at most as many as it is asked");

// ---- the script's arguments ----
const bare = run([], made), asked = run(["--empty"], made);
ok(bare.status === 1 && mended(bare.err.join("\n")) && asked.status === 1 && asked.err[0] === full.err[0], "run with nothing to check it fails, saying its mend; with --empty it checks the place", bare.err.join("\n"));

// ---- the readers of the core's own slots: in the core's own repository alone ----
const project = scratchDir("hidden-test-project-");
fs.mkdirSync(path.join(project, HIDDEN)); fs.writeFileSync(path.join(project, HIDDEN, "AGENTS.md"), "a project's own folder");
ok(andHidden(project, "AGENTS.md", "own") === "own" && andHidden(made, "AGENTS.md", "own") === "own", "outside the core, or where no hidden part stands, the text is as it was read");
put("scripts/core-path.mjs", "// the core's own"); put(`${HIDDEN}/AGENTS.md`, "the *slot*: `x`\n");
ok(andHidden(made, "AGENTS.md", "own") === "own\n\nthe *slot*: `x`\n" && andHidden(made, "AGENTS.md", null) === "the *slot*: `x`\n" && andHidden(made, "AGENTS.md", "", f => f) === `${HIDDEN}/AGENTS.md`,
  "in the core its hidden part goes after it, or stands alone where it read as nothing, read by the reader given", JSON.stringify(andHidden(made, "AGENTS.md", "own")));
// (a reader of the slots taught so, the mutation tool's: its row found in the core's hidden part, never in a project's)
put("AGENTS.md", "@floor/security.md\n"); put(`${HIDDEN}/AGENTS.md`, "the *mutation tool*: `node run-it.mjs {lines}`\n");
fs.writeFileSync(path.join(project, "AGENTS.md"), "@floor/security.md\n"); fs.writeFileSync(path.join(project, HIDDEN, "AGENTS.md"), "the *mutation tool*: `node run-it.mjs {lines}`\n");
ok(JSON.stringify(toolOf(rulesHere(made).text)) === JSON.stringify(toolOf(`the *mutation tool*: \`node run-it.mjs {lines}\`\n`)) && toolOf(rulesHere(made).text) !== null && toolOf(rulesHere(project).text) === null,
  "the mutation tool's row is read from the core's hidden part, and a project's own folder of that name is never read", JSON.stringify(toolOf(rulesHere(made).text)));

done("the hidden place");
