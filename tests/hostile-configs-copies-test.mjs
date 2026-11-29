// Hostile tests of copies.mjs, run from a scratch project's copy of the core (SECURITY.md, rule 5; the cases each file
// tries stand in scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's
// tests workflow (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-copies-test.mjs
import fs from "node:fs";
import path from "node:path";
import { BIG, configProject } from "../scripts/hostile.mjs";
import { shapeFaults } from "../scripts/schemas.mjs";
import { root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, outside, write, run, fails, confined } = configProject("copies", { core: true });

// ---- copies.mjs: checks/copies.json, and the baseline it names ----
const copies = (text, ...more) => { write("checks/copies.json", text); return run("copies.mjs", "checks/copies.json", ...more); };
const MEND = "copies.mjs: refuses with its mend";
for (const [text, what] of [["null", "null"], ["[]", "a list"], ["5", "a number"], ['"x"', "a string"], ['{"baseline":5,"prose":["a.md"]}', "a baseline that is a number"],
  ['{"baseline":"b.json","code":"a.md"}', "a code that is no list"], ['{"baseline":"b.json","prose":["a.md"],"proseFromSecurity":"yes"}', "proseFromSecurity that is no boolean"],
  ['{"baseline":"b.json","prose":[1e309]}', "a path that is a number out of range"]]) ok(fails(copies(text)), `${MEND} a config of the wrong type: ${what}`);
ok(fails(copies("")), `${MEND} an empty config`);
// (its shape, by its schema: scripts/schemas/copies.json, through schemas.mjs; #530)
{
  const kit = JSON.parse(fs.readFileSync(path.join(root, "setup/template/copies.json.tmpl"), "utf8"));
  const said = [null, [], { baseline: 5 }, { baseline: "b.json", code: "a.md" }, { baseline: "b.json", prose: [""] }, { baseline: "b.json", extra: true }, { baseline: "b.json", proseFromSecurity: "yes" }].map(c => shapeFaults("copies", c, "core/"));
  const many = shapeFaults("copies", { baseline: "b.json", code: Array(5000).fill("") }, "core/");
  ok(many.length === 21 && /holds 4980 more faults than those said\. Mend: \S/u.test(many[20]), `${MEND} its schema: a config of many bad items says the first 20 and a count of the rest`);
  ok(JSON.stringify(shapeFaults("copies", kit, "core/")) === "[]" && said.every(f => f.length && f.every(l => /^the config(?:'s "[^"]+")?\b.* Mend: \S/u.test(l))) && said[5][0].includes('"extra"') && said[0][0].includes("core/setup/template/copies.json.tmpl"),
    `${MEND} its schema: the starter kit's config holds, and each config of the wrong shape fails, naming where, with its mend`);
}
ok(fails(copies('{"baseline":"b.json"}')), `${MEND} a config that names nothing to check`);
ok(fails(run("copies.mjs", "checks/none.json")) && fails(run("copies.mjs")), `${MEND} a config that is not there, or none named`);
for (const spec of ["../outside", "/etc"]) ok(fails(copies(JSON.stringify({ baseline: "b.json", code: [spec] }))), `${MEND} a pathspec ${spec}, which leaves the project, and lists nothing there`);
// (C:\x is, on Linux, a plain name inside the project that matches no file)
write("b.json", JSON.stringify({ windows: { "<script>x": 2 } }));
ok(fails(copies('{"baseline":"b.json","prose":["a.md"]}')), `${MEND} a baseline window named with markup`);
for (const n of [-1, 1.5, 1e309, 1]) {
  write("b.json", `{"windows":{"abcdefabcdef":${n}}}`);
  ok(fails(copies('{"baseline":"b.json","prose":["a.md"]}')), `${MEND} a window counted ${n}, out of range`);
}
let r = copies(JSON.stringify({ baseline: "b.json", prose: ["a.md"], x: "y".repeat(5 << 20) }));
ok(fails(r) && r.ms < 5000, `${MEND} a config of 5 MB, in ${r.ms} ms`);
// (a config named inside the folder it is run from that is a link leading out of it is refused, never read; a link
// cannot be made on Windows)
if (process.platform !== "win32") {
  fs.writeFileSync(path.join(outside, "out.json"), "{}\n");
  fs.symlinkSync(path.join(outside, "out.json"), path.join(p, "checks/out.json"));
  r = run("copies.mjs", "checks/out.json");
  ok(fails(r) && r.out.includes("leads out of the project, or nowhere, through the link checks/out.json") && !r.out.includes("as JSON"), "copies.mjs: refuses with its mend a config that is a link leading out of the project, naming the link, not as a fault of its JSON", r.out);
  fs.rmSync(path.join(p, "checks/out.json")); fs.rmSync(path.join(outside, "out.json"));
  // (one that leads nowhere through no link, a `..` after a part that does not stand, names no link)
  r = run("copies.mjs", "nothere/../x.json");
  ok(fails(r) && r.out.includes("leads out of the project, or nowhere, so it is not read") && !r.out.includes("through the link"), "copies.mjs: refuses with its mend a config that leads nowhere through no link, naming none", r.out);
}
ok(confined(), "copies.mjs: nothing was written outside the project");
done("copies.mjs's hostile configs");
