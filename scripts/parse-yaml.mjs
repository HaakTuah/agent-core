// The YAML reader of the core's scripts: the workflow's YAML as plain values, split out of workflow-run.mjs (#1056) so
// that a reader of either reads less. Used by the runner (workflow-run.mjs) and by the scripts that read a project's
// workflows (among them check.mjs, steps.mjs, checks.mjs, own-runs.mjs, workflows.mjs and pruning-read.mjs). Node's own
// modules, and the YAML package.
import { parseFault } from "./guards.mjs";
import { installed, loadSync, notInstalled } from "./packages.mjs";
import { LONGEST } from "./yaml-keys.mjs";

/** The workflow's YAML as plain values, read by the YAML package the core installs from its lock file (packages.mjs;
 *  #530): YAML 1.2's core schema, as GitHub reads a workflow (keys as written: `on` stays the string "on", and a key
 *  `__proto__` is the mapping's own). A key given twice, or more than one document, throws, as GitHub refuses either;
 *  a text with no value is an empty mapping; a text longer than LONGEST (yaml-keys.mjs) is never given to the package,
 *  whose parser builds a token for each mark before anything of the core's runs (#864). Where the package is not
 *  installed, it throws, saying so. A text that is no YAML throws parseFault's form (guards.mjs), its kind the package's
 *  code in words and its place, with the code and place kept as `code` and `linePos`; never the package's message, which
 *  quotes the text's lines. Given `{ strict: true }`, what the package only warns of, a tag the core schema does not
 *  resolve say, which other readers may read otherwise, throws as a fault does, and so does a key of any mapping that
 *  is no text or is empty (an alias, a mapping, a number, a key left out), which the check of a key given twice does not
 *  see. */
export function parseYaml(text, { strict = false } = {}) {
  // (where the package is not installed it throws, never stops the process, so a reader that asks, as the steps do,
  // reports the file as not read and goes on)
  if (!installed("yaml")) throw new Error(`the check did not run, no YAML read: ${notInstalled("yaml")}`);
  if (String(text).length > LONGEST) throw new Error(`the file is longer than ${LONGEST} characters, past what this reader reads, so it is not given to the YAML package. Mend: cut the file to under ${LONGEST} characters, what it repeats moved to a file of its own`);
  const { parse, parseDocument, visit, isScalar } = loadSync("yaml"); // (loaded where it is used: no import of this file needs it)
  // (an error throws, for the caller to say; a warning prints nothing, since it would print the workflow's own line)
  const options = { schema: "core", uniqueKeys: true, logLevel: "error" };
  try {
    if (!strict) return parse(text, options) ?? {};
    const doc = parseDocument(text, options), fault = doc.errors[0] ?? doc.warnings[0];
    if (fault) throw fault;
    keysText(doc, visit, isScalar);
    return doc.toJS(options) ?? {};
  } catch (e) {
    const code = typeof e?.code === "string" && /^[A-Z_]+$/u.test(e.code) ? e.code : null, at = e?.linePos?.[0] ?? e?.pos?.[0];
    throw Object.assign(parseFault(code ? code.toLowerCase().replaceAll("_", " ") : "not valid YAML", text, at ?? null), { code, linePos: e?.linePos });
  }
}

/** The first mark of a YAML text that readers resolve each their own way, as { kind, token }, or null: a tag, an anchor
 *  or an alias (kind as the package names it); a quoted value its quote does not close (kind "open"), which the package
 *  reads and other readers refuse; a tab outside quotes (kind "tab"), which some readers refuse; a plain
 *  value "=" or "<<" alone, which readers of YAML 1.1 take for a type of their own and refuse (kind "value"); or, where
 *  the text reads otherwise as YAML 1.1 than as 1.2's core schema (a date, a number in another base, yes, no, on or off,
 *  say), or a plain value starts as a date, kind "1.1", with no token. Read by the package's lexer, so a mark inside a quoted value is none. A text longer
 *  than LONGEST is never given to the package, and so throws, as does one where the package is not installed. */
export function yamlMark(text) {
  if (!installed("yaml")) throw new Error(`the check did not run, no YAML read: ${notInstalled("yaml")}`);
  if (String(text).length > LONGEST) throw new Error(`the text is longer than ${LONGEST} characters, past what this reader reads`);
  const { Lexer, CST, parse } = loadSync("yaml");
  for (const token of new Lexer().lex(String(text))) {
    const kind = CST.tokenType(token);
    if (["tag", "anchor", "alias"].includes(kind)) return { kind, token };
    if (kind === "single-quoted-scalar" && !/^'(?:[^']|'')*'$/u.test(token)) return { kind: "open", token };
    if (kind === "double-quoted-scalar" && !/^"(?:[^"\\]|\\[\s\S])*"$/u.test(token)) return { kind: "open", token };
    if (token.includes("\t") && !/^(?:single|double)-quoted-scalar$/u.test(kind)) return { kind: "tab", token };
    if (token === "=" || token === "<<") return { kind: "value", token };
    // (a plain value that starts as a date, which some readers of YAML 1.1 take for one and refuse where it is none)
    if (kind === null && /^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}/u.test(token)) return { kind: "1.1", token: null };
  }
  // (each read whole, as plain values; one that throws reads otherwise too)
  const read = version => { try { return JSON.stringify(parse(String(text), { ...(version === "1.1" ? { version } : { schema: "core" }), logLevel: "error" })); } catch { return null; } };
  return read("1.1") === read("core") ? null : { kind: "1.1", token: null };
}

// Throws, in the YAML package's form, where a key of any mapping of the document, a pair in a list included, is no text
// or is empty: such a key, an alias or a mapping say, is turned into one only by toJS, after the check of a key given
// twice has passed it, so two can stand for one, and a key left out some readers refuse.
function keysText(doc, visit, isScalar) {
  let odd = null;
  // (the package gives each key a node, even one left out, which is a scalar with no value; a pair it reads with no key
  // node at all has a key of null)
  visit(doc, { Pair(_, p) { if (!(isScalar(p.key) && typeof p.key.value === "string" && p.key.value !== "")) { odd = p; return visit.BREAK; } } });
  if (odd) throw { code: "KEY_NOT_TEXT", pos: odd.key?.range ?? odd.value?.range };
}
