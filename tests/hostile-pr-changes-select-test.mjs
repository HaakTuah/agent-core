// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// as select.mjs, run as the tests workflow runs it there, and the shape check's readers on the parser that it reads
// code through, on files at and just past the largest each takes (#844, #862).
// Each case is tried with what a branch could hold, as its shape allows: too long, the wrong type, markup, a file path,
// a number out of range, and nothing at all; each refuses, taking nothing of it as a pass. Test data is made up. Run by
// the core's tests workflow (.github/workflows/tests.yml); split from one file by the reader each case tests (#852). Git
// and Node's own modules.
//
//   node tests/hostile-pr-changes-select-test.mjs
import fs from "node:fs";
import path from "node:path";
import { readCsharp } from "../scripts/shape-csharp.mjs";
import { readPython } from "../scripts/shape-python.mjs";
import { javascriptFunctions } from "../scripts/javascript-functions.mjs";
import { LARGEST } from "../scripts/tree-walk.mjs";
import { spawnSync } from "../scripts/check-runs.mjs";
import { root } from "../scripts/scratch-core.mjs";
import { raw, prProject } from "../scripts/hostile.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };

let r;
const { tmp, p, env, git, NAMES, MANY, write, run, MAIN, branch } = prProject("select");

// ---- select.mjs: the changed paths, as the tests workflow reads them ----
const envFile = path.join(tmp, "github-env");
const select = (more = {}, ...args) => { fs.writeFileSync(envFile, ""); return run("select.mjs", ["--env", "RUN", ...args], { SELECT_BASE: MAIN, GITHUB_ENV: envFile, ...more }); };
const said = () => fs.readFileSync(envFile, "utf8");
if (NAMES) {
  branch("sel-newline", () => write("test/b\nX=1.test.mjs", 'import "../src/a.mjs";\n'));
  r = select();
  ok(r.status === 0 && said() === "RUN=all\n", "select: a test named with a line's end sets no variable of its own: the whole suite runs");
} else console.log("not run: select: a test named with a line's end: Windows holds no file name with a line's end or a control character");
branch("sel-space", () => write("test/b c.test.mjs", 'import "../src/a.mjs";\n'));
ok(select().status === 0 && said() === "RUN=all\n", "select: a test named with a space, which a list of names cannot hold, runs the whole suite");
branch("sel-binary", () => fs.writeFileSync(path.join(p, "src/a.mjs"), Buffer.from([0, 0xff, 0x27, 0x22, 0x60, 10])));
r = select();
ok(r.status === 0 && !raw(r.out) && /^RUN=( test\/a\.test\.mjs |all)\n$/u.test(said()), "select: a binary file in place of code is read without a fault, and selects what reaches it, or all");
branch("sel-many", () => { for (let i = 0; i < MANY; i++) write(`docs/f${i}.md`, `${i}\n`); });
r = select();
ok(r.status === 0 && said() === "RUN=all\n" && r.ms < 5000, `select: ${MANY} changed files that are no code run the whole suite, read in ${r.ms} ms`);
branch("sel-nothing", () => {});
r = select();
ok(r.status === 0 && said() === "RUN=  \n", "select: an empty diff selects no test");
// (dense code of each kind found for each reader at the largest it takes: one long list, braces nested as deep as the
// grammar goes, one call of many arguments, after a chain of casts too, a line of many statements, a tuple of many
// names, and statements C# holds no such thing as, which its grammar recovers from at about 50 s a megabyte; each read
// as the job reads it, the process, its parser's thread and the grammar started, stopped at SECURITY.md's 5 s; each
// timed run with --first off, the tests the branch adds not run on its base, so that the readers alone are timed)
const filled = (head, unit, tail, size) => `${head}${unit.repeat(Math.floor((size - head.length - tail.length) / unit.length))}${tail}`;
const nested = size => { const d = Math.floor((size - 22) / 2); return `class C { void M() ${"{".repeat(d)}${"}".repeat(d)} }\n`; };
const SLOWEST = {
  "src/list.py": size => filled("x = [", "a,", "]\n", size),
  "src/list.js": size => filled("x = [", "a,", "];\n", size),
  "src/nested.cs": nested,
  "src/bare.cs": size => filled("class C { void M() {", "x;", "} }\n", size),
  "src/call.cs": size => filled("class C { void M() { f(", "a,", "a); } }\n", size),
  "src/statements.py": size => filled("", "a;", "a\n", size),
  "src/casts.cs": size => filled(`class C { object x = ${"(A)".repeat(20000)}c; void M() { f(a`, ",a", "); } }\n", size),
  "src/tuple.py": size => filled("def f():\n    x = a", ",a", "\n", size),
};
const largestOf = file => LARGEST[{ ".py": "python", ".js": "javascript", ".cs": "csharp" }[path.extname(file)]];

// A successful exit can still mean the reader ran out of time (#3442). Report only known fixture
// choices and the timing clauses from hurry.mjs. Never print arbitrary process or environment text.
function selectionDetail(selected, stdout) {
  const known = /^RUN=(?:all|none|  | (?:test\/(?:(?:a|big|list)\.test\.mjs|EvilTest\.cs|t\d{1,3}\.js) ){1,2})\n$/u.test(selected);
  const run = known ? JSON.stringify(selected) : !selected ? "missing RUN" : selected.length > 100 ? "RUN withheld" : "invalid RUN";
  const cutoff = /^The selection: the whole suite, \d{1,3} tests: ((?:reading the project's files of code and linking them|reading the changed files of code|linking the files and following the links from the tests) took \d{1,9} ms, past the \d{1,9} ms) the selection allows,/u.exec(stdout)?.[1];
  return cutoff ? `${run}, cutoff: ${cutoff} limit` : run;
}

function timedSelection(key, base, expected) {
  fs.writeFileSync(envFile, "");
  const from = Date.now(), timed = spawnSync(process.execPath, [path.join(root, "scripts", "select.mjs"), "--env", "RUN", "--first", "off"], { cwd: p, env: { ...env, SELECT_BASE: base, GITHUB_ENV: envFile }, encoding: "utf8", maxBuffer: 1 << 28, timeout: 5000 });
  const elapsed = Date.now() - from, selected = said();
  const { status, signal, error, stdout, stderr } = timed;
  let failure = "";
  if (error?.code === "ETIMEDOUT") failure = "process timeout (ETIMEDOUT)";
  else if (error || signal || status !== 0) failure = "process failed";
  else if (raw(`${stdout}${stderr}`)) failure = "raw error";
  else if (!(expected instanceof RegExp ? expected.test(selected) : selected === expected)) failure = `unexpected selection, expected ${JSON.stringify(expected.source ?? expected)}`;
  console.log(`     ${key}: ${elapsed} ms exit=${status} signal=${signal ?? "none"} ${selectionDetail(selected, stdout)}, ${failure || "expected selection"}`);
  return !failure;
}

for (const [file, made] of Object.entries(SLOWEST)) {
  const text = made(largestOf(file));
  branch(`sel-${path.basename(file)}`, () => write(file, text));
  ok(timedSelection(file, MAIN, /^RUN=/u), `select: ${file} of ${text.length} characters, the largest its reader takes, is read within 5 s and selects`);
}
// (the count is no limit of its own: several files each at the largest its reader takes, and one file past it that the
// lexer alone reads, together take the selection past 5 s unless it stops reading and runs the whole suite; #881)
const together = (key, what, files, whole = true) => {
  branch(`sel-${key}`, () => { for (const [file, text] of Object.entries(files)) write(file, text); });
  ok(timedSelection(key, MAIN, whole ? "RUN=all\n" : /^RUN=/u), `select: ${what} are read within 5 s${whole ? ", and the whole suite runs" : " and select"}`);
};
// (and the linking of each file to the files whose names it holds, which took time in step with the count of files times their
// text, and the search from each test: the answer is the whole suite where the pace is passed, else the tests it selects)
// (a test that lists a folder, in a tree of deep paths, holding a string of 300,000 folders in and as many `..` out:
// the folder reader's work stays in step with the text and the paths, where it took 5 s; #1361, point 25; Windows
// holds no path 2,000 characters long)
if (NAMES) together("listing", "a listing test holding a string of 750,000 characters, beside 300 paths 1,000 folders deep", { "test/list.test.mjs": `fs.readdirSync(".");\n"${"a/".repeat(150000)}${"../".repeat(150000)}";\n`, ...Object.fromEntries(Array.from({ length: 300 }, (_, n) => [`${"d/".repeat(1000)}f${n}.js`, "1;\n"])) }, false);
together("many-mid", "2300 files of 1,500 characters, under the limit in characters", Object.fromEntries(Array.from({ length: 2300 }, (_, n) => [`src/f${n}.js`, `export const v = "${" f1.j".repeat(300)}";\n`])), false);
together("one-long", "4000 small files and one of 3.8 million characters", { ...Object.fromEntries(Array.from({ length: 4000 }, (_, n) => [`src/g${n}.js`, `export const v = ${n};\n`])), "src/long.js": `export const v = "${"a ".repeat(1_900_000)}";\n` }, false);
together("tests-naming", "700 test files that each name the 699 others", Object.fromEntries(Array.from({ length: 700 }, (_, n) => [`test/t${n}.js`, `export const v = "${Array.from({ length: 700 }, (_, k) => `t${k}.js`).join(" ")}";\n`])), false);
together("long-name", "a file with a name of 254 characters and one of 3.8 million characters that starts it at every other one", { [`src/${"a,".repeat(125)}b.js`]: "export const v = 1;\n", "src/long.js": `export const v = "${"a,".repeat(1_900_000)}";\n` });
together("csharp-three", "three files of C# at the largest its reader takes", Object.fromEntries([1, 2, 3].map(n => [`src/call${n}.cs`, SLOWEST["src/call.cs"](LARGEST.csharp)])));
together("every-kind", "the densest file of each kind, all at once", Object.fromEntries(Object.entries(SLOWEST).map(([file, made]) => [file, made(largestOf(file))])));
together("js-huge", "one file of JavaScript of 20 million characters", { "src/huge.js": SLOWEST["src/list.js"](20_000_000) });
// (the project's own files, which a pull request leaves as they were, are read too, so a project's size is held as the
// changed files are: one of 6.5 million characters of JavaScript still selects within 5 s, as the selection reads no
// functions; one of 6.9 million of Python, whose imports only its parser reads, answers the whole suite at the whole run's
// budget; and one file of 20 million characters it leaves as it was, which the lexer alone would read for 5 s, answers it
// before any is read; each took past 5 s before, and each answer stands at two times the whole run's budget or more
// either way, for a slower runner; #962)
const large = (key, what, files, change, said1) => {
  git(p, "checkout", "-q", "-B", `sel-${key}-base`, MAIN);
  for (const [file, text] of Object.entries(files)) write(file, text);
  git(p, "add", "-A");
  git(p, "commit", "-q", "-m", key);
  const base = git(p, "rev-parse", "HEAD");
  branch(`sel-${key}`, () => {});
  git(p, "reset", "-q", "--hard", base);
  change();
  git(p, "commit", "-q", "-am", `${key}: the change`);
  ok(timedSelection(key, base, said1), `select: ${what}, within 5 s`);
};
const jsUnit = (i, j) => `export function f${i}x${j}(a, b) { return a > b ? [a, b].map(x => x * ${j}) : { a, b }; }\n`;
large("own-js", "a project of 300 files of JavaScript, 6.5 million characters, one changed, selects the test that reaches it",
  { ...Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`src/big/f${i}.mjs`, Array.from({ length: 250 }, (_, j) => jsUnit(i, j)).join("")])), "test/big.test.mjs": 'import { f0x0 } from "../src/big/f0.mjs";\nconsole.log(f0x0(1, 2));\n' },
  () => fs.appendFileSync(path.join(p, "src/big/f0.mjs"), "export const more = 1;\n"), "RUN= test/big.test.mjs \n");
const pyUnit = j => `def f${j}(a, b=None):\n    if a > b:\n        return [x * ${j} for x in range(a)]\n    return {"a": a, "b": b}\n\n`;
large("own-py", "a project of 600 files of Python, 6.9 million characters, one changed, past what can be read in time, runs the whole suite",
  Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`src/py/m${i}.py`, `import os\n\n${Array.from({ length: 110 }, (_, j) => pyUnit(j)).join("")}`])),
  () => fs.appendFileSync(path.join(p, "src/py/m0.py"), "MORE = 1\n"), "RUN=all\n");
// (C#, end to end: a .props git holds beside the config, of 150,000 <Using> items, and a file of C# read at the base
// through git show and changed to 22,000 open aliases, is read in time: it selects the test that reaches the file, or on a
// slow runner passes the budget and runs the whole suite; select-test.mjs times each against the code before; #675)
large("own-cs", "a project of C# whose .props holds 150,000 <Using> items, a file changed to 22,000 open aliases, selects its test or runs the whole suite",
  { "src/App.csproj": "<Project />\n", "Directory.Build.props": `<Project><ItemGroup>${'<Using Include="A" />'.repeat(150_000)}</ItemGroup></Project>\n`,
    "src/Evil.cs": "namespace App;\nclass Evil {}\n", "test/EvilTest.cs": "namespace App;\nclass EvilTest { Evil e; }\n" },
  () => write("src/Evil.cs", `${"using A=(".repeat(22_000)};\nnamespace App;\nclass Evil {}\n`), /^RUN=(all|.*EvilTest.*)\n$/u);
large("own-huge", "a file of JavaScript of 20 million characters the pull request leaves as it was, past what one read may take, runs the whole suite",
  { "src/vendor.js": SLOWEST["src/list.js"](20_000_000) }, () => fs.appendFileSync(path.join(p, "src/a.mjs"), "export const more = 1;\n"), "RUN=all\n");
branch("sel-after-large", () => {});
// (one character more and the reader gives its grammar nothing: no functions told, so the shape check counts it lost)
const past = { "src/list.py": t => readPython(t).functions, "src/list.js": t => javascriptFunctions("src/list.js", t), "src/nested.cs": t => readCsharp(t).functions };
for (const [file, functions] of Object.entries(past)) {
  const text = SLOWEST[file](largestOf(file) + 2);
  ok(text.length > largestOf(file) && functions(text) === null, `${file} of ${text.length} characters, past the largest its reader takes, has no functions told`);
}
for (const base of ["--output=/tmp/x", "main;touch x", "HEAD~99999"]) {
  r = select({ SELECT_BASE: base });
  ok(r.status === 1 && r.out.includes("Mend:") && said() === "" && !fs.existsSync(path.join(p, "x")), `select: SELECT_BASE ${JSON.stringify(base)} is refused with its mend, and nothing is written`);
}
r = select({}, "--failed", path.join(tmp, "none"));
ok(r.status === 1 && r.out.includes("Mend:") && said() === "", "select: a --failed file that is not there is refused with its mend");

process.exit(failed ? 1 : 0);
