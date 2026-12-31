// The tests a pull request edits (tasks/test-strength.md, "A test taken out or weakened is said"; #307): in each test file
// it changes, the assertion lines removed or changed and the lines added that skip a case or run one alone.
// Read them from Git against the pull request's base (a merge commit's first parent, or
// where the checkout is a branch head, where it left the base branch), each file on its own and as text, whatever its attributes say. A test file is one the *shape check*'s config names under "tests",
// the manifest and the config read as the base holds them, so that a pull request does not set either for itself. It
// lists each such line for the reviewer, who rules on each. Where a file is left with fewer lines that assert than it
// had, or gains a skip, the pull request has made it weaker than it stood, and the description check
// (pr-description.mjs, beside this file) asks that the description name that file on its line LINE, with why; an
// assertion only changed, which may be made stricter, is listed and asks nothing. A line is matched by its pattern,
// and a line that only looks like one is listed too: the reviewer rules on it. An assertion spread over several lines
// is read by the line that holds its call alone. Git and Node's own modules.
// Last line: yes
// Done: Require a description to name each configured test file deleted, losing assertion lines or gaining a skip.
//
//   node core/scripts/weakened.mjs                 each line, by its file, against where HEAD left origin/main
//                                                  (with none, a merge commit against its first parent)
//   node core/scripts/weakened.mjs --base <ref>    against where HEAD left <ref>, a base other than origin/main
import { baseConfigOf } from "./shape-config.mjs";
import { where } from "./shape-files.mjs";
import { asText } from "./guards.mjs";
import { guard } from "./mend.mjs";
import { attributeArgs, attributeSourceAvailable, whole } from "./reading.mjs";
import { NOT_RUN } from "./not-run.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { andHidden } from "./hidden.mjs";
guardProcess();

export const LINE = "Tests changed:";
// A name or a line as it may be printed: a fork's pull request writes them, so no control, bidirectional or separating
// character of theirs reaches a log.
export const plain = text => asText(String(text ?? "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "?")); // (as text alone in a log; #1348)
// A line that asserts, in the test frameworks and languages the projects use: node's assert and the core's ok(),
// expect(...), xUnit's and NUnit's Assert, Python's assert and self.assert..., minitest's assert and refute, Rust's
// assert! macros, Go's t.Error and t.Fatal, testify's require., XCTest's XCTAssert, FluentAssertions' .Should().
export const ASSERT = /\b(?:assert\w*|expect|ok|equal|deepEqual|deepStrictEqual|strictEqual|notEqual|notStrictEqual|throws|doesNotThrow|rejects|Assert|CollectionAssert|StringAssert|XCTAssert\w*|self\.assert\w*)(?:\.\w+){0,4}\s*\(|\b(?:debug_)?assert(?:_eq|_ne)?!\s*\(|\brequire\.\w+\s*\(|\bt\.(?:Errorf?|Fatalf?|Fail|FailNow)\s*\(|^\s*(?:assert|refute)\w*\s+\S|\.Should\(\)|\.should\b/u;
// A line that skips a case, or runs one alone and so skips the rest: .skip, .todo and .only, xit, [Ignore] and
// Skip =, pytest's and unittest's skip, Go's t.Skip, Rust's #[ignore], JUnit's @Disabled, node:test's skip, todo or only option set to anything but false in a test call's options, or set true or to a reason on a line of its own,
// mocha's this.skip(). A string that opens "not run:" is read as one too (`skips`, below).
export const SKIP = /#\[ignore\b|\bpytest\.skip\s*\(|\b(?:it|test|describe|context|suite)\.(?:skip|todo|only)\b|\b(?:xit|xtest|xdescribe|xcontext|fit|fdescribe)\s*\(|\[(?:Ignore|Skip)\b|\bSkip\s*=|@pytest\.mark\.(?:skip|xfail)\w*|@unittest\.skip\w*|@(?:Disabled|Ignore)\b|\bt\.Skip\w*\s*\(|\b(?:it|test|describe|suite)\s*\((?:[^)]*[{,]|\s*(?:"[^"]*"|'[^']*'|`[^`]*`)\s*,\s*\{(?:[^}]*?,)?)\s*(?:skip|todo|only)\s*:(?!\s*false\b)|^\s*(?:skip|todo|only)\s*:\s*(?:true\b|["'`])|\bthis\.skip\s*\(/u;

// The longest line a pattern reads: a longer one is read by its first part, so that no line holds a check up.
const LONG = 1000;
// The mark a line skips a case by, as SKIP matches it, or null; the shape check reads it in each test's code too (the
// reader "skips", shape-survey.mjs).
export const skipOf = l => SKIP.exec(l.slice(0, LONG))?.[0] ?? null;
// A line that prints the mark of a case that did not run, the opening of a string (tasks/test-writing.md, "A test that did not
// run is counted as not run"; #2019, point 1), read as a skip is.
const SAID = new RegExp(`["'\`]${NOT_RUN}`, "u");

// Git gives this check fragments, including where no parser is installed. In .rs files also recognise
// the three macro delimiters and direct outer and inner ignore attributes. Allow Rust whitespace and
// ordinary inline block comments between tokens. Nested comments, split marks and cfg_attr need review.
const RUST_ASSERT = /(?<!\p{XID_Continue})(?:debug_)?assert(?:_eq|_ne|_matches)?\p{Pattern_White_Space}*!\p{Pattern_White_Space}*[([{]/u;
const RUST_IGNORE = /#\p{Pattern_White_Space}*(?:!\p{Pattern_White_Space}*)?\[\p{Pattern_White_Space}*(?:r#)?ignore(?!\p{XID_Continue})/u;
function rustMark(text, pattern) {
  if (pattern.test(text)) return true;
  if (!text.includes("/*")) return false;
  // Pair each close with the nearest opener. An earlier opener may be part of a string.
  let open = -1, start = 0, spaced = "";
  for (const mark of text.matchAll(/\/\*|\*\//gu)) {
    if (mark[0] === "/*") open = mark.index;
    else if (open >= 0) {
      spaced += text.slice(start, open) + " ";
      start = mark.index + 2;
      open = -1;
    }
  }
  return pattern.test(spaced + text.slice(start));
}

// What a diff (git diff -U0) does to the tests: [{ file, asserts, skips, weaker, deleted? }], `asserts` the lines that
// assert it takes out or changes, `skips` the lines that skip it adds, `weaker` where the file is deleted, left with
// fewer lines that assert, or gains a skip; a file named only where it is deleted or holds one of them.
export function weakened(diff, literalFile = null) {
  const files = [];
  let at = null;
  for (const line of String(diff ?? "").split("\n")) {
    // (a file's name from its header, "diff --git a/<it> b/<it>" with no rename, so a file deleted is named too)
    // (a name git quotes is no header this reads by its name: testsChanged() gives each file its name from git's list)
    if (line.startsWith("diff --git ")) {
      const file = literalFile ?? /^diff --git a\/(.+?) b\/(.+)$/u.exec(line)?.[2] ?? null;
      at = { file, gone: [], added: [], deleted: false, body: false };
      files.push(at);
      continue;
    }
    if (!at || /^(?:---|\+\+\+) /u.test(line)) continue;
    // (a file the pull request deletes is weaker whatever it held: a test with no line a pattern reads tests all the same)
    if (!at.body && /^deleted file mode /u.test(line)) { at.deleted = true; continue; }
    if (line.startsWith("@@")) { at.body = true; continue; }
    if (line.startsWith("-")) at.gone.push(line.slice(1));
    else if (line.startsWith("+")) at.added.push(line.slice(1));
  }
  return files.map(f => {
    const rust = f.file?.slice(-3).toLowerCase() === ".rs";
    const asserts = line => {
      const text = line.slice(0, LONG);
      return ASSERT.test(text) || (rust && rustMark(text, RUST_ASSERT));
    };
    const skips = line => {
      const text = line.slice(0, LONG);
      return skipOf(text) !== null || SAID.test(text) || (rust && rustMark(text, RUST_IGNORE));
    };
    // (a line taken out and added again as it was, moved, is neither: each added once cancels one taken out, and no more)
    const unmatched = (lines, against) => { const left = new Map(); for (const l of against) left.set(l.trim(), (left.get(l.trim()) ?? 0) + 1); return lines.filter(l => { const n = left.get(l.trim()) ?? 0; if (n) left.set(l.trim(), n - 1); return !n; }); };
    const out = unmatched(f.gone, f.added).filter(asserts), skipped = unmatched(f.added, f.gone).filter(skips);
    const fewer = f.gone.filter(asserts).length > f.added.filter(asserts).length;
    return { file: f.file, asserts: out, skips: skipped, weaker: f.deleted || fewer || skipped.length > 0, ...(f.deleted ? { deleted: true } : {}) };
  }).filter(f => f.deleted || f.asserts.length || f.skips.length);
}

// The mend where the description does not name, on its line LINE (that line and the lines right after it, to the next
// blank line), each file `found` lists as weaker; null where it does, or where none is.
export function changedMend(body, found, list = "node core/scripts/weakened.mjs") {
  found = found.filter(f => f.weaker);
  if (!found.length) return null;
  const lines = String(body ?? "").split(/\r\n|\r|\n/u), start = lines.findIndex(l => l.replace(/^[\s>*_-]+/u, "").startsWith(LINE));
  let said = "";
  if (start >= 0) for (let i = start; i < lines.length && (i === start || lines[i].trim()); i++) said += `${lines[i]}\n`;
  const unnamed = found.filter(f => !said.includes(`\`${f.file}\``));
  if (!unnamed.length) return null;
  return own`the description does not name, on its line "${LINE}", each test file this pull request deletes, leaves with fewer lines that assert, or skips a case in: ${unnamed.map(f => `\`${plain(f.file)}\` (${[f.deleted && "deleted", f.asserts.length && `${f.asserts.length} assertion line${f.asserts.length === 1 ? "" : "s"} taken out or changed`, f.skips.length && `${f.skips.length} skip${f.skips.length === 1 ? "" : "s"} added`].filter(Boolean).join(", ")})`).join(", ")}. Mend: add the line "${LINE}" naming each file in backticks with why (the case proved nothing, the assertion was made stricter, the case moved), so that the reviewer rules on each; ${list} lists the lines`;
}

// (git's output, or null where git ends saying it holds no such thing; a read that did not finish throws, with its mend:
// whole(), reading.mjs)
export const gitIn = dir => (...args) => whole(gitSync(args, { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 }));

// The commit the checkout at `dir` is read against: where HEAD left `ref`, origin/main where none is given, so that a
// branch head, one that merged its base in among them, is read whole and its base's lines are not; where that cannot
// be read and no `ref` was given, a merge commit's first parent, which is the base in a checkout of a pull request's
// merge. Null where none can be read.
export function baseOf(dir = ".", ref = null) {
  if (ref !== null && (typeof ref !== "string" || !ref || ref.startsWith("-"))) return null; // (no option reaches git as a ref)
  const git = gitIn(dir), left = git("merge-base", "HEAD", ref ?? "origin/main")?.trim();
  if (left || ref) return left || null;
  return git("rev-parse", "-q", "--verify", "HEAD^2^{commit}") !== null ? git("rev-parse", "HEAD^1")?.trim() || null : null;
}

// The shape reader may default a malformed declaration to [] without schema validation.
// Only an omitted or genuinely empty list is evidence that no tests were named.
export function testConfig(text, at, read = baseConfigOf) {
  try {
    const raw = JSON.parse(text), config = read(raw, at);
    if (raw.tests !== undefined && (!Array.isArray(raw.tests) || raw.tests.length !== config.tests.length)) return null;
    return config;
  } catch { return null; }
}

// The *shape check*'s config at the commit `base` of the checkout at `dir`; null where it
// cannot be read (no base, no manifest or config there, or one the check would refuse).
export function configAt(dir = ".", base = "HEAD^1") {
  if (typeof base !== "string" || !base || base.startsWith("-")) return null;
  const git = gitIn(dir);
  // (the core's AGENTS.md with its part in the hidden place at the base, hidden.mjs)
  const manifest = git("show", `${base}:core-manifest.md`) ?? andHidden(dir, "AGENTS.md", git("show", `${base}:AGENTS.md`), f => git("show", `${base}:${f}`));
  if (manifest === null) return null;
  const at = where(manifest), text = git("show", `${base}:${at}`);
  if (text === null) return null;
  return testConfig(text, at);
}

// The test files, as the *shape check*'s config at the commit `base` names them, that the pull request in the checkout
// at `dir` changes against `base`, by their names; with `kept`, only those still there, a deleted one left out; null where
// it cannot be read (no base, no config at the base, or one that names no tests).
export function testFiles(dir = ".", base = "HEAD^1", { kept = false, config = configAt(dir, base) } = {}) {
  const tests = config?.tests ?? [];
  if (!tests.length) return null;
  const attrs = attributeArgs(tests, base);
  if (!attributeSourceAvailable(dir, attrs)) return null;
  const git = gitIn(dir);
  // (each file by its name, read whole from git's list and given back as a literal path, so that no name git would
  // quote, and no attribute a pull request sets, keeps a line from its own file)
  const names = git(...attrs, "diff", "--name-only", "-z", "--no-renames", ...(kept ? ["--diff-filter=d"] : []), base, "HEAD", "--", ...tests);
  return names === null ? null : names.split("\0").filter(Boolean);
}

// What the pull request in the checkout at `dir` does to its tests against the commit `base`, as weakened() gives it;
// null where it cannot be read, as testFiles() says.
export function testsChanged(dir = ".", base = "HEAD^1", config = configAt(dir, base)) {
  const names = testFiles(dir, base, { config });
  if (names === null) return null;
  const git = gitIn(dir), found = [];
  for (const file of names) {
    const diff = git("diff", "-U0", "--text", "--no-renames", "--no-ext-diff", "--no-textconv", "--no-color", base, "HEAD", "--", `:(literal)${file}`);
    if (diff === null) return null;
    found.push(...weakened(diff, file));
  }
  return found;
}

if (guard(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf("--base"), eq = args.find(a => a.startsWith("--base="));
  const ref = eq !== undefined ? eq.slice("--base=".length) : at >= 0 ? args[at + 1] : null;
  const known = args.filter(a => a === "--base" || a.startsWith("--base=")).length <= 1 && args.every((a, i) => a === "--base" || a.startsWith("--base=") || (i === at + 1 && at >= 0));
  if (!known || ((at >= 0 || eq !== undefined) && (!ref || ref.startsWith("-")))) { console.log("Usage: node core/scripts/weakened.mjs [--base <ref>]"); process.exit(2); }
  const base = baseOf(".", ref), found = testsChanged(".", base);
  if (found === null) console.log(`Not read: ${base ? "the base holds no shape check config naming the tests, or the change could not be read against it" : `no base could be read${ref ? ` from ${plain(ref)}` : ": name it with --base <ref>"}`}.`);
  else if (!found.length) console.log("No test file of this pull request's has an assertion taken out or changed, or a case skipped.");
  else for (const f of found) {
    console.log(`${plain(f.file)}${f.weaker ? " (weaker than it stood: the description names it on its line \"" + LINE + "\")" : ""}:`);
    for (const l of f.asserts) console.log(`  out or changed: ${plain(l.trim().slice(0, 160))}`);
    for (const l of f.skips) console.log(`  skip added: ${plain(l.trim().slice(0, 160))}`);
  }
}
