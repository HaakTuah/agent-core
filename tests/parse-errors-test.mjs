// Last line: yes
// Done: Detect parse errors that can disclose input, duplicate JSON keys and direct project lock reads outside npm-lock.
// Holds that a parse error the core prints names where, not what (#1333): the kind of fault and its line and column,
// never text of the input. The readers, each given texts that are no JSON, YAML or TOML and that hold a mark, refuse
// them in parseFault's form (scripts/guards.mjs) with the mark nowhere in what they say, at the fault's own place; and
// every JSON.parse of scripts/ (read on the parser the core installs, scripts/parser.mjs, so a call is told from text
// that names one) stands where its error is never printed: in a try whose catch reads nothing of the error but its kind
// (instanceof, .code, .name), else it is parseBounded, which words it so. On Linux and on Windows. Node's own modules,
// the parser, and the YAML and TOML packages the core installs. It holds too that the JSON the core reads has no key
// twice in one object (scripts/json-keys.mjs; #1367), which JSON.parse would read as the last alone: the check's cases, and
// each JSON file git tracks here.
//
//   node tests/parse-errors-test.mjs
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SEEK, parseBounded } from "../scripts/guards.mjs";
import { accessCases, checkAccess } from "./npm-lock-access.mjs";
import { load } from "../scripts/parser.mjs";
import { LARGEST, budgetOf, parseWithin } from "../scripts/tree-walk.mjs";
import { parseToml } from "../scripts/toml.mjs";
import { parseYaml } from "../scripts/parse-yaml.mjs";
import { check, duplicateKeys, failuresOf, toRead, trackedJson } from "../scripts/json-keys.mjs";
import { mended } from "../scripts/mend.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 600).replace(/\n/g, "\n     ")}`}`); } };
const root = fileURLToPath(new URL("..", import.meta.url));
const MARK = "Qz7mark";
const FORM = /^[a-z][^\n]* at line \d+, column \d+$/u;
const said = (read, text) => { try { read(text); return null; } catch (e) { return String(e?.message); } };

// (each: the text, and the line and column of its fault)
const JSON_CASES = [
  [`{"a": ${MARK}}`, 1, 7], [`{"key": "${MARK}"`, 1, 18], [`{\n  "a": 1,\n  "b": ${MARK}\n}`, 3, 8], [`["${MARK}" 2]`, 1, 12],
  [`{"${MARK}": 1}x${MARK}`, 1, 15], [`{"a": "${MARK}\u0001"}`, 1, 15], [`﻿{"${MARK}": 1}`, 1, 1], [`[1,\n"${MARK}",`, 2, 11],
  [`{"a": tru${MARK}}`, 1, 10], [`{"a": -${MARK}}`, 1, 8], [`{\r"${MARK}" 1}`, 2, 11], [`{\r\n"${MARK}" 1}`, 2, 11],
  [`{\r\r\n"${MARK}" 1}`, 3, 11], [`[1,\r${MARK}]`, 2, 1], [`{"a": 1} ${MARK} at position 2`, 1, 10],
  // (short enough that V8 quotes them whole, its words then standing in the quote: only its own offset is read)
  ["nope at position 999", 1, 2], ["[x at position 9]", 1, 2], ["[1,\nx at position 3 (line 1 column 4)]", 2, 1],
];
for (const [text, line, col] of JSON_CASES) {
  const m = said(parseBounded, text);
  ok(m !== null && FORM.test(m) && !m.includes(MARK) && m.endsWith(`at line ${line}, column ${col}`), `a text that is no JSON is refused by its kind and place alone: ${JSON.stringify(text)}`, m);
}
ok(said(parseBounded, "") === "unexpected end of input at line 1, column 1", "an empty text is refused as one that ends early", said(parseBounded, ""));
ok(/^it nests deeper than \d+ objects and lists$/u.test(said(parseBounded, "[".repeat(300) + "]".repeat(300))), "a text nested too deep is still refused so");
ok(JSON.stringify(parseBounded(`{"a":[1,"${MARK}"]}`)) === `{"a":[1,"${MARK}"]}`, "JSON is read as JSON.parse reads it");
// (a long text whose fault V8 gives no offset for is refused before the place is sought, so in the time of one parse,
// and one of SEEK characters still has its place)
{
  const long = n => `[${'"a",'.repeat(Math.ceil(n / 4))}${MARK}]`;
  const m = said(parseBounded, long(4 * SEEK));
  ok(m === `unexpected character, its place not sought in a text past ${SEEK} characters`, "a text past SEEK is refused by its kind alone, its place not sought", m);
  const text = long(SEEK - 20), at = text.length - MARK.length;
  ok(text.length <= SEEK && said(parseBounded, text) === `unexpected character at line 1, column ${at}`, "a text of SEEK characters at most has its place", said(parseBounded, text));
}
// (where V8 names a character and no offset, the place is found by parsing the text's starts: it is the first of them
// that fails other than by ending early, for any text)
{
  const signs = "{}[]:,\"tfnrue01-.eE \\\n\r";
  let wrong = null;
  for (let i = 0; i < 4000 && !wrong; i++) {
    let s = "";
    for (let j = 1 + (i % 12); j > 0; j--) s += signs[(i * 7919 + j * 104729 + j * j * 31) % signs.length];
    let k = 1, message;
    try { JSON.parse(s); continue; } catch (e) { message = e.message; }
    if (!/^Unexpected token/u.test(message)) continue;
    for (; k <= s.length; k++) {
      try { JSON.parse(s.slice(0, k)); } catch (e) { const at = / at position (\d+)/u.exec(e.message); if (!/^Unexpected end/u.test(e.message) && (!at || Number(at[1]) < k)) break; }
    }
    const lines = s.slice(0, k - 1).split(/\r\n|\r|\n/u), place = `at line ${lines.length}, column ${lines.at(-1).length + 1}`;
    const m = said(parseBounded, s);
    if (!m.endsWith(place)) wrong = `${JSON.stringify(s)}: ${m}, not ${place}`;
  }
  ok(!wrong, "where V8 names no offset, the place is the fault's own", wrong ?? "");
}
// (where V8 gives a line and column, the place is V8's own, whatever ends its lines: CRLF, CR or LF)
{
  const signs = "{}[]:,\"tfn01 \n\r";
  let wrong = null, seen = 0;
  for (let i = 0; i < 4000 && !wrong; i++) {
    let s = "";
    for (let j = 2 + (i % 14); j > 0; j--) s += signs[(i * 6151 + j * 92821 + j * j * 17) % signs.length];
    let v8;
    try { JSON.parse(s); continue; } catch (e) { v8 = /\(line (\d+) column (\d+)\)/u.exec(e.message); }
    if (!v8 || !/[\r\n]/u.test(s)) continue;
    seen++;
    const m = said(parseBounded, s);
    if (!m.endsWith(`at line ${v8[1]}, column ${v8[2]}`)) wrong = `${JSON.stringify(s)}: ${m}, not line ${v8[1]} column ${v8[2]}`;
  }
  ok(!wrong && seen > 100, `where V8 gives a line and column, the place is V8's own (${seen} texts with line breaks)`, wrong ?? seen);
}

for (const [text, kind, line, col] of [
  [`a: ${MARK}\n${MARK}: 2\na: 3\n`, "duplicate key", 3, 1], [`x: "${MARK}\\q"\n`, "bad dq escape", 1, 12],
  [`---\na: ${MARK}\n---\nb: 2\n`, "multiple docs", 3, 1], [`a: ${MARK}: c\n`, "block as implicit key", 1, 4], [`a: [${MARK}\n`, null, 2, 1],
]) {
  let e = null;
  try { parseYaml(text); } catch (x) { e = x; }
  const m = String(e?.message);
  ok(FORM.test(m) && !m.includes(MARK) && (!kind || m.startsWith(kind)) && m.endsWith(`at line ${line}, column ${col}`) && typeof e?.code === "string", `a text that is no YAML is refused by its kind and place alone, its code kept: ${JSON.stringify(text)}`, m);
}
for (const [text, line] of [[`a = ${MARK}\n`, 1], [`a = 1\n${MARK} = 1\n${MARK} = 2\n`, 3], [`a = "${MARK}\\q"\n`, 1], [`notify = ["python3", """${MARK}\\\n"""""]\n`, 1]]) {
  const m = said(parseToml, text);
  ok(m !== null && FORM.test(m) && !m.includes(MARK) && m.includes(`at line ${line}, column `), `a text that is no TOML is refused by its kind and place alone: ${JSON.stringify(text)}`, m);
}

// Every JSON.parse of scripts/: where its error is read, or leaves the function it stands in, it prints the text.
const FUNCTION = new Set(["function_declaration", "generator_function_declaration", "function_expression", "generator_function", "arrow_function", "method_definition"]);
// (the one place that reads V8's own message, to word it as parseFault does)
const SHAPER = { file: "scripts/guards.mjs", functions: new Set(["parseBounded", "jsonFaultAt"]) };
const inShaper = (call, file) => { for (let a = call.parent; a; a = a.parent) if (file === SHAPER.file && FUNCTION.has(a.type) && SHAPER.functions.has(nameOf(a))) return true; return false; };
const nameOf = fn => fn.childForFieldName("name")?.text ?? (fn.parent?.type === "variable_declarator" ? fn.parent.childForFieldName("name")?.text : null);
// Whether `body` (a catch's block) reads its error `name` for no more than its kind: `name instanceof X`, `name.code`
// or `name.name` (each with ?. too); any other use, `throw name` among them, may print it.
function kindAlone(body, name) {
  const stack = [body];
  while (stack.length) {
    const n = stack.pop();
    if (n.type === "identifier" && n.text === name) {
      const p = n.parent;
      if (p?.type === "binary_expression" && p.childForFieldName("left")?.id === n.id && p.childForFieldName("operator")?.text === "instanceof") continue;
      if (p?.type === "member_expression" && p.childForFieldName("object")?.id === n.id && ["code", "name"].includes(p.childForFieldName("property")?.text)) continue;
      return false;
    }
    stack.push(...n.children);
  }
  return true;
}
// Why the error of `call` may be printed, or null where it never is.
function printed(call, file) {
  if (inShaper(call, file)) return null;
  let prev = call;
  for (let a = call.parent; a; prev = a, a = a.parent) {
    if (FUNCTION.has(a.type)) return "its error leaves the function it stands in";
    if (a.type !== "try_statement" || a.childForFieldName("body")?.id !== prev.id) continue;
    const handler = a.childForFieldName("handler");
    if (!handler) continue;
    const param = handler.childForFieldName("parameter");
    if (!param) return null;
    if (param.type !== "identifier") return "its catch takes the error apart";
    return kindAlone(handler.childForFieldName("body"), param.text) ? null : "its catch reads the error";
  }
  return "its error leaves the script";
}
const parser = await load();
const files = fs.readdirSync(path.join(root, "scripts"), { recursive: true }).map(f => `scripts/${String(f).replaceAll("\\", "/")}`).filter(f => f.endsWith(".mjs")).sort();
// #2473: the same walk checks direct reads of the project's npm package map.
accessCases(parser, ok);
const found = [], calls = { raw: 0 }, outsideLock = [], access = checkAccess();
for (const file of files) {
  const src = fs.readFileSync(path.join(root, file), "utf8");
  if (!src.includes("JSON.parse") && !src.includes("packages")) continue;
  // (with the limits the core reads any JavaScript in: a file past them is not read, and fails here)
  const tree = src.length > LARGEST.javascript ? null : parseWithin(parser.parse, "javascript", src, budgetOf(src));
  if (!tree) { found.push(`${file}: too large, or too slow, for the parser to read within the limits of scripts/tree-walk.mjs, so its calls of JSON.parse are not read. Mend: split it into scripts of their own`); continue; }
  const stack = [tree.rootNode];
  while (stack.length) {
    const n = stack.pop();
    stack.push(...n.children);
    if (!access(file, n)) outsideLock.push(`${file}:${n.startPosition.row + 1}`);
    if (n.type !== "call_expression" || n.childForFieldName("function")?.text !== "JSON.parse") continue;
    calls.raw++;
    const why = printed(n, file);
    if (why) found.push(`${file}:${n.startPosition.row + 1}: a JSON.parse whose error may be printed (${why}), and V8's message quotes the text it read. Mend: call parseBounded (scripts/guards.mjs) there instead, which names the fault's kind and place alone`);
  }
  tree.delete();
}
ok(!outsideLock.length, "only scripts/npm-lock.mjs reads a project's packages", outsideLock);
ok(files.length > 100 && calls.raw > 50, `the scripts are read: ${files.length} files, ${calls.raw} calls of JSON.parse`, files.length);
ok(found.length === 0, "no JSON.parse of scripts/ has its error printed: each stands in a try whose catch reads only its kind, or is parseBounded", found.join("\n"));
// (the reader's own rule, read on texts made for it: each way an error leaves is found, and each catch that reads only
// its kind passes)
{
  const cases = [
    ["const a = JSON.parse(t);", "its error leaves the script"],
    ["function f(t) { return JSON.parse(t); }", "its error leaves the function it stands in"],
    ["try { JSON.parse(t); } catch (e) { console.log(e.message); }", "its catch reads the error"],
    ["try { JSON.parse(t); } catch (e) { throw e; }", "its catch reads the error"],
    ["try { JSON.parse(t); } catch ({ message }) { }", "its catch takes the error apart"],
    ["try { JSON.parse(t); } finally { }", "its error leaves the script"],
    ["try { [t].map(x => JSON.parse(x)); } catch { }", "its error leaves the function it stands in"],
    ["try { JSON.parse(t); } catch { }", null],
    ["try { JSON.parse(t); } catch (e) { if (e instanceof SyntaxError) return null; console.log(e?.code, e.name); }", null],
    ["try { try { JSON.parse(t); } finally { } } catch { }", null],
  ];
  const wrong = [];
  for (const [src, want] of cases) {
    const tree = parser.parse("javascript", src), stack = [tree.rootNode];
    let got;
    while (stack.length) { const n = stack.pop(); stack.push(...n.children); if (n.type === "call_expression" && n.childForFieldName("function")?.text === "JSON.parse") got = printed(n, "x.mjs"); }
    tree.delete();
    if (got !== want) wrong.push(`${src}: ${got}, not ${want}`);
  }
  ok(!wrong.length, "the reader tells each way a JSON.parse's error may be printed from a catch that reads only its kind", wrong.join("\n"));
}

// A key that stands twice in one object of a JSON file (#1367): each case is the text and the lines of the key's two places, or null
for (const [text, lines, what] of [
  ['{\n  "a": 1,\n  "b": 2,\n  "a": 3\n}\n', [2, 4], "a key twice, the lines of both"],
  ['{ "past": {\n"x": { "mark": 1 },\n"y": 1,\n"x": { "mark": 2 }\n} }', [2, 4], "a key twice inside a nested object"],
  ['{"a": 1, "\\u0061": 2}', [1, 1], "a key and the same key written with an escape"],
  ['{"a": {"k": 1}, "b": {"k": 2}}', null, "the same key in two objects"],
  ['[{"k": 1}, {"k": 2}]', null, "the same key in the objects of an array"],
  ['{"a": "a", "b": ["a", "b", "a"]}', null, "the same text as values"],
  ['{"a": "x\\"a\\": 1, \\"a\\"", "b": 1}', null, "a key written inside a value"],
  ['{"a": 1, "a": ', null, "a text that is no JSON, left to its readers"],
  ['{"k": {"a": 1, "a": 2}, "k2": 1}', [1, 1], "a key twice in an object that is a value"],
]) {
  const found = duplicateKeys(text);
  ok(lines === null ? found.length === 0 : found.length === 1 && found[0].first === lines[0] && found[0].again === lines[1], what, JSON.stringify(found));
}
{
  const says = failuresOf("twice.json", '{\n  "mark": 1,\n  "mark": 2\n}\n').join("\n");
  ok(says.includes('twice.json holds the key "mark" twice') && says.includes("lines 2 and 3") && mended(says), "a key twice is failed with its file, key, lines and mend", says);
  ok(!failuresOf("x\u001b[31m.json", '{"a": 1, "a": 2}').join("\n").includes("\u001b"), "a file's name is said with its control characters written out");
  const fullName = `${"x".repeat(85)}-é?.json`;
  const shown = failuresOf(fullName.replace("?", "\u001b"), '{"a": 1, "a": 2}')[0];
  ok(shown.startsWith(`FAIL ${fullName} holds the key`) && !shown.includes("\u001b") && shown.split(fullName).length === 2 && mended(shown),
    "a long name is shown once with Unicode intact and its control character made safe", shown);
  ok(failuresOf("long.json", `{"${"k".repeat(200)}": 1, "${"k".repeat(200)}": 2}`).join("\n").length < 700, "a long key is cut in what is said");
}
{
  // A link is not read, so a key of a file outside the repository is never said; nor a dated record or a lock file.
  const dir = scratchDir("json-keys-");
  fs.mkdirSync(path.join(dir, "repo", "sub"), { recursive: true });
  fs.writeFileSync(path.join(dir, "outside.json"), '{"a": 1, "a": 2}');
  fs.writeFileSync(path.join(dir, "repo", "sub", "kept.json"), '{"a": 1}');
  let linked = true;
  try { fs.symlinkSync(path.join(dir, "outside.json"), path.join(dir, "repo", "link.json")); } catch { linked = false; }
  const read = toRead(path.join(dir, "repo"), ["sub/kept.json", "link.json", "archive/x.json", "words/y.json", "a/package-lock.json", ""]);
  ok(read.join() === "sub/kept.json", `a link, a dated record and a lock file are not read${linked ? "" : " (no link could be made here)"}`, read.join());
  // a file named by its absolute path is read as itself, from whatever root, and named from the root, never by the
  // folders above it; only the files read are counted, and a folder named is told with its mend
  fs.writeFileSync(path.join(dir, "twice.json"), '{"a": 1, "a": 2}');
  const named = check(path.join(dir, "repo"), [path.join(dir, "twice.json"), "sub/kept.json", "gone.json", "sub"]);
  ok(named.read === 2 && named.failures.length === 2 && named.failures[0].includes("FAIL twice.json ") && !named.failures.join().includes(dir) && mended(named.failures[1]) && named.failures[1].includes("FAIL sub is a folder"),
    "a file named by its absolute path is read and named from the root, or by its own name outside it, a file not there is not counted, and a folder named is told with its mend", JSON.stringify(named));
  // a link that loops is said as unreadable with its mend, and the files after it are still read
  if (linked) {
    fs.symlinkSync("loop.json", path.join(dir, "repo", "loop.json"));
    const looped = check(path.join(dir, "repo"), ["loop.json", path.join(dir, "twice.json")]);
    ok(looped.read === 1 && looped.failures.length === 2 && looped.failures[0].includes("FAIL loop.json ") && mended(looped.failures[0]) && looped.failures[1].includes("FAIL twice.json "),
      "a link that loops is said as unreadable, with its mend, and the files named after it are still checked", JSON.stringify(looped));
  }
  // the root named as itself by its absolute path is said by its own name, never by the folders above it
  const rooted = check(path.join(dir, "repo"), [path.join(dir, "repo"), "."]);
  ok(rooted.read === 0 && rooted.failures.length === 2 && rooted.failures.every(f => f.includes("FAIL repo is a folder") && !f.includes(dir)), "the root named as itself, by its absolute path or as \".\", is said by its own name", JSON.stringify(rooted));
  // a read that fails otherwise (here a file past the bound of what is read, made sparse so that it costs no disk, on every platform) is said by the file's name from the root, with its mend
  fs.writeFileSync(path.join(dir, "repo", "sub", "big.json"), ""); fs.truncateSync(path.join(dir, "repo", "sub", "big.json"), 64 * 2 ** 20 + 1);
  const blocked = check(path.join(dir, "repo"), ["sub/big.json"]);
  ok(blocked.read === 0 && blocked.failures.length === 1 && blocked.failures[0].includes("FAIL sub/big.json could not be read") && !blocked.failures[0].includes(dir) && mended(blocked.failures[0]), "a file that cannot be read is said by its name from the root with its mend, never thrown with its whole path", JSON.stringify(blocked));
  // a folder whose name starts with two dots is inside the root, and named from it
  fs.mkdirSync(path.join(dir, "repo", "..d"), { recursive: true });
  fs.writeFileSync(path.join(dir, "repo", "..d", "twice.json"), '{"a": 1, "a": 2}');
  const dotted = check(path.join(dir, "repo"), ["..d/twice.json"]);
  ok(dotted.failures.length === 1 && dotted.failures[0].includes("FAIL ..d/twice.json "), "a file in a folder named with two dots is named from the root", JSON.stringify(dotted));
  const isolated = path.join(fs.realpathSync(dir), "outside-work");
  fs.mkdirSync(isolated);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/iu.test(name)));
  const script = path.join(root, "scripts", "json-keys.mjs");
  const invoke = (args, extraEnv) => spawnSync(process.execPath, args, {
    cwd: isolated, env: { ...env, GIT_CEILING_DIRECTORIES: path.dirname(isolated), ...extraEnv }, encoding: "utf8", timeout: 30_000,
  });
  const run = (...args) => invoke([script, ...args]);
  const noRepo = run();
  ok(noRepo.status === 1 && noRepo.stdout === "" && noRepo.stderr.startsWith("FAIL outside-work is in no git repository") &&
    noRepo.stderr.includes("Mend: run the check from inside the repository, or name the files to read") &&
    !noRepo.stderr.includes(path.dirname(isolated)) && mended(noRepo.stderr),
    "the CLI with no files outside a repository exits 1 and gives the mend", `${noRepo.status} ${noRepo.stdout}${noRepo.stderr}`);
  const given = run(path.join(dir, "repo", "sub", "kept.json"));
  ok(given.status === 0 && given.stderr === "" && given.stdout.trim() === "ok   1 JSON files hold no key twice in one object",
    "the CLI outside a repository reads a named file", `${given.status} ${given.stdout}${given.stderr}`);

  const longName = `${"é".repeat(60)}${"x".repeat(40)}-full.json`;
  const encodedMarker = "Ｍｅｎｄ： sample.json";
  const suffixed = "twice.json (argument 1)";
  fs.mkdirSync(path.join(dir, "away"));
  for (const file of [longName, "away/twice.json", suffixed]) fs.writeFileSync(path.join(dir, file), '{"a": 1, "a": 2}');
  fs.writeFileSync(path.join(isolated, encodedMarker), '{"Mend: sample": 1, "Mend: sample": 2}');
  const plain = run(path.join(dir, longName), encodedMarker);
  const plainLines = plain.stderr.trimEnd().split(/\r?\n/u);
  ok(plain.status === 1 && plain.stdout === "" && mended(plain.stderr) && plainLines.length === 4 &&
    plainLines[1] === `  Path: ${longName}` && plainLines[3] === `  Path: ${encodedMarker}` && !plain.stderr.includes(dir),
    "the plain CLI preserves long and marker-like filenames and each repair remains readable", plain.stderr);
  const sameName = run(path.join(dir, "twice.json"), path.join(dir, "away", "twice.json"), path.join(dir, suffixed));
  const sameLines = sameName.stderr.trimEnd().split(/\r?\n/u);
  ok(sameName.status === 1 && sameName.stdout === "" && mended(sameName.stderr) && sameLines.length === 5 &&
    sameLines[0].startsWith("FAIL: argument 1 ") && sameLines[2].startsWith("FAIL: argument 2 ") &&
    sameLines[1] === "  Path: twice.json" && sameLines[3] === "  Path: twice.json" &&
    sameLines[4].startsWith(`FAIL ${suffixed} `) && !sameName.stderr.includes(dir) && !sameName.stderr.includes("away"),
    "the CLI distinguishes outside files even when a literal name matches a numbered label", sameName.stderr);
  const fields = path.join(dir, "mends.jsonl");
  const marked = invoke([path.join(root, "scripts", "printer.mjs"), process.execPath, script, path.join(dir, longName), encodedMarker], { CORE_MENDS: fields });
  const recorded = fs.existsSync(fields) ? fs.readFileSync(fields, "utf8").trim().split("\n").map(line => JSON.parse(line)) : [];
  ok(marked.status === 1 && recorded.length === 2 && recorded.every(record => record.mend.startsWith("keep the key once")) &&
    marked.stderr.includes(longName) && marked.stderr.includes(encodedMarker) && !marked.stderr.includes(dir),
    "the printer keeps both authored repair fields and the whole safe filenames", marked.stderr);
}
{
  const said = trackedJson(root).flatMap(f => failuresOf(f, fs.readFileSync(path.join(root, f), "utf8")));
  ok(said.length === 0, "no JSON file this repository tracks holds a key twice in one object", said.join("\n"));
}

console.log(failed ? `${failed} of ${count} failed` : `ok   ${count} assertions on how a parse error is worded`);
process.exit(failed ? 1 : 0);
