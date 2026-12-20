// Hostile tests of steps.mjs's notDone with the step for rule 5's inputs (SECURITY.md, rule 5; the cases each file
// tries stand in scripts/hostile.mjs, "what the tests of the readers of a project's configs share"). Run by the core's
// tests workflow (.github/workflows/tests.yml). Git and Node's own modules.
//
//   node tests/hostile-configs-steps-test.mjs
import fs from "node:fs";
import path from "node:path";
import { STEPS, notDone } from "../scripts/steps.mjs";
import { READ_MOST } from "../scripts/own-files.mjs";
import { MIB } from "../scripts/own-read.mjs";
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
{
  const file = "SECURITY.inputs.md", at = path.join(p, file), pointer = "   Inputs in `SECURITY.inputs.md`.";
  const entry = "   - a message with a version number, checked\r\n     limits: 1 KB, version 3; hostile tests: `a.md`.\r\n";
  const read = text => { write(file, text); return rule5(pointer); };
  ok(unread(rule5(pointer)), "a named list must be there");
  ok(!read(entry).length && !rule5(entry).length, "an input with its tests and limits reads done either way");
  for (const title of ["Untrusted input", "**Untrusted input, and its checks**."]) {
    const titled = body => sec(`5. ${title}\r\n${body}\r\n7. Other\r\n`);
    ok(!titled(entry).length && !titled(pointer).length, `the same item may move under ${title}`);
    ok(reported(titled(entry + pointer), "only the pointer"), "the title does not excuse a mixed body");
    write(file, "   - a message, hostile tests: `a.md`.\n");
    ok(reported(titled(pointer), file, "limits:", "a message"), "a moved item still needs limits");
    write(file, entry);
  }
  ok(["", "**Input** "].every(prefix => sec("5. " + prefix + pointer).length === 1),
    "a declaration on the title line does not select the file");
  ok(["None", entry, "**Input** - another input"].every(first => reported(sec("5. " + first + "\n" + pointer), "only the pointer")),
    "inline answers on the numbered line cannot be hidden by a pointer");
  ok(reported(read(entry + "   - a link\n"), file, "a link", "limits:", "hostile tests:") &&
    reported(read(entry.replace(", version 3", "")), file, "newest version"), "the separate list names every input's tests, limits and version");
  ok(["", "None", "FILL IN", pointer, "<p>example</p>"].every(text => read(text).length === 1),
    "neither an empty list nor another pointer supplies the named inputs");
  write(file, entry);
  ok([pointer, "   None", entry].every(other => rule5(pointer + "\n" + other).length === 1),
    "one source only, even when each list alone would pass");
  fs.writeFileSync(path.join(outside, "tests/t.mjs"), entry);
  write("other.md", entry);
  ok(rule5("   Inputs in `../outside/tests/t.mjs`.").length === 1 && rule5("   Inputs in `other.md`.").length === 1 &&
    !sec("5. None\n6. **Elsewhere**\n" + pointer).length, "no other path or marker under another rule selects a list");
  ok(!read(entry.padEnd(MIB + 1)).length, "the step still checks lists above the audit's one MiB bound");
  fs.truncateSync(at, READ_MOST + 1);
  const tooLong = rule5(pointer);
  ok(unread(tooLong) && tooLong.unread.includes(file), "the same byte limit and unread report as for SECURITY.md");
  write(file, entry);
  write(".gitignore", file + "\n");
  ok(unread(rule5(pointer)), "an ignored file supplies no list");
  fs.unlinkSync(path.join(p, ".gitignore"));
  fs.rmSync(at);
  fs.mkdirSync(at);
  ok(unread(rule5(pointer)), "a directory supplies no list");
  fs.rmdirSync(at);
  // The link case stands with the other link checks in hostile-configs-manifest-link-test.mjs.
}
ok(unread(sec("")) && unread(sec(Buffer.from([0, 0xff, 0x35, 0x2e, 0]))), "steps.mjs: an empty SECURITY.md, or one of bytes, is reported as not read, never done");
fs.rmSync(path.join(p, "SECURITY.md"));
ok(unread(notDone(p, inputs)), "steps.mjs: a project with no SECURITY.md is reported as not read");
fs.mkdirSync(path.join(p, "SECURITY.md"));
ok(unread(notDone(p, inputs)), "steps.mjs: SECURITY.md that is a folder, the wrong type, is reported as not read");
// (rule 5 is found by its number at a line's start: no number in it is read as a value, so none is out of range)
fs.rmSync(path.join(p, "SECURITY.md"), { recursive: true });
ok(confined("tests"), "steps.mjs: nothing was written outside the project");
done("steps.mjs's hostile SECURITY.md");
