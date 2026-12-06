// The files a file of code reaches by listing a folder (#1361, point 25), for the selection's links (select-reach.mjs): a test
// that reads the files of a folder it lists (`fs.readdirSync(path.join(ROOT, "game"))`, `glob("tools/rules/*.js")`,
// `os.listdir("data")`) names none of them, so their names alone never tie it to them. Where a file holds a call of
// LISTS below, it reaches every file under each folder a string of it names whole: by its path from the root or from
// the file's own folder, `..` resolved, or by the last parts of its path ("layout" for tools/layout); a pattern by its
// part before its first wildcard; the literal pieces of a template literal or a Python f-string each as a string of
// its own. The root counts where a call is handed `.`, `./` or a pattern that starts with a wildcard; the file's own
// folder where a line that lists names its own place (`__dirname`, `import.meta.dirname` or `.url`, `__file__`), or
// where a call is handed alone a variable assigned from it (`here = path.dirname(fileURLToPath(import.meta.url))`, then
// `readdirSync(here)`), or from it joined with `..` alone (`ROOT = path.join(__dirname, "..")`, then
// `readdirSync(ROOT)`; #1494; a climb its strings do not show, `.parent.parent` or `dirname(dirname(…))`, also through a variable, stands for the root), so a variable the file only names its place with reaches nothing; a folder the file lies
// in, the root among them, only where the line that lists names it or is handed such a variable. It names more, never less: a string
// that only shares a folder's name ties the file to that folder all the same. What it cannot tell (a folder built from
// no string the file holds, a call not in LISTS, a string longer than twice the longest path, read as naming none) the
// test's builder names under "select.whole" (tasks/tests.md). Node's own modules alone.
import path from "node:path";

// A call that lists a folder, in JavaScript, TypeScript or Python.
const LISTS =
  /(?<![\w$])(?:readdirSync|readdir|opendirSync|opendir|globSync|glob|globby|fastGlob|fg|(?:glob|globby|fastGlob|fg)\.sync|listdir|scandir|iterdir|rglob|walk)\s*\(/u;
// A string of the file: its text between quotes, on one line, and before it a Python f-string's prefix, if any.
const STRING = /((?<![\w$])(?:[rR]?[fF]|[fF][rR]))?(["'`])((?:(?!\2)[^\\\n]|\\.)*)\2/gu;
// The root, where a call is handed it first: `.` or `./`, or a pattern with nothing before its first wildcard
// (`walk(".")`, `glob("**/*.js")`), a string's own methods aside (`parts.join(".")`).
const ROOT =
  /(?<![\w$])(?!(?:join|split|indexOf|lastIndexOf|includes|startsWith|endsWith|replace|replaceAll|search|match|matchAll|concat|padStart|padEnd|trim|at|test|exec|push|has|get|set|add|log)\s*\()[A-Za-z_$][\w$]*\s*\(\s*(["'`])(?:\.\/?|\*[^"'`$\n]*)\1/u;
// The file's own place.
const OWN = /(?<![\w$])(?:__dirname|__file__|import\.meta\.(?:dirname|url))(?![\w$])/u;
// A variable's assignment, a line that opens with it (its name, then what it is given), and a string that only climbs
// (`..`, `../..`): anchored, so that a line of many names and colons is read once from its start.
const ASSIGN =
  /^\s*(?:(?:const|let|var|export)\s+)*([A-Za-z_$][\w$]*)\s*(?::[^=\n]*)?=(?![=>])\s*(?!\s)(.*)$/u;
// A call that lists, handed a name first: `readdirSync(here, …)`.
const HANDED = new RegExp(`${LISTS.source}\\s*([A-Za-z_$][\\w$]*)\\s*[,)]`, "gu");
const CLIMB = /^\.\.(?:\/\.\.)*\/?$/u;

// Cut `s` at each piece of code between `open` and `}`: one scan, each `}` looked for once from its opening, so a
// string of many openings and no `}` never takes time in step with its square.
function cut(s, open) {
  const pieces = [];
  let at = 0;
  for (;;) {
    const from = s.indexOf(open, at),
      to = from < 0 ? -1 : s.indexOf("}", from + open.length);
    if (to < 0) return [...pieces, s.slice(at)];
    pieces.push(s.slice(at, from));
    at = to + 1;
  }
}

/** Of `files`, the folders they lie in, for `listed`: { by, under, pace }, `by` each folder by its last part, `under`
 *  each folder's files at any depth. `pace` is asked for each folder and each file, and again by `listed`, so a path of
 *  many folders runs the whole suite at the budget (SECURITY.md, rule 5): a folder named by its last parts is matched
 *  where it is looked up, not each tail held, which took time in step with the cube of a path's depth. */
export function folders(files, pace = () => {}) {
  const by = new Map(),
    under = new Map();
  let long = 0;
  for (const f of files) {
    pace();
    long = Math.max(long, f.length);
    const parts = f.split("/");
    let dir = "";
    for (let k = 1; k < parts.length; k++) {
      dir = k === 1 ? parts[0] : `${dir}/${parts[k - 1]}`;
      if (!under.has(dir)) {
        pace();
        under.set(dir, []);
        if (!by.has(parts[k - 1])) by.set(parts[k - 1], []);
        by.get(parts[k - 1]).push(dir);
      }
      under.get(dir).push(f);
    }
  }
  under.set(".", [...files]);
  return { by, under, pace, long };
}

/** The files `file`, of the text `text` (its comments out), reaches by listing a folder, given `folders`' answer. */
export function listed(file, text, { by, under, pace = () => {}, long = 0 }) {
  const out = new Set(),
    all = text.split("\n"),
    lines = all.filter((l) => LISTS.test(l));
  if (!lines.length) return out;
  // (each folder named is taken once, however many strings name it; a piece of a string longer than any path can name,
  // past twice the longest and 64 more for `..` and `./`, names none, so resolving it never takes time in step with its
  // square; a template's `${…}` code is not held to it, only the literal pieces)
  const own = path.posix.dirname(file),
    dirs = new Set(),
    most = 2 * long + 64;
  if (lines.some((l) => OWN.test(l))) dirs.add(own);
  if (ROOT.test(text)) dirs.add(".");
  const here = places(all, own, pace);
  for (const line of lines)
    for (const [, name] of line.matchAll(HANDED)) {
      pace();
      if (here.has(name)) dirs.add(here.get(name));
    }
  for (const dir of strung(all, own, most, by, under, pace)) dirs.add(dir);
  for (const dir of dirs) {
    pace();
    for (const f of under.get(dir) ?? []) if (f !== file) out.add(f);
  }
  return out;
}

// The folders the strings of `all` name, each template's or f-string's literal piece as a string of its own and held to `most`.
function strung(all, own, most, by, under, pace) {
  const dirs = new Set();
  for (const line of all)
    for (const [, f, q, s] of line.matchAll(STRING)) {
      pace();
      const pieces = q === "`" ? cut(s, "${") : f ? cut(s, "{") : [s];
      for (const piece of pieces)
        if (piece.length <= most)
          for (const dir of named(piece, line, own, by, under, pace)) dirs.add(dir);
    }
  return dirs;
}

// The variables of `all`, the file's lines, assigned from the file's own place or from another such variable and only
// climbed from with `..`, each with the folder it holds (none that climbs out of the repository): name -> folder.
function places(all, own, pace) {
  const here = new Map();
  for (const line of all) {
    const [, name, rhs] = line.match(ASSIGN) ?? [];
    if (!name) continue;
    pace();
    const strings = [...rhs.matchAll(STRING)].map((m) => m[3]);
    let dir = OWN.test(rhs)
      ? own
      : [...rhs.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/gu)]
          .map(([n]) => here.get(n))
          .find((d) => d !== undefined);
    if (dir === undefined) continue;
    // (a climb the strings do not show, `.parent.parent`, `.parents[1]` or `dirname(dirname(…))`, is not followed, whether from the place itself
    // or from a variable: the root, which holds every folder above, stands for it)
    const climbs = rhs.match(/\.parents?(?![\w$])|(?<![\w$])dirname\s*\(/gu)?.length ?? 0;
    if (climbs > (OWN.test(rhs) && /__file__|import\.meta\.url/u.test(rhs) ? 1 : 0)) {
      here.set(name, ".");
      continue;
    }
    for (const s of strings)
      dir = CLIMB.test(s) && dir !== undefined ? path.posix.join(dir, s) : undefined;
    if (dir !== undefined && dir !== ".." && !dir.startsWith("../")) here.set(name, dir);
  }
  return here;
}

// The folders a string `s` of `line`, in a file of the folder `own`, names: by its path from the root or from `own`, or
// by its last parts. A pattern names the folder before its first wildcard.
function named(s, line, own, by, under, pace) {
  const wild = s.search(/[*?[{]/u),
    plain = wild < 0 ? s : s.slice(0, wild).replace(/(?<![^/])[^/]*$/u, "");
  const name = path.posix
    .normalize(plain || ".")
    .replace(/^(?:\.\/|\/)+/u, "")
    .replace(/(?<!\/)\/+$/u, "");
  const near = path.posix.join(own, name);
  if (name === ".." || name.startsWith("../")) {
    // (a folder the file lies in, the root among them, counts only where the line lists: `ROOT = join(__dirname, "..")` names no folder it lists)
    const holds = near === "." || own.startsWith(`${near}/`);
    return near !== ".." && !near.startsWith("../") && (!holds || LISTS.test(line)) ? [near] : [];
  }
  if (!name || name === ".") return [];
  const last = name.slice(name.lastIndexOf("/") + 1),
    tails = (by.get(last) ?? []).filter((d) => {
      pace();
      return d === name || d.endsWith(`/${name}`);
    });
  return [...tails, ...(under.has(near) ? [near] : [])];
}
