// Checks the measures of how a codebase is put together (scripts/code-shape.mjs): what a file imports, JSX, cycles,
// each measure on a few files made for it, and a whole run in a scratch project that holds the core's copy, with its
// history and its suites. The functions read on the parser are in tests/code-shape-functions-test.mjs. Run by the core's
// tests workflow (.github/workflows/tests.yml).
//
//   node tests/code-shape-test.mjs
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { changedTogether, cycles, globals, imports, isModule, jsxIn, measure, tokens } from "../scripts/code-shape.mjs";
import { CORE } from "../scripts/core-address.mjs";
import { copied, checkout, tmp, OWN_SCRIPT } from "../scripts/core-path-scratch.mjs";
import { javascriptFunctions } from "../scripts/javascript-functions.mjs";
import { removeScratch, scratchDir } from "../scripts/scratch-core.mjs";
import { foregroundMaintenance } from "../scripts/scratch-git.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const here = fileURLToPath(new URL("../scripts/", import.meta.url));
const functions = (src, file = "a.mjs") => javascriptFunctions(file, src);


// What a file imports, and the names it takes.
const imps = imports(tokens([
  "import fs from 'node:fs';",
  "import def, { a, b as c, type T } from './x.mjs';",
  "import * as ns from \"../y\";",
  "import type { U } from './types';",
  "import './side.css';",
  "export { d } from './z.js';",
  "export * from './w';",
  "const lazy = await import('./lazy.mjs');",
  "const old = require('./old');",
  "const x = obj.require('no'); obj.import('no');",
  "export { local };",
  "console.log(import.meta.url);",
].join("\n")));
ok(same(imps.map(i => `${i.kind} ${i.spec} ${i.names.join(",")}`), [
  "import node:fs default", "import ./x.mjs default,a,b,T", "import ../y *", "import ./types U", "import ./side.css ",
  "export ./z.js d", "export ./w *", "dynamic ./lazy.mjs ", "require ./old ",
]), `every form of an import is read, a member's call and a local export not (${imps.map(i => `${i.kind} ${i.spec} ${i.names}`).join("; ")})`);
const typed = imports(tokens("import type { A } from './a';\nimport { type B, type C as D } from './b';\nimport { type as factory } from './f';\nimport { type E, f } from './c';\nimport type, { g } from './d';\nexport type { H } from './e';\n"));
ok(same(typed.map(i => i.types), [true, true, false, false, false, true]), `an import of types alone is told from one that runs, a value named type too (${typed.map(i => i.types)})`);
const typeCycle = measure({ "x.ts": "import type { Y } from './y';\nexport const x = 1;\n", "y.ts": "import { x } from './x';\nexport type Y = number;\n" });
ok(typeCycle.cycles.files.length === 0 && typeCycle.cycles.filesWithTypes.length === 1, "a cycle closed only by an import of types is counted apart");
const bare = imports(tokens("export { local }\nimport { x } from './x.js'\nexport type T = string\nimport y from './y.js'\n"));
ok(same(bare.map(i => `${i.kind} ${i.spec} ${i.names.join(",")}`), ["import ./x.js x", "import ./y.js default"]), `with no semicolons, a local export never takes the next statement's from (${bare.map(i => `${i.kind} ${i.spec} ${i.names}`).join("; ")})`);
ok(!isModule(tokens("var a = 1;\nfunction b() { obj.import('x'); }\n")) && isModule(tokens("module.exports = {};\n")), "a file with no import, export or require is a script; module.exports makes one a module");
ok(same(globals(tokens("var a = 1, z = 2;\nfunction b() { var inner; }\nclass C {}\nconst d = function named() {};\nlet e;\n(function iife() { var f; })();\n")), ["a", "b", "C", "d", "e"]), "a script's top-level names are read, and nothing inside a function");

// JSX: an element is one token, the code in its { } read as code; where none may be (TypeScript, a comparison, a shift,
// a type's parameters), a < is a sign as before.
const app = [
  "import React from 'react';",
  "export function App({ items, user }) {",
  "  const label = user ? \"it's\" : 'none';",
  "  return (",
  "    <div className=\"app\" onClick={() => { if (x) go(); }}>",
  "      {/* don't { */}",
  "      <h1>Don't {label} {'}'} {'{'}</h1>",
  "      {items.length > 0 && items.map(i => <Item key={i.id} {...i} />)}",
  "      <>",
  "        <List<string> data={[1, 2]} render={(v) => v < 2 ? <b>{v}</b> : null} />",
  "      </>",
  "    </div>",
  "  );",
  "}",
  "const f = <T,>(x: T) => { return x; };",
  "function after(a) { return a < 3 && a > 1 && (a << 2) < 9 && a++ < 4; }",
].join("\n");
const jsx = tokens(app, true), shown = (functions(app, "a.tsx") ?? []).map(f => `${f.name}:${f.line}:${f.lines}:${f.depth}:${f.branches}`);
ok(!jsx.lost && same(shown, ["App:2:13:0:3", "(anonymous):5:1:0:1", "f:15:1:0:0", "after:16:1:0:3"]) && same(imports(jsx).map(i => i.spec), ["react"]),
  `a component's lines, depth and branch points are read through its JSX, the code in its braces as code, its text and quotes as text, and an arrow after its type's parameters (<T,>) named as any other (${shown})`);
ok(functions(app.replace("{'}'}", "}"), "a.tsx") === null && functions("const x = <div>\n  <p>open\n", "a.jsx") === null,
  "JSX whose text holds a bare } (JSX's own rule: {'}'}), or an element that never closes, is lost, its functions not told");
const shift = "let a = b << c, d = e++ < f, g = h < i;\nconst k = x => x < 1 ? <a/> : y;\n";
ok(same(tokens(shift.split("\n")[0], true), tokens(shift.split("\n")[0])) && tokens(shift, true).some(t => t.t === "jsx"), "a shift, a comparison after x++ and one after a name stay signs; an element after ? is JSX");
ok(tokens("const x = <div>\n  <p>open\n", true).lost && tokens("const f = <T>(x: T) => x;\n" + "function g() {}\n", true).lost && !tokens("const f = <T extends U>(x: T) => x;\n", true).lost,
  "an element that never closes is lost, as is a type's parameter taken for one (<T>), whose functions cannot be told; <T extends U> and <T,> are parameters");
const inTemplate = tokens("const s = `${/a\\/b/u.test(x) ? 1 : 2}`, d = `${a}` / 2;\n");
ok(same(inTemplate.filter(t => t.t === "regex").map(t => t.v), ["/a\\/b/u"]) && !inTemplate.some(t => t.t === "punct" && t.v === "\\"),
  "a / just inside a template's ${ starts a regular expression, read whole; one after the template is a sign");
const afterTemplate = "const s = `${ /x/.test(a) ? \"a\" : \"b\"}`, t = `${\n  /y/.test(a)\n}`, u = `${`${/z/.source}`}`;\nfoo();\nbar();\n";
ok([false, true].every(d => { const t = tokens(afterTemplate, false, { division: d }); return !t.lost && same(t.filter(k => k.t === "regex").map(k => k.v), ["/x/", "/y/", "/z/"]) && same(t.filter(k => k.t === "id").slice(-2).map(k => k.v), ["foo", "bar"]); }),
  "a regular expression after a template's ${, spaced, on its own line or in a template nested in its code, is read whole in both readings, and the file after it kept (#747)");
const regexes = (text, division) => tokens(text, false, { division }).filter(t => t.t === "regex").map(t => t.v);
ok([false, true].every(d => same(regexes("n! / f(x) / 2; o.x!! / a / 1; g() ! / b / 3; if (!/c/.test(s)) x = !/d/.test(s);\na\n!/e/.test(s);", d), ["/c/", "/d/", "/e/"])),
  "a / after TypeScript's postfix ! divides, in both readings; after a ! that leads, or one past a line's end, it starts a regular expression");
ok(same(regexes("n<number> / f(x) / 2; m<A<B>> / 3 / 1;", true), []) && same(regexes("n<number> / f(x) / 2;", false), ["/ f(x) /"]) && [false, true].every(d => same(regexes("const t = x => /a/.test(x); if (b > /c/.lastIndex) y = 1;", d), d ? ["/a/"] : ["/a/", "/c/"])),
  "given division, a / after a > that may close TypeScript's type arguments divides, read the other way too; after an arrow's > it starts a regular expression in both readings");
ok(same(regexes("n++ / f(x) / 2; m-- / 3 / 1; a+++/x/.source;"), ["/x/"]) && same(regexes("x = {} / f(y) / 2;"), ["/ f(y) /"]) && same(regexes("o.delete / f(y) / 2; o?.in / 3 / 1; return /z/;"), ["/z/"]) && [false, true].every(d => same(regexes("x = ++/a/.lastIndex; y = b\n++/c/.lastIndex; if (e) --/f/.lastIndex; o.g++ / 2 / 1; h[0]-- / 3 / 1; o.default / 4 / 1;", d), ["/a/", "/c/", "/f/"]) && same(regexes("export default /d/;", d), ["/d/"])) && same(regexes("x = {} / f(y) / 2; if (a) /b/.test(c);", true), []),
  "a / after a postfix ++ or -- or a keyword taken as a member divides, after a prefix one (no value before it, or a line's end) or `export default` starts a regular expression, a third + no; given division, one after a }, a condition's ) or a name that may be one divides too, the other reading");
const deepTemplate = `const x = ${"`${".repeat(3000)}1${"}`".repeat(3000)};\n`, deepJsx = `const x = ${"<a>".repeat(3000)}${"</a>".repeat(3000)};\n`;
ok(tokens(deepTemplate).lost && tokens(deepJsx, true).lost, "a template or an element nested past the reader's limit loses the file, and overflows no stack");
ok(same(functions(deepTemplate), []) && same(functions(deepJsx, "a.jsx"), []) && functions(`function f() {${"if (a) {".repeat(20000)}${"}".repeat(20000)}}`)?.[0]?.depth === 20000,
  "on the parser, a template, an element or blocks nested thousands deep are read, and overflow no stack");
ok(jsxIn("a.jsx") && jsxIn("a.tsx") && jsxIn("a.js") && jsxIn("a.mjs") && !jsxIn("a.ts") && !jsxIn("a.mts"), "JSX is read in .jsx, .tsx and JavaScript's files, never in TypeScript's own, where <T>x is a cast");

// Cycles, between files and folders.
const graph = new Map([["a", new Set(["b"])], ["b", new Set(["c"])], ["c", new Set(["a"])], ["d", new Set(["d"])], ["e", new Set(["a"])]]);
ok(same(cycles(graph), [["a", "b", "c"], ["d"]]), "a cycle of three and a file that imports itself are found, and a file that only leads into one is not");
const chain = new Map(Array.from({ length: 20000 }, (_, k) => [`n${k}`, new Set([`n${(k + 1) % 20000}`])]));
ok(cycles(chain)[0]?.length === 20000, "a cycle of 20,000 files is found without overflowing the stack");

// The measures on a small codebase.
const texts = {
  "engine/rules.mjs": "import { draw } from '../ui/view.mjs';\nimport { roll } from './dice.mjs';\nexport const rule = () => roll();\n",
  "engine/dice.mjs": "import { rule } from './rules.mjs';\nexport function roll() { return rule; }\n",
  "ui/view.mjs": "import { rule } from '../engine/rules.mjs';\nimport { roll } from '../engine/dice.mjs';\nexport function draw() { return rule; }\n",
  "ui/menu.ts": "import { state } from '../engine/state.js';\nimport { helper } from '@game/tools/helper';\nimport lodash from 'lodash';\nimport './missing.mjs';\nimport './look.css';\nexport const m = 1;\n",
  "engine/state.ts": "export const state: number = 1;\n",
  "tools/package.json": "{ \"name\": \"@game/tools\", \"main\": \"index.mjs\" }",
  "tools/helper.mjs": "export const helper = 1;\n",
  "page/one.js": "var shared = 1;\nfunction onlyOne() {}\n",
  "page/two.js": "var shared = 2;\nfunction onlyTwo() {}\nconst later = () => import('../engine/dice.mjs');\n",
};
const m = measure(texts, { commits: [["engine/rules.mjs", "engine/dice.mjs"], ["engine/rules.mjs", "engine/dice.mjs", "x.md"], ["engine/rules.mjs", "engine/dice.mjs"], ["engine/rules.mjs"]], other: { ".cs": 2 } });
ok(m.files.code === 8 && m.files.other[".cs"] === 2, "the code files are counted, and those of other languages named");
ok(m.imports.total === 11 && m.imports.crossingAFolder === 6 && same(m.imports.external, { lodash: 1 }) && same(m.imports.unresolved, ["ui/menu.ts: ./missing.mjs"]), `imports are counted, those crossing a folder, those from outside and those that lead nowhere apart (${JSON.stringify(m.imports)})`);
ok(same(m.imports.foldersBothWays, [{ folders: ["engine", "ui"], imports: [1, 3] }]), "two folders that import each other both ways are named, with how many each way");
ok(same(m.cycles.files, [["engine/dice.mjs", "engine/rules.mjs", "ui/view.mjs"]]) && same(m.cycles.folders, [["engine", "ui"]]), "cycles between files and between folders are found");
ok(same(m.hubs.map(h => [h.file, h.importedBy, h.names]), [["engine/dice.mjs", 3, ["roll"]], ["engine/rules.mjs", 2, ["rule"]]]), "hubs are the files most import, with the names they give, an import of .js reaching its .ts and one of a package the repository holds reaching it");
ok(m.globals.scripts === 2 && m.globals.names === 5 && same(m.globals.inMoreThanOne, [{ name: "shared", files: ["page/one.js", "page/two.js"] }]), "a script's global names are counted, and a name two declare is named");
ok(same(measure(texts, { depth: 1 }).imports.crossingAFolder, 6) && measure({ "a/b/x.mjs": "import './y.mjs';\n", "a/b/y.mjs": "", "a/c/z.mjs": "import '../b/x.mjs';\n" }, { depth: 1 }).imports.crossingAFolder === 0, "with a depth, a folder is the first parts of a path");
const together = changedTogether([...Array(3).fill(["p", "q"]), Array.from({ length: 31 }, (_, k) => `f${k}`).concat(["p", "q"])], new Set(["p", "q", ...Array.from({ length: 31 }, (_, k) => `f${k}`)]));
ok(together.commits === 3 && same(together.pairs, [{ files: ["p", "q"], together: 3, share: 1 }]), "files changed together are counted, a commit that touches more than 30 left out");
ok(same(m.changedTogether.pairs, [{ files: ["engine/dice.mjs", "engine/rules.mjs"], together: 3, share: 1 }]) && m.changedTogether.mostChanged[0].file === "engine/rules.mjs", "a file outside the code read counts in no pair");

// A whole run, in a project that holds the core's copy: its own code alone, its history and its suites.
function init(cwd) {
  const git = (...args) => execFileSync("git", [...foregroundMaintenance, ...args], { cwd, stdio: "ignore" });
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false"); // the machine's own git settings sign and hook nothing here
  git("config", "core.hooksPath", path.join(cwd, ".no-hooks"));
  return git;
}
const dir = scratchDir("code-shape-test-");
const outside = scratchDir("code-shape-outside-"); // what a link leads to, beside the project
// Model refused Git input pipes (#3108).
const probe = `data:text/javascript,${encodeURIComponent(`
  import child from "node:child_process";
  import { syncBuiltinESMExports } from "node:module";
  const exec = child.execFileSync;
  child.execFileSync = (file, args, opts) => {
    if (file === "git" && opts?.stdio?.[0] !== "ignore") throw Error("unused Git input pipe");
    return exec(file, args, opts);
  };
  syncBuiltinESMExports();
`)}`;
const script = path.join(here, "code-shape.mjs");
const cli = (args, cwd = here) => spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
const out = path.join(dir, "out.json");
const audit = repo => cli(["--import", probe, script, "--repo", repo, "--json", out]);
const readReport = run => run.status === 0 ? JSON.parse(fs.readFileSync(out, "utf8")) : null;
try {
  const git = init(dir);
  fs.mkdirSync(path.join(dir, "core/scripts"), { recursive: true });
  for (const f of ["code-shape.mjs", "code-shape-lexer.mjs", "code-shape-readers.mjs", "revision.mjs", "tool-hooks.mjs", "git-entry.mjs", "started.mjs", "core-path.mjs", "own-read.mjs", "core-address.mjs", "guards.mjs", "own-mend.mjs", "javascript-functions.mjs", "shape-input.mjs", "tree-walk.mjs", "parser.mjs", "await-reply.mjs", "parser-worker.mjs", "packages.mjs"]) fs.copyFileSync(path.join(here, f), path.join(dir, "core/scripts", f));
  // (the copy's packages, as the sync installs them: the core's own, copied, since the core's reader reads nothing through a
  // link out of the copy; all but Python's, which no reader here runs)
  fs.cpSync(path.join(here, "../.packages"), path.join(dir, "core/.packages"), { recursive: true, filter: src => path.resolve(src) !== path.resolve(here, "../.packages/pypi") });
  fs.mkdirSync(path.join(dir, "src"));
  for (let k = 0; k < 3; k++) {
    fs.writeFileSync(path.join(dir, "src/a.mjs"), `import { b } from './b.mjs';\nexport const a = ${k};\nexport function f() {\n  return b;\n}\n`);
    fs.writeFileSync(path.join(dir, "src/b.mjs"), `export const b = ${k};\n`);
    git("add", "-A");
    git("commit", "-q", "-m", `change ${k}`);
  }
  if (process.platform !== "win32") { // a link git holds is never followed, wherever it leads (Windows' git writes none)
    fs.writeFileSync(path.join(outside, "outside.mjs"), "export const outside = 1;\n");
    fs.symlinkSync(path.join(outside, "outside.mjs"), path.join(dir, "src/link.mjs"));
    git("add", "-A");
  }
  const r = cli([path.join(dir, "core/scripts/code-shape.mjs"), "--suite", "node -e 0", "--suite", "node -e process.exit(3)", "--json", out], path.join(dir, "src"));
  const j = readReport(r);
  ok(j?.files.code === 2, `a project's own code is read, never the core's copy nor a link (${r.stdout}${r.stderr})`);
  ok(same(j?.changedTogether.pairs, [{ files: ["src/a.mjs", "src/b.mjs"], together: 3, share: 1 }]), "its history is read for what changes together");
  ok(same(j?.suites.map(s => s.passed), [true, false]) && j?.suites.every(s => typeof s.seconds === "number"), "each suite is run alone and timed, and whether it passed is said");
  ok(/imports: 1, 0 crossing a folder/.test(r.stdout) && /functions: 1; lines median 3/.test(r.stdout) && /suite: node -e process.exit\(3\): [0-9.]+ s, FAILED/.test(r.stdout), "the summary says what it measured");
  const outer = audit(path.join(dir, "src"));
  const o = readReport(outer);
  ok(o?.files.code === 2 && o?.changedTogether.commits === 3, `--repo reads a project without its copy or a Git input pipe (${outer.stdout}${outer.stderr})`);
  const notRepo = audit(outside);
  ok(notRepo.status === 1 && /fatal: not a git repository/u.test(notRepo.stderr), "a failed root lookup forwards Git's diagnostic");
  // (another repository whose manifest names its copy of the core elsewhere: that copy is left out, not core/)
  const vendored = scratchDir("code-shape-vendored-");
  try {
    const vgit = init(vendored);
    const noHead = audit(vendored);
    ok(noHead.status === 1 && /fatal:.*does not have any commits yet/u.test(noHead.stderr), "an unborn HEAD forwards Git's history error");
    fs.writeFileSync(path.join(vendored, "core-manifest.md"), `Core: ${CORE} at ${"a".repeat(40)}, copied whole under vendor/core/ (never edited here).\n`);
    fs.mkdirSync(path.join(vendored, "vendor/core/scripts"), { recursive: true });
    fs.writeFileSync(path.join(vendored, "vendor/core/scripts/x.mjs"), "export const x = 1;\n");
    fs.writeFileSync(path.join(vendored, "mine.mjs"), "export const mine = 1;\n");
    vgit("add", "-A"); vgit("commit", "-q", "-m", "one");
    const away = audit(vendored);
    const w = readReport(away);
    ok(w?.files.code === 1, `with --repo, a copy of the core at the path its manifest names is left out (${away.stdout}${away.stderr})`);
  } finally { removeScratch(vendored); }
  const bad = cli(["core/scripts/code-shape.mjs", "--depth", "two"], dir);
  ok(bad.status === 1 && /FAIL: --depth takes a whole number/.test(bad.stderr), "an option of the wrong shape fails, saying which");
} finally { removeScratch(dir); fs.rmSync(outside, { recursive: true, force: true }); }

// ---- the core's own repository read as the core, whatever core-manifest.md stands at its root (#1475; core-itself-test.mjs) ----
{
  const files = { "core-manifest.md": copied("lib/"), "lib/a.mjs": "export const a = 1;\n", "src/b.mjs": "export const b = 2;\n" };
  let said = "";
  const counted = (name, own) => {
    const d = checkout(tmp, `${name}`, own ? { ...OWN_SCRIPT, ...files } : files, { commit: true }), json = path.join(tmp, `${name}.json`);
    const r = spawnSync(process.execPath, [script, "--repo", d, "--json", json], { cwd: d, encoding: "utf8", maxBuffer: 1 << 28 });
    said += `${r.stdout}${r.stderr}`;
    return fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, "utf8")).files.code : null;
  };
  const a = counted("shape-own", true), b = counted("shape-copy", false);
  ok(a === 3 && b === 1, `the files in the folder a manifest at the core's own root names are counted as its own (the script, lib/a.mjs and src/b.mjs), and a project's copy is left aside (src/b.mjs alone): ${JSON.stringify([a, b])} ${said.slice(0, 600)}`);
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
