// #2697. The optional procedure must reach the people acting on an offer without
// making every project read it. Selection and pointers prove delivery alone.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { root, scratchDir } from "../scripts/scratch-core.mjs";
import { FLOOR, library, leftOut, reading, taken } from "../scripts/reading.mjs";
import { FORMS, rendered } from "../scripts/kit-skills.mjs";

const topic = "floor/topics/contributions.md";
const text = file => fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
const project = scratchDir("contribution-");
for (const dir of ["floor", "roles", "tasks"])
  fs.cpSync(path.join(root, dir), path.join(project, "core", dir), { recursive: true });
for (const [dir, prefix] of [[root, ""], [project, "core/"]]) {
  const sources = library(dir, prefix);
  const available = taken(sources, leftOut("Modules: all"), prefix);
  for (const role of ["orchestrator", "reviewer", "builder", "adviser"]) {
    const plan = kinds => reading(available, { role, kinds });
    const routine = plan(["security-review"]);
    assert.ok(routine.start.includes(FLOOR));
    assert.ok(![...routine.start, ...routine.task.map(t => t.file)].includes(topic));
    const requested = plan(["contribution"]);
    assert.deepEqual(requested.start, routine.start);
    assert.ok(requested.task.some(t => t.file === topic), `${role} needs the procedure under ${prefix || "the core"}`);
  }
  const pointers = [...rendered(dir, prefix).values()].filter(v => v.includes(`Read \`${prefix}${topic}\` whole`));
  assert.equal(pointers.length, FORMS.length);
}
assert.ok(text("floor/owner-guide.md").includes("(topics/contributions.md)"));
assert.ok(text(FLOOR).split("**4.")[1].split("**8.")[0].includes(topic));
assert.ok(text("roles/orchestrator.md").split("**On every wake,")[1].split("**The scheduled look")[0].includes(topic));
console.log("ok   contribution duties reachable from the floor, wake, role reader and kit only on request");
