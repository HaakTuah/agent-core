// Holds that each reader on the parser (bash-commands, python-tree, csharp-tree, javascript-functions) tells a load
// failure that gives no mend of its own the install's mend, whatever a value in the failure's words holds (#2449): the
// reader asks the record of the check's own mend (own-mend.mjs, ownParts), never the words for a marker. The load fails
// in a copy of the scripts whose parser.mjs is made to throw as the case says, so no grammar is needed; each case has a
// copy of its own, since the parser's thread keeps the failure it first met. Also checks the state report test's
// diagnostics when the parser is missing (#2465). Node's own modules and git for the state report's scratch project.
//
//   node tests/parser-readers-load-test.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { run } from "../scripts/mutation-run.mjs";
import { root, scratchDir, tally, withoutGitVars } from "../scripts/scratch-core.mjs";
import { scratchHistory } from "../scripts/scratch-shallow.mjs";

const { ok, done } = tally();
const tmp = scratchDir("parser-readers-load-");
const copyPart = (dir, part) => fs.cpSync(path.join(root, part), path.join(dir, part), { recursive: true, filter: f => path.basename(f) !== "node_modules" });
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
  copyPart(copy, "scripts");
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

// A fresh checkout with no parser install attempted (#2465).
const dir = path.join(tmp, "missing"), file = "tests/state-report-test.mjs";
for (const part of [file, "scripts", ".packages/parser"]) copyPart(dir, part);
const install = "node scripts/install.mjs parser";
const header = fs.readFileSync(path.join(dir, file), "utf8").split(/^import /mu, 1)[0];
ok(header.includes(install), "the state report test's header names the parser install command");

const env = withoutGitVars();
delete env.CORE_PACKAGES_UNREACHED;
const { result, err } = await run(file, dir, 30, env, undefined, 8192);
const failures = err.split(/^FAIL /mu).slice(1);
ok(result === "failed" && failures.length === (process.platform === "win32" ? 1 : 2)
  && failures.every(f => f.includes("strength baseline") && f.includes(install)),
  "each strength case fails with the parser install command when its packages are absent", err);

// The report can read both counts before it needs the parser for the state (#2030).
const { shape, body } = await import(pathToFileURL(path.join(dir, "scripts/state-report.mjs")).href);
const markupPath = "src/[example](#example) `sample`.js";
const { BOUND } = await import(pathToFileURL(path.join(dir, "scripts/shape-files.mjs")).href);
const { src } = scratchHistory("shape-unread-", [{ day: "2026-12-01", subject: "a project", files: {
  "src/a.js": "export function f() {}\n",
  [markupPath]: "export function g() {}\n",
  "checks/shape.json": JSON.stringify({ baseline: "checks/shape-baseline.json", code: ["src"] }),
  "checks/shape-baseline.json": JSON.stringify({ listed: { "branches: src/a.js f": true, "lines: src/a.js f": true } }),
} }]);
const runParser = `node ${path.relative(process.cwd(), path.join(dir, "scripts/install.mjs")).split(path.sep).join("/")} parser`;
const report = (core, manifest = "") => body({ core, month: "2026-12", shape: shape(src, core ? null : manifest), measures: null,
  previous: "- how the code is put together: 3 old breaches", overdue: [], holders: null, pruning: null, read: null, scripts: "scripts" });
delete process.env.CORE_PACKAGES_UNREACHED;
const alone = report(false);
ok(alone.includes("- how the code is put together: 2 old breaches in its baseline (`checks/shape-baseline.json`), 3 at the last report")
  && /state.*not read.*web-tree-sitter.*not installed/u.test(alone) && alone.includes(runParser)
  && !/no measure keeps|how strong the tests are|the codebase is/u.test(alone),
  "without the parser the project keeps its baseline and comparison and says why the state was not read and how to read it", alone.split("**The measures")[1]);
fs.writeFileSync(path.join(src, "checks/strength-baseline.json"), JSON.stringify({ listed: { "src/a.js": { count: 4 } } }));
const both = report(true);
ok(both.includes("- how strong the tests are: 4 faults") && both.includes(runParser) && !both.includes("no baseline may stand"),
  "with a strength baseline the core reports its count too", both.split("**The measures")[1]);
ok(shape(src, "| *shape check* | `checks/absent.json` |") === null, "a project with no shape config still gives no measure");
const configured = report(false, "| *dose* | `paying down` |");
ok(/2 old breaches.*the codebase is paying down.*named.*survey not read.*web-tree-sitter.*not installed/u.test(configured)
  && configured.includes(runParser) && configured.includes("4 faults"),
  "without the parser a project keeps its configured dose as well as its counts and the survey's mend", configured.split("**The measures")[1]);
process.env.CORE_PACKAGES_UNREACHED = "1";
const skipped = report(false);
ok(/2 old breaches.*state not read.*registry not answering.*run this job again/u.test(skipped) && skipped.includes("4 faults") && !skipped.includes("the codebase is"),
  "a skipped parser after a registry outage gives no state from an incomplete survey", skipped.split("**The measures")[1]);
fs.writeFileSync(path.join(src, "AGENTS.md"), "The *dose* is `in standard`.\n");
const coreSkipped = report(true);
ok(/2 old breaches.*the codebase is in standard.*named.*survey not read.*registry not answering.*run this job again/u.test(coreSkipped)
  && coreSkipped.includes("4 faults"),
  "a skipped parser after a registry outage leaves the core's named dose and both counts in the report", coreSkipped.split("**The measures")[1]);

fs.truncateSync(path.join(src, markupPath), BOUND + 1);
const refused = report(false);
ok(/state not read \((`{2,}) (src\/\[example\]\(#example\) `sample`\.js.*split it into files under 64 MB.*) \1\)/u.test(refused)
  && refused.includes("4 faults"),
  "an unreadable source file's name is quoted as text and the report keeps its mend and both counts", refused.split("**The measures")[1]);
done("the load failures of the readers on the parser");
