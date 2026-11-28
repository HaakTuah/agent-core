// Tests the measure of when each line of what a session reads applies (scripts/applies.mjs; #692, point 1): a file's
// blocks, their keys, the slots read from the README, what a block counts as for a repository, the sums, the core's
// reading measured whole, a project's that leaves a module out, and its failures, each with its mend. Run by the
// core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/applies-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blocks, measure, report, slots, TAG, verdict } from "../scripts/applies.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 1500).replace(/\n/g, "\n     ")}`}`); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ---- a file's blocks ----
const text = "# Title\n\nRead when a task calls for it,\nwrapped.\n\n- **One.** A rule\n  that wraps.\n  - a sub-item\n- Two.\n\n```\na\n\nb\n```\n\n## Next\nA paragraph.\n";
const b = blocks(text);
ok(same(b.map(x => x.text.trim().split("\n")[0]), ["# Title", "Read when a task calls for it,", "- **One.** A rule", "- a sub-item", "- Two.", "```", "## Next", "A paragraph."]),
  "a heading, a paragraph with its wrapped lines, each list item and sub-item, and a fenced block with its blank line are a block each");
ok(b.map(x => x.text).join("") === text && b.reduce((n, x) => n + x.bytes, 0) === Buffer.byteLength(text), "the blocks join to the whole text, so their bytes add up to the file's");
ok(blocks("x\r\n").reduce((n, x) => n + x.bytes, 0) === 2, "a carriage return before a line feed is not counted, as the reading-size check counts a file");
ok(same(blocks(text).map(x => x.key), b.map(x => x.key)) && blocks("- a\n- a\n").map(x => x.key)[1].endsWith("-2") && blocks("- one  rule\n")[0].key === blocks("- one rule\n")[0].key,
  "a block's key is the same on every run, a repeated block is numbered, and white space alone changes no key");

// ---- the slots, and what a block counts as ----
const readme = "# R\n\n## Slots\n\n| Slot | What | Mark |\n| --- | --- | --- |\n| *progress file* | the queue | x |\n| *code reviewers*, *security reviewer* | rows | y |\n\n## After\n| *not a slot* | z |\n";
ok(same(slots(readme), ["progress file", "code reviewers", "security reviewer"]), "the slots are the italic names of the first cell of each row of the table under \"Slots\", and nothing after it");
ok(verdict("always", "the *progress file* holds order", ["core"], ["progress file"]) === "placeholder" && verdict("always", "the **progress file**", ["core"], ["progress file"]) === "applies",
  "a block that applies everywhere counts as read through a placeholder where it names a slot in italics");
ok(verdict("core", "", ["core"], []) === "applies" && verdict("core", "", ["project"], []) === "not about it" && verdict("kind:game", "", ["project", "kind:game"], []) === "applies" && verdict("fact:kiro", "", ["project"], []) === "not about it",
  "a narrower tag applies where the repository's profile meets it, and is not about it where it does not");
ok(["always", "core", "project", "kind:game", "fact:other-host"].every(t => TAG.test(t)) && !["placeholder", "kind:", "Fact:x", "fact:x y", ""].some(t => TAG.test(t)), "a tag is one of the five forms, and a placeholder is never given by hand");

// ---- the sums ----
const files = { "a.md": "# A\n\n- a *progress file* line\n- a core line\n", "b.md": "# B\n" };
const ka = blocks(files["a.md"]).map(x => x.key);
const tags = { "a.md": { [ka[0]]: "always", [ka[1]]: "always", [ka[2]]: "core" } };
const s = measure(["a.md", "b.md"], f => files[f], tags, ["project"], ["progress file"]);
ok(s.blocks === 4 && s.tagged === 3 && same(s.untagged, [["b.md", blocks(files["b.md"])[0].key]]), "both counts are given, the blocks the files hold beside those tagged, and each untagged block is named by file and key");
ok(s.bytes === Buffer.byteLength(files["a.md"] + files["b.md"]) && s.byVerdict["not about it"] === Buffer.byteLength("- a core line\n") && s.byVerdict.placeholder === Buffer.byteLength("- a *progress file* line\n") && s.byTag.core === s.byVerdict["not about it"],
  "the bytes are summed under each tag and each verdict, for the repository's profile");

// ---- the core's reading measured whole, and a project's ----
const library = report({ tags: new Proxy({}, { get: () => new Proxy({}, { get: () => "always" }) }), profile: ["core"] });
ok(library.untagged.length === 0 && library.lines.some(l => l.startsWith("start, builder: ")) && library.lines.some(l => l.startsWith("kind screen: ")) && library.lines.at(-1).startsWith("every file: "),
  "the core's own reading is measured for each role's start, each kind of task and every file", library.lines.slice(0, 3).join("\n"));
const kb = (lines, name) => Number(/: ([\d.]+) KB/u.exec(lines.find(l => l.startsWith(`${name}: `)) ?? "")?.[1] ?? NaN);
const project = report({ tags: new Proxy({}, { get: () => new Proxy({}, { get: () => "always" }) }), profile: ["project"], manifest: "Floor: whole. Modules: all.\nNot taken: `tasks/screens.md` (no screen)\n" });
ok(kb(project.lines, "every file") < kb(library.lines, "every file") && !project.lines.some(l => l.startsWith("kind audit: ") && / 4 files/u.test(l)),
  "a project's reading leaves out the modules its manifest does not take, and the core's own rules for a kind of change", project.lines.at(-1));

// ---- run whole: its output and its failures ----
const tmp = scratchDir("applies-test-");
const run = (...args) => spawnSync(process.execPath, [path.join(root, "scripts/applies.mjs"), ...args], { cwd: tmp, encoding: "utf8" });
const listed = run("--blocks", "roles/builder.md");
ok(listed.status === 0 && listed.stdout.split("\n").filter(Boolean).every(l => /^roles\/builder\.md [0-9a-f]{10}(?:-\d+)? \d+ /u.test(l)), "--blocks lists each block of a file with its key, its bytes and its first words", listed.stdout.slice(0, 300));
const none = run(), bad = (fs.writeFileSync(path.join(tmp, "bad.json"), "{"), run(path.join(tmp, "bad.json"))), half = run(path.join(tmp, "bad.json"), "--is", "kind:game");
ok(none.status === 1 && mended(none.stderr) && bad.status === 1 && mended(bad.stderr) && half.status === 1 && mended(half.stderr), "with no tags file, one that is no JSON, or --is without --manifest, it fails with its mend", none.stderr + bad.stderr + half.stderr);
fs.writeFileSync(path.join(tmp, "empty.json"), JSON.stringify({ core: ["core"], tags: {} }));
const empty = run(path.join(tmp, "empty.json"));
ok(empty.status === 1 && mended(empty.stdout, { from: root }) && /FAIL: \d+ blocks have no tag/u.test(empty.stdout) && empty.stdout.includes("Profile: core"), "a block left untagged fails the measure, with its mend and the keys", empty.stdout.slice(-400));
fs.writeFileSync(path.join(tmp, "wrong.json"), JSON.stringify({ core: ["core", "Kind:x"], tags: {} }));
const wrong = run(path.join(tmp, "wrong.json"));
ok(wrong.status === 1 && mended(wrong.stderr) && wrong.stderr.includes("Kind:x"), "a profile that holds no tag fails, naming it", wrong.stderr);
fs.rmSync(tmp, { recursive: true, force: true });

console.log(`${failed ? "FAIL" : "ok  "} ${count} assertions on the measure of when each line applies${failed ? `, ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
