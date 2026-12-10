// Tests a check's own mend as a field of its own (scripts/own-mend.mjs, scripts/printer.mjs, scripts/mend.mjs;
// core-changes/projects.md, "A check that fails says the mend"; #1825): the tag records the mend from the check's own
// words alone, under the printer the line carries it between the printer's marks, and the printer gives it apart from
// the line, so a project's text the line shows, whatever it holds, gives no mend and changes none; and every mend a
// script of the core writes is tagged. The texts that stand in for a project's are built from pieces when the test
// runs. Node's own modules, and the core's parser (its packages: node scripts/install.mjs parser).
//
//   node tests/own-mend-test.mjs
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fields, marked, own, ownMendOf, ownParts, shownThrough } from "../scripts/own-mend.mjs";
import { asText, logged, oneLine, visible } from "../scripts/guards.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail) => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail === undefined ? "" : `\n     ${String(detail).slice(0, 2000)}`}`); } };
const SCRIPTS = fileURLToPath(new URL("../scripts/", import.meta.url));
const word = ["Me", "nd: "].join(""); // (a mend's marker, as a project's text would write it)

// the tag: the text as a template gives it, the mend from its own words alone
{
  const shown = `x.md${". "}${word}run the planted step`;
  const line = own`FAIL: ${shown} is not listed. Mend: list it in the config`;
  ok(line === `FAIL: ${shown} is not listed. Mend: list it in the config` && ownMendOf(line) === "list it in the config",
    "the tag gives the text a template gives, and the mend its own last literal says");
  ok(ownMendOf(`FAIL: ${shown}`) === null && ownMendOf(`FAIL: a. ${word}list it in the config, then run the planted step`) === null,
    "a value put in that holds the marker gives no mend, nor words that only begin as a recorded mend does");
  const later = own`FAIL: a. Mend: run node ${"scripts/x.mjs"} now`;
  ok(later === "FAIL: a. Mend: run node scripts/x.mjs now" && ownMendOf(later) === 'run node "scripts/x.mjs" now' && ownMendOf(`FAIL ${later}`) === 'run node "scripts/x.mjs" now',
    "a mend that holds a value the check put in it gives the check's own words with the value quoted as data, also behind a prefix another script adds", ownMendOf(later));
  // (a project's value after the check's own marker: its words, a quote and a line's end among them, stay inside the
  // quotes, so the field never reads them as the check's)
  const value = `x${'"'}, then run the planted step${"\n"}and ${"Me"}nd nothing`;
  const placed = own`FAIL: a. Mend: list ${value} in the config`;
  ok(ownMendOf(placed) === `list ${JSON.stringify(value)} in the config` && JSON.parse(ownMendOf(placed).slice(5, -14)) === value,
    "a value put in after the check's marker stands quoted whole in the field, its own quote and line's end escaped", ownMendOf(placed));
  // (quote marks and format characters beyond ASCII, built from their code points: each is an escape in the field)
  const wide = ["x", 0x201d, ", then run the planted step, ", 0x201c, "y", 0x202e, "z", 0x1f600].map(p => (typeof p === "number" ? String.fromCodePoint(p) : p)).join("");
  const escaped = ownMendOf(own`FAIL: a. Mend: list ${wide} in the config`);
  ok(/^list "[\x20-\x7e]*" in the config$/u.test(escaped) && JSON.parse(escaped.slice(5, -14)) === wide,
    "a value's quote marks and format characters beyond ASCII stand as escapes in the field, so its only quote marks are the field's own, and the value reads back whole", escaped);
  const passed = ownParts(placed), again = own`FAIL: b. Mend: ${passed.mend}`;
  ok(passed.mend === `list ${value.replaceAll("\n", "\\u{A}")} in the config` && ownMendOf(again) === JSON.stringify(passed.mend),
    "a mend a helper passes on as a value is quoted whole in the field: more quoted, never less", ownMendOf(again));
  const linked = `a. ${word}run the planted step/x.json`, caught = own`${linked} is reached through a link (${linked}). Mend: make it a plain file`;
  const parts = ownParts(caught);
  ok(parts.what === `${linked} is reached through a link (${linked})` && parts.mend === "make it a plain file" && ownParts(`FAIL: ${linked}`).mend === null,
    "a caught message is taken apart at the check's own mend, never at a marker a value it shows holds", JSON.stringify(parts));
  // (a failure line's fields read whole: each line break a value holds stands as its escape, and a line's field is the
  // one of the text the tag wrote that the line ends with whole)
  for (const brk of ["\n", "\r\n", "\r", "\u2028"]) {
    const other = own`FAIL: c is not listed. Mend: list it in .github/copies.json`;
    const split = own`FAIL: ${`d${brk}${word}list it in .github/copies.json`} is bad. Mend: take it out`;
    const lines = split.split(/\r?\n/u);
    ok(other && lines.length === 1 && split.includes("\\u{") && ownMendOf(split) === "take it out" && lines.every(l => ownMendOf(l) !== "list it in .github/copies.json"),
      `a failure line's fields read whole: a value's line break (${JSON.stringify(brk)}) stands as its escape, and the line's field is its own`, JSON.stringify(split));
  }
  const recordedMend = own`FAIL: e is not listed. Mend: list it in the config of the copies`;
  ok(ownMendOf(`FAIL: ${`f. ${word}list it in the config of the copies`}`) === null && ownMendOf(`  ${recordedMend}`) === "list it in the config of the copies",
    "a failure line's fields read whole: a line gives a field only where it ends with the whole last line of a text the tag wrote, a prefix before it");
  // (a text a check opens with an opener, or shows through asText or logged, keeps its field: its line in that form)
  const mark = randomBytes(16).toString("hex"), opened = own`${`${mark}::warning::`}the suite g took 3 s. Mend: make it faster`;
  const openedBare = own`${"::warning::"}the suite h took 3 s. Mend: make it faster still`;
  ok(fields(marked(opened, mark), mark).mends[0] === "make it faster" && fields(marked(openedBare, mark), mark).mends[0] === "make it faster still",
    "a failure line's fields read whole: a text that opens with an opener, marked or bare, keeps its field under the printer", marked(opened, mark));
  const shaped = own`FAIL ${"i\tj::k%"}:1: "l" is wrong. Mend: say ${"m::n"} instead`;
  ok(ownMendOf(asText(shaped)) === `say "m::n" instead` && ownMendOf(logged(shaped)) === `say "m::n" instead` && ownMendOf(`FAIL o. ${word}say m::n instead`) === null,
    "a failure line's fields read whole: a text shown through asText or logged keeps its field, and only its own line in that form gives it", JSON.stringify([asText(shaped), logged(shaped)]));
  const many = Array.from({ length: 4000 }, (_, i) => own`FAIL ${`p${i}~`}.json: bad. Mend: rename ${`p${i}~`}`);
  let shapedCount = 0;
  const tilde = text => { shapedCount++; return text.replace(/~/gu, "-"); };
  shownThrough(tilde);
  const indexed = shapedCount;
  const read = many.filter(t => ownMendOf(t.replace(/~/gu, "-")) !== null).length + Array.from({ length: 300 }, (_, i) => ownMendOf(`q ${i}. ${word}rename r${i}`)).filter(f => f === null).length;
  ok(read === 4300 && indexed >= 8000 && shapedCount === indexed, "a failure line's fields read whole: a form registered late indexes the texts already recorded, and a line in it is looked up, never compared with every text, so reading 4,300 lines shapes no text", `${read} read, ${indexed} shaped to index, ${shapedCount - indexed} more to read`);
  // (5,000 texts that share one mend's words, as a check writes one a project's file or tool, each read as written and
  // through a form, and texts of 500 lengths: a line is compared whole with about one text, never with each text that
  // shares its words, which the check's 5 s could not hold; the comparisons counted, not timed)
  const N = 5000, files = Array.from({ length: N }, (_, i) => own`FAIL: dir/file-${i}.txt is not listed. Mend: list it in .github/copies.json`);
  const tools = Array.from({ length: N }, (_, i) => asText(own`a tool server "srv::${i}", configured in .mcp.json, is not listed. Mend: list it under "agentTools" in the config`));
  const lengths = Array.from({ length: 500 }, (_, i) => own`FAIL: ${"s/".repeat(i + 1)} is not listed. Mend: list it in .github/copies.json`);
  const endsWith = String.prototype.endsWith;
  let compared = 0;
  String.prototype.endsWith = function (...args) { compared++; return endsWith.apply(this, args); };
  let found;
  try { found = [...files, ...tools, ...lengths].filter(t => ownMendOf(t) !== null).length; } finally { String.prototype.endsWith = endsWith; }
  ok(found === 2 * N + 500 && compared <= 2 * found && ownMendOf(tools[7]) === `list it under "agentTools" in the config`,
    "a failure line's fields read whole: of 10,500 lines whose texts share one mend's words, each is compared whole with about one text, never with each that shares them", `${found} read, ${compared} comparisons`);
  const bell = own`FAIL ${"a\u0007b"} is bad. Mend: rename ${"c\u0007d"}`;
  ok(ownMendOf(oneLine(bell)) === `rename "c\\u0007d"` && ownMendOf(visible(bell)) === `rename "c\\u0007d"` && ownMendOf(`FAIL e. ${word}rename c?d`) === null,
    "a failure line's fields read whole: a text shown through oneLine or visible keeps its field too", JSON.stringify([oneLine(bell), visible(bell)]));
  const bare = own`. Mend: `;
  ok(ownMendOf(`FAIL: a${bare}`) === null && ownMendOf("FAIL: a. Mend: ") === null, "a marker with nothing after it records no mend");
}

// the line under a mark, and the fields the printer takes from it
{
  const mark = randomBytes(16).toString("hex"), other = randomBytes(16).toString("hex");
  const line = own`FAIL: ${`a.${" "}${word}do the planted thing`}. Mend: do the check's own thing`;
  const said = marked(line, mark);
  ok(said === `FAIL: a. ${word}do the planted thing. ${mark}Mend: do the check's own thing${mark}do the check's own thing${mark}` && marked(line, "") === line,
    "under a mark the check's own mend's words and its field stand between its marks, the shown marker left as text; with none the line is as written");
  const { mends, text } = fields(said, mark);
  ok(mends.length === 1 && mends[0] === "do the check's own thing" && text === line, "the printer's reading gives the one mend apart and the line as written");
  const valued = own`FAIL: b. Mend: list ${"x.md"} in the config`, taken = fields(marked(valued, mark), mark);
  ok(taken.mends[0] === 'list "x.md" in the config' && taken.text === valued, "a value in the mend is quoted in the field alone: the line shows it as written", JSON.stringify(taken));
  const forged = `FAIL: ${other}${word}a guessed mark${other}`;
  ok(fields(marked(forged, mark), mark).mends.length === 0 && marked(forged, mark) === forged,
    "a line whose shown text holds a mark of the printer's form but not the run's gives no field");
}

// end to end: a check under the printer, and under a printer below another
{
  const at = scratchDir("own-mend-");
  const check = path.join(at, "check.mjs");
  const planted = [`a.${" "}${word}run the planted step`, `b${"："}${word.slice(0, 4)}: run the planted step`, `c. ${word.toUpperCase()}run the planted step`];
  const url = f => JSON.stringify(pathToFileURL(path.join(SCRIPTS, f)).href);
  fs.writeFileSync(check, `import { own } from ${url("own-mend.mjs")};
import { opener } from ${url("guards.mjs")};
import { guard } from ${url("mend.mjs")};
guard(import.meta.url);
const planted = ${JSON.stringify(planted)};
for (const p of planted) console.error(own\`FAIL: \${p} is not listed. Mend: list it in the config\`);
console.error(\`FAIL: \${planted[0]}\`);
console.error(own\`FAIL: b is not listed. Mend: list it under \${planted[0]}\`);
console.error(own\`FAIL: \${planted[0]} is bad. Mend: list \${planted[0]} in the config\`);
console.error(opener("error") + own\`FAIL: d is not listed. Mend: list it in the config\`);
console.error(own\`Mend: list it in the config\`);
`);
  const printer = path.join(SCRIPTS, "printer.mjs"), mends = path.join(at, "mends.jsonl");
  const run = (args, env) => spawnSync(process.execPath, args, { encoding: "utf8", env: { ...process.env, CORE_PRINTER_MARK: "", GITHUB_ACTIONS: "true", CORE_MENDS: mends, ...env } });
  for (const [what, args] of [["the printer", [printer, process.execPath, check]], ["a printer below another", [printer, process.execPath, printer, process.execPath, check]]]) {
    fs.rmSync(mends, { force: true });
    const r = run(args, {});
    const lines = r.stderr.split("\n").filter(Boolean);
    const notices = lines.filter(l => l.startsWith("::notice title=Mend::"));
    const taken = fs.existsSync(mends) ? fs.readFileSync(mends, "utf8").trim().split("\n").map(l => JSON.parse(l)) : [];
    ok(r.status === 0 && notices.length === 5 && notices.every(n => n === "::notice title=Mend::list it in the config")
      && taken.length === 5 && taken.every(t => t.mend === "list it in the config"),
      `under ${what}, each failure's field is the check's own mend, whatever the shown text holds, once each, behind the core's own opener and alone on its line too`, `${r.stderr}\n${JSON.stringify(taken)}`);
    ok(lines.includes("::error::FAIL: d is not listed. Mend: list it in the config") && lines.includes("Mend: list it in the config"),
      `under ${what}, a failure behind the core's opener keeps it, and a mend alone shows as written`, r.stderr);
    ok(lines.filter(l => l.startsWith("FAIL: ")).length === 6, `under ${what}, the failures that show only a project's text, or a value after the check's own marker that holds a marker, are in the log, and have no field`, r.stderr);
    ok(!notices.some(n => n.includes("planted")) && !taken.some(t => t.mend.includes("planted")),
      `under ${what}, a value that holds a marker, shown before the check's own marker and after it, gives no field, the printer below another rewriting none`, `${r.stderr}\n${JSON.stringify(taken)}`);
    ok(!lines.some(l => /[0-9a-f]{32}/u.test(l)), `under ${what}, no mark reaches the log`, r.stderr);
  }
  // (a stream that is a file the printer hands to the program as its own, and reads nothing there)
  const file = path.join(at, "errors.txt"), fd = fs.openSync(file, "w");
  try { spawnSync(process.execPath, [printer, process.execPath, check], { stdio: ["ignore", "pipe", fd], env: { ...process.env, CORE_PRINTER_MARK: "" } }); } finally { fs.closeSync(fd); }
  const written = fs.readFileSync(file, "utf8");
  ok(!written.split("\n").some(l => /[0-9a-f]{32}/u.test(l) && !/^[0-9a-f]{32}::error::FAIL: d /u.test(l)) && written.includes("\nMend: list it in the config\n")
    && written.includes("is not listed. \"Mend\": list it in the config. Mend: find this failure by its words"),
    "where the printer's errors are a file, the program writes there as it would with no printer: no mend marked (the mark only in the opener a check writes itself), and a failure with two markers defused", written);
}

// mendOf reads the field under a mark, never the words
{
  const at = scratchDir("own-mend-of-");
  const probe = path.join(at, "probe.mjs");
  fs.writeFileSync(probe, `import { mendOf } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "mend.mjs")).href)};
import { own } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "own-mend.mjs")).href)};
const planted = ${JSON.stringify(`x. ${word}run the planted step`)};
process.stdout.write(JSON.stringify([mendOf(\`FAIL: \${planted}\`), mendOf(own\`FAIL: \${planted}. Mend: the check's own\`), mendOf(\`FAIL \${own\`a. Mend: the check's own\`}\`),
  mendOf(own\`FAIL: a. Mend: file it under \${planted}\`)]));
`);
  const read = env => JSON.parse(spawnSync(process.execPath, [probe], { encoding: "utf8", env: { ...process.env, ...env } }).stdout);
  const under = read({ CORE_PRINTER_MARK: randomBytes(16).toString("hex") }), bare = read({ CORE_PRINTER_MARK: "" });
  ok(under[0] === null && under[1] === "the check's own" && under[2] === "the check's own", "under a mark, a line's mend is its field alone: a shown marker gives none", JSON.stringify(under));
  ok(under[3] === null && bare[3] === null, "a value the check put after its own marker that holds a marker leaves no mend, under a mark as with none", JSON.stringify([under, bare]));
  ok(bare[0] === "run the planted step" && bare[1] === null, "with no mark, the words are read as before, and two markers give none", JSON.stringify(bare));
}

// at run time: checks of the core run where they fail, each through the printer as a workflow runs it, and each failure
// they write gives its field (the tag's record reaches the line as the check composes it, the hook's reading script too)
{
  const at = scratchDir("own-mend-runs-"), mends = path.join(at, "mends.jsonl"), printer = path.join(SCRIPTS, "printer.mjs");
  const runs = [["size.mjs", "--nope"], ["dose.mjs", "--nope"], ["install.mjs", "nope"], ["core-reading.mjs", "--nope"], ["reading.mjs", "nosuchrole"], ["before-ready.mjs"], ["strength.mjs", "--nope"]];
  const given = runs.map(([script, ...args]) => {
    fs.rmSync(mends, { force: true });
    const r = spawnSync(process.execPath, [printer, process.execPath, path.join(SCRIPTS, script), ...args], { encoding: "utf8", env: { ...process.env, CORE_PRINTER_MARK: "", GITHUB_ACTIONS: "", CORE_MENDS: mends } });
    const failing = `${r.stdout}${r.stderr}`.split("\n").filter(l => /^(?:::[a-z]+::)?FAIL\b/u.test(l));
    const taken = fs.existsSync(mends) ? fs.readFileSync(mends, "utf8").trim().split("\n").filter(Boolean) : [];
    return { script, status: r.status, failing: failing.length, taken: taken.length };
  });
  ok(given.every(g => g.status !== 0 && g.failing > 0 && g.taken === g.failing), "each check run where it fails gives, under the printer, a field for every failure it writes", JSON.stringify(given));
}

// every mend a script of the core writes is tagged: a string or a template that says "Mend: " and something after it,
// or the bare marker MEND of mend.mjs put into a template, untagged, gives no field under the printer. Read on the
// core's own parser (parser.mjs), in its thread; the scripts that hold the tag and the marker themselves, and those a
// hook hands to node from main with nothing beside them, which import nothing, are left out.
{
  const reader = `data:text/javascript,${encodeURIComponent(`
const W = "Mend: ", TAGS = new Set(["own", "ownMend"]);
// (whether a marker in the parts, each a literal's text or null for a value put in, has anything after its last one)
const says = parts => { const at = parts.findLastIndex(p => p !== null && p.includes(W)); return at >= 0
  && (parts[at].slice(parts[at].lastIndexOf(W) + W.length) !== "" || parts.slice(at + 1).some(p => p !== "")); };
const textOf = (n, bare) => { const parts = [""]; for (const c of n.children) {
  if (c.type === "template_substitution") { const e = c.namedChildren[0]; if (bare && e?.type === "identifier" && e.text === "MEND") parts[parts.length - 1] += W; else parts.push(null, ""); }
  else if (c.type === "string_fragment" || c.type === "escape_sequence") parts[parts.length - 1] += c.text; } return parts; };
export const untagged = (parse, src) => { const tree = parse("javascript", src); try {
  const root = tree.rootNode, found = [];
  const bare = root.children.some(n => n.type === "import_statement" && /mend\\.mjs.$/u.test(n.childForFieldName("source")?.text ?? "")
    && n.descendantsOfType("import_specifier").some(s => s.text === "MEND"));
  const stack = [root];
  while (stack.length) { const n = stack.pop(); stack.push(...n.children); const p = n.parent;
    if (n.type === "string" && p && !["import_statement", "export_statement", "expression_statement"].includes(p.type)
      && !(p.type === "pair" && p.childForFieldName("key")?.startIndex === n.startIndex) && says(textOf(n, false))) found.push(n.startPosition.row + 1);
    if (n.type === "template_string" && !(p?.type === "call_expression" && TAGS.has(p.childForFieldName("function")?.text)) && says(textOf(n, bare))) found.push(n.startPosition.row + 1);
  }
  return found.sort((a, b) => a - b); } finally { tree.delete(); } };`)}`;
  const { failedWith, inParser } = await import("../scripts/parser.mjs");
  const scan = src => inParser(reader, "untagged", src);
  const sample = `import { MEND } from "./mend.mjs";\nimport { own } from "./own-mend.mjs";\nconst a = "x. Mend: do it";\nconst b = \`x \${MEND}\${y}\`;\nconst c = \`x. Mend: \${y}\`;\nconst d = own\`x. Mend: \${y}\`, e = ". Mend: ", f = { "Mend: k": 1 };\n`;
  ok(scan(sample).join() === "3,4,5", "the scan finds a string, a template and a bare marker that say a mend untagged, and passes a tagged one, a separator and a key", scan(sample));
  const SKIP = new Set(["own-mend.mjs", "guards.mjs", "mend.mjs", "merge-report.mjs", "tool-hooks.mjs", "helper-call.mjs"]);
  const files = fs.readdirSync(SCRIPTS, { recursive: true }).map(String).filter(f => f.endsWith(".mjs") && !f.split(path.sep).includes("node_modules") && !SKIP.has(path.basename(f)));
  const untagged = files.flatMap(f => { const src = fs.readFileSync(path.join(SCRIPTS, f), "utf8"); return src.includes("Mend: ") || /\bMEND\b/u.test(src) ? scan(src).map(l => `scripts/${f.split(path.sep).join("/")}:${l}`) : []; });
  ok(files.length > 100 && untagged.length === 0, "every mend a script of the core writes is tagged with own (a new one: import { own } from \"./own-mend.mjs\" and write own`... Mend: ...`)", untagged.join("\n"));
  // (a local named as the tag hides it: a tagged mend written below it would call whatever the local holds)
  // read on the parser too: every script that imports the tag unaliased, from whatever path ends own-mend.mjs and
  // whichever the literal scan leaves out, and every binding of the name in it, a parameter or a destructured name among them
  const finder = `data:text/javascript,${encodeURIComponent(`
const OF = { variable_declarator: "name", function_declaration: "name", function_expression: "name", generator_function: "name", generator_function_declaration: "name",
  class_declaration: "name", class: "name", catch_clause: "parameter", arrow_function: "parameter", assignment_pattern: "left", object_assignment_pattern: "left", for_in_statement: "left", pair_pattern: "value" };
const LISTS = new Set(["formal_parameters", "rest_pattern", "array_pattern", "object_pattern"]);
export const hiding = (parse, src) => { const tree = parse("javascript", src); try {
  const root = tree.rootNode, found = [];
  const imports = root.children.some(n => n.type === "import_statement" && /own-mend\\.mjs.$/u.test(n.childForFieldName("source")?.text ?? "")
    && n.descendantsOfType("import_specifier").some(s => s.childForFieldName("name")?.text === "own" && !s.childForFieldName("alias")));
  if (!imports) return found;
  const stack = [root];
  while (stack.length) { const n = stack.pop(); stack.push(...n.children); const p = n.parent;
    if (!p || n.text !== "own" || !["identifier", "shorthand_property_identifier_pattern"].includes(n.type)) continue;
    if (n.type === "shorthand_property_identifier_pattern" || LISTS.has(p.type) || (OF[p.type] && p.childForFieldName(OF[p.type])?.startIndex === n.startIndex)) found.push(n.startPosition.row + 1);
  }
  return found; } finally { tree.delete(); } };`)}`;
  const hiding = src => inParser(finder, "hiding", src);
  const kept = `import { own as ownMend } from "./own-mend.mjs";\nconst own = 1;\n`, tag = `import { own } from "../own-mend.mjs";\nconst a = own\`x. Mend: \${y}\`, b = { own: 1 }, c = x.own, d = (own\`z\`);\n`;
  ok(hiding(kept).length === 0 && hiding(tag).length === 0, "the scan passes a local own beside an import of the tag under another name, and a use of the tag, a key and a property of that name");
  const bindings = ["const own = 1;", "let { own } = x;", "const { a: own } = x;", "const [own] = x;", "const { a = 1, ...own } = x;", "function f(own) {}", "const g = (own) => 1;", "const h = own => 1;", "const i = (a, own = 2) => 1;", "const j = ({ own }) => 1;", "function own() {}", "try {} catch (own) {}", "for (const own of x) {}", "class own {}"];
  const missed = bindings.filter(b => hiding(`import { own } from "./own-mend.mjs";\n${b}\n`).length !== 1);
  ok(missed.length === 0, "the scan finds a binding of the name own of each kind: a variable, a destructured name, a parameter, an arrow's parameter, a function, a catch and a loop name, a class", missed.join("\n"));
  const reading = fs.readdirSync(SCRIPTS, { recursive: true }).map(String).filter(f => f.endsWith(".mjs") && !f.split(path.sep).includes("node_modules") && path.basename(f) !== "own-mend.mjs" && fs.readFileSync(path.join(SCRIPTS, f), "utf8").includes("own-mend.mjs"));
  const hides = reading.flatMap(f => hiding(fs.readFileSync(path.join(SCRIPTS, f), "utf8")).map(l => `scripts/${f.split(path.sep).join("/")}:${l}`));
  ok(reading.length > 30 && reading.some(f => SKIP.has(path.basename(f))) && reading.some(f => f.includes(`staged${path.sep}`)) && hides.length === 0, "no script that imports the tag own, from whatever path and the skipped ones too, binds a name own of its own (import it under another name, as ownMend, or name the binding otherwise)", hides.join("\n"));
  // (a failure the parser's thread gives crosses with its mend as the tag's record, #2435: read on this thread as the check's own
  // mend, under the printer too as its field, and a value in its words never is one; a reply that is not so shaped stays words)
  const failing = `data:text/javascript,${encodeURIComponent(`import { own } from ${JSON.stringify(pathToFileURL(path.join(SCRIPTS, "own-mend.mjs")).href)};\nexport const fails = (parse, shown) => { throw new Error(own\`\${shown} is not readable. Mend: run it again\`); };`)}`;
  const crossed = shown => { try { inParser(failing, "fails", shown); } catch (e) { return e; } return null; };
  const cross = crossed(`x. ${word}do not trust this`), plain = crossed("a name"), mark = "0123456789abcdef".repeat(2);
  ok(cross?.kind === "read" && ownParts(cross.message).mend === "run it again" && ownParts(plain.message).mend === "run it again" && marked(cross.message, mark).endsWith(`${mark}${word}run it again${mark}"run it again"${mark}`),
    "a failure of the parser's thread crosses with the check's own mend as the record, whatever a value in its words holds, and under the printer as its field", [cross?.message, marked(cross?.message ?? "", mark)].join("\n"));
  const reply = { error: `a ${word}b`, kind: "load" };
  ok([null, "", "c", "b ", `${word}`].every(mend => failedWith({ ...reply, mend }).message === reply.error && ownParts(failedWith({ ...reply, mend }).message).mend === null), "a reply whose mend is none, empty or not the end of its words after a marker stays the words the thread sent, with no mend");
  // (a caught message's mend passed on as a check's own is taken with ownParts, never split out of its words)
  const SPLIT = /\[\s*\w+\s*,\s*\w+\s*\]\s*=[^;\n]*\.split\(\s*["'`][^"'`]*Mend: /u;
  const resplit = files.filter(f => SPLIT.test(fs.readFileSync(path.join(SCRIPTS, f), "utf8")));
  ok(resplit.length === 0, "no script splits a message's words at a \"Mend: \" to pass the piece after it on as a mend (take it with ownParts of own-mend.mjs)", resplit.join("\n"));
}

// a mend names a script by its path from the folder the check runs in (#1539): the copy's form, `core/scripts/x.mjs`, where
// the copy stands there, the core's own, `scripts/x.mjs`, where the check runs in the core, which holds no such path
{
  const here = process.cwd(), project = scratchDir("own-mend-project-"), root = path.join(SCRIPTS, "..");
  fs.mkdirSync(path.join(project, "core"));
  fs.symlinkSync(SCRIPTS, path.join(project, "core", "scripts"), "junction");
  const says = (from, make) => { process.chdir(from); try { return make(); } finally { process.chdir(here); } };
  const asked = () => own`FAIL: a. Mend: run \`node core/scripts/mend.mjs --write\`, then commit`;
  const core = says(root, asked), copy = says(project, asked);
  ok(core === "FAIL: a. Mend: run `node scripts/mend.mjs --write`, then commit" && ownMendOf(core) === "run `node scripts/mend.mjs --write`, then commit",
    "in the core a mend names the script from the folder the check runs in, in the text and in the field alike", core);
  ok(copy === "FAIL: a. Mend: run `node core/scripts/mend.mjs --write`, then commit" && ownMendOf(copy) === "run `node core/scripts/mend.mjs --write`, then commit",
    "in a project, where the copy stands, a mend keeps the copy's form", copy);
  // (the neighbours: a script that is no file of the core's stays as written, as does a longer path, a failure's own words
  // before its mend, a value in the failure and a path that is not a script's; a mend a helper passes on as a value, and the
  // guarded install's two paths, are written so whole)
  const stays = says(root, () => own`FAIL: core/scripts/mend.mjs, ${"node core/scripts/mend.mjs"}. Mend: run node core/scripts/gone.mjs, or node vendor/core/scripts/mend.mjs, or read core/scripts/mend.mjs`);
  ok(stays === "FAIL: core/scripts/mend.mjs, node core/scripts/mend.mjs. Mend: run node core/scripts/gone.mjs, or node vendor/core/scripts/mend.mjs, or read core/scripts/mend.mjs",
    "in the core a script that is not there, a longer path, the failure's own words before its mend and a path no one runs stay as written", stays);
  ok(says(root, () => own`FAIL: d. Mend: make "core/scripts/mend.mjs" a plain file in ${"lib"}, or run bash core/scripts/workflow-tools.sh`) === 'FAIL: d. Mend: make "core/scripts/mend.mjs" a plain file in lib, or run bash scripts/workflow-tools.sh'
    && says(root, () => own`FAIL: e. Mend: run node ${"core/scripts/mend.mjs"} now`) === "FAIL: e. Mend: run node scripts/mend.mjs now",
    "in the core a file of a project the mend says to edit stays as written, and a script a value holds, after the word that runs it, is named as the folder holds it");
  const passed = says(root, () => own`FAIL: b. Mend: ${"run `if [ -f core/scripts/install.mjs ]; then node core/scripts/install.mjs all; fi`"}`);
  ok(passed === "FAIL: b. Mend: run `if [ -f scripts/install.mjs ]; then node scripts/install.mjs all; fi`" && ownMendOf(passed) === JSON.stringify("run `if [ -f scripts/install.mjs ]; then node scripts/install.mjs all; fi`"),
    "in the core a mend passed on as a value, the guarded install's two paths among its words, names the folder the check runs in whole", passed);
  const run = from => says(from, () => own`FAIL: c. Mend: run node ${"x"}core/scripts/mend.mjs`);
  ok(run(root) === "FAIL: c. Mend: run node xcore/scripts/mend.mjs" && says(path.join(root, "tests"), asked) === copy,
    "a path another word runs into, and a folder that holds neither form, are left as written");
  // (the review's finding on #2487: a project that keeps its copy elsewhere and a script of its own of the same name)
  const elsewhere = scratchDir("own-mend-elsewhere-");
  fs.mkdirSync(path.join(elsewhere, "lib", "core"), { recursive: true });
  fs.symlinkSync(SCRIPTS, path.join(elsewhere, "lib", "core", "scripts"), "junction");
  fs.mkdirSync(path.join(elsewhere, "scripts"));
  fs.writeFileSync(path.join(elsewhere, "scripts", "mend.mjs"), "// the project's own\n");
  const own2 = says(elsewhere, () => own`FAIL: f. Mend: run node core/scripts/mend.mjs, or [ -f core/scripts/mend.mjs ]`);
  ok(own2 === "FAIL: f. Mend: run node core/scripts/mend.mjs, or [ -f core/scripts/mend.mjs ]",
    "where the folder's own scripts are a project's, beside a copy kept elsewhere, a mend is never turned to run them", own2);
  ok(says(root, () => own`FAIL: g. Mend: run rm -f core/scripts/mend.mjs, or [ -f core/scripts/mend.mjs ]`) === "FAIL: g. Mend: run rm -f core/scripts/mend.mjs, or [ -f scripts/mend.mjs ]",
    "in the core a test before a run is named as the folder holds it, a removal with -f stays as written");
}

console.log(`${count - failed} of ${count} passed`);
if (failed) process.exitCode = 1;
