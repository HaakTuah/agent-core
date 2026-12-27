// Hostile tests of one input the core names under floor rule 5 (floor/topics/input.md): what a pull request changes,
// its files' paths and content, as the shape check reads them (shape.mjs, with its readers, shape-readers.mjs), run on
// a branch against its base as the workflow runs it (#791). Each case is tried with what a branch could hold, as its
// shape allows: too long, the wrong type, markup, a file path, a number out of range, and nothing at all; each is read
// within 5 s, and either fails with its mend or passes with nothing of it used: no code it holds is run, no file it
// points at is read, and nothing is written outside the project. The readers' own limits (a tree's nodes, a grammar's
// time, files that never close) are tried beside them, in tests/code-shape-functions-test.mjs and
// tests/shape-readers-*-test.mjs. Test data is made up. Run by the core's tests workflow (.github/workflows/tests.yml).
// Git and Node's own modules.
//
//   node tests/hostile-pr-changes-shape-test.mjs
import fs from "node:fs";
import path from "node:path";
import { mended } from "../scripts/mend.mjs";
import { prProject, raw } from "../scripts/hostile.mjs";
import { tally } from "../scripts/scratch-core.mjs";
import { LARGEST } from "../scripts/tree-walk.mjs";

const { ok, done } = tally();
const { p, git, NAMES, MANY, write, run, link, outside } = prProject("shape");

// ---- the base: the project's first baseline, committed ----
run("shape.mjs", ["checks/shape.json", "--first"]);
git(p, "add", "-A");
git(p, "commit", "-q", "-m", "the first baseline");
const BASE = git(p, "rev-parse", "HEAD");
// The check's run on a branch off the base with `change` committed, as the workflow runs it on a pull request.
const onBranch = (name, change) => {
  git(p, "checkout", "-q", "-B", name, BASE);
  change();
  git(p, "add", "-A");
  git(p, "commit", "-q", "--allow-empty", "-m", name);
  return run("shape.mjs", ["checks/shape.json"], { SHAPE_BASE: BASE });
};
const refused = r => r.status === 1 && mended(r.out, { from: p }) && !raw(r.out) && r.ms < 5000;
const passed = r => r.status === 0 && !raw(r.out) && r.ms < 5000;
// (a function past the mark of 60 lines, which fails the check wherever it is read)
const longJs = `export function f() {\n${"  if (x) x();\n".repeat(80)}}\n`;

// ---- too long ----
let r = onBranch("too-long", () => {
  write("src/b.js", `export function f() {}\n${"x = 1;\n".repeat(LARGEST.javascript / 7 + 10)}`);
  write("src/c.py", `def f():\n    pass\n${"x = 1\n".repeat(LARGEST.python / 6 + 10)}`);
  write("src/D.cs", `class D { void M() { } int[] w = { ${"1, ".repeat(LARGEST.csharp / 3)}1 }; }\n`);
});
ok(refused(r) && /3 files of code hold what the reader cannot follow/u.test(r.out), `shape: a file of JavaScript, of Python and of C#, each past the largest its reader gives the parser, fails with its mend, its functions not told, in ${r.ms} ms`);
r = onBranch("too-many", () => { for (let i = 0; i < MANY; i++) write(`src/m${i}.mjs`, `import "./m${(i + 1) % MANY}.mjs";\nexport const v${i} = 1;\n`); });
ok(refused(r) && /imports lie on a cycle/u.test(r.out), `shape: ${MANY} files that import each other in a ring fail with their mend, in ${r.ms} ms`);

// ---- the wrong type ----
r = onBranch("bytes", () => write("src/b.js", "\u0000\u0001�\u007F".repeat(10000)));
ok(refused(r) && /1 file of code holds what the reader cannot follow/u.test(r.out), `shape: a file of code that holds bytes, not text, fails with its mend, in ${r.ms} ms`);
fs.writeFileSync(path.join(outside, "long.js"), longJs);
r = onBranch("link", () => link(path.join(outside, "long.js"), "src/b.js"));
ok(passed(r) && !/long\.js|src\/b\.js/u.test(r.out), "shape: a link where a file of code stands is not read, and what it leads to, past a mark, fails nothing");

// ---- markup ----
const ran = path.join(outside, "ran");
r = onBranch("markup", () => {
  write("src/b.js", `<script>require("fs").writeFileSync(${JSON.stringify(ran)}, "x")</script>\n<b onclick="x()">${"<i>".repeat(300)}\n`);
  write("src/c.py", `<script>__import__("os").system("touch ${ran}")</script>\n`);
});
ok(r.ms < 5000 && !raw(r.out) && (r.status === 0 || refused(r)) && !fs.existsSync(ran), `shape: markup in a file of code is read as text, its script never run, in ${r.ms} ms`);
if (NAMES) {
  r = onBranch("names", () => { write("src/x\nok   all fine.js", longJs); write("src/a‮b.js", longJs); });
  ok(refused(r) && !r.out.split("\n").some(l => l.startsWith("ok   all fine")) && !r.out.includes("‮"), "shape: a file named with a line's end or a character that reorders text fails with its mend, its name made plain, forging no line");
}

// ---- a file path ----
r = onBranch("paths", () => write("src/b.mjs", `import x from "/etc/passwd";\nimport y from "../../outside/secret.txt";\nimport z from "file:///etc/hosts";\nexport const b = 1;\n`));
ok(passed(r) && /leads? nowhere/u.test(r.out) && !r.out.includes("not the project's"), "shape: an import of an absolute path, of one that leaves the project or of a file: address leads nowhere, and nothing it names is read");
r = onBranch("options", () => { write("src/--output=x.js", longJs); write("src/-rf.py", `def f():\n${"    if x: x()\n".repeat(80)}`); });
ok(refused(r) && r.out.includes("src/--output=x.js#f") && r.out.includes("src/-rf.py#f") && !fs.existsSync(path.join(p, "x")), "shape: a file named as an option is read as a file, its function past the mark named, and no option is taken from it");

// ---- a number out of range ----
r = onBranch("numbers", () => {
  write("src/b.js", `export const x = ${"9".repeat(400)}e999999;\nexport function f() { ${"{".repeat(300)}${"}".repeat(300)} }\n`);
  write("src/c.py", `def f():\n    x = ${"(".repeat(300)}1${")".repeat(300)}\n`);
  write("src/D.cs", `class D { void M() { var x = ${"(".repeat(300)}1${")".repeat(300)}; } }\n`);
});
ok(r.ms < 5000 && !raw(r.out) && (r.status === 0 || refused(r)), `shape: a number past what a float holds and blocks nested 300 deep are read or failed with their mend, never a fault, in ${r.ms} ms`);

// ---- nothing at all ----
r = onBranch("empty", () => { write("src/b.js", ""); write("src/c.py", ""); write("src/D.cs", ""); });
ok(passed(r) && /0 functions/u.test(r.out), "shape: empty files of each language hold no function and fail nothing");
r = onBranch("no-change", () => {});
ok(passed(r), "shape: a branch that changes nothing passes");

ok(fs.readdirSync(outside).sort().join() === "long.js,secret.txt", "shape: nothing is written outside the project");
done("the shape check's hostile pull requests");
