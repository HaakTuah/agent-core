// Holds that the staged cases' tests read a case's verdict for an assertion's detail only where the assertion fails
// (#2392): a verdict given as an argument of its own is read before the call, so each assertion that held read its
// case a second time for a detail never printed, a fifth of the first third's time, which on Windows ran that job past
// its limit. Given as a function, the tally (scripts/scratch-core.mjs) reads it only for a failure. Read from the text
// of each test of the staged cases and of their set-up, a line at a time. Node's own modules.
//
//   node tests/staged-details-test.mjs
import fs from "node:fs";
import path from "node:path";
import { root, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();

// (a verdict read as an argument, after a comma, or into a template: each is read before the assertion is)
const eager = text => text.split("\n").filter(line => !/^\s*\/\//.test(line) && /(?:,\s*|\$\{)verdict\(/.test(line));
ok(eager(`ok(v.pass, "it holds", verdict("stop", d).why);\nok(v.pass, "it holds", \`\${r.stderr} \${verdict("watcher", w).why}\`);`).length === 2,
  "a verdict given as an assertion's detail, alone or in a template, is read as eager");
ok(eager(`ok(v.pass, "it holds", () => verdict("stop", d).why);\nconst v = verdict("stop", d);\nok(verdict("stop", d).pass, "it holds", v.why);\n// ok(a, "b", verdict("stop", d).why);`).length === 0,
  "one given as a function, one read into a name, one read for the assertion itself and one in a comment are not");

const files = [path.join("scripts", "staged", "test-setup.mjs"), ...fs.readdirSync(path.join(root, "tests")).filter(f => /^staged-.+-test\.mjs$/.test(f) && f !== path.basename(import.meta.filename)).map(f => path.join("tests", f))];
ok(files.length >= 4, "the staged cases' tests and their set-up are read", files.join(", "));
for (const file of files) {
  const found = eager(fs.readFileSync(path.join(root, file), "utf8"));
  ok(!found.length, `${file}: no assertion reads a case's verdict for its detail before it is known to fail`,
    () => `${found.length} line(s), the first: ${found[0]?.trim()}. Mend: give the detail as a function, () => verdict(…).why, or read the verdict once into a name`);
}

done("the staged cases' details");
