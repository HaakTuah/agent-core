// Tests the shape check (scripts/shape.mjs): each kind of breach it finds on a few files made for it (a long
// function, a deep one, a cycle, a crossing of a system, a package, a clock, a process, a test that opens a screen,
// one that may not run, the comments that mark a change) and what covers an entry of a baseline. Each failure is read for its mend
// (mend.mjs). The other parts of its cases: tests/shape-*-test.mjs, which share scripts/shape-scratch.mjs. Run by
// the core's tests workflow (.github/workflows/tests.yml).
//
//   node tests/shape-breaches-test.mjs
import fs from "node:fs";
import { fileOf, groupOf, MARKS, parseBaseline, parseConfig, readerOf, survey, unclaimed, verdict, where } from "../scripts/shape.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { config, cfg, ids, long, lostBaseline, mended, same, two, screenCfg, reachCfg, lostJsx } from "../scripts/shape-scratch.mjs";

const { ok, done } = tally();

// ---- each kind of breach ----
const branchy = `export function many(a, b) {\n  return ${Array.from({ length: 17 }, (_, i) => `a === ${i}`).join(" || ")};\n}\n`;
const deep = "export function nest(a) {\n  if (a) { for (;;) { while (a) { if (a) { try { a(); } catch { a = 0; } } } } }\n}\n";
// (JSX whose text holds a bare }, which the grammar refuses, as JSX does)
let found = survey({ "src/a.js": long("tall", 61) + long("fine", 60) + branchy + deep, "src/a.test.js": long("inATest", 200), "src/b.jsx": `export const B = () => <p>{x}</p>;\n${long("inJsx", 200)}`, "src/c.tsx": lostJsx }, cfg({ tests: ["src/a.test.js"] }), new Set(["src/a.test.js"]));
ok(same(ids(found), ["function: src/a.js#many", "function: src/a.js#nest", "function: src/a.js#tall", "function: src/b.jsx#inJsx", "lost: src/c.tsx"]) && found.entries.get("function: src/a.js#tall").n.lines === 61 && found.entries.get("function: src/a.js#many").n.branches === 16 && found.entries.get("function: src/a.js#nest").n.depth === 5 && found.read.jsx === 1 && found.read.functions === 5,
  "a function past a mark is found: its lines, its depth, its branch points, in a file with JSX too; one at the mark and a test's are not; a file whose JSX the reader cannot follow is found as such, its functions not", ids(found));
// (told a base that held none of it: with no base, or one that held the file, it is said, never failed, below)
const lostSaid = verdict({ config: cfg({}), at: "c.json", self: "s", found, baselineText: lostBaseline, base: { name: "origin/main", baseline: lostBaseline, config: config({}), standing: () => ({ texts: {}, tests: new Set() }) } }).fail.flat().join("\n");
ok(["src/a.js", "src/b.jsx", "src/c.tsx"].every(f => found.readers.get(f) === "javascript-tree") && mended(lostSaid) && /1 file of code holds what the reader cannot follow/.test(lostSaid) && /src\/c\.tsx/.test(lostSaid),
  "each file's reader is known, and a new file the reader cannot follow fails, with its mend, so that no line hides a file's functions", lostSaid);
found = survey({ "src/a.js": long("same", 70) + long("same", 80) }, cfg({}));
ok(same(ids(found), ["function: src/a.js#same", "function: src/a.js#same#2"]), "two functions of one name in a file are told apart");

const systems = { systems: {
  rules: { domain: "rules", paths: ["src/rules/"], entrance: "src/rules/index.js" },
  view: { domain: "display", paths: ["src/view/"], uses: ["rules"], entrance: "src/view/index.js" },
  host: { domain: "platform", paths: ["src/host/"] },
  tools: { domain: "tools", paths: ["tools/"] },
} };
found = survey({
  "src/rules/index.js": "export { step } from './step.js';\nimport { draw } from '../view/index.js';\nimport type { T } from '@/view/types.ts';\n",
  "src/rules/step.js": "export const step = s => s + Math.random() + Date.now() + new Date(0).getTime() + obj.Math.random();\n",
  "src/view/index.js": "import { step } from '../rules/index.js';\nimport { inner } from '../rules/step.js';\nexport const draw = () => step(inner);\nconst later = () => import('../rules/step.js');\n",
  "src/view/types.ts": "export type T = number;\n",
  "src/main.js": "import '../src/rules/step.js';\nimport './view/index.js';\nimport './missing.js';\nimport './style.css';\nimport 'left-pad';\n",
}, cfg({ ...systems, aliases: { "@/": "src/" } }));
ok(same(ids(found), ["clock: src/rules/step.js: Date.now", "clock: src/rules/step.js: Math.random", "crossing: rules -> view: src/rules/index.js -> src/view/index.js", "crossing: rules -> view: src/rules/index.js -> src/view/types.ts",
  "cycle: src/rules/index.js -> src/view/index.js", "cycle: src/view/index.js -> src/rules/index.js", "inside: (no system) -> rules: src/main.js -> src/rules/step.js", "inside: view -> rules: src/view/index.js -> src/rules/step.js"]),
  "an import across a boundary nobody declared, one of types and one through an alias too; one past an entrance, a dynamic one and one from no system too; a cycle of what runs; the rules' own clock and randomness, not a member's", ids(found));
ok(found.read.nowhere === 2 && found.read.unnamed === 1 && found.read.imports === 11 && found.entries.get("clock: src/rules/step.js: Math.random").n.count === 1, "an import that leads to no file and a package nobody declares are counted, never failed; a style sheet is neither", JSON.stringify(found.read));

const pkg = JSON.stringify({ name: "app", dependencies: { "pixi.js": "8.0.0", electron: "30.0.0", "@scope/kit": "1.0.0" }, devDependencies: { vitest: "2.0.0" } });
const shipped = wraps => survey({
  "package.json": pkg,
  "src/rules/index.js": "import 'pixi.js';\nimport { x } from '@scope/kit/sub';\nimport 'vitest';\nimport fs from 'node:fs';\nimport 'electron';\n",
  "src/view/index.js": "import * as P from 'pixi.js';\nimport 'vitest';\nconst e = require('electron');\n",
  "src/host/index.js": "import 'electron';\nimport 'node:child_process';\n",
  "tools/build.js": "import 'pixi.js';\nimport '@scope/kit';\n",
  "src/loose.js": "import 'pixi.js';\n",
}, cfg({ systems: { ...systems.systems, view: { ...systems.systems.view, ...(wraps ? { wraps: ["pixi.js"] } : {}) } }, platform: ["electron", "node:child_process"] }));
ok(same(ids(shipped(false)), ["package: src/rules/index.js -> pixi.js", "package: src/view/index.js -> pixi.js", "platform: src/rules/index.js -> electron", "platform: src/view/index.js -> electron"]),
  "a package the project ships with, imported from two systems, is found in both, tools and files of no system aside; one of development alone, one in one system and Node's own are not; a tie to a platform outside its system is", ids(shipped(false)));
ok(same(ids(shipped(true)).filter(id => id.startsWith("package")), ["package: src/loose.js -> pixi.js", "package: src/rules/index.js -> pixi.js"]), "where a system wraps the package, every import outside it is found, and none inside it", ids(shipped(true)));
const mono = survey({ "packages/engine/package.json": JSON.stringify({ name: "@game/engine", main: "src/index.ts" }), "packages/engine/src/index.ts": "export const a = 1;\n", "packages/engine/src/inner.ts": "export const b = 2;\n",
  "packages/web/src/page.ts": "import { a } from '@game/engine';\nimport { b } from '@game/engine/src/inner';\n" },
  parseConfig(JSON.stringify({ baseline: "b.json", code: ["packages"], systems: { engine: { paths: ["packages/engine/"], entrance: "packages/engine/src/index.ts" }, web: { paths: ["packages/web/"], uses: ["engine"] } } })));
ok(same(ids(mono), ["inside: web -> engine: packages/web/src/page.ts -> packages/engine/src/inner.ts"]), "a package the repository holds itself is read as its files: its entrance holds, by its name too", ids(mono));

// ---- the comments that mark a change (#458) ----
const changeCfg = cfg({ changes: ["Ticket: ABC-"] });
const marked = survey({
  "src/a.js": "// Changed: the loop runs once (old code below)\nconst a = 1; // Fixed in #12\n/* Previously: a map\n * Added 2024-05-01\n * then the rest of a comment that\n * changed: nothing, a line going on in small letters\n */\nconst s = \"// Changed: in a string\";\n// Ticket: ABC-12, the task's own mark\n// moved here 2025-01-02 from b.js\n// replaced by utf-8, a reason\n// padding is added per RFC-4648, lone surrogates replaced by UTF-8 bytes\n// Deprecated: use parseUrl() instead\n// Stripe changed the webhook format on 2023-08-16; older events lack it\n",
  "src/b.cs": "// CHANGED: a heading in capitals\n/// Previously: scanned on every call\n/// was renamed from Foo for ABC-9 (a reason, no mark)\nclass B {}\n",
  "src/c.py": "# Updated for PR 42\nx = '# Changed: in a string'\n",
  "src/d.js": "// Why the loop runs twice: the reader needs both passes (#458 gives the reason)\nexport const d = 1;\n",
}, changeCfg);
const changes = ids(marked).filter(id => id.startsWith("change: "));
ok(same(changes, ["change: src/a.js: \"Ticket:\\u0020ABC-\"", "change: src/a.js: a change's date", "change: src/a.js: a change's heading", "change: src/a.js: the task that changed it", "change: src/a.js: what the code was", "change: src/b.cs: a change's heading", "change: src/b.cs: what the code was", "change: src/c.py: the task that changed it"])
  && marked.entries.get("change: src/a.js: a change's heading").n.count === 2 && marked.entries.get("change: src/a.js: the task that changed it").n.count === 1 && marked.entries.get("change: src/a.js: a change's date").n.count === 1 && readerOf("change: src/a.js: a change's date", marked.readers) === "changes" && fileOf("change: src/a.js: what the code was") === "src/a.js"
  && groupOf("change: src/a.js: \"Ticket:\\u0020ABC-\"").group === "\"Ticket:\\u0020ABC-\"",
  "a comment line that marks a change is an entry of the reader \"changes\", counted by file and mark, in JavaScript, C# and Python, a mark of the config's too; a string, a line going on in small letters, a reason and a pointer to an issue are none", changes.join("\n"));
// (a block comment of 300,000 lines in JavaScript, and of 19,000 in C#, under the largest its reader takes, read
// whole and overflowing nothing; a file whose JSX the reader cannot follow gives no marks, since what it would take for
// a comment may be the element's text)
const tall = `/*\n * Changed: x\n${" * a line\n".repeat(300000)} */\nconst t = 1;\n`;
const longMarked = survey({ "src/t.js": tall, "src/t.cs": `/*\n * Changed: x\n${" * a line\n".repeat(19000)} */\nclass T {}\n`, "src/l.jsx": "const cast = <T>(x: T) => x;\nconst p = <p>// Changed: the text</p>;\n" }, cfg({}));
ok(longMarked.entries.get("change: src/t.js: a change's heading")?.n.count === 1 && longMarked.entries.get("change: src/t.cs: a change's heading")?.n.count === 1 && !ids(longMarked).some(id => id.startsWith("change: src/l.jsx")),
  "a block comment of 300,000 lines is read whole in JavaScript, and of 19,000 in C#, and a file whose JSX the reader cannot follow gives no marks", ids(longMarked).join("\n"));
// (a minified file of 100,000 inline comments on one line, read in time: each comment's lines found within it alone)
const minStart = Date.now(), minified = survey({ "src/min.js": `var a=${"/*#__PURE__*/f()+".repeat(100000)}1;\n` }, cfg({}));
ok(Date.now() - minStart < 5000 && !ids(minified).some(id => id.startsWith("change: ")), "a minified file of 100,000 inline comments on one line is read in time", `${Date.now() - minStart} ms`);
const changeSaid = verdict({ config: changeCfg, at: "c.json", self: "s", found: marked, baselineText: JSON.stringify({ reads: ["javascript", "jsx", "csharp", "python", "scripts", "screens", "changes"], listed: {} }) }).fail.flat().join("\n");
ok(mended(changeSaid) && /comment lines? marks? what changed/.test(changeSaid) && /commit's message/.test(changeSaid), "a new comment that marks a change fails, its mend saying where the words go", changeSaid);
const unread = verdict({ config: changeCfg, at: "c.json", self: "s", found: marked, baselineText: JSON.stringify({ reads: ["javascript", "jsx", "csharp", "python", "scripts", "screens"], listed: {} }) });
ok(!unread.fail.flat().join("\n").includes("what changed"), "a baseline written before the check read them fails nothing over them (Nothing locks a project)", unread.fail.flat().join("\n"));
// ---- the tests that open a screen ----
const screened = survey({
  "src/rules/a.js": "export const a = 1;\n", "src/view/b.js": "export const b = 1;\n",
  "src/rules/a.test.js": "import { a } from './a.js';\n", "src/view/b.test.js": "import { b } from './b.js';\n",
  "src/e2e/c.test.js": "import { chromium } from 'playwright';\nimport { render } from '@testing-library/react';\n", "src/e2e/d.test.js": "const p = await import('playwright-core');\n",
  "src/tool.js": "import { chromium } from 'playwright';\n", "Tests/FormTests.cs": "using System.Windows.Forms;\nnamespace T;\nclass FormTests {}\n",
}, screenCfg, new Set(["src/rules/a.test.js", "src/view/b.test.js", "src/e2e/c.test.js", "src/e2e/d.test.js", "Tests/FormTests.cs"]));
ok(same(ids(screened).filter(id => id.startsWith("screen: ")), ["screen: Tests/FormTests.cs -> System.Windows.Forms", "screen: src/e2e/c.test.js -> @testing-library", "screen: src/e2e/c.test.js -> playwright"])
  && screened.read.screens === 2 && readerOf("screen: src/e2e/c.test.js -> playwright", screened.readers) === "screens" && fileOf("screen: src/e2e/c.test.js -> playwright") === "src/e2e/c.test.js",
  "a test that imports what opens a screen (a package named, a module under it, in C# a namespace) is an entry of the reader \"screens\"; a test of the display's own code, one of the rules, code that is no test and a package that only starts with a name are not", ids(screened));

// ---- the tests that reach a real clock or start another process (#457, point 1) ----
const reachTests = ["src/a.test.js", "src/b.test.js", "src/c.test.js", "src/d.test.js", "src/e.test.js", "Tests/WaitTests.cs", "tests/test_run.py"];
const reaching = survey({
  "src/a.test.js": "import { spawnSync } from 'node:child_process';\nconst t0 = Date.now();\n",
  "src/b.test.js": "const said = 'Date.now and setTimeout';\nconst o = { x: 1 };\no.setTimeout(1);\n// performance.now()\n",
  "src/c.test.js": "import { setTimeout as sleep } from 'node:timers/promises';\nawait Clock.wait(5);\nrunTool('x');\n",
  "src/d.test.js": "import { run } from 'spawnly/sync';\nconst d = new Date();\nconst e = new Date(0);\n",
  "src/e.test.js": "export const plain = 1;\n", "src/tool.js": "setTimeout(() => {}, 5);\nimport { exec } from 'child_process';\n",
  "Tests/WaitTests.cs": "namespace T;\nclass WaitTests { void A() { Thread.Sleep(5); Process.Start(\"git\"); } }\n",
  "tests/test_run.py": "import subprocess\nimport time\n\ndef test_a():\n    time.sleep(1)\n",
}, reachCfg, new Set(reachTests));
ok(same(ids(reaching).filter(id => /^(timed|process): /.test(id)), ["process: Tests/WaitTests.cs -> Process.Start", "process: src/a.test.js -> node:child_process", "process: src/c.test.js -> runTool", "process: src/d.test.js -> spawnly",
  "process: tests/test_run.py -> subprocess", "timed: Tests/WaitTests.cs -> Thread.Sleep", "timed: src/a.test.js -> Date.now", "timed: src/c.test.js -> Clock.wait", "timed: src/d.test.js -> new Date()", "timed: tests/test_run.py -> time"])
  && reaching.read.timed === 5 && reaching.read.processes === 5,
  "a test that calls or imports what reaches a real clock or starts another process, by its language's names or the config's, is one entry of each kind, its first name in order; a name in a string, a comment, after a dot or with what follows it, and code that is no test, are none", ids(reaching).filter(id => /^(timed|process): /.test(id)));
ok(readerOf("timed: src/a.test.js -> Date.now", reaching.readers) === "clocks" && readerOf("process: src/a.test.js -> node:child_process", reaching.readers) === "processes" && fileOf("timed: src/a.test.js -> Date.now") === "src/a.test.js",
  "each kind is the entry of a reader of its own, \"clocks\" and \"processes\", in the test's file");
const faked = survey({
  "src/f.test.js": "vi.useFakeTimers();\nsetTimeout(() => {}, 5);\nimport { spawnSync } from 'node:child_process';\n",
  "tests/test_sleep.py": "from time import sleep\n\ndef test_a():\n    sleep(1)\n",
  "src/g.test.js": "const options = { setTimeout: false };\nDate.now = () => 42;\n",
  "src/i.test.js": "const useFakeTimers = 1;\nsetTimeout(() => {}, 5);\n", "src/j.test.js": "vi.useFakeTimers();\nvi.useRealTimers();\nconst t = Date.now();\n",
  "Tests/FakeTests.cs": "namespace T;\nclass FakeTests { void A() { var c = new FakeTimeProvider(); Thread.Sleep(5); } }\n",
  "tests/test_frozen.py": "from freezegun import freeze_time\n\n@freeze_time('2026-01-01')\ndef test_a():\n    time.sleep(1)\n",
  "src/k.test.ts": "import type { ChildProcess } from 'node:child_process';\nimport type { TimerOptions } from 'node:timers';\nexport const k = 1;\n",
  "src/helpers/run.js": "export const run = () => 1;\n", "src/h.test.js": "import { run } from './helpers/run.js';\nrun();\n",
}, reachCfg, new Set(["src/f.test.js", "tests/test_sleep.py", "src/g.test.js", "src/h.test.js", "src/i.test.js", "src/j.test.js", "Tests/FakeTests.cs", "tests/test_frozen.py", "src/k.test.ts"]));
ok(same(ids(faked).filter(id => /^(timed|process): /.test(id)), ["process: src/f.test.js -> node:child_process", "process: src/h.test.js -> src/helpers/run.js", "timed: Tests/FakeTests.cs -> Thread.Sleep", "timed: src/f.test.js -> setTimeout", "timed: src/i.test.js -> setTimeout", "timed: src/j.test.js -> Date.now", "timed: tests/test_frozen.py -> time.sleep", "timed: tests/test_sleep.py -> time"]),
  "a test that installs a fake clock is counted all the same, since which calls run under it only running tells (its mend names it); an import of types alone reaches nothing; nor does one that names a clock as a property's key or assigns to it; a module of the clock imported by name counts (Python's from time import sleep), and so does a module of the project's own that the config names", ids(faked));
ok(unclaimed(new Map([["timed: src/a.test.js -> Date.now", true]]), new Map([["timed: src/a.test.js -> setTimeout", true]])).length === 0
  && unclaimed(new Map([["process: src/a.test.js -> runTool", true]]), new Map([["process: src/a.test.js -> node:child_process", true]])).length === 0
  && unclaimed(new Map([["timed: src/b.test.js -> setTimeout", true]]), new Map([["timed: src/a.test.js -> setTimeout", true]])).length === 1,
  "a listed test that reaches another name, or keeps a later one, stands under its old entry; another test's entry is never its");

// ---- the tests that may not run (#457, point 3) ----
const notRunTests = ["src/a.test.js", "src/b.test.js", "src/c.test.js", "src/e.test.js", "src/f.test.js", "src/g.test.js", "src/h.test.js", "src/i.test.js", "src/j.test.js", "src/k.test.js", "Tests/NoteTests.cs", "Tests/SkipTests.cs", "Tests/SaidTests.cs", "tests/test_skip.py", "tests/test_said.py"];
const notRun = survey({
  "src/a.test.js": "import { it } from 'vitest';\nit('sums', () => {});\nit.skip('sums none', () => {});\n",
  "src/b.test.js": "if (!found) console.log(\"not run: no dotnet\");\n",
  "src/c.test.js": "// it.skip('later')\nconst said = 'it.skip(';\nconst read = /it\\.skip\\(/;\nconsole.log(`it said: not run: here`);\nconst told = \"x `not run: y\";\n",
  "src/d.js": "it.skip('in no test');\nconsole.log('not run: in no test');\n",
  "src/e.test.js": "test('sums', { skip: !hasGit }, () => {});\nconsole.log(`not run: ${why}`);\n",
  "src/f.test.js": "// not run: a comment\nexport const f = 1;\n",
  "src/g.test.js": "test('sums', {\n  timeout: 5,\n  skip: !hasGit\n}, () => {});\n",
  "src/h.test.js": "const example = `ordinary text`; // `not run: the line a test prints\nconst more = `${x}not run: mid-template`;\n",
  "src/i.test.js": "test('picks', async t => {\n  const r = pick({ only: true });\n});\n",
  "src/j.test.js": "test('sums', function () {\n  const opts = { skip: 1 };\n});\n",
  "Tests/NoteTests.cs": "namespace T;\nclass NoteTests { string s = \"x\"; } // \"not run: a comment\"\n",
  "Tests/SkipTests.cs": "namespace T;\nclass SkipTests {\n  // [Ignore]\n  [Fact(Skip = \"later\")] void A() { }\n}\n",
  "Tests/SaidTests.cs": "namespace T;\nclass SaidTests { void A() { System.Console.WriteLine($\"not run: {why}\"); } }\n",
  "src/k.test.js": "test('x', {\n  timeout: 5, retry: n => n,\n  skip: !hasGit\n}, () => {});\n",
  "tests/test_skip.py": "import pytest\n# it.skip(\n@pytest.mark.skip(reason='later')\ndef test_a():\n    pass\n",
  "tests/test_said.py": "s = 'it.skip('\nprint(f\"not run: {why}\")\n",
}, reachCfg, new Set(notRunTests));
// (an id of the kind, built so that no string of this test opens as a test's own "not run:" line, which the reader
// would read as this test's)
const nr = what => `${NOT_RUN}: ${what}`, NOT_RUN = "not run";
ok(same(ids(notRun).filter(id => id.startsWith(nr(""))), [nr("Tests/SaidTests.cs -> not run:"), nr("Tests/SkipTests.cs -> Skip="), nr("src/a.test.js -> it.skip"), nr("src/b.test.js -> not run:"), nr("src/e.test.js -> test(\"\",{skip:"),
  nr("src/g.test.js -> test(\"\",{ timeout:5, skip:"), nr("src/k.test.js -> test(\"\",{ timeout:5,retry:n=>n, skip:"), nr("tests/test_said.py -> not run:"), nr("tests/test_skip.py -> @pytest.mark.skip")]) && notRun.read.skips === 9,
  "a test that skips a case by a mark the check of a weakened test reads, or holds a string opening \"not run:\", is one entry, its first mark in order; a mark in a comment, a string or a regular expression, \"not run:\" in a comment or mid-string, past a string on its line or mid-template, an object in a test's body, and code that is no test, are none; a call whose options run over lines is read whole", ids(notRun).filter(id => id.startsWith(nr(""))));
ok(readerOf(nr("src/a.test.js -> it.skip"), notRun.readers) === "skips" && fileOf(nr("src/a.test.js -> it.skip")) === "src/a.test.js" && groupOf(nr("src/a.test.js -> it.skip")).group === "src/a.test.js"
  && unclaimed(new Map([[nr("src/a.test.js -> not run:"), true]]), new Map([[nr("src/a.test.js -> it.skip"), true]])).length === 0
  && unclaimed(new Map([[nr("src/b.test.js -> it.skip"), true]]), new Map([[nr("src/a.test.js -> it.skip"), true]])).length === 1,
  "each is the entry of the reader \"skips\", in the test's file: a listed test that skips by another mark stands under its old entry, and another test's entry is never its");
ok(parseBaseline(JSON.stringify({ listed: { [nr("src/a.test.js -> it.skip")]: true } }), "b.json", "").listed.size === 1, "a baseline lists it by its id, the kind \"not run\" two words");
ok(screened.reach.get("src/e2e/d.test.js") === undefined && same([...screened.reach.get("src/rules/a.test.js")], ["src/rules/a.js"]), "each file's imports of the project's own files are told, for the selection", JSON.stringify([...screened.reach]));

// ---- what covers an entry ----
const M = new Map([["function: a.js#f", { lines: 100, depth: 2, branches: 3 }], ["cycle: a.js -> b.js", true], ["crossing: rules -> view: a.js -> b.js", true]]);
const want = entries => new Map(entries);
ok(unclaimed(want([["function: a.js#f", { lines: 90, depth: 4, branches: 15 }]]), M, MARKS).length === 0 && unclaimed(want([["function: a.js#f", { lines: 101, depth: 2, branches: 3 }]]), M, MARKS).length === 0 && unclaimed(want([["function: a.js#f", { lines: 90, depth: 2, branches: 16 }]]), M, MARKS).length === 1 && unclaimed(want([["function: a.js#f", { lines: 100, depth: 5, branches: 3 }]]), M, MARKS).length === 1,
  "a listed function may grow longer, but neither nesting nor branching can grow past both its limit and its record");
ok(unclaimed(want([["function: lib/b.js#f", { lines: 100, depth: 2, branches: 3 }]]), M, MARKS).length === 0 && unclaimed(want([["function: lib/b.js#g", { lines: 100, depth: 2, branches: 3 }]]), M, MARKS).length === 1
  && unclaimed(want([["function: a.js#f", { lines: 100, depth: 2, branches: 3 }], ["function: b.js#f", { lines: 100, depth: 2, branches: 3 }]]), M, MARKS).length === 1,
  "a listed function may move under its name, once: a second of that name, and one of another name, are new");
ok(unclaimed(want([["cycle: c.js -> d.js", true]]), M).length === 0 && unclaimed(want([["cycle: a.js -> b.js", true], ["cycle: c.js -> d.js", true]]), M).length === 1 && unclaimed(want([["crossing: rules -> view: c.js -> d.js", true]]), M).length === 0 && unclaimed(want([["crossing: view -> rules: c.js -> d.js", true]]), M).length === 1,
  "an import on a cycle, or across one boundary, may stand in place of one that went; one more, or one across another boundary, is new");
ok(same(["function: a/b.js#f#2", "inside: (no system) -> rules: a.js -> b.js", "platform: a.js -> node:fs", "clock: a.js: new Date()", "package: a.js -> @x/y", "global: a.js: App"].map(id => groupOf(id).group), ["f", "(no system) -> rules", "node:fs", "new Date()", "@x/y", "App"]), "an entry's group is read from its id");


done("the shape check: breaches");
