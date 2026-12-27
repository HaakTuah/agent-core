// #3359. A correct file list still gave reviewers and advisers a builder's job.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { files, TEMPLATES } from "../scripts/kit-files.mjs";
import { library, reading, taken, leftOut } from "../scripts/reading.mjs";
import { root } from "../scripts/scratch-core.mjs";

const read = file => readFileSync(`${root}/${file}`, "utf8").replace(/\r\n/g, "\n");
const kit = Object.fromEntries(files({ owner: "example", name: "Sample" }, "a".repeat(40), [],
  name => read(`${TEMPLATES}/${name}`)));
const core = library(root, "");
const guide = "tools/other-builders.md";
// Check the scope of the instructions, including when an import supplies builder text.
// Reading them correctly and keeping review independent still need judgment.
const words = text => text.replace(/\s+/g, " ");
const [all, builders] = read(guide).split(/^## Builders only$/m).map(words);
assert.doesNotMatch(all, /you are the task's builder|Handed a brief by another session: build/);
assert.match(all, /role.*owner or .*brief.*If none.*roles\/builder\.md/);
assert.match(all, /Reviewers.*independently.*without editing/);
assert.doesNotMatch(all, /build only|open the PR|make (them|the given tests) pass/i);
assert.match(all, /never change, skip or weaken/i);
assert.match(all, /every `@` file in full.*shared duties.*stop switch/);
assert.match(builders, /build only.*Open the PR/);
assert.match(builders, /unless host writes are reserved.*briefer.*reviews and merge/);
assert.match(builders, /Otherwise.*roles\/shared\/work-flow\.md/);
assert.match(builders, /Make the given tests pass/);
assert.doesNotMatch(all, /run [^.]*other builders' checks/i);
assert.match(builders, /other builders' checks.*before you finish.*save where.*test system/);
assert.match(all, /Report missing test requirements.*Never bypass/i);
const slot = read("README.md").split("\n").find(line => line.startsWith("| *other builders' checks*"));
assert.match(slot.split("|")[2], /\bbuilders?\b.*runs? before/i);
const fallback = words(read("roles/builder.md"));
assert.match(fallback, /Default only when no role.*in person with no role asks once/);
assert.match(fallback, /by default.*builder.*roles\/adviser\.md.*first answer asks/i);
assert.match(words(kit["AGENTS.md"]), /owner or your brief.*core\/roles\/builder\.md.*ask the owner/);
for (const prefix of ["", "core/"]) {
  const entry = prefix ? kit["AGENTS.md"] : read("AGENTS.md");
  const rules = prefix ? taken(core, leftOut(kit["core-manifest.md"]), prefix) : core;
  assert.ok(entry.includes(prefix + guide) && entry.includes(prefix + "scripts/reading.mjs <role>"));
  assert.doesNotMatch(entry, /builders like you/);
  if (prefix) assert.match(words(entry), /Only builders without a brief.*1\. Take the main lane/);
  for (const [role, duty] of [["reviewer", "shared/review-guidelines"], ["adviser", "shared/records"], ["builder", "shared/work-flow"]]) {
    const { start, task } = reading(rules, { role, tools: ["codex"] });
    for (const file of ["floor/security.md", `roles/${role}.md`, `roles/${duty}.md`, guide])
      assert.ok(start.includes(file), `${prefix}${role} needs ${file}`);
    assert.ok(task.some(({ file }) => file === "tools/codex.md"));
    assert.equal(start.includes("roles/builder.md"), role === "builder");
  }
}
