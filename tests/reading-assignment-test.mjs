// #3359. A correct file list still gave reviewers and advisers a builder's job.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BEGIN, END, converged } from "../scripts/core-owned.mjs";
import { ENTRY } from "../scripts/entry-files.mjs";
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
// Release 11's greeting and queue directions survive sync outside the core's part.
// Include a project duty that still applies to a named reader.
const older = `The owner decides; builders like you build it.
${BEGIN}
@core-manifest.md
@core/floor/security.md
@core/roles/builder.md
@core/roles/shared/how-to-work.md
@core/roles/shared/inbox.md
@core/roles/shared/work-flow.md
${END}
A session handed a brief starts from it instead (\`core/tools/other-builders.md\`).
1. Take the main lane's next entry in \`docs/PROGRESS.md\`.
2. Read what that command prints for it, as a builder, and what that entry names.
Reviewers here also check the glossary.
`;
const sync = converged("AGENTS.md", older, kit["AGENTS.md"]);
assert.equal(sync.left, undefined);
const upgraded = sync.text ?? older;
assert.equal(upgraded, older);
// Check that the imported introduction addresses the old greeting, assignments,
// unbriefed work and local duties. Reviewers judge what it says about each.
const intro = fallback.split("**Reads at its start:**")[0];
assert.match(intro, /builders like you/i);
assert.match(intro, /\bowner\b/i);
assert.match(intro, /\bbrief\b/i);
assert.match(intro, /\b(queue|main lane)\b/i);
assert.match(intro, /\bunbriefed\b|\b(no|without a) brief\b/i);
assert.match(intro, /\bproject\b/i);
// Claude imports through AGENTS without the other-tools guide.
const { pulls } = ENTRY.find(e => e.file === "CLAUDE.md");
assert.ok(pulls(kit["CLAUDE.md"]).includes("AGENTS.md"));
for (const entry of [kit["AGENTS.md"], upgraded]) {
  assert.ok(pulls(entry).includes("core/roles/builder.md"));
  assert.ok(pulls(entry).includes("core/roles/shared/work-flow.md"));
}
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
