// The check that holds the core's scripts to their one reader (#1579; own-read.mjs, beside this file): it fails each
// script of `scripts/` that reads a file's content in any other way, so that a link out of the project, a device, a pipe
// or a file past its bound is read nowhere past the reader's guards. The scripts are counted from the folder itself,
// each file under it of JavaScript or TypeScript (.mjs, .cjs, .js, .mts, .cts, .ts) at any depth, so a new one is held
// without being listed. A read is
// a name of Node's that reads a file's content (READS), written as code or as a string that names it (`fs["readFile"]`),
// a binding of `open`, `read` or `readv` taken from Node's file module, and that module's promises, by name or
// by path, and a JSON module loaded (a .json file, or a load given attributes, which name JSON alone in Node); the
// module exported again fails too. The module itself may stand only where it is bound, as a plain `g = fs`, as what
// a destructuring of plain keys takes apart, or with a member taken by `.`, `?.` or `[<plain string>]`; anywhere else
// (passed on, set on another object, chosen between, taken apart by a computed, rest or `default` key, reached by its
// `default` member, loaded by an import() not awaited or left unbound) it fails, as
// its reads cannot be told, and so does its name as a string anywhere but where it is loaded or listed. A string is
// read for what it holds, its escapes decoded, and a name written with an escape fails, its meaning not told. Where a /
// may be division or start a regular expression (after a }, a condition's ), a > that may close type arguments, of,
// yield or await), each script is read both ways, so that code taken for a regular expression is read too. Comments are
// passed over, as are the reader itself and the type check's shim (PASSED). A module loaded by a name written as a template fails, its name not read; one
// loaded by a name held or by a require that `createRequire` made cannot be told, as the core's own modules are loaded
// so, and is left to review, as the core's own scripts are reviewed. Node's own modules and the lexer of the measures
// (code-shape-lexer.mjs). This repository only: it reads the core's own scripts, which no project changes.
//
//   node scripts/one-reader.mjs [<folder>]     the folder of the scripts, scripts/ of the core where none is given
import fs from "node:fs";
import path from "node:path";
import { isId, isP, tokens } from "./code-shape-lexer.mjs";
import { asText as printed } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { CORE_ROOT, ownText } from "./own-read.mjs";
import { own } from "./own-mend.mjs";

export const READER = "own-read.mjs";
// (the reader itself; this check, which names the reads as strings and reads through the reader alone; and the type
// check's shim, loaded in the compiler's process alone, which reads nothing of its own but wraps the compiler's reads to
// refuse what lies in a package folder, so it must name them; #1110)
const PASSED = new Set([READER, "one-reader.mjs", "types-hidden.mjs"]);
// (Node's names that read a file's content, whatever module object they are reached through)
export const READS = new Set([
  "readFileSync",
  "readFile",
  "openSync",
  "createReadStream",
  "ReadStream",
  "FileReadStream",
  "readSync",
  "readvSync",
  "openAsBlob",
]);
// (the bindings of Node's file module that read where taken by name, and its promises)
const TAKEN = new Set(["open", "read", "readv", "promises"]);
// (the names the file modules hold as their own, as this Node gives them: any other member, one every object inherits
// such as valueOf or __lookupGetter__, can give the module itself or a read again, as `default` does, so is a finding)
const OWN = new Set(
  [...Object.keys(fs), ...Object.keys(fs.promises)].filter((n) => n !== "default"),
);
const INHERITED =
  "a member Node's file module does not hold as its own (its default, or one every object inherits, such as valueOf), which can give the module or a read again";
const MODULE = /^(?:node:)?fs(?:\/promises)?$/u,
  PROMISES = /^(?:node:)?fs\/promises$/u;
const CODE = /\.(?:mjs|cjs|js|mts|cts|ts)$/u;
export const MEND = own`Mend: read it by ownText or readOwn of scripts/${READER}, naming the folder the file is to lie in as root, or by coreText where it is a file of the core's own, or inputText for the standard input`;

/** The reads past the reader in one script's text: { line, how } each. */
// (read both ways where a / may be division or start a regular expression, so that code one reading takes for a
// regular expression the other reads as code: the findings of both, each once)
export function readsIn(text) {
  const found = new Map();
  // (a line ended otherwise than by LF or CRLF, which the lexer does not end a comment or a line at, is failed as
  // unread: the first such end, named once)
  const odd = /\r(?!\n)|[\u2028\u2029]/u.exec(text);
  if (odd)
    found.set("end", {
      line: text.slice(0, odd.index).split("\n").length,
      how: "a line ended by a lone CR, U+2028 or U+2029, which the lexer does not read as a line's end, so what follows cannot be told: end each line with LF, and write those characters as escapes (\\r, \\u2028, \\u2029)",
    });
  for (const division of [false, true])
    for (const f of readOnce(tokens(text, false, { division }), division))
      found.set(`${f.line} ${f.how}`, f);
  return [...found.values()];
}
// (a backslash read as code where a / may divide may be a regular expression's: one there is put in parentheses)
const ESCAPED = "a name written with an escape, so what it names cannot be told";
const ESCAPED_OR = `${ESCAPED} (or a regular expression after a }, a condition's ), a >, of, yield or await, which may be division: put it in parentheses)`;
function readOnce(toks, division) {
  for (const t of toks) if (t.t === "str" && t.v !== "`") t.v = unescaped(t.v);
  const held = bindings(toks);
  // (a script the lexer stopped reading, nested past its limit, is failed as unread: what follows could read anything)
  const found = toks.lost
    ? [{ line: 1, how: "a script nested past what the lexer reads, so its reads cannot be told" }]
    : [];
  // (outside a string, a regular expression and a comment, a backslash stands only in a name written with an escape)
  for (const t of toks)
    if (isP(t, "\\")) found.push({ line: t.line, how: division ? ESCAPED_OR : ESCAPED });
  for (let i = 0; i < toks.length; i++)
    found.push(
      ...(toks[i].t === "id" && held.has(toks[i].v) ? through(toks, i) : []),
      ...at(toks, i),
    );
  return found;
}
// (what a string literal's text holds, its escapes decoded: \n and its kin, \x, \u, \u{…}, an octal and a line's
// continuation; any other escaped character stands for itself)
const SINGLE = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v" };
const unescaped = (raw) =>
  raw.replace(
    /\\(?:u\{([0-9a-fA-F]{1,6})\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|([0-3][0-7]{0,2}|[4-7][0-7]?)|(\r\n|[\n\r\u2028\u2029])|([\s\S]))/gu,
    (all, point, unit, hex, octal, broken, other) => {
      const code = point ?? unit ?? hex;
      if (code !== undefined)
        return parseInt(code, 16) <= 0x10ffff ? String.fromCodePoint(parseInt(code, 16)) : all;
      if (octal !== undefined) return String.fromCharCode(parseInt(octal, 8) & 0xff);
      return broken !== undefined ? "" : (SINGLE[other] ?? other);
    },
  );
const UNTOLD =
  "Node's file module used in a way whose reads cannot be told (passed on, chosen between, taken apart by a computed, rest or default key, or loaded and left unbound)";
// (the read the token at `i` makes by itself: a name that reads, the promises reached by `.`, a string that names a
// read or the promises' module, a JSON module loaded, and the module's own name, which stands only where it is loaded)
function at(toks, i) {
  const t = toks[i];
  if (t.t === "id" && READS.has(t.v) && !(t.v === "openSync" && writes(toks, i)))
    return [{ line: t.line, how: t.v }];
  if (isId(t, "promises") && isP(toks[i - 1], "."))
    return [{ line: t.line, how: "the promises of Node's file module" }];
  if (t.t !== "str") return [];
  if (t.v === "`" && templateLoad(toks, i)) return [{ line: t.line, how: TEMPLATE }];
  if (READS.has(t.v) || PROMISES.test(t.v))
    return [{ line: t.line, how: `the name ${JSON.stringify(t.v)}` }];
  if (json(toks, i))
    return [{ line: t.line, how: "a JSON module loaded, which is read whole wherever it leads" }];
  return MODULE.test(t.v) ? moduleAt(toks, i) : [];
}
// (whether the template at `i`, whose text the lexer does not keep, stands in what a load loads: anywhere in its
// arguments, at any depth, or as the template a load is tagged with; a load called by `?.(` or wrapped in parentheses
// is a load)
const TEMPLATE =
  "a module loaded by a name written as a template, which the check cannot read: name it as a plain string";
const OPENS = new Set(["(", "[", "{"]),
  CLOSES = new Set([")", "]", "}"]);
function templateLoad(toks, i) {
  if (callee(toks, i - 1)) return true;
  for (let k = i - 1, depth = 0; k >= 0; k--) {
    const p = toks[k].t === "punct" ? toks[k].v : "";
    if (CLOSES.has(p)) depth++;
    else if (OPENS.has(p) && depth) depth--;
    else if (p === "(" && callee(toks, k - 1)) return true;
  }
  return false;
}
// (whether the token at `j` ends a load as a callee: its name, after it `?.` where called so, or a parenthesis that
// closes on it)
function callee(toks, j) {
  if (isP(toks[j], ".") && isP(toks[j - 1], "?")) j -= 2;
  while (isP(toks[j], ")")) j--;
  return isLoad(toks[j]);
}
const isLoad = (t) => t?.t === "id" && LOADS.has(t.v);
// (whether the string at `i` names a module loaded as JSON: a .json file loaded, or one imported with attributes, by
// `from`, for its effect alone (`import "<a>.json"`) or as the first of a load's arguments)
function json(toks, i) {
  // (a load's first argument, wrapped in parentheses of its own or not, the load called by `?.(` or wrapped too)
  let k = i - 1;
  while (isP(toks[k], "(")) k--;
  const from = isId(toks[i - 1], "from") || isId(toks[i - 1], "import"),
    first = k < i - 1 && callee(toks, k);
  if (!from && !first) return false;
  let after = i + 1;
  for (let wrapped = i - 2 - k; wrapped > 0 && isP(toks[after], ")"); wrapped--) after++;
  if (first && isP(toks[after], ",")) return true;
  return (
    JSON_FILE.test(toks[i].v) ||
    (from && (isId(toks[i + 1], "with") || isId(toks[i + 1], "assert")))
  );
}
// (the reads where the module's name stands as a string at `i`: none where it is imported or listed, but the bindings
// taken from it; where a call loads it, what is taken from it, or a finding where it is neither bound nor taken apart;
// anywhere else, a finding)
function moduleAt(toks, i) {
  const line = toks[i].line,
    j = loaded(toks, i);
  if (reexported(toks, i))
    return [
      {
        line,
        how: "Node's file module exported again, so what other scripts read through it cannot be told",
      },
    ];
  // (an import() not awaited is a promise of the module, whose reads, by `.then` or a name it is held in, cannot be told)
  if (j !== null && isId(toks[i - 2], "import") && !isId(toks[i - 3], "await"))
    return [{ line, how: UNTOLD }];
  if (j === null)
    return isId(toks[i - 1], "from") || isId(toks[i - 1], "import") || listed(toks, i)
      ? taken(toks, i)
      : [
          {
            line,
            how: "the name of Node's file module where it is not loaded, so what loads it cannot be told",
          },
        ];
  const got = member(toks, i + 1);
  if (got !== null) return got;
  return isP(toks[j], "=") &&
    (toks[j - 1]?.t === "id" || isP(toks[j - 1], "}")) &&
    alone(toks, i + 1)
    ? taken(toks, i)
    : [{ line, how: UNTOLD }];
}
// (whether the module's name at `i` ends an \`export … from\`, which hands the module, or a part of it, to other scripts)
function reexported(toks, i) {
  if (!isId(toks[i - 1], "from")) return false;
  let j = i - 2;
  while (j >= 0 && !isId(toks[j], "import") && !isId(toks[j], "export") && !isP(toks[j], ";")) j--;
  return isId(toks[j], "export");
}
const JSON_FILE = /\.json$/iu;
// (whether the string at `i` is an element of an array written out, a list of modules' names, which loads nothing)
const listed = (toks, i) =>
  (isP(toks[i - 1], "[") || isP(toks[i - 1], ",")) &&
  (isP(toks[i + 1], ",") || isP(toks[i + 1], "]"));
// (where the module's name at `i` is the whole argument of a call that loads it, `require(…)`, `import(…)` or
// `process.getBuiltinModule(…)`, the index of the token just before that call (-1 where none stands), an `await`
// passed over; else null)
const LOADS = new Set(["require", "import", "getBuiltinModule"]);
function loaded(toks, i) {
  if (
    !isP(toks[i - 1], "(") ||
    !isP(toks[i + 1], ")") ||
    !(toks[i - 2]?.t === "id" && LOADS.has(toks[i - 2].v))
  )
    return null;
  let j = i - 3;
  if (isP(toks[j], ".")) j -= 2;
  return isId(toks[j], "await") ? j - 1 : j;
}
// (what is taken from the module where it stands at `k`, a name bound to it or the `)` of the call that loads it, by
// `.`, `?.` or `[…]`: a name that reads, `default` (the module again), a name the module does not hold as its own, or anything by `[…]` but a plain string, a
// finding; null where nothing is
// taken from it there)
function member(toks, k) {
  const line = toks[k].line;
  let n = isP(toks[k + 1], "?") && isP(toks[k + 2], ".") ? k + 2 : k + 1;
  if (isP(toks[n], ".") && isP(toks[n + 1], "[")) n++;
  const name = isP(toks[n], ".")
    ? toks[n + 1]
    : isP(toks[n], "[") &&
        toks[n + 1]?.t === "str" &&
        toks[n + 1].v !== "`" &&
        isP(toks[n + 2], "]")
      ? toks[n + 1]
      : null;
  if (name && (name.t === "id" || isP(toks[n], "["))) return byName(name.v, line);
  return isP(toks[n], "[")
    ? [
        {
          line,
          how: "a name of Node's file module reached by what it holds, which can name a read",
        },
      ]
    : null;
}
// (the finding of a member taken from the module by its name `v`, on `line`: one that reads, `default` or one the
// module does not hold as its own; none for any other)
const byName = (v, line) =>
  TAKEN.has(v)
    ? [{ line, how: `${v}, reached through Node's file module` }]
    : v === "default"
      ? [{ line, how: UNTOLD }]
      : OWN.has(v)
        ? []
        : [{ line, how: INHERITED }];
// (whether the module at `k` ends what it stands in: nothing follows it but `;`, `,`, `}`, or the next line's word)
const alone = (toks, k) => {
  const n = toks[k + 1];
  return !n || isP(n, ";") || isP(n, ",") || isP(n, "}") || (n.line > toks[k].line && n.t === "id");
};
// (an openSync whose flags, its second argument, open to write alone: a string "a", "w" or their kin, or flags that
// name O_WRONLY and neither O_RDWR nor O_RDONLY)
const WRITE = new Set(["a", "ax", "as", "w", "wx"]);
function writes(toks, at) {
  const flags = second(toks, at);
  if (flags.length === 1 && flags[0].t === "str") return WRITE.has(flags[0].v);
  const names = new Set(flags.filter((t) => t.t === "id").map((t) => t.v));
  return names.has("O_WRONLY") && !names.has("O_RDWR") && !names.has("O_RDONLY");
}
// (the tokens of a call's second argument, the call's name at `at`; none where it has none)
function second(toks, at) {
  if (!isP(toks[at + 1], "(")) return [];
  const out = [];
  for (let i = at + 2, depth = 0, arg = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t === "punct" && "([{".includes(t.v)) depth++;
    else if (t.t === "punct" && ")]}".includes(t.v) && depth-- === 0) break;
    else if (depth === 0 && isP(t, ",")) {
      if (++arg > 1) break;
      continue;
    }
    if (arg === 1) out.push(t);
  }
  return out;
}
// (the names a script takes from Node's file module that read: `import { open } from "node:fs"`, `const { read } =
// require("fs")` and their kin by `import(…)` or `getBuiltinModule(…)`, whose braces stand just before the module's name,
// its `from` or the call between; a key computed, a rest or `default:`, which can hold any of them, a finding too)
function taken(toks, at) {
  let i = loaded(toks, at);
  if (i === null) i = isId(toks[at - 1], "from") ? at - 2 : at - 1;
  if (isP(toks[i], "=")) i--;
  if (!isP(toks[i], "}")) return [];
  const found = [];
  for (let depth = 0; i >= 0; i--) {
    if (isP(toks[i], "}")) depth++;
    else if (isP(toks[i], "{") && --depth === 0) break;
    else if (named(toks, i))
      found.push({ line: toks[i].line, how: `${toks[i].v}, taken from Node's file module` });
    else if (untold(toks, i)) found.push({ line: toks[i].line, how: UNTOLD });
    else if (depth === 1 && key(toks, i)) found.push(...byName(toks[i].v, toks[i].line));
  }
  return found;
}
// (a key the braces take from the module itself, plainly or quoted, judged as a member taken by that name is (byName):
// `{ __lookupGetter__: g }` as `fs.__lookupGetter__`; `default as` in an import binds the module, which bindings holds)
const key = (toks, i) =>
  (toks[i].t === "id" || (toks[i].t === "str" && toks[i].v !== "`")) &&
  (isP(toks[i - 1], "{") || isP(toks[i - 1], ",")) &&
  !(isDefault(toks[i]) && isId(toks[i + 1], "as"));
// (a key of a destructuring that can take anything from what it takes apart: computed, `[…]`, a rest, `...`, or
// `default:`, plain or quoted, the module itself)
const untold = (toks, i) =>
  isP(toks[i], "[") ||
  (isP(toks[i], ".") && isP(toks[i - 1], ".")) ||
  (isDefault(toks[i]) && isP(toks[i + 1], ":"));
// (whether a token is the key `default`, plain or quoted: `default` and `"default"` name the same member)
const isDefault = (t) => isId(t, "default") || (t?.t === "str" && t.v === "default");
// (the names a script binds to Node's file module itself: `import fs from`, `import * as fs from`, `import fs, { … } from`,
// `import { default as fs } from` (its key plain or quoted) and `const fs = require(…)`, `import(…)` or
// `process.getBuiltinModule(…)`, the module named as MODULE reads it)
function bindings(toks) {
  const held = new Set();
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].t !== "str" || !MODULE.test(toks[i].v)) continue;
    const call = loaded(toks, i);
    if (call !== null && isP(toks[call], "=") && toks[call - 1]?.t === "id")
      held.add(toks[call - 1].v);
    if (isId(toks[i - 1], "from")) for (const name of imported(toks, i)) held.add(name);
  }
  return aliased(toks, held);
}
// (the names an import statement whose module's name stands at `i` binds to the module itself)
function imported(toks, i) {
  let j = i - 1;
  while (j > 0 && !isId(toks[j], "import")) j--;
  const names = toks[j + 1]?.t === "id" ? [toks[j + 1].v] : [];
  for (let k = j; k < i; k++)
    if (
      (isP(toks[k], "*") || isDefault(toks[k])) &&
      isId(toks[k + 1], "as") &&
      toks[k + 2]?.t === "id"
    )
      names.push(toks[k + 2].v);
  return names;
}
// (`held` with each name given one of its names plainly, `const g = fs`, the module under another name, until no new
// one is found)
function aliased(toks, held) {
  const plain = (i) =>
    toks[i].t === "id" &&
    held.has(toks[i].v) &&
    isP(toks[i - 1], "=") &&
    toks[i - 2].t === "id" &&
    !isP(toks[i - 3], ".") &&
    alone(toks, i);
  for (let size = -1; size !== held.size;) {
    size = held.size;
    for (let i = 2; i < toks.length; i++) if (plain(i)) held.add(toks[i - 2].v);
  }
  return held;
}
// (the reads through a name bound to the module, at `i`: one that stands anywhere but where it is bound, a member
// taken from it (member), a plain `g = fs` or a destructuring `{ … } = fs`, can hand on any read, so is a finding)
function through(toks, i) {
  if (bound(toks, i)) return [];
  const got = member(toks, i);
  if (got !== null) return got;
  const given =
    isP(toks[i - 1], "=") &&
    !isP(toks[i - 2], "=") &&
    ((toks[i - 2]?.t === "id" && !isP(toks[i - 3], ".")) || isP(toks[i - 2], "}")) &&
    alone(toks, i);
  return given ? taken(toks, i) : [{ line: toks[i].line, how: UNTOLD }];
}
// (whether the name at `i` stands where it is bound: after `import`, `as`, `const`, `let` or `var`, or before a plain `=`)
const BINDS = new Set(["import", "as", "const", "let", "var"]);
const bound = (toks, i) =>
  (toks[i - 1]?.t === "id" && BINDS.has(toks[i - 1].v)) ||
  (isP(toks[i + 1], "=") && !isP(toks[i + 2], "=") && !isP(toks[i - 1], "="));
// (whether the token at `i` is a name that reads taken by name, plain or quoted, not what it is renamed to: `{ open: o }`, `{ "open": o }` and
// `{ open as o }` take open)
const named = (toks, i) =>
  (toks[i].t === "id" || (toks[i].t === "str" && toks[i].v !== "`")) &&
  TAKEN.has(toks[i].v) &&
  !isP(toks[i - 1], ":") &&
  !isId(toks[i - 1], "as");

/** Each script of `folder` at any depth, a link where one stands counted too (read as what it leads to, and failed
 *  where that is no script of the folder's own), its path from `folder` with "/" between its parts, in order. */
export function scriptsOf(folder) {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((e) => (e.isFile() || e.isSymbolicLink()) && CODE.test(e.name))
    .map((e) =>
      path
        .relative(folder, path.join(e.parentPath ?? e.path, e.name))
        .split(path.sep)
        .join("/"),
    )
    .filter((f) => !f.split("/").includes("node_modules"))
    .sort();
}

/** The scripts Claude Code's settings (`settings`, their text) run as text from their hooks' commands, `git show
 *  <rev>:scripts/<file>` given to `node --input-type=module -e`, or written alone into a folder of the hook's own and
 *  run there (hook-source.mjs, RUN): having no file of the core's beside them, they import nothing, so
 *  read past the reader; each reads what Claude Code gives its hook, and tool-hooks.mjs too the owner's terms file and
 *  the files a commit may add (#1115). Only a hook's command counts, read as JSON, the node call within 1000 characters
 *  of the file's name, so that no start of a search reads on past the next. */
export function asText(settings) {
  let parsed;
  try {
    parsed = JSON.parse(String(settings ?? ""));
  } catch {
    return new Set();
  }
  const commands = [],
    walk = (v) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        if (typeof v.command === "string") commands.push(v.command);
        Object.values(v).forEach(walk);
      }
    };
  walk(parsed?.hooks);
  return new Set(
    commands.flatMap((c) =>
      [
        ...c.matchAll(
          / show \S+:scripts\/([\w./-]+\.mjs)\b(?:[^"]{0,1000}?node --input-type=module | 2>\/dev\/null\) \|\| exit 0; d=\$\(mktemp -d\) \|\| exit 1; trap "rm -rf -- \\"\\\$d\\"" EXIT; printf %s "\$f" > "\$d\/[\w.-]+"; )/gu,
        ),
      ].map((m) => m[1]),
    ),
  );
}

/** The report on `folder`: { status, out, err }; `settings`, the text of Claude Code's settings, the core's own where
 *  none is given. */
export function report(
  folder = path.join(CORE_ROOT, "scripts"),
  settings = ownText(path.join(CORE_ROOT, ".claude/settings.json"), { root: CORE_ROOT }),
) {
  const err = [],
    files = scriptsOf(folder),
    hooks = asText(settings);
  for (const f of files) {
    if (PASSED.has(f) || hooks.has(f)) continue;
    // (a script of 8 MB or more is no script of the core's, and is failed as unread rather than passed)
    const text = ownText(path.join(folder, f), { root: folder, bound: 8 * (1 << 20) });
    const found =
      text === null
        ? [
            {
              line: 1,
              how: "a file that could not be read as its own folder's regular file of less than 8 MB, so its reads cannot be told",
            },
          ]
        : readsIn(text);
    for (const r of found)
      err.push(`FAIL: scripts/${f}:${r.line} reads past the one reader, by ${r.how}. ${MEND}`);
  }
  if (err.length) return { status: 1, out: [], err };
  return {
    status: 0,
    out: [
      `each of the ${files.length} scripts of scripts/ reads a file's content through scripts/${READER} alone`,
    ],
    err: [],
  };
}

function main(args) {
  const { status, out, err } = report(args[0] ? path.resolve(args[0]) : undefined);
  for (const line of err) console.error(printed(line));
  for (const line of out) console.log(printed(line));
  return status;
}

if (guard(import.meta.url)) process.exitCode = main(process.argv.slice(2));
