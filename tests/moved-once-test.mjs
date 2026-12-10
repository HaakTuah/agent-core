// Tests that the rules' move writes each path of a file once where two old paths became one (core/modules/git.md and
// core/modules/work-flow.md are now core/roles/shared/work-flow.md), and writes a path spelled with "\" (a Windows
// project's PowerShell and .NET files) as the file it now is (#2265, point 4). Node's own modules.
//
//   node tests/moved-once-test.mjs
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { kitIn } from "../scripts/steps-kit.mjs";
import { project } from "../scripts/steps.mjs";
import { writeMoved } from "../scripts/step-writers.mjs";
import { movedPaths } from "../scripts/step-checks-moved.mjs";
import { scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const dir = kitIn(scratchDir("moved-once-"))("an-npm-project", { packages: "." });
const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const read = f => fs.readFileSync(path.join(dir, f), "utf8");
const NEW = "core/roles/shared/work-flow.md";

put(".gitattributes", "* -linguist-generated\n");
put("notes/lists.md", [
  "Said in `core/modules/git.md` and `core/modules/work-flow.md`, and by `core/modules/inbox.md`.",
  "Read core/modules/git.md, core/modules/inbox.md, core/modules/work-flow.md.",
  "- core/modules/git.md",
  "- core/modules/work-flow.md",
  "- core/modules/git.md, with its rules",
  "",
].join("\n"));
put("scripts/read.ps1", "Get-Content core\\modules\\git.md, core\\modules\\inbox.md\n# see core\\modules\\work-flow.md.\n");
put("app/Paths.cs", 'var a = "core\\\\modules\\\\git.md"; var b = @"core\\modules\\inbox.md";\n');
put("config/paths.json", '{ "rules": "core\\\\modules\\\\work-flow.md" }\n');
put("tools/read.py", "open('C:\\\\core\\\\modules\\\\git.md')\n");
gitSync(["add", "-A"], { cwd: dir });
const before = movedPaths(project(dir)) ?? "";
ok(before.includes("`core/modules/git.md`") && before.includes("`scripts/read.ps1`"), "the step names an old path spelled with a backslash as it names one with a slash", before);
ok(["app/Paths.cs", "config/paths.json", "tools/read.py"].every(f => before.includes(`\`${f}\``)) && !before.includes("the folder, is gone"), "and one inside a string with each backslash doubled (C#, JSON, Python), never as the folder named alone", before);
writeMoved(project(dir), new Set());
ok(read("app/Paths.cs") === 'var a = "core\\\\roles\\\\shared\\\\work-flow.md"; var b = @"core\\roles\\shared\\inbox.md";\n' && read("config/paths.json") === '{ "rules": "core\\\\roles\\\\shared\\\\work-flow.md" }\n' && read("tools/read.py") === "open('C:\\\\core\\\\roles\\\\shared\\\\work-flow.md')\n",
  "a path inside a string with each backslash doubled is written with each doubled", [read("app/Paths.cs"), read("config/paths.json"), read("tools/read.py")].join(""));
const lists = read("notes/lists.md").split("\n");
ok(lists[0] === `Said in \`${NEW}\`, and by \`core/roles/shared/inbox.md\`.`, "two old paths that became one, named in one line with 'and', are named once", lists[0]);
ok(lists[1] === `Read ${NEW}, core/roles/shared/inbox.md.`, "and in a comma list", lists[1]);
ok(lists.length === 5 && lists[2] === `- ${NEW}` && lists[3] === `- ${NEW}, with its rules`, "and a list item that is the path alone, a second time, goes; an item with more words stays", JSON.stringify(lists));
ok(read("scripts/read.ps1") === "Get-Content core\\roles\\shared\\work-flow.md, core\\roles\\shared\\inbox.md\n# see core\\roles\\shared\\work-flow.md.\n",
  "a path spelled with a backslash is written with one, and named once where two became one", read("scripts/read.ps1"));
const after = movedPaths(project(dir)) ?? "";
ok(!/core[/\\]modules[/\\]\w/u.test(after) && !after.includes("the folder, is gone"), "no old module path is left named after the write", after);
put("notes/folder.md", "The files of `core/modules/` and of \"core/modules\" hold rules; `core/modules/*.md` is a glob.\n");
gitSync(["add", "-A"], { cwd: dir });
ok(movedPaths(project(dir))?.includes("`core/modules`, the folder, is gone") && movedPaths(project(dir)).includes("`notes/folder.md`"), "the folder named alone, which no one path replaces, is named in the mend and left as it stands", movedPaths(project(dir)) ?? "");
put("notes/words.md", [
  "See `core/modules/git.md` for branches and `core/modules/work-flow.md` for reviews.",
  "`core/modules/git.md` (branches) and `core/modules/work-flow.md` (reviews).",
  "## Claude reads", "- core/modules/inbox.md", "## Codex reads", "- core/modules/inbox.md", "",
].join("\n"));
put("notes/other.md", [
  "Branches: `core/modules/git.md`. Reviews: `core/modules/inbox.md` and `core/modules/work-flow.md`.",
  "For branches read core/modules/git.md; for reviews, core/modules/work-flow.md.",
  "- Claude reads", "  - core/modules/git.md", "- Codex reads", "  - core/modules/work-flow.md", "",
].join("\n"));
gitSync(["add", "-A"], { cwd: dir });
writeMoved(project(dir), new Set());
const other = read("notes/other.md").split("\n");
ok(other[0] === `Branches: \`${NEW}\`. Reviews: \`core/roles/shared/inbox.md\` and \`${NEW}\`.` && other[1] === `For branches read ${NEW}; for reviews, ${NEW}.`, "a path named again in another sentence or clause stays, only one in its own list is cut", other.slice(0, 2).join(" | "));
ok(other[3] === `  - ${NEW}` && other[5] === `  - ${NEW}`, "an item under another parent item stays", other.slice(2).join(" | "));
const words = read("notes/words.md").split("\n");
ok(words[0] === `See \`${NEW}\` for branches and \`${NEW}\` for reviews.` && words[1] === `\`${NEW}\` (branches) and \`${NEW}\` (reviews).`, "a repeat with words after it is left as it stands, not cut out of its sentence", words.slice(0, 2).join(" | "));
ok(words[3] === "- core/roles/shared/inbox.md" && words[5] === "- core/roles/shared/inbox.md", "the same list item under another heading stays", words.slice(2).join(" | "));
put("notes/long.md", `core/modules/git.md${" ".repeat(200000)}core/modules/work-flow.md\n`);
gitSync(["add", "-A"], { cwd: dir });
writeMoved(project(dir), new Set());
ok(read("notes/long.md").startsWith("core/roles/shared/work-flow.md"), "a line of a long run of spaces is written, in time in step with its length (a quadratic search would not end)", read("notes/long.md").slice(0, 60));
put("app/thing.ts", "const base = 'src/app/core/modules';\n");
put("app/rel.ts", "const base = '../core/modules';\n");
put("app/plain.ts", "const base = 'core/modules';\n");
gitSync(["add", "-A"], { cwd: dir });
const folderMend = movedPaths(project(dir)) ?? "";
ok(!folderMend.includes("`app/thing.ts`") && folderMend.includes("`app/rel.ts`") && folderMend.includes("`app/plain.ts`"), "the project's own folder `src/app/core/modules` is not named, `../core/modules` and `core/modules` still are", folderMend);
put("app/dot.ts", "const base = 'src/app/./core/modules';\n");
put("app/Doubled.cs", 'var dir = "core\\\\modules";\n');
gitSync(["add", "-A"], { cwd: dir });
const dotMend = movedPaths(project(dir)) ?? "";
ok(!dotMend.includes("`app/dot.ts`") && dotMend.includes("`app/Doubled.cs`"), "nor `src/app/./core/modules`, while the folder in a string with its backslash doubled is", dotMend);
put("notes/many.md", `${"core/modules/git.md, ".repeat(200000)}core/modules/work-flow.md.\n`);
gitSync(["add", "-A"], { cwd: dir });
writeMoved(project(dir), new Set());
ok(read("notes/many.md").trim().endsWith(".md.") && read("notes/many.md").length < 100, "a line of 200000 repeats is cut in time in step with its length (a quadratic cut would not end)", read("notes/many.md").slice(0, 80));
done("moved-once");
