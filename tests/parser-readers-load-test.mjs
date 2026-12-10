// Holds that each reader on the parser (bash-commands, python-tree, csharp-tree, javascript-functions) tells a load
// failure that gives no mend of its own the install's mend, whatever a value in the failure's words holds (#2449): the
// reader asks the record of the check's own mend (own-mend.mjs, ownParts), never the words for a marker. The load fails
// in a copy of the scripts whose parser.mjs is made to throw as the case says, so no grammar is needed; each case is a
// process of its own, since the parser's thread keeps the failure it first met. Node's own modules.
//
//   node tests/parser-readers-load-test.mjs
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const tmp = scratchDir("parser-readers-load-");
const copy = path.join(tmp, "core");
fs.cpSync(path.join(root, "scripts"), path.join(copy, "scripts"), { recursive: true, filter: f => path.basename(f) !== "node_modules" });
// (a folder named tests marks the core's own, so no install is tried for the packages the thread never reaches)
fs.mkdirSync(path.join(copy, "tests"));
const parser = path.join(copy, "scripts", "parser.mjs"), text = fs.readFileSync(parser, "utf8"), head = "export async function load() {";
if (!text.includes(head)) throw new Error("parser.mjs no longer opens its load as this test patches it");
// (a value the failure shows that holds the marker, with no mend of the failure's own; one with its own; one with no marker)
const shown = "x. Mend: do not trust this";
const THROWS = {
  marked: `new Error(${JSON.stringify(`${shown} could not be loaded`)})`,
  tagged: `new Error(own\`\${${JSON.stringify(shown)}} could not be loaded. Mend: install it by hand\`)`,
  plain: `new Error("the grammar could not be loaded")`,
};
const thrown = Object.entries(THROWS).map(([which, error]) => `process.env.LOAD_CASE === ${JSON.stringify(which)} ? ${error} : `).join("");
fs.writeFileSync(parser, text.replace(head, `${head} throw ${thrown}new Error("no case");`));

const url = f => JSON.stringify(pathToFileURL(path.join(copy, "scripts", f)).href);
const probe = path.join(tmp, "probe.mjs");
fs.writeFileSync(probe, `import { bashCommands } from ${url("bash-commands.mjs")};
import { pythonTree } from ${url("python-tree.mjs")};
import { csharpTree } from ${url("csharp-tree.mjs")};
import { javascriptFunctions } from ${url("javascript-functions.mjs")};
import { ownParts } from ${url("own-mend.mjs")};
const calls = { bash: () => bashCommands("echo hi"), python: () => pythonTree("x = 1"), csharp: () => csharpTree("class A {}"), javascript: () => javascriptFunctions("a.mjs", "const a = 1;") };
const told = {};
for (const [name, call] of Object.entries(calls)) {
  try { call(); told[name] = { message: "", what: "", mend: null }; } catch (e) { told[name] = { message: e.message, ...ownParts(e.message) }; }
}
console.log(JSON.stringify(told));
`);

const INSTALL = /^run `if \[ -f core\/scripts\/install\.mjs \]; then node core\/scripts\/install\.mjs parser; fi`/u;
const read = which => {
  const r = spawnSync(process.execPath, [probe], { cwd: tmp, encoding: "utf8", env: { ...process.env, LOAD_CASE: which } });
  try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch { return { failed: `${r.stdout}\n${r.stderr}` }; }
};
for (const [which, wanted] of [["marked", "the install's mend, the value's marker kept in its words"], ["plain", "the install's mend"], ["tagged", "its own mend alone"]]) {
  const told = read(which);
  for (const name of ["bash", "python", "csharp", "javascript"]) {
    const t = told[name] ?? { message: "", what: "", mend: null };
    const good = which === "tagged"
      ? t.mend === "install it by hand" && !t.message.includes("install.mjs")
      : INSTALL.test(t.mend ?? "") && (which !== "marked" || t.what.includes(shown));
    ok(good && t.message.includes("could not be loaded"), `${name}: a load failure of the case "${which}" is told with ${wanted}`, told.failed ?? JSON.stringify(t));
  }
}
done("the load failures of the readers on the parser");
