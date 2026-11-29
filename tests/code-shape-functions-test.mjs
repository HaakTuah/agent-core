// Checks the JavaScript functions code-shape.mjs reads on the parser (scripts/javascript-functions.mjs) and the lexer's
// reading of brackets before it: each case the lexer misread, the branch points, every form of a function, and the
// largest a file may be. The measures of a codebase are in tests/code-shape-test.mjs. Run by the core's tests workflow
// (.github/workflows/tests.yml).
//
//   node tests/code-shape-functions-test.mjs
import { tokens } from "../scripts/code-shape.mjs";
import { javascriptFunctions } from "../scripts/javascript-functions.mjs";
import { LARGEST, MOST_NODES } from "../scripts/tree-walk.mjs";

let failed = 0;
const ok = (cond, what) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const functions = (src, file = "a.mjs") => javascriptFunctions(file, src);
const fn = (src, file) => functions(src, file).map(f => `${f.name}:${f.line}:${f.lines}:${f.depth}`);

// The reader: no bracket in a comment, string, template or regular expression is counted.
const tricky = [
  "function a(x) {",
  "  const s = '}', t = \"{{\", r = /[}{]\\/}/g; // }",
  "  /* { */ const u = `a ${ { b: '}' }.b } ${`${'{'}`} }`;",
  "  return x / 2 / 3;",
  "}",
  "const b = () => {",
  "  if (x) {",
  "    for (;;) { while (y) { switch (z) { case 1: { break; } } } }",
  "  } else { try { q(); } catch { r(); } }",
  "};",
].join("\n");
ok(same(fn(tricky), ["a:1:5:0", "b:6:5:4"]), `brackets in comments, strings, templates and regexes are not counted, and blocks nest (${fn(tricky)})`);
const control = "function c(x) {\n  if (x) /[}]/.test(x);\n  while (x) { if (x) { x--; } }\n  return x;\n}\n";
ok(same(fn(control), ["c:1:5:2"]), `a regular expression just after a condition's ) is read as one (${fn(control)})`);
const loop = "async function d(xs) {\n  for await (const x of xs) {\n    if (x) { use(x); }\n  }\n}\n";
ok(same(fn(loop), ["d:1:5:2"]), `a for await loop is a block, not a function (${fn(loop)})`);
ok(same(fn("const q = (a) / 2 / (b) / 3;\nfunction e() {\n  return 1;\n}\n"), ["e:2:3:0"]), "a / after an expression's ) is a division");
ok(same(fn("#!/usr/bin/env node\nexport default async function main() {\n  return 1;\n}\n"), ["main:2:3:0"]), "a hashbang is passed over");

// Branch points: each if, loop, case and catch, and each and, or and choice within a line; a function within is its own.
const br = (src, file) => functions(src, file).map(f => `${f.name}:${f.branches}`);
// (a large file is read in time, in step with its size, well within the suite's time mark)
const regexes = src => tokens(src).filter(t => t.t === "regex" || t.v === "/").map(t => t.v);
ok(same(regexes("x = /[/]/g;\n"), ["/[/]/g"]) && same(regexes("x = /a\\/b/;\n"), ["/a\\/b/"]) && same(regexes("x = /a\\\nb/;\n"), ["/a\\\nb/"]) && same(regexes("x = /a[\\]/]b/i;\n"), ["/a[\\]/]b/i"]) && same(regexes("x = /a\ny/;\n"), ["/", "/"]),
  "a regular expression ends at its first / outside a class and an escape, an escape carries past a line's end, and a line's end with no / is no regular expression");
ok(tokens(`x = ${"/[".repeat(300000)}\n`).length === 600002, "a large line is read in time, in step with its size");
// (a large file whose brackets do not pair is not JavaScript, so its functions cannot be told: the grammar's recovery
// from it grows faster than its size, and its time is cut at the reader's budget; one of slashes, unbudgeted, took more
// than two minutes, and one just under the largest the grammar is given is cut at the budget, not left out by its size)
const unclosed = functions(`function f() {\n${"x =(:\n".repeat(10000)}${"[\n".repeat(10000)}${"]".repeat(5000)}}\n`);
const slashed = functions(`x = ${"/[".repeat(LARGEST.javascript / 2 - 3)}\n`);
ok(unclosed === null && slashed === null, "a large file that is no JavaScript is lost, its functions not told, within the suite's time mark");
// (one past the largest the grammar is given, valid or not, is lost unread: its tree's memory, not its time, is what a
// generated file of data would cost; the fallback security review of #785)
const words = n => `export const WORDS = [${Array.from({ length: n }, (_, k) => `"w${k}"`).join(", ")}];\nfunction f() {\n  return 1;\n}\n`;
ok(words(LARGEST.javascript / 12).length <= LARGEST.javascript && same(fn(words(LARGEST.javascript / 12), "a.mjs"), ["f:2:3:0"]) && words(LARGEST.javascript / 8).length > LARGEST.javascript && functions(words(LARGEST.javascript / 8)) === null,
  "a file past the largest the grammar is given is lost unread, and one under it is read whole");
// (and one within the largest whose tree holds more than MOST_NODES, lost unread as well: the walks after the parse,
// which no budget stops, grow with the nodes, not the characters; #880)
const nodes = n => `const A = [${"a,".repeat(n)}];\nfunction f() {\n  return 1;\n}\n`;
ok(nodes(MOST_NODES / 2 + 100).length <= LARGEST.javascript && functions(nodes(MOST_NODES / 2 + 100)) === null && same(fn(nodes(MOST_NODES / 4), "a.mjs"), ["f:2:3:0"]),
  "a file within the largest size whose tree holds more nodes than the most a reader walks is lost unread, and one under it is read whole");
const many = functions(`function f(a) {\n${"  if (a) { a = a ?? 1; }\n".repeat(10000)}}\n`);
ok(same(many?.map(f => `${f.name}:${f.lines}:${f.depth}:${f.branches}`), ["f:10002:1:20000"]), "a large file that is JavaScript is read whole", JSON.stringify(many));
const branching = [
  "function g(a, b) {",
  "  if (a && b || a?.c) { return a ? 1 : 2; } else if (b ?? a) { a ||= b; }",
  "  for (const x of a) { while (x) { do { b--; } while (b); } }",
  "  switch (a) { case 1: case 'two': break; default: }",
  "  try { p.catch(e => e); } catch { /* none */ }",
  "  const o = { if: 1, case: 2, for: 3 }, s = 'if (x) && ||', r = /a?b|c/, t = a | b & 1;",
  "  const inner = y => { if (y) { return y && 1; } };",
  "  return o.if;",
  "}",
].join("\n");
ok(same(br(branching), ["g:13", "inner:2"]), `each if, loop, case and catch counts, and each and, or and choice; not a key, a member, a string, a regular expression or a single & or | (${br(branching)})`);
const optional = "function h(a?: number, b?: string): void {\n  const c: A | B = a?.[0] ?? b!;\n  type T = { x?: number };\n  if (a) { use<T>(c); }\n}\n";
ok(same(br(optional, "a.ts"), ["h:2"]), `TypeScript's optional marks and unions are no branch points (${br(optional, "a.ts")})`);

// Every form of a function, TypeScript's return types and type parameters among them.
const forms = [
  "class A {",
  "  method(a) { return a; }",
  "  get size() { return 1; }",
  "}",
  "const o = { key: function () { return 1; }, arrow: async (x) => { return x; }, plain: { not: 'a function' } };",
  "function typed<T>(a: T): Map<string, T> {",
  "  return new Map();",
  "}",
  "const f = async x => {",
  "  return x;",
  "};",
  "list.map(v => { return v; });",
  "label: { const inner = 1; }",
].join("\n");
ok(same(fn(forms, "a.ts"), ["method:2:1:0", "size:3:1:0", "key:5:1:0", "arrow:5:1:0", "typed:6:3:0", "f:9:3:0", "(anonymous):12:1:0"]), `every form of a function is found, and no other block (${fn(forms, "a.ts")})`);
// (a parameter's default is named by its parameter, in each grammar: TypeScript's writes it as a parameter with a value,
// JavaScript's as an assignment pattern)
const defaults = "function outer(cb = () => { return 1; }, h: H = function () { }) {}\n";
ok(["a.ts", "a.tsx"].every(f => same(fn(defaults, f), ["cb:1:1:0", "h:1:1:0", "outer:1:1:0"])) && same(fn(defaults.replace(": H", ""), "a.js"), ["cb:1:1:0", "h:1:1:0", "outer:1:1:0"]),
  `a function given as a parameter's default is named by its parameter (${fn(defaults, "a.ts")})`);

// What the lexer before the parser misread, read as the definition says (#530, item 6; #723): a regular expression in a
// template literal's code, which ran the lexer to the file's end and lost every function after it; a choice's : taken
// for a key's or a return type's; a method named by a computed key or a string; an object's type as a return type; a
// choice of types counted as a branch; a variable's type taken for its name; a call after extends taken for a function.
const misread = [
  ["export function a(e) {\n  return `x ${/ Mend: /u.test(e) ? `a` : `b`}`;\n}\nfunction b() {\n  if (x) { y(); }\n}\n", "a.mjs", ["a:1:3:0:1", "b:4:3:1:1"]],
  ["function f(r) {\n  const read = rev ? commit.read\n    : g => {\n      return g;\n    };\n}\n", "a.mjs", ["f:1:6:0:1", "(anonymous):3:3:0:0"]],
  ["function f() {\n  return got ? asked(repo, got) : refused ? { yes: false } : null;\n}\n", "a.mjs", ["f:1:3:0:2"]],
  ["class A {\n  [Symbol.iterator]() {\n    return 1;\n  }\n  'quoted'() { return 2; }\n  #own() { return 3; }\n}\n", "a.mjs", ["(anonymous):2:3:0:0", "quoted:5:1:0:0", "#own:6:1:0:0"]],
  ["function f(): { a: number } {\n  if (x) { return { a: 1 }; }\n  return { a: 2 };\n}\n", "a.ts", ["f:1:4:1:1"]],
  ["function f<T>(x: T): T extends string ? 1 : 2 {\n  return x ? 1 : 2;\n}\n", "a.ts", ["f:1:3:0:1"]],
  ["const handle: Handler = () => {\n  return 1;\n};\n", "a.ts", ["handle:1:3:0:0"]],
  ["class A extends mixin(B) {\n  m() { return 1; }\n}\n", "a.mjs", ["m:2:1:0:0"]],
  ["const f = <T>(x: T) => {\n  return x;\n};\n", "a.tsx", ["f:1:3:0:0"]],
];
const told = (src, file) => functions(src, file)?.map(f => `${f.name}:${f.line}:${f.lines}:${f.depth}:${f.branches}`) ?? null;
ok(misread.every(([src, file, want]) => same(told(src, file), want)), "what the lexer misread is read as the definition says", JSON.stringify(misread.map(([src, file]) => told(src, file))));
// TypeScript's words newer than its grammar (export type *, a type's parameter marked in or out) are errors of words
// alone, which pair no block: the functions around them are told; an error of any other sign loses the file.
ok(same(told("export type * from './t';\ninterface I<in out T> { x: T }\nfunction f() {\n  return 1;\n}\n", "a.ts"), ["f:3:3:0:0"]) && told("function f() {\n  return 1;\n}\nconst x = ];\n", "a.mjs") === null,
  "a word the grammar does not know leaves the functions around it told; any other error loses the file");

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
