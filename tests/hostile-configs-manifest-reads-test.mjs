// Hostile tests of manifest-reads.mjs's notes, step-checks-modules.mjs, core-owned.mjs's stubs and the copy's modules
// (SECURITY.md, rule 5; the cases each file tries stand in scripts/hostile.mjs, "what the tests of the readers of a
// project's configs share"). Run by the core's tests workflow (.github/workflows/tests.yml). Git and Node's own
// modules.
//
//   node tests/hostile-configs-manifest-reads-test.mjs
import fs from "node:fs";
import path from "node:path";
import { BEGIN, END, converged, stubOf } from "../scripts/core-owned.mjs";
import { notes, projectNotes } from "../scripts/manifest-reads.mjs";
import { rewritten } from "../scripts/step-checks-modules.mjs";
import modules from "../scripts/steps/160-the-modules-a-project-takes.mjs";
import { BIG, configProject, pipe, thrown, timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, outside, confined } = configProject("manifest-reads", { git: false });
let said, ms;
pipe(path.join(outside, "pipe"));

const read = manifest => notes({ manifest, moduleTexts: { "a.md": "Reads the *progress file*." } });
for (const m of [null, undefined, 5, {}, ""]) {
  const n = read(m);
  ok(n.some(l => l.includes("cannot be read")), `manifest-reads.mjs: notes reads a manifest of ${JSON.stringify(m) ?? "undefined"} as taking no module it can tell, and says so`);
}
ok(read("Modules: `../../etc/passwd`, `/etc/x.md`.\n").some(l => l.includes("cannot be read") || l.includes("no module of the core")), "manifest-reads.mjs: notes reads paths on the Modules line as no module, and opens no file");
ok(read("Modules: <img src=x onerror=alert(1)>.\n").some(l => l.includes("cannot be read")), "manifest-reads.mjs: notes reads markup on the Modules line as no module, and only quotes it");
[said, ms] = timed(() => read(`Modules: ${Array.from({ length: BIG }, (_, i) => `\`m${i}.md\``).join(", ")}.\n${"*x ".repeat(1 << 20)}`));
ok(said.length === BIG + 1 && ms < 5000, `manifest-reads.mjs: notes reads a manifest of ${BIG} names and 3 MB in ${ms} ms, each name no module`);
// (a list of names the core moved and modules it keeps, each many times over, read by the step that places every
// module and written by its writer, each within the limit; #1259, point 1)
{
  const many = { manifest: `Modules: ${Array.from({ length: BIG }, (_, i) => i % 2 ? "git" : "cleaning").join(", ")}.\n`, files: [] };
  [said, ms] = timed(() => thrown(() => modules.check(many)));
  ok(!said.startsWith("raw") && ms < 5000, `step-checks-modules.mjs: the step of the modules reads ${BIG} names, half of them moved, in ${ms} ms`);
  [said, ms] = timed(() => thrown(() => rewritten(many, { except: ["done-when.md", "planning.md", "repositories.md"] })));
  ok(!said.startsWith("raw") && ms < 5000, `step-checks-modules.mjs: rewritten writes ${BIG} names, half of them moved, in ${ms} ms`);
}
// (a stub imported in many spellings, read once; a link open for 1 MB: #1272)
{
  const stub = `# Moved: x\n\n${Array.from({ length: 4 * BIG }, (_, i) => `@../t${i}.md`).join("\n")}`, want = `# C\n\n${BEGIN}\n@AGENTS.md\n${END}\n`;
  const rule = `${Array.from({ length: BIG }, (_, i) => `@core/${"./".repeat(i % 50)}modules/${"x/../".repeat(Math.floor(i / 50) % 20)}claude.md`).join("\n")}\n${"@core/modules/claude.md\n".repeat(BIG)}${want}`;
  let reads = 0;
  const seen = new Map(), at = f => stubOf(g => { reads += 1; return g === "core/modules/claude.md" ? stub : null; }, ".", f, seen);
  [said, ms] = timed(() => thrown(() => converged("CLAUDE.md", rule, want, [], () => true, at)));
  ok(!said.startsWith("raw") && reads === 1 && ms < 5000, `core-owned.mjs: ${2 * BIG} imports of a stub of ${4 * BIG} links read in ${ms} ms`);
  for (const open of ["Now in [`x`](", "[`x`]("]) {
    const long = `# Moved: x\n\n${open}${"a".repeat(1 << 20)} holds these rules now\n`;
    [said, ms] = timed(() => thrown(() => stubOf(() => long, ".", "x.md")));
    ok(!said.startsWith("raw") && ms < 5000, `core-owned.mjs: a stub's link "${open}" open for 1 MB read in ${ms} ms`);
  }
}
// (a number has no place in the manifest's lines this reader reads: no case of one out of range applies)
// (a module of the copy that is a link, and a manifest that is one, to a pipe, are read as no module and as unread)
if (fs.existsSync(path.join(outside, "pipe"))) {
  const home = path.join(p, "home"), put = (f, t) => { fs.mkdirSync(path.dirname(path.join(home, f)), { recursive: true }); fs.writeFileSync(path.join(home, f), t); };
  for (const d of ["roles/shared", "tasks", "tools"]) put(`${d}/a${d.length}.md`, "# A module\n");
  fs.symlinkSync(path.join(outside, "pipe"), path.join(home, "tasks/linked.md"));
  put("core-manifest.md", "Modules: all.\n");
  [said, ms] = timed(() => thrown(() => ok(!projectNotes(home, home).some(l => l.includes("linked")), "manifest-reads.mjs: a module of the copy that is a link is no module")));
  ok(!said && ms < 5000, `manifest-reads.mjs: the copy's modules read in ${ms} ms, a link among them never opened`);
  fs.rmSync(path.join(home, "core-manifest.md")); fs.symlinkSync(path.join(outside, "pipe"), path.join(home, "core-manifest.md"));
  [said, ms] = timed(() => thrown(() => projectNotes(home, home)));
  ok(/stands but/.test(said) && ms < 5000, `manifest-reads.mjs: a manifest that is a link to a pipe is said unread, never read as one that takes nothing, in ${ms} ms`);
  fs.rmSync(home, { recursive: true, force: true });
}
fs.rmSync(path.join(outside, "pipe"), { force: true });
ok(confined(), "manifest-reads.mjs: nothing was written outside the project");
done("manifest-reads.mjs's hostile configs");
