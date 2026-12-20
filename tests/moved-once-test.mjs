// Tests that the rules' move writes each path of a file once where two old paths became one (core/modules/git.md and
// core/modules/work-flow.md are now core/roles/shared/work-flow.md), and writes a path spelled with "\" (a Windows
// project's PowerShell and .NET files) as the file it now is (#2265, point 4). Node's own modules.
//
//   node tests/moved-once-test.mjs
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { kitIn, wordsKept } from "../scripts/steps-kit.mjs";
import { project } from "../scripts/steps.mjs";
import { writeMoved } from "../scripts/step-writers.mjs";
import { startCounted } from "../scripts/step-marks-start.mjs";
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
// The old tests module held rules now in each of these three files.
const oldTests = "core/modules/tests.md", destinations = ["core/tasks/tests.md", "core/tasks/test-runs.md", "core/tasks/test-writing.md"];
const titles = [
  'See "A new test says what it guards" in `core/modules/tests.md`.',
  'See `core/modules/tests.md`, "Each test is measured".',
  'See `core/modules/tests.md` ("A pull request runs the tests its change can reach").',
  'See "The builders" in `core/modules/roles.md`.', "",
];
put("notes/split.md", titles.join("\n"));
put("notes/reference.txt", 'See `core/modules/roles.md`, "The builders".\n');
const agents = read("AGENTS.md"), imports = { "AGENTS.md": `@${oldTests}\n@${oldTests}\n`, ".kiro/steering/own.md": `#[[file:${oldTests}]]\n`,
  ".agents/rules/own.md": `@[tests.md](../../${oldTests})\n` };
for (const [file, text] of Object.entries(imports)) put(file, text);
writeMoved(project(dir), new Set());
const expected = { "AGENTS.md": destinations.map(f => `@${f}\n`).join(""), ".kiro/steering/own.md": destinations.map(f => `#[[file:${f}]]\n`).join(""),
  ".agents/rules/own.md": destinations.map(f => `@[${path.basename(f)}](../../${f})\n`).join("") };
const cited = [...destinations].reverse().map((f, i) => titles[i].replace(oldTests, f));
ok(read("notes/split.md") === [...cited, 'See "The builders" in `core/roles/orchestrator.md`.', ""].join("\n")
  && read("notes/reference.txt") === 'See `core/roles/orchestrator.md`, "The builders".\n',
  "an unambiguous title names the file that holds it, on either side of the path and in the original or a split file", read("notes/split.md"));
ok(Object.keys(expected).every(f => read(f) === expected[f]) && !movedPaths(project(dir)) && !writeMoved(project(dir), new Set()).length,
  "whole imports cover all parts once, the step is done and a repeat writes nothing", read("AGENTS.md"));
ok(wordsKept(imports, expected) && !wordsKept(imports, { ...expected, "AGENTS.md": "@core/tasks/tests.md\n" }),
  "a writer that imports only the primary file has lost part of the reading");
// A folder can replace a bare pointer, never a code example or the file a rule cites (#1430).
const topic = "`core/floor/topics.md`", folder = "`core/floor/topics/`", far = "in the project ".repeat(16);
const blocks = ["````md", "~~~"].map(open => [open, "```", topic, open.replace("md", "")].join("\r\n"));
const citations = [`topic 5 of ${topic}`, `Rule #10 of ${topic}`, `${topic}, § 3`, `Point 4, i.e. in ${topic}`,
  `Rule 7 ${far}of ${topic}`, `${topic} ${far}under section 2`];
const cases = [...blocks, `    read ${topic}`, ...citations, `${topic}’s limits`];
const note = i => `notes/topics${i}.md`;
cases.forEach((example, i) => put(note(i), `${example}\r\n\r\nSee ${topic}.\r\n`));
const many = `See ${topic}\n`.repeat(30000);
put("notes/pointers.md", many + "for Rule 9.\n" + topic);
gitSync(["add", "-A"], { cwd: dir });
writeMoved(project(dir), new Set());
cases.forEach((example, i) => ok(read(note(i)) === `${example}\r\n\r\nSee ${folder}.\r\n`,
  `the example or citation stays and the next pointer moves (${example.split("\r")[0].slice(0, 32)})`, read(note(i))));
ok(read("notes/pointers.md") === many + "for Rule 9.\n" + folder,
  "a final citation protects all 30000 pointers in its sentence but leaves the next one free");
ok(movedPaths(project(dir))?.includes(note(0)) && !writeMoved(project(dir), new Set()).length,
  "a repeat leaves unresolved folder references for the step's mend");
cases.forEach((_, i) => put(note(i), ""));
put("notes/pointers.md", "");
for (const eol of ["\n", "\r\n"]) {
  const run = text => {
    put("AGENTS.md", text);
    writeMoved(project(dir), new Set());
    return read("AGENTS.md");
  };
  for (const cite of [`Rule #10 of <!-- why -->${eol}${topic}.`, `${topic}${eol}for Rule 9. <!-- why -->`,
    `Rule 7 of <!-- why${eol}-->${eol}${topic}.`, `${topic}${eol}<!-- note -->${eol}for Rule 8.`]) {
    const start = cite + eol + "See ";
    ok(run(start + topic) === start + folder && movedPaths(project(dir))?.includes("AGENTS.md"),
      "only the bare pointer moves and the commented citation still needs a mend", read("AGENTS.md"));
  }
  const full = prefix => prefix + "x".repeat((1 << 20) - Buffer.byteLength(prefix + eol + topic)) + eol + topic;
  const limit = full("é");
  ok(run(limit) === limit.replace(topic, folder) && run("x" + limit) === "x" + limit,
    "the original file's byte limit includes its line ends");
  const line = `@${oldTests}${eol}`;
  ok(run(full(line)) === expected["AGENTS.md"].replaceAll("\n", eol) + full(line).slice(line.length),
    "expanding imports past the reader limit leaves the pointer alone");
}
const across = `~~~~\n${agents}\n${topic}\n~~~~\n\n1.  Paths\n\n    `;
put("AGENTS.md", imports["AGENTS.md"] + across + topic);
writeMoved(project(dir), new Set());
ok(read("AGENTS.md") === expected["AGENTS.md"] + across + folder,
  "a fence spans the untouched core after imports expand, but four spaces in a list can still be prose", read("AGENTS.md"));
const sample = "\n~~~\n@core/tasks/test-writing.md\n~~~\n";
const reads = text => ({ "AGENTS.md": text });
const longFence = "~~~~\n~~~\n@core/tasks/test-writing.md\n~~~~\n";
put("AGENTS.md", `@${oldTests}\n${longFence}`);
writeMoved(project(dir), new Set());
ok(read("AGENTS.md") === expected["AGENTS.md"] + longFence
  && !wordsKept(reads(`@${oldTests}\n${longFence}`), reads("@core/tasks/tests.md\n@core/tasks/test-runs.md\n" + longFence)),
  "a shorter fence inside an example cannot supply any of a live import's reading", read("AGENTS.md"));
// Kiro and Antigravity follow imports within a line. Identical indentation can mark a code block
// or a paragraph inside a list. Only the latter can supply an existing destination.
for (const file of [".kiro/steering/own.md", ".agents/rules/own.md"]) {
  const [first, second, last] = expected[file].split("\n"), two = `${first}\n${second}\n`;
  const examples = [
    `1.  Example:\n\n    ~~~\n    ${last}\n    ~~~`, `> ~~~\n> ${last}\n> ~~~`,
    `Example:\n\n    ${last}`, `~~~~\n~~~\n${last}\n~~~~`,
  ];
  for (const [i, context] of [...examples, `1.  Live:\n\n    ${last}`, `> ${last}`].entries()) {
    const start = context + "\n\n", original = start + imports[file], example = i < examples.length;
    put(file, original);
    writeMoved(project(dir), new Set());
    ok(read(file) === start + (example ? expected[file] : two)
      && wordsKept({ [file]: original }, { [file]: start + two }) === !example && !movedPaths(project(dir)),
      `${file}, context ${i + 1}: all destinations are live once when the step says done`, read(file));
  }
}
const aliases = { "AGENTS.md": "@./core/tasks/test-writing.md\n", ".kiro/steering/own.md": "#[[file:./core/tasks/test-writing.md]]\n",
  ".agents/rules/own.md": "@[writing](../.././core/tasks/test-writing.md)\n" };
for (const [f, line] of Object.entries(aliases)) put(f, line + imports[f]);
writeMoved(project(dir), new Set());
ok(Object.entries(aliases).every(([f, line]) => read(f) === line + expected[f].split("\n").slice(0, 2).join("\n") + "\n"
  && wordsKept({ [f]: line + imports[f] }, { [f]: read(f) })), "a destination already imported by another spelling is kept once in every entry format");
ok(!wordsKept(reads(imports["AGENTS.md"] + sample), reads(expected["AGENTS.md"].replace("@core/tasks/test-writing.md\n", "") + sample))
  && Object.keys(expected).every(f => !wordsKept({ [f]: imports[f] }, { [f]: expected[f].replaceAll("test-writing.md", "bugs.md") })),
  "a fenced example and a different destination both fail the proof of a whole reading");
const example = `~~~\n@${oldTests}\n~~~\n`, mixed = `${example}@./${destinations[2]}\n@${oldTests}  \n`;
const commented = `${example}@${oldTests} <!-- required -->\n`, quoted = '~~~\n\nSee `core/modules/roles.md`, "The builders".\n~~~\n';
put("AGENTS.md", commented + quoted);
writeMoved(project(dir), new Set());
ok(read("AGENTS.md") === commented + quoted && !wordsKept(reads(commented), reads(commented.replace(`@${oldTests}\n`, expected["AGENTS.md"]))),
  "a live import with a comment never lends its place to a fenced import, and a title inside a fence stays an example", read("AGENTS.md"));
const builders = 'Who builds: `core/modules/roles.md`, "The builders".\n';
put("AGENTS.md", example + agents + `\n@${oldTests}\n\n${builders}`);
writeMoved(project(dir), new Set());
ok(read("AGENTS.md") === example + agents + "\n" + expected["AGENTS.md"] + "\n" + builders.replace("modules/roles.md", "roles/orchestrator.md"),
  "the example before the core's part and the live import and roles citation after it are read at their own positions", read("AGENTS.md"));
put("AGENTS.md", mixed);
writeMoved(project(dir), new Set());
ok(read("AGENTS.md").startsWith(example + "@./core/tasks/test-writing.md\n") && !read("AGENTS.md").includes("@core/tasks/test-writing.md")
  && wordsKept(reads(mixed), reads(read("AGENTS.md"))) && !wordsKept(reads(mixed), reads(mixed.replace(`@${oldTests}\n`, expected["AGENTS.md"]))),
  "a fenced import stays an example, and a live relative path already supplies its destination", read("AGENTS.md"));
put("AGENTS.md", `@${oldTests}\n${sample}` + agents.replace("@core/floor/security.md", "@core/tasks/tests.md"));
writeMoved(project(dir), new Set());
ok(read("AGENTS.md") === "@core/tasks/test-runs.md\n@core/tasks/test-writing.md\n" + sample + agents.replace("@core/floor/security.md", "@core/tasks/tests.md"),
  "the core's part supplies one destination, a fenced example supplies none", read("AGENTS.md"));
const unsure = [
  'Read these modules in full:', '', '- `core/modules/tests.md` ("Tests")', '',
  'Read every section: `core/modules/roles.md` ("The builders").',
  'Files to read completely: `core/modules/roles.md` ("The builders").',
  "Read `core/modules/tests.md` when needed.", 'See `core/modules/tests.md`, "A test".',
  'See `core/modules/tests.md`, "Each test is measured" and "A new test says what it guards".',
  'Read `core/modules/tests.md` ("Tests") in full.', 'Read all of `core/modules/roles.md` ("The builders" is especially important).',
  'See `core/modules/tests.md`, "Each test is measured" and "A test that guards only what a release brings runs where the release is made".',
  'See `core/modules/tests.md`, "Each test is measured", point 999.', '- `core/modules/tests.md`', '', '("Each test is measured").',
  'Read all of', '`core/modules/tests.md`, "Each test is measured".', 'See `core/modules/tests.md`, "Each test is measured"', 'and "A new test says what it guards".',
  'See `core/modules/tests.md`, "Unknown title".', "@core/modules/roles.md", "#[[file:core/modules/tests.md:1-2]]", "",
].join("\n");
put("AGENTS.md", agents + unsure);
ok(!wordsKept(reads(unsure), reads(unsure.replace(oldTests, destinations[0]))), "an ambiguous split loses meaning if narrowed to just one file");
const marks = read("checks/sizes.json");
put("checks/sizes.json", JSON.stringify({ ...JSON.parse(marks), read: { [oldTests]: 111, [destinations[0]]: 222 } }));
writeMoved(project(dir), new Set());
const left = movedPaths(project(dir)) ?? "", kept = JSON.parse(read("checks/sizes.json")).read;
ok(read("AGENTS.md") === agents + unsure && destinations.every(f => left.includes(f)) && left.includes("core/roles/orchestrator.md"),
  "unresolved references remain open and the mend names every destination", left);
ok(kept[oldTests] === 111 && kept[destinations[0]] === 222 && left.includes("checks/sizes.json"),
  "a split mark cannot be merged into the primary file's mark", JSON.stringify(kept));
put("AGENTS.md", agents.replace("@core/floor/security.md", "@core/tasks/tests.md"));
put("checks/sizes.json", JSON.stringify({ ...JSON.parse(marks), read: { ...JSON.parse(marks).read, [oldTests]: 111 } }));
ok(startCounted(project(dir))?.includes(destinations[0]), "the start's check cannot count a split mark towards a specific import");
put("AGENTS.md", agents);
put("checks/sizes.json", marks);
const custom = scratchDir("moved-copy-"), full = 'Read `vendor/rules/modules/tests.md` in full.\n';
gitSync(["init", "-q"], { cwd: custom });
fs.writeFileSync(path.join(custom, "core-manifest.md"), read("core-manifest.md").replace("copied whole under core/", "copied whole under vendor/rules/"));
fs.writeFileSync(path.join(custom, "AGENTS.md"), full);
gitSync(["add", "-A"], { cwd: custom });
writeMoved(project(custom), new Set());
ok(movedPaths(project(custom))?.includes("AGENTS.md") && fs.readFileSync(path.join(custom, "AGENTS.md"), "utf8") === full,
  "a whole reading left under the copy named by the manifest still needs its mend");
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
