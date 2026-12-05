// Tests the measure of when each line of what a session reads applies (scripts/applies.mjs; #692, point 1): a file's
// blocks, their keys, the slots read from the README, what a block counts as for a repository, the sums, a tag that names no block, each kind's
// and fact's lines outside a file of its own against the mark of #692's point 3, each file whose lines are for two
// places, to be split (point 5), a builder's start in a project against the mark of point 4, the core's reading measured whole, a project's that leaves a module out, and its command line in this process, its failures
// each with its mend. Run by the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/applies-test.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocks as blocksOf, caseLine, cases, line, main, measure, MODULE_MARK, placeOf, RENDER_MARK, renderLine, report, slots, splitLine, splits, staleTags, TAG, verdict } from "../scripts/applies.mjs";
import { markdownReader } from "../scripts/markdown.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

const md = await markdownReader(), blocks = text => blocksOf(text, md);

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- a file's blocks ----
const text = "# Title\n\nRead when a task calls for it,\nwrapped.\n\n- **One.** A rule\n  that wraps.\n  - a sub-item\n- Two.\n\n```\na\n\nb\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n## Next\nA paragraph.\n";
const b = blocks(text);
ok(same(b.map(x => x.text.trim().split("\n")[0]), ["# Title", "Read when a task calls for it,", "- **One.** A rule", "- a sub-item", "- Two.", "```", "| A | B |", "## Next", "A paragraph."]),
  "a heading, a paragraph with its wrapped lines, each list item and sub-item, a fenced block with its blank line and a table with its rows are a block each", JSON.stringify(b.map(x => x.text)));
ok(b.map(x => x.text).join("") === text && b.reduce((n, x) => n + x.bytes, 0) === Buffer.byteLength(text), "the blocks join to the whole text, so their bytes add up to the file's");
ok(blocks("x\r\n").reduce((n, x) => n + x.bytes, 0) === 2, "a carriage return before a line feed is not counted, as the reading-size check counts a file");
ok(same(blocks(text).map(x => x.key), b.map(x => x.key)) && blocks("- a\n- a\n").map(x => x.key)[1].endsWith("-2") && blocks("- one  rule\n")[0].key === blocks("- one rule\n")[0].key,
  "a block's key is the same on every run, a repeated block is numbered, and white space alone changes no key");

// ---- the slots, and what a block counts as ----
const readme = "# R\n\n## Slots\n\n| Slot | What | Mark |\n| --- | --- | --- |\n| *progress file* | the queue | x |\n| *code reviewers*, *security reviewer* | rows | y |\n\n## After\n| *not a slot* | z |\n";
ok(same(slots(readme), ["progress file", "code reviewers", "security reviewer"]), "the slots are the italic names of the first cell of each row of the table under \"Slots\", and nothing after it");
ok(verdict("always", "the *progress file* holds order", ["core"], ["progress file"]) === "placeholder" && verdict("always", "the **progress file**", ["core"], ["progress file"]) === "applies",
  "a block that applies everywhere counts as read through a placeholder where it names a slot in italics");
ok(verdict("kind:game", "the *progress file* holds order", ["project", "kind:game"], ["progress file"]) === "placeholder" && verdict("kind:game", "the *progress file*", ["project"], ["progress file"]) === "not about it" && verdict("always", "the *progress\n  file* holds order", ["core"], ["progress file"]) === "placeholder",
  "a narrower block that applies counts as read through a placeholder too, and a slot's name wrapped across lines is read");
ok(verdict("core", "", ["core"], []) === "applies" && verdict("core", "", ["project"], []) === "not about it" && verdict("kind:game", "", ["project", "kind:game"], []) === "applies" && verdict("fact:kiro", "", ["project"], []) === "not about it",
  "a narrower tag applies where the repository's profile meets it, and is not about it where it does not");
ok(["always", "core", "project", "kind:game", "fact:other-host"].every(t => TAG.test(t)) && !["placeholder", "kind:", "Fact:x", "fact:x y", ""].some(t => TAG.test(t)), "a tag is one of the five forms, and a placeholder is never given by hand");

// ---- the sums ----
const files = { "a.md": "# A\n\n- a *progress file* line\n- a core line\n", "b.md": "# B\n" };
const ka = blocks(files["a.md"]).map(x => x.key);
const tags = { "a.md": { [ka[0]]: "always", [ka[1]]: "always", [ka[2]]: "core" } };
const s = measure(["a.md", "b.md"], f => files[f], tags, ["project"], ["progress file"], md);
ok(s.blocks === 4 && s.tagged === 3 && same(s.untagged, [["b.md", blocks(files["b.md"])[0].key]]), "both counts are given, the blocks the files hold beside those tagged, and each untagged block is named by file and key");
const stale = staleTags({ ...tags, "a.md": { ...tags["a.md"], "0000000000": "core" }, "gone.md": { [ka[0]]: "always" }, "c.md": "always" }, ["a.md", "b.md"], f => files[f], md);
ok(same(stale, ["a.md 0000000000", `gone.md ${ka[0]}`]), "a tag whose key names no block of its file, or whose file is not read, is named stale by file and key, and the tags that name a block are not", JSON.stringify(stale));
ok(s.bytes === Buffer.byteLength(files["a.md"] + files["b.md"]) && s.byVerdict["not about it"] === Buffer.byteLength("- a core line\n") && s.byVerdict.placeholder === Buffer.byteLength("- a *progress file* line\n") && s.byTag.core === s.byVerdict["not about it"],
  "the bytes are summed under each tag and each verdict, for the repository's profile");
ok(line("x", measure(["a.md"], f => files[f], tags, ["project"], ["progress file"], md)) === "x: 0.0 KB in 1 files; blocks 3, tagged 3; applies 0.0 KB, placeholder 0.0 KB, not about it 0.0 KB (89% of it either); always 0.0 KB, core 0.0 KB",
  "a line gives the sums under each verdict, the share and the bytes under each tag", line("x", measure(["a.md"], f => files[f], tags, ["project"], ["progress file"], md)));
const wrongTag = measure(["a.md"], f => files[f], { "a.md": { [ka[0]]: "always", [ka[1]]: "Kind:x", [ka[2]]: "placeholder" } }, ["project"], [], md);
ok(wrongTag.tagged === 1 && same(wrongTag.untagged.map(([, k]) => k), [ka[1], ka[2]]), "a tag of no form in the tags file counts as untagged, a placeholder given by hand among them");

// ---- each kind and fact: its lines outside a file of its own, and whether they earn a module (#692, point 3) ----
const big = "x".repeat(MODULE_MARK);
const spread = { "own.md": "# Own\n\n- a team line\n", "m1.md": `# M1\n\n${big}\n\n- a private line\n`, "m2.md": `# M2\n\n${big}\n\n- p2 ${big}\n\n- a sold line\n` };
const keysOf = f => blocks(spread[f]).map(x => x.key);
const [o, m1, m2] = ["own.md", "m1.md", "m2.md"].map(keysOf);
const spreadTags = { "own.md": { [o[0]]: "always", [o[1]]: "kind:team" }, "m1.md": { [m1[0]]: "always", [m1[1]]: "always", [m1[2]]: "fact:private" }, "m2.md": { [m2[0]]: "always", [m2[1]]: "always", [m2[2]]: "fact:private", [m2[3]]: "kind:sold" } };
const found = cases(["own.md", "m1.md", "m2.md"], f => spread[f], spreadTags, md), byCase = Object.fromEntries(found.map(c => [c.tag, c]));
ok(same(found.map(c => c.tag), ["fact:private", "kind:sold", "kind:team"]) && same(byCase["kind:team"].own, ["own.md"]) && byCase["kind:team"].bytes === 0 &&
  same(byCase["fact:private"].in, ["m1.md", "m2.md"]) && byCase["fact:private"].bytes === Buffer.byteLength(`- a private line\n- p2 ${big}\n\n`),
  "each kind and fact is summed outside the files where its lines are half the bytes or more, the most first", JSON.stringify(found).slice(0, 600));
ok(/^case fact:private: 4\.0 KB outside a file of its own, in 2 files; none of its own, and it earns one: /u.test(caseLine(byCase["fact:private"])) &&
  /^case kind:sold: 0\.0 KB outside a file of its own, in 1 files; none of its own, under the mark, 4\.0 KB$/u.test(caseLine(byCase["kind:sold"])) &&
  caseLine(byCase["kind:team"]) === "case kind:team: 0.0 KB outside a file of its own, in 0 files; its own: own.md",
  "a case with no file of its own whose lines reach the mark is named as earning a module; one under it, or with a file of its own, is not", found.map(caseLine).join("\n"));

// ---- each file whose lines are for two places, to be split (#692, point 5) ----
const placed = { "floor/x.md": "# F\n\n- a core line\n", "tasks/one.md": "# One\n\n- a game line\n- a team line\n", "tasks/two.md": "# Two\n\n- a project line\n- a core line, longer\n", "core-changes/c.md": "# C\n\n- a line a project reads\n" };
const pk = f => blocks(placed[f]).map(x => x.key), [fk, ok1, tk, ck] = ["floor/x.md", "tasks/one.md", "tasks/two.md", "core-changes/c.md"].map(pk);
const placedTags = { "floor/x.md": { [fk[0]]: "always", [fk[1]]: "core" }, "tasks/one.md": { [ok1[0]]: "always", [ok1[1]]: "kind:game", [ok1[2]]: "kind:team" },
  "tasks/two.md": { [tk[0]]: "always", [tk[1]]: "project", [tk[2]]: "core" }, "core-changes/c.md": { [ck[0]]: "core", [ck[1]]: "always" } };
const split = splits(Object.keys(placed), f => placed[f], placedTags, md), bytesOf = t => Buffer.byteLength(t);
ok(same(split.map(x => x.file), ["floor/x.md", "tasks/two.md", "core-changes/c.md"]) && placeOf("always") === placeOf("kind:game") && placeOf("fact:private") === placeOf("always") &&
  same(split[1].places, [["the core alone", bytesOf("- a core line, longer\n")], ["a project alone", bytesOf("- a project line\n")], ["every project and the core", bytesOf("# Two\n\n")]]),
  "a file is named where its lines are for two places or more, each place's bytes given, the most first; a kind's or a fact's lines stand with every project's, so a file of them alone is not", JSON.stringify(split));
ok(splitLine(split[2]) === "split core-changes/c.md: lines for every project and the core 0.0 KB, the core alone 0.0 KB; split, each place's lines into a file of its folder (#692, point 5)" &&
  splitLine(split[0]).endsWith("split only on the owner's yes, as a change to it (floor rule 3; #692, points 6 and 11)") && splitLine({ file: "roles/shared/review-guidelines.md", places: [] }).includes("on the owner's yes"),
  "a split is said with its places, and one of the floor or the review guidelines waits for the owner's yes", split.map(splitLine).join("\n"));
const untaggedSplit = splits(["tasks/two.md"], f => placed[f], { "tasks/two.md": { [tk[0]]: "core", [tk[1]]: "Project" } }, md);
ok(untaggedSplit.length === 0, "a block with no tag, or one of no form, puts its file in no place", JSON.stringify(untaggedSplit));
const tied = { "tasks/tie.md": "# T\n\n- core one\n- proj one\n" }, tieKeys = blocks(tied["tasks/tie.md"]).map(x => x.key);
const tie = splits(Object.keys(tied), f => tied[f], { "tasks/tie.md": { [tieKeys[0]]: "always", [tieKeys[1]]: "core", [tieKeys[2]]: "project" } }, md);
ok(same(tie[0]?.places.map(([p]) => p), ["a project alone", "the core alone", "every project and the core"]),
  "two places of equal bytes are given in the order of their names", JSON.stringify(tie));

// ---- the core's reading measured whole, and a project's ----
const library = report({ tags: new Proxy({}, { get: () => new Proxy({}, { get: () => "always" }) }), profile: ["core"], md });
const toolsKeys = blocks(fs.readFileSync(path.join(root, "tasks/tools.md"), "utf8")).map(x => x.key);
const oneSplit = report({ tags: new Proxy({}, { get: (_, f) => new Proxy({}, { get: (__, k) => (f === "tasks/tools.md" && k !== toolsKeys[0] ? "core" : "always") }) }), profile: ["core"], md });
ok(library.lines.every(l => !l.startsWith("split ")) && same(oneSplit.lines.filter(l => l.startsWith("split ")).map(l => l.split(":")[0]), ["split tasks/tools.md"]),
  "the report names a file whose lines are for two places, and none where every line is for every project and the core", oneSplit.lines.filter(l => l.startsWith("split ")).join("\n"));
ok(library.untagged.length === 0 && library.lines.some(l => l.startsWith("start, builder: ")) && library.lines.some(l => l.startsWith("kind screen: ")) && library.lines.at(-1).startsWith("every file: "),
  "the core's own reading is measured for each role's start, each kind of task and every file", library.lines.slice(0, 3).join("\n"));
const kb = (lines, name) => Number(/: ([\d.]+) KB/u.exec(lines.find(l => l.startsWith(`${name}: `)) ?? "")?.[1] ?? NaN);
const project = report({ tags: new Proxy({}, { get: () => new Proxy({}, { get: () => "always" }) }), profile: ["project"], md, manifest: "Floor: whole. Modules: `tasks/tools.md`.\nNot taken: `tasks/screens.md` (no screen)\n" });
ok(kb(project.lines, "every file") < kb(library.lines, "every file") && library.lines.some(l => l.startsWith("file tasks/screens.md: ")) && library.lines.some(l => l.startsWith("file core-changes/")) &&
  !project.lines.some(l => l.startsWith("file tasks/screens.md: ") || l.startsWith("file core-changes/")),
  "a project's reading leaves out the modules its manifest does not take, and the core's own rules for a kind of change", project.lines.filter(l => l.startsWith("file ")).join("\n").slice(0, 600));

const screenKeys = blocks(fs.readFileSync(path.join(root, "tasks/screens.md"), "utf8")).map(x => x.key);
const screenTags = new Proxy({}, { get: (_, f) => (f === "tasks/screens.md" ? Object.fromEntries(screenKeys.map(k => [k, "kind:screen"])) : new Proxy({}, { get: () => "always" })) });
const withCases = report({ tags: screenTags, profile: ["project"], md, manifest: "Floor: whole. Modules: `tasks/tools.md`.\nNot taken: `tasks/screens.md` (no screen)\n" });
ok(withCases.lines.at(-2) === "case kind:screen: 0.0 KB outside a file of its own, in 0 files; its own: tasks/screens.md" && withCases.lines.at(-3).startsWith("every file: "),
  "the report gives each case after every file, a file of a case's own counted as its own where the manifest leaves it out", withCases.lines.slice(-3).join("\n"));
ok(new RegExp(`^rendering: a builder's start is \\d+\\.\\d% not about this project or behind a placeholder \\([\\d.]+ KB of ${kb(withCases.lines, "start, builder").toFixed(1)} KB\\); (?:under|past) the mark, a fifth: `, "u").test(withCases.lines.at(-1)) &&
  !library.lines.some(l => l.startsWith("rendering: ")),
  "a project's report ends with whether a builder's start passes the mark of a rendering, and the core's, which renders nothing, gives no such line", withCases.lines.at(-1));

const builderKeys = blocks(fs.readFileSync(path.join(root, "roles/builder.md"), "utf8")).map(x => x.key);
const coreTags = new Proxy({}, { get: (_, f) => (f === "roles/builder.md" ? Object.fromEntries(builderKeys.map(k => [k, "core"])) : new Proxy({}, { get: () => "always" })) });
const offCore = report({ tags: coreTags, profile: ["project"], md, manifest: "Floor: whole.\n" }).lines;
const startSaid = /placeholder ([\d.]+) KB, not about it ([\d.]+) KB/u.exec(offCore.find(l => l.startsWith("start, builder: ")) ?? ""), renderSaid = /\(([\d.]+) KB of ([\d.]+) KB\)/u.exec(offCore.at(-1));
ok(startSaid && renderSaid && Number(startSaid[2]) > 0 && Math.abs(Number(startSaid[1]) + Number(startSaid[2]) - Number(renderSaid[1])) <= 0.1 && Number(renderSaid[2]) === kb(offCore, "start, builder"),
  "the line of a rendering gives the same sums as the line of a builder's start, a block whose tag the project does not meet counted not about it", [offCore.find(l => l.startsWith("start, builder: ")), offCore.at(-1)].join("\n"));

// ---- a builder's start against the mark past which a project's rules are rendered (#692, point 4) ----
const startOf = (placeholder, notAbout, bytes) => ({ bytes, byVerdict: { applies: bytes - placeholder - notAbout, placeholder, "not about it": notAbout } });
ok(RENDER_MARK === 0.2 && renderLine(startOf(1024, 1024, 10240)) === "rendering: a builder's start is 20.0% not about this project or behind a placeholder (2.0 KB of 10.0 KB); under the mark, a fifth: its copy is read as it stands (#692, point 4)" &&
  renderLine(startOf(1024, 1025, 10240)).includes("20.0% not about") && renderLine(startOf(1024, 1025, 10240)).includes("under the mark") &&
  renderLine(startOf(1024, 1035, 10240)).includes("20.1% not about") && renderLine(startOf(1024, 1035, 10240)).endsWith("past the mark, a fifth: the rules are rendered for it (#692, point 4)") &&
  renderLine(startOf(1024, 1030, 10240)).includes("20.1% not about") && renderLine(startOf(1024, 1030, 10240)).includes("past the mark") &&
  renderLine(startOf(2059, 0, 10240)).includes("past the mark") && renderLine(startOf(0, 2059, 10240)).includes("past the mark") && renderLine(startOf(0, 0, 0)).includes("0.0% not about this project") && renderLine(startOf(0, 0, 0)).includes("under the mark"),
  "a builder's start is past the mark only where more than a fifth of it, as printed to a tenth, is not about the project or behind a placeholder, either counting, and an empty one is under it",
  [renderLine(startOf(1024, 1024, 10240)), renderLine(startOf(1024, 1025, 10240)), renderLine(startOf(1024, 1035, 10240))].join("\n"));

// ---- its command line, run in this process: its output and its failures ----
const tmp = scratchDir("applies-test-");
const run = (...args) => { const out = [], err = []; const status = main(args, md, { log: l => out.push(l), error: l => err.push(l) }); return { status, stdout: out.join("\n"), stderr: err.join("\n") }; };
const listed = run("--blocks", "roles/builder.md");
ok(listed.status === 0 && listed.stdout.split("\n").filter(Boolean).every(l => /^roles\/builder\.md [0-9a-f]{10}(?:-\d+)? \d+ /u.test(l)), "--blocks lists each block of a file with its key, its bytes and its first words", listed.stdout.slice(0, 300));
const noFile = run("--blocks");
ok(noFile.status === 1 && mended(noFile.stderr) && noFile.stderr.includes("--blocks is given no file"), "--blocks with no file fails with its mend", noFile.stderr);
const none = run(), bad = (fs.writeFileSync(path.join(tmp, "bad.json"), "{"), run(path.join(tmp, "bad.json"))), gone = run(path.join(tmp, "gone.json"));
fs.writeFileSync(path.join(tmp, "empty.json"), JSON.stringify({ core: ["core"], tags: {} }));
const half = run(path.join(tmp, "empty.json"), "--is", "kind:game"), otherHalf = run(path.join(tmp, "empty.json"), "--manifest", path.join(tmp, "empty.json"));
ok([none, bad, gone, half, otherHalf].every(r => r.status === 1 && mended(r.stderr)) && bad.stderr.includes("is no JSON") && !bad.stderr.includes("{\"") && gone.stderr.includes("ENOENT") && [half, otherHalf].every(r => r.stderr.includes("given apart")),
  "with no tags file, one not there, one that is no JSON, or --is or --manifest without the other, it fails with its mend", [none, bad, gone, half, otherHalf].map(r => r.stderr).join("\n"));
const empty = run(path.join(tmp, "empty.json"));
ok(empty.status === 1 && mended(empty.stdout, { from: root }) && /FAIL: \d+ blocks have no tag/u.test(empty.stdout) && empty.stdout.includes("Profile: core"), "a block left untagged fails the measure, with its mend and the keys", empty.stdout.slice(-400));
fs.writeFileSync(path.join(tmp, "left.json"), JSON.stringify({ core: ["core"], tags: { "roles/builder.md": { "0000000000": "always" } } }));
const left = run(path.join(tmp, "left.json"));
ok(left.status === 1 && mended(left.stdout, { from: root }) && /FAIL: 1 tags name no block of the files read/u.test(left.stdout) && left.stdout.includes("  roles/builder.md 0000000000"),
  "a tag left behind by a block moved or gone fails the measure, with its mend and its file and key", left.stdout.slice(-400));
fs.writeFileSync(path.join(tmp, "wrong.json"), JSON.stringify({ core: ["core", "Kind:x"], tags: {} }));
const wrong = run(path.join(tmp, "wrong.json"));
ok(wrong.status === 1 && mended(wrong.stderr) && wrong.stderr.includes("Kind:x"), "a profile that holds no tag fails, naming it", wrong.stderr);
fs.rmSync(tmp, { recursive: true, force: true });

console.log(`${failed ? "FAIL" : "ok  "} ${count} assertions on the measure of when each line applies${failed ? `, ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
