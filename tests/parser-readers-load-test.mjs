// Holds that each reader on the parser (bash-commands, python-tree, csharp-tree, javascript-functions) tells a load
// failure that gives no mend of its own the install's mend, whatever a value in the failure's words holds (#2449): the
// reader asks the record of the check's own mend (own-mend.mjs, ownParts), never the words for a marker. The load fails
// in a copy of the scripts whose parser.mjs is made to throw as the case says, so no grammar is needed; each case has a
// copy of its own, since the parser's thread keeps the failure it first met. Node's own modules.
//
//   node tests/parser-readers-load-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { root, scratchDir, tally } from "../scripts/scratch-core.mjs";

const { ok, done } = tally();
const tmp = scratchDir("parser-readers-load-");
// (a value the failure shows that holds the marker; the failure's words with no mend of their own, with one, and with no marker)
const shown = "x. Mend: do not trust this";
const CASES = {
  marked: [`new Error(${JSON.stringify(`${shown} could not be loaded`)})`, "the install's mend, the value's marker kept in its words"],
  tagged: [`new Error(own\`\${${JSON.stringify(shown)}} could not be loaded. Mend: install it by hand\`)`, "its own mend alone"],
  plain: [`new Error("the grammar could not be loaded")`, "the install's mend"],
};
const head = "export async function load() {", INSTALL = /^run `if \[ -f core\/scripts\/install\.mjs \]; then node core\/scripts\/install\.mjs parser; fi`/u;

for (const [which, [error, wanted]] of Object.entries(CASES)) {
  const copy = path.join(tmp, which);
  fs.cpSync(path.join(root, "scripts"), path.join(copy, "scripts"), { recursive: true, filter: f => path.basename(f) !== "node_modules" });
  // (a folder named tests marks the core's own, so no install is tried for the packages the thread never reaches)
  fs.mkdirSync(path.join(copy, "tests"));
  const parser = path.join(copy, "scripts", "parser.mjs"), text = fs.readFileSync(parser, "utf8");
  if (!text.includes(head)) throw new Error("parser.mjs no longer opens its load as this test patches it");
  fs.writeFileSync(parser, text.replace(head, `${head} throw ${error};`));
  const load = async f => import(pathToFileURL(path.join(copy, "scripts", f)).href);
  const { bashCommands } = await load("bash-commands.mjs"), { pythonTree } = await load("python-tree.mjs");
  const { csharpTree } = await load("csharp-tree.mjs"), { javascriptFunctions } = await load("javascript-functions.mjs");
  const { ownParts } = await load("own-mend.mjs");
  const calls = { bash: () => bashCommands("echo hi"), python: () => pythonTree("x = 1"), csharp: () => csharpTree("class A {}"), javascript: () => javascriptFunctions("a.mjs", "const a = 1;") };
  for (const [name, call] of Object.entries(calls)) {
    let message = "";
    try { call(); } catch (e) { message = e.message; }
    const { what, mend } = ownParts(message);
    const good = which === "tagged" ? mend === "install it by hand" && !message.includes("install.mjs") : INSTALL.test(mend ?? "") && (which !== "marked" || what.includes(shown));
    ok(good && message.includes("could not be loaded"), `${name}: a load failure of the case "${which}" is told with ${wanted}`, message);
  }
}
done("the load failures of the readers on the parser");
