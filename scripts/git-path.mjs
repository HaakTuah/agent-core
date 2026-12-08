// A path as git writes it in a diff's header: in double quotes with C-style escapes where it holds a double quote, a
// backslash or a control character (a byte beyond ASCII as three octal digits, unless core.quotePath=false keeps it
// plain), and ended by a tab where it holds a space. Its quotes and escapes undone, so the name is the file's own.
// (scripts/tool-hooks.mjs holds a like function of its own, as a protected file whose change takes two security reviews:
// #2304 moves it and the readers of general.mjs and model-check.mjs here.)
const ESCAPES = { a: "\x07", b: "\b", t: "\t", n: "\n", v: "\v", f: "\f", r: "\r" };

export function gitPath(text) {
  const name = text.replace(/\t$/u, "");
  if (!/^".*"$/su.test(name)) return name;
  return name.slice(1, -1).replace(/(?:\\[0-7]{3})+|\\(.)/gsu, (all, c) => c === undefined
    ? Buffer.from(all.split("\\").slice(1).map(o => parseInt(o, 8))).toString("utf8") : ESCAPES[c] ?? c);
}
