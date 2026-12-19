// Fails a key that stands twice in one object of a JSON file the core reads (#1367): JSON.parse keeps the last and drops
// the first without a word, so a list such as .github/sizes.json reads as two marks while one counts and no one can tell
// which. Every tracked file ending .json is read, but the dated records whose words stay as written (archive/, words/;
// the lists of reports/, which scripts read, are read), lock files, which a tool writes,
// and a link, which may point out of the repository; a file that is no JSON is left to the readers of it.
//
// Its cases and a run over the tracked files are in tests/parse-errors-test.mjs.
//
//   node scripts/json-keys.mjs [<file> ...]     (no file: those git tracks)
import fs from "node:fs";
import path from "node:path";
import { oneLine, visible } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { started } from "./started.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { duplicateKeys } from "./json-keys-read.mjs";
guardProcess();

export { duplicateKeys };

const SKIP = ["archive/", "words/"];
const LOCKS = /(^|\/)(package-lock|npm-shrinkwrap)\.json$/u;

// Keys and error codes stay short. A file name must still identify the file, including beyond 80 characters.
const clip = text => (text.length > 80 ? `${text.slice(0, 80)}...` : text).replace(/[^\x20-\x7e]/gu, "?");
const shownName = name => visible(oneLine(name));

// Of `files`, paths from `root`, those the check reads: no dated record, lock file or link.
export function toRead(root, files) {
  return files.filter(f => f && !SKIP.some(s => f.startsWith(s)) && !LOCKS.test(f))
    .filter(f => { try { return !fs.lstatSync(path.join(root, f)).isSymbolicLink(); } catch { return false; } });
}

// The JSON files git tracks under `root` that the check reads, their paths from `root`.
export function trackedJson(root = process.cwd()) {
  return toRead(root, gitExec(["ls-files", "-z", "*.json"], { cwd: root, encoding: "utf8" }).split("\0"));
}

// What a file's duplicates say, one failure each, in the form of scripts/mend.mjs.
export function failuresOf(file, text) {
  const name = shownName(file);
  return duplicateKeys(text).map(d => own`FAIL ${name} holds the key "${clip(d.key)}" twice in one object, at lines ${d.first} and ${d.again}, and JSON.parse keeps only the last. Mend: keep the key once, with the value meant, and take the other out; where the two differ, keep the one the readers use now (the last)`);
}

// The top folder of the git repository `cwd` is in, or null where it is in none.
function repoRoot(cwd = process.cwd()) {
  try { return gitExec(["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}
const outside = dir => own`FAIL ${shownName(path.basename(dir) || ".")} is in no git repository, so no tracked JSON file could be read. Mend: run the check from inside the repository, or name the files to read`;

// The files of `files` that stand, read from `root` (a path that is absolute stays itself) and named from it, or by
// their own name where they lie outside it, so that no failure prints a folder above it (floor rule 1), and what their
// duplicates say; a folder named, or a file that cannot be read, is told with its mend.
export const folder = name => own`FAIL ${shownName(name)} is a folder, not a JSON file. Mend: name the JSON files in it, or run the check with no names to read every tracked one`;
export const unreadable = (name, e) => own`FAIL ${shownName(name)} could not be read (${clip(String(e?.code ?? "error"))}). Mend: make the file readable, or leave it out of the names given`;
// (a project's own data may be a large JSON file: read up to 64 MB, past which it is said unreadable)
const JSON_MAX = 64 * MIB;
export function check(root, files) {
  const names = new Map();
  const entries = files.map(f => {
    const at = path.resolve(root, f), from = path.relative(root, at);
    const outside = from === ".." || from.startsWith(".." + path.sep) || path.isAbsolute(from);
    const name = outside ? path.basename(at) : from.split(path.sep).join("/") || path.basename(at) || ".";
    const shown = shownName(name);
    names.set(shown, (names.get(shown) ?? 0) + 1);
    return { at, outside, name, shown };
  });
  let read = 0;
  const failures = entries.flatMap(({ at, outside, name, shown }, index) => {
    // The argument position distinguishes the same displayed name without showing its outside directory.
    const label = outside && names.get(shown) > 1 ? `${name} (argument ${index + 1})` : name;
    let text;
    // (read inside `root`, or, named outside it, inside its own folder)
    try { text = readOwn(at, { root: outside ? path.dirname(at) : root, bound: JSON_MAX }); } catch (e) {
      if (e?.code === "ENOENT") return [];
      // (a path whose kind cannot be told, a link that loops among them, is unreadable, never a stack)
      const isFolder = (() => { try { return fs.statSync(at, { throwIfNoEntry: false })?.isDirectory(); } catch { return false; } })();
      return [isFolder ? folder(label) : unreadable(label, e)];
    }
    read++;
    return failuresOf(label, text);
  });
  return { read, failures };
}

if (started(import.meta.url)) {
  const named = process.argv.slice(2), root = named.length ? process.cwd() : repoRoot();
  if (root === null) { console.error(outside(process.cwd())); process.exit(1); }
  const { read, failures } = check(root, named.length ? named : trackedJson(root));
  for (const line of failures) console.error(line);
  if (failures.length) process.exit(1);
  console.log(`ok   ${read} JSON files hold no key twice in one object`);
}
