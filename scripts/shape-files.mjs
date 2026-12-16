// The shape check's reading of the project's files: what git lists, what it holds, read through no link, and the manifest's word on the check (shape.mjs, beside this file; #884).
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { isCode, isPackageFile, PACKAGE_FILES } from "./shape-readers.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { RETRIED } from "./removal-retries.mjs";
import { inProject } from "./guards.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { KIT, refuse } from "./shape-config.mjs";
import { SAFE, guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { copyAside, underCopy } from "./core-path.mjs";
guardProcess();

// ---- the project's files ----

export const git = (args, opts = {}) => gitExec([...SAFE, ...args], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "ignore"], ...opts });
export const tolerant = read => { try { return read(); } catch { return null; } }; // (what the base cannot be read by holds nothing there)
const lsFiles = (specs, root) => (specs.length ? git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...specs], { cwd: root }).split("\0").filter(Boolean) : []);
// The files of the config's "code" and "tests" are the project's own alone: none in the copy of the core at `root`, which
// is never its code nor its tests (tasks/code-shape.md), whatever the config's pathspecs reach (#2310). Left out of what
// git lists, not added to the pathspecs as ":!core/": git 2.43 lists nothing for an exclusion beside pathspecs that
// share a folder ("tests/"). Nothing is left out in the core's own repository, which holds no copy.
export const outsideCopy = (files, root = ".", copy = copyAside(root)) => files.filter(f => !underCopy(f, copy));
const ownListed = (specs, root, copy) => outsideCopy(lsFiles(specs, root), root, copy);
const readable = f => isCode(f) || isPackageFile(f);
// A file the check reads in the working folder: a regular file on disk, never a link or a folder (a submodule, a nested
// repository), nor one under a folder that is a link, as standing() reads it: git elsewhere lists a linked folder as
// the link alone, but git for Windows takes a junction for a folder and lists what lies under it (#2041). `folders`
// keeps what each folder on the way was found to be, for one listing.
const onDisk = (f, root, folders) => {
  const parts = f.split("/");
  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join("/");
    if (!folders.has(dir)) folders.set(dir, (() => { try { const s = fs.lstatSync(path.join(root, dir)); return s.isDirectory() && !s.isSymbolicLink(); } catch { return null; } })());
    if (!folders.get(dir)) return folders.get(dir);
  }
  try { return fs.lstatSync(path.join(root, f)).isFile(); } catch { return null; }
};
// (the test of each file of one listing, sharing what it found of their folders)
const onDiskIn = root => { const folders = new Map(); return f => onDisk(f, root, folders); };
// The files of code its readers know that the check reads under the config's "code" and "tests", in the working folder
// (read-nothing.mjs counts them, so that the two lists cannot drift; #459).
export const codeListed = (config, root = ".") => ownListed([...config.code, ...config.tests], root).filter(isCode).filter(onDiskIn(root));
// The files under the config's "tests" alone, of any kind, in the working folder (read-nothing.mjs, of the run of a
// bug's test on its base: bug-fails-first.mjs, readsNone).
export const testsListed = (config, root = ".") => ownListed(config.tests, root).filter(onDiskIn(root));

// The most bytes of a file the check reads, its config, its baseline and each file of code or packages (a lock file may
// run to megabytes): the 64 MB of a file the steps read (SECURITY.md, rule 5); one past it in the working folder is refused.
export const BOUND = 64 * MIB;

// The project's files as they stand in the working folder, never through a link. Keep the first path git
// lists that cannot be inspected: a replay must not take a sparse checkout for a deletion in the change.
// The selector supplies the copy path from the same manifest it used to choose the config.
export function standing(config, root = ".", copy = copyAside(root)) {
  const texts = {}, onDiskHere = onDiskIn(root);
  let missing = null;
  for (const f of new Set([...ownListed([...config.code, ...config.tests], root, copy), ...ownListed(PACKAGE_FILES, root, copy)].filter(readable))) {
    const present = onDiskHere(f);
    if (present === null) missing ??= f;
    if (!present) continue; // (listed, not on disk, a link, or under one)
    const text = ownText(path.join(root, f), { root, bound: BOUND, linked: false });
    if (text === null) refuse(`${f} stands and is not read: it is past ${BOUND / MIB} MB, or no file of the project's own, so what it holds would not be counted`, `split it into files under ${BOUND / MIB} MB, each a file of the project's own, or take it out of the config's code and tests`);
    texts[f] = text;
  }
  // A runner can discover tests in languages the readers do not parse.
  const tests = new Set(ownListed(config.tests, root, copy));
  for (const f of tests) if (!Object.hasOwn(texts, f) && onDiskHere(f) === null) missing ??= f;
  return { texts, tests, missing };
}

// The same files as a commit holds them, read through an index of its own, so that the pathspecs mean what they mean
// in the working folder; a link and a submodule are passed over.
export function standingAt(commit, config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shape-")), env = { ...process.env, GIT_INDEX_FILE: path.join(dir, "index") };
  try {
    git(["read-tree", commit], { env });
    const aFile = m => m && m[1] !== "120000" && m[1] !== "160000" && !m[3].includes("\n");
    const staged = specs => (specs.length ? git(["ls-files", "-z", "--stage", "--", ...specs], { env }).split("\0").map(l => /^(\d+) ([0-9a-f]+) \d\t([\s\S]+)$/u.exec(l)).filter(aFile) : []);
    const copy = copyAside(), ownStaged = specs => staged(specs).filter(m => !underCopy(m[3], copy));
    const wanted = new Map([...ownStaged([...config.code, ...config.tests]), ...ownStaged(PACKAGE_FILES)].filter(m => readable(m[3])).map(m => [m[3], m[2]]));
    const out = gitExec([...SAFE, "cat-file", "--batch"], { input: `${[...wanted.values()].join("\n")}\n`, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "ignore"] });
    const texts = {};
    let at = 0;
    for (const file of wanted.keys()) {
      const end = out.indexOf(10, at), bytes = Number(out.subarray(at, end).toString().split(" ")[2]);
      texts[file] = out.subarray(end + 1, end + 1 + bytes).toString("utf8");
      at = end + 1 + bytes + 1;
    }
    return { texts, tests: new Set(ownStaged(config.tests).map(m => m[3])) };
  } finally { fs.rmSync(dir, { recursive: true, force: true, ...RETRIED }); }
}

// A config or a baseline is read and written only as a file of the project's own: never through a link, at the file
// or at a folder on its way, which could lead outside the project (floor rule 13).
export function notLinked(file, root = ".") {
  if (!inProject(file)) refuse(`${file} lies outside the project`, "name it by its path from the project's root, with no \"..\" that leads above it: the check reads and writes only the project's own files");
  const parts = file.split("/");
  for (let i = 1; i <= parts.length; i++) {
    const found = tolerant(() => fs.lstatSync(path.join(root, ...parts.slice(0, i))));
    if (found?.isSymbolicLink()) refuse(`${file} is reached through a link (${parts.slice(0, i).join("/")})`, "make it a plain file of the project's own, inside the project: the check reads and writes through no link");
  }
  return path.join(root, file);
}

// The config the manifest's *shape check* row names: its first path to a .json file, in backticks; in a row that says
// `none`, the one after "config" that ends the reason (configTail), which offBy takes off it, so that the config's
// other readers keep reading it while the check is off and a path the reason quotes is not taken for it. Else the kit's.
export const rowNames = manifest => {
  const token = rowToken(manifest, "*shape check*");
  if (token?.said === "none") return /^[\w./-]+\.json$/u.exec(configTail(token.reason)?.path ?? "")?.[0] ?? null;
  const row = /^.*\*shape check\*.*$/mu.exec(String(manifest ?? ""))?.[0] ?? "";
  return /`([\w./-]+\.json)`/u.exec(row)?.[1] ?? null;
};
export const where = manifest => rowNames(manifest) ?? KIT;

// What a project's own scan does about the baseline at `baseline`, whose entries name the project's files by path, where
// that scan counts a path named in its tracked text as a use of that code and fails on it (#1289): the core cannot know
// a project's own scans, so `--first` and the step's writer say it.
export const scanMend = baseline => `where a scan of the project's own that counts a path named in its tracked text as a use of that code (an unused-code or reference check) fails on \`${baseline}\`, which names the project's files by path, have the scan leave \`${baseline}\` out, as a file the shape check writes, and never take out an entry of the scan's own list for it`;
// Printed where `--first` or `--write` wrote a path into the baseline that it did not name before.
export const noteScan = baseline => console.log(own`note ${baseline} names the project's files by path. Mend: ${scanMend(baseline)}`);

// A manifest row's first text in backticks after its name `label`: { said } (trimmed) and { reason }, where `said` is
// `none`, what follows that token as it stands (padded or not), "" where it holds no letter or digit, which gives no
// reason; null where the row or the token is not there. The rows *shape check* and *mutation tool* (strength.mjs) read
// it so.
export function rowToken(text, label) {
  const row = String(text ?? "").split(/\r?\n/u).find(l => l.includes(label));
  if (row === undefined) return null;
  const rest = row.slice(row.indexOf(label) + label.length), token = /`([^`]*)`/u.exec(rest);
  if (!token) return null;
  const after = trimTail(rest.slice(token.index + token[0].length).replace(/^[\s:|,;-]+/u, ""));
  return { said: token[1].trim(), reason: /[\p{L}\p{N}]/u.test(after) ? after : "" };
}

// `text` with its trailing spaces and table bars taken off, in one pass from its end (a pattern anchored at the end
// alone would try each start in turn).
const trimTail = text => {
  let end = text.length;
  while (end > 0 && /[\s|]/u.test(text[end - 1])) end -= 1;
  return text.slice(0, end);
};

// Whether the manifest's *shape check* row turns the check off (tasks/code-shape.md, "Only the owner turns the shape
// check off"; #1107, point 3): the reason given after a `none` that is the row's first text in backticks, "" where it
// gives none, which turns nothing off; null where the row says no `none`.
export function offBy(manifest) {
  const token = rowToken(manifest, "*shape check*");
  if (token?.said !== "none") return null;
  const reason = withoutConfig(token.reason);
  return /[\p{L}\p{N}]/u.test(reason) ? reason : "";
}

// The config's path a `none` row's reason ends with (`; config \`<path>\``): { path, before }, the reason before it
// with the separators between taken off, which is all of the reason; null where it ends with none. Found from the end,
// in one pass (a pattern that started at each place would not), and read so by rowNames and offBy alike.
const configTail = reason => {
  const at = reason.lastIndexOf("config `"), tail = /^config `([^`]*)`$/u.exec(reason.slice(at));
  if (at < 0 || /\w/u.test(reason[at - 1] ?? "") || !tail) return null;
  let end = at;
  while (end > 0 && /[\s;,]/u.test(reason[end - 1])) end -= 1;
  return { path: tail[1], before: reason.slice(0, end) };
};
const withoutConfig = reason => configTail(reason)?.before ?? reason;
