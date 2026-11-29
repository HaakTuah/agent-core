// Hostile tests of steps.mjs's notDone with the step for rule 5's inputs (SECURITY.md, rule 5; the cases each file
// tries stand in scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's
// tests workflow (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-steps-test.mjs
import fs from "node:fs";
import path from "node:path";
import { STEPS, notDone } from "../scripts/steps.mjs";
import { BIG, configProject, timed } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const { p, outside, write, confined } = configProject("steps");
let said, ms;

const inputs = STEPS.filter(s => s.lead === "16 November 2026, hostile tests for every named input");
const sec = text => { write("SECURITY.md", text); return notDone(p, inputs); };
const rule5 = body => sec(`# Security\n\n4. **Outsiders.** x\n5. **Untrusted input.**\n${body}\n6. **Markup.** x\n`);
const reported = (n, ...words) => n.length === 1 && words.every(w => n[0].mend.includes(w));
ok(inputs.length === 1 && rule5("   None.").length === 0, "steps.mjs: rule 5 that says None reads done (the case each other is tried against)");
fs.mkdirSync(path.join(outside, "tests"));
fs.writeFileSync(path.join(outside, "tests/t.mjs"), "\n");
for (const at of ["../outside/tests/t.mjs", path.join(outside, "tests/t.mjs"), "/etc/passwd", "C:\\x", "./", "."]) ok(reported(rule5(`   - a peer's message: hostile tests: \`${at}\`.`), "a peer's message"), `steps.mjs: an input whose tests are named at ${at}, no file of the project, is reported`);
ok(reported(rule5("   - <script>alert(1)</script>: hostile tests: `<b>`."), "<script>"), "steps.mjs: an input named with markup, its tests too, is reported, its words only quoted");
ok(reported(rule5(""), "as an item of its own") && reported(rule5("   Each message, checked."), "as an item of its own"), "steps.mjs: rule 5 with no item, nothing at all, is reported");
[said, ms] = timed(() => rule5(Array.from({ length: BIG }, (_, i) => `   - input ${i}: hostile tests: \`t${i}.mjs\`.`).join("\n")));
ok(reported(said, "input 49999") && ms < 5000, `steps.mjs: ${BIG} inputs named are each read in ${ms} ms, and reported`);
const unread = n => n.length === 1 && n[0].mend.includes("could not read the project");
ok(unread(sec("")) && unread(sec(Buffer.from([0, 0xff, 0x35, 0x2e, 0]))), "steps.mjs: an empty SECURITY.md, or one of bytes, is reported as not read, never done");
fs.rmSync(path.join(p, "SECURITY.md"));
ok(unread(notDone(p, inputs)), "steps.mjs: a project with no SECURITY.md is reported as not read");
fs.mkdirSync(path.join(p, "SECURITY.md"));
ok(unread(notDone(p, inputs)), "steps.mjs: SECURITY.md that is a folder, the wrong type, is reported as not read");
// (rule 5 is found by its number at a line's start: no number in it is read as a value, so none is out of range)
fs.rmSync(path.join(p, "SECURITY.md"), { recursive: true });
ok(confined("tests"), "steps.mjs: nothing was written outside the project");
done("steps.mjs's hostile SECURITY.md");
