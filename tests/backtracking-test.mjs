// Holds every pattern of the core's scripts to read any text in time in step with its length: none may have two repeats
// that can read the same run of one character in more than one way, side by side or one inside the other, which a
// pattern tries each way of before it gives up, so that a long run of that character takes time out of step with it
// (floor/topics/weaknesses.md, "A weakness fixed twice is fixed at its root"). Each pattern written in a script, as a
// literal or as `new RegExp` of a string, is found on the parser the core installs (parser.mjs) and read by scslre,
// the reader of patterns eslint-plugin-regexp's rule against such repeats runs, a devDependency of the core's lock file
// installed in the core's own repository alone, as tests/readers-test.mjs's references are. It reports what that rule
// does by default (its kinds "Trade" and "Self"); a pattern that moves its start along a long run, read once for each
// place it could start ("Move"), it leaves to the pattern's author, as that rule does, and a pattern built at run time
// from other text it cannot read, and counts. A pattern held here only because its text is bounded stands in
// LEFT below with why; one listed there that no longer stands fails, so the list only shrinks. (The list stands here,
// since tests/ holds the core's tests alone, #614.)
//
//   node tests/backtracking-test.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "../scripts/parser.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${String(detail).slice(0, 4000)}`}`); } };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const require = createRequire(path.join(root, ".packages", "package.json"));
let analyse, RegExpParser;
try { ({ analyse } = require("scslre")); ({ RegExpParser } = require("@eslint-community/regexpp")); }
catch (e) { console.error(`FAIL: the reader of patterns is not installed (${e.code ?? e.message}). Mend: run node scripts/install.mjs in the core's own repository, which installs it from .packages/package-lock.json, then run this again`); process.exit(1); }
const parser = await load();
const regexpParser = new RegExpParser();

// Each line terminator spelled as an escape, since a literal holds none; a backslash before one goes with it, as the
// escape matches what the backslash and the terminator matched.
const ESCAPED = { "\n": "\\n", "\r": "\\r", "\u2028": "\\u2028", "\u2029": "\\u2029" };

// The patterns written in `src`, a file of JavaScript: { patterns: [{ line, literal }], unread }, each literal as
// /source/flags, `unread` the count of `new RegExp` (or `RegExp(`) calls whose pattern is no string the file spells out.
function patternsOf(src) {
  const tree = parser.parse("javascript", src);
  const patterns = [];
  let unread = 0;
  try {
    const stack = [tree.rootNode];
    while (stack.length) {
      const node = stack.pop();
      for (let i = node.childCount - 1; i >= 0; i--) stack.push(node.child(i));
      const line = node.startPosition.row + 1;
      if (node.type === "regex") patterns.push({ line, literal: node.text });
      else if ((node.type === "new_expression" && node.childForFieldName("constructor")?.text === "RegExp")
        || (node.type === "call_expression" && node.childForFieldName("function")?.text === "RegExp")) {
        const [source, flags] = [0, 1].map(i => node.childForFieldName("arguments")?.namedChild(i));
        // (a string in double quotes, or in single quotes with no single quote escaped, read as JSON reads it; any other is unread)
        const spelled = n => {
          if (n?.type !== "string") return null;
          try { return JSON.parse(n.text[0] === "'" ? `"${n.text.slice(1, -1).replace(/\\[\s\S]|"/gu, m => (m === '"' ? '\\"' : m))}"` : n.text); } catch { return null; }
        };
        const s = spelled(source), f = flags ? spelled(flags) : "";
        if (s === null || f === null) unread++;
        else patterns.push({ line, literal: `/${s.replace(/\\?[\n\r\u2028\u2029]|\\[\s\S]|\//gu, m => ESCAPED[m.at(-1)] ?? (m === "/" ? "\\/" : m))}/${f}` });
      }
    }
  } finally { tree.delete(); }
  return { patterns, unread };
}

// Each way `literal` can read one run in more than one way, as words with the mend; none where there is none.
function faultsOf(literal) {
  const { reports } = analyse(regexpParser.parseLiteral(literal), { reportTypes: { Move: false } });
  return reports.map(r => {
    const run = JSON.stringify(r.character.pick.repeat(3) + "…");
    const how = r.type === "Trade" ? `its repeats ${r.startQuant.raw} and ${r.endQuant.raw} can each read a run of ${run}` : `its repeat ${r.quant.raw} inside ${r.parentQuant.raw} can read a run of ${run} in either`;
    return `${how}, so a long run of it takes time out of step with its length${r.exponential ? ", doubling with each character" : ""}`;
  });
}

// The patterns that may read some text in time out of step with its length, each held here only with why: its text
// bounded, as by a length checked before, or its file in another open lane's pull request, named, to be rewritten once
// that merges: { file, pattern (as /source/flags), why }.
const LEFT = [];

const MEND = "Mend: rewrite it so that no two repeats can read the same character where one meets the other: narrow one's class to what the other cannot read (\\s to [ \\t] where no line break can come), take the run between optional parts into one repeat (\\s*(?:-\\s*)? for \\s*-?\\s*), or end the first at a lookahead the next cannot pass (\\s*(?!\\s)(.*) where the first never gives back); each rewrite reads every text it read before as it did. Where the text is bounded, as by a length checked before, list it in LEFT in tests/backtracking-test.mjs with why";

// The faults of the scripts of `files` ({ file: text }), against `left` (LEFT's entries): each as
// words, and the entries that no longer stand.
function faults(files, left) {
  const found = [], seen = new Set();
  let unread = 0, patterns = 0;
  for (const [file, src] of Object.entries(files)) {
    const read = patternsOf(src);
    unread += read.unread;
    patterns += read.patterns.length;
    for (const { line, literal } of read.patterns) {
      let its;
      try { its = faultsOf(literal); }
      catch (e) { found.push(`${file}:${line}: the pattern ${literal} cannot be read (${e.message}). Mend: write it as the script means it to run, a pattern its flags allow, which the script would otherwise refuse when it runs`); continue; }
      if (!its.length) continue;
      const entry = left.find(e => e.file === file && e.pattern === literal);
      if (entry) { seen.add(entry); continue; }
      found.push(`${file}:${line}: the pattern ${literal} reads some text in time out of step with its length: ${its.join("; ")}. ${MEND}`);
    }
  }
  const stale = left.filter(e => !seen.has(e)).map(e => `LEFT in tests/backtracking-test.mjs lists ${e.pattern} in ${e.file}, which no longer stands there with a fault. Mend: take its entry out`);
  return { found, stale, unread, patterns };
}

// --- the reader, on scripts written here ---
{
  const bad = String.raw`const a = /^\s*(?:[-*]|\d+\.)?\s*P/u;` + "\n" + String.raw`const b = new RegExp("^(a+)+$");` + "\n";
  const good = String.raw`const a = /^[ \t]*(?:(?:[-*]|\d+\.)[ \t]*)?P/u;` + "\n" + String.raw`const b = new RegExp("^a+$", "u");` + "\n" + "const c = new RegExp(`^${x}$`);\n";
  const r = faults({ "scripts/bad.mjs": bad, "scripts/good.mjs": good }, []);
  ok(r.found.length === 2 && r.found[0].startsWith("scripts/bad.mjs:1: the pattern /^\\s*(?:[-*]|\\d+\\.)?\\s*P/u") && / Mend: /u.test(r.found[0]),
    "two repeats side by side that can read the same run fail, by file, line and pattern, with the mend", r.found.join("\n"));
  ok(r.found.length === 2 && /^scripts\/bad\.mjs:2: .*doubling with each character/u.test(r.found[1]), "a repeat inside a repeat, written as new RegExp of a string, fails, and says it doubles", r.found.join("\n"));
  ok(r.patterns === 4 && r.unread === 1, "a pattern rewritten so one repeat stops where the next starts passes; one built from other text is counted as unread", JSON.stringify(r));
  const listed = faults({ "scripts/bad.mjs": bad }, [{ file: "scripts/bad.mjs", pattern: String.raw`/^\s*(?:[-*]|\d+\.)?\s*P/u`, why: "bounded" }, { file: "scripts/gone.mjs", pattern: "/a/", why: "bounded" }]);
  ok(listed.found.length === 1 && listed.stale.length === 1 && listed.stale[0].includes("scripts/gone.mjs"), "a pattern the list names passes; an entry that no longer stands fails", JSON.stringify(listed));
  ok(!faults({ "scripts/m.mjs": String.raw`const t = s.replace(/\s+$/u, "");` + "\n" }, []).found.length, "a pattern that only moves its start along a run is left to its author");
  const spelt = faults({ "scripts/s.mjs": [String.raw`new RegExp("^\"(a+)+\"$");`, String.raw`new RegExp('^\"(a+)+$');`, String.raw`new RegExp("^a/(b+)+$");`, String.raw`new RegExp("^a\\/(b+)+$");`, String.raw`new RegExp('^\'(a+)+$');`].join("\n") + "\n" }, []);
  ok(spelt.patterns === 4 && spelt.unread === 1 && [1, 2, 3, 4].every(n => spelt.found.some(f => f.startsWith(`scripts/s.mjs:${n}: `) && f.includes("doubling"))),
    "a pattern written as a string that holds an escaped double quote, a slash or an escaped slash is read; one in single quotes with a single quote escaped is counted as unread", JSON.stringify(spelt));
  const ended = faults({ "scripts/l.mjs": [String.raw`new RegExp("^a\n(b+)+$");`, String.raw`new RegExp("^a\u2028(b+)+$");`, String.raw`new RegExp("^a\\\n$");`, String.raw`new RegExp("(");`].join("\n") + "\n" }, []);
  ok(ended.patterns === 4 && ended.found.length === 3 && /^scripts\/l\.mjs:1: .*doubling/u.test(ended.found[0]) && /^scripts\/l\.mjs:2: .*doubling/u.test(ended.found[1])
    && /^scripts\/l\.mjs:4: the pattern \/\(\/ cannot be read \(.*\)\. Mend: /u.test(ended.found[2]),
    "a pattern written as a string whose text holds a line terminator is read; one the reader cannot parse fails by file and line, with the mend", JSON.stringify(ended));
}

// --- the core's own scripts ---
{
  const files = Object.fromEntries(fs.readdirSync(path.join(root, "scripts"), { recursive: true })
    .map(f => path.posix.join("scripts", f.split(path.sep).join("/"))).filter(f => /\.[cm]?js$/u.test(f))
    .map(f => [f, fs.readFileSync(path.join(root, f), "utf8")]));
  const left = LEFT;
  ok(left.every(e => typeof e.file === "string" && typeof e.pattern === "string" && typeof e.why === "string" && e.why.trim()), "each entry of LEFT names its file, its pattern and why");
  const r = faults(files, left);
  ok(!r.found.length, `each of the ${r.patterns} patterns of the core's ${Object.keys(files).length} scripts reads any text in time in step with its length, save those LEFT lists (${r.unread} built at run time are not read)`, r.found.join("\n"));
  ok(!r.stale.length, "each entry of LEFT still stands", r.stale.join("\n"));
}

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
