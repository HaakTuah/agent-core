// Tests the reading of a path as git writes it in a diff's header (scripts/git-path.mjs): a plain name as it is, a
// name in double quotes with its C-style escapes and octal bytes undone, and the tab git ends a header with where the
// name holds a space.
//
//   node tests/git-path-test.mjs
import { gitPath } from "../scripts/git-path.mjs";

let failed = 0, count = 0;
const ok = (cond, what, detail = "") => { count++; if (cond) console.log(`ok   ${what}`); else { failed++; console.error(`FAIL ${what}${detail && `\n     ${detail}`}`); } };

for (const [text, want, what] of [
  ["b/src/a.js", "b/src/a.js", "a plain name is as it is"],
  ["b/src/a b.js\t", "b/src/a b.js", "the tab git ends a name with a space with is no part of the name"],
  ['"b/src/q\\"x.js"', 'b/src/q"x.js', "an escaped double quote is a double quote"],
  ['"b/src/b\\\\x.js"', "b/src/b\\x.js", "an escaped backslash is one backslash"],
  ['"b/src/t\\tx.js"', "b/src/t\tx.js", "an escaped tab is a tab"],
  ['"b/src/n\\nx.js"', "b/src/n\nx.js", "an escaped newline is a newline"],
  ['"a\\ab\\bc\\vd\\fe\\rf"', "a\x07b\bc\vd\fe\rf", "each of the escapes \\a \\b \\v \\f and \\r is its control character"],
  ['"b/a\\\\303.js"', "b/a\\303.js", "an escaped backslash followed by digits is a backslash and the digits, no octal byte"],
  ['"b/a\\\\\\303\\251.js"', "b/a\\é.js", "an escaped backslash, then an octal run, is both"],
  ['"b/\\303\\251\\303\\250.js"', "b/éè.js", "a run of octal bytes of two characters is read in one piece"],
  ['"b/s\\303\\251.js"', "b/sé.js", "octal bytes are read together as UTF-8"],
  ['"b/\\360\\237\\230\\200\\"y.js"', 'b/\u{1F600}"y.js', "four octal bytes make one character beyond the BMP"],
  ['"b/src/a b\\"x.js"\t', 'b/src/a b"x.js', "a quoted name with a space and the closing tab is read whole"],
  ['"unclosed', '"unclosed', "text that opens a quote and does not close it is left as it is"],
  ['"', '"', "a lone quote is left as it is"],
  ["", "", "nothing is nothing"],
]) { const got = gitPath(text); ok(got === want, what, `${JSON.stringify(text)} gave ${JSON.stringify(got)}`); }

console.log(`${count - failed} of ${count} passed`);
process.exit(failed ? 1 : 0);
