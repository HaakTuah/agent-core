// The shape check's reading of the project's files: what git lists, what it holds, read through no link, and the manifest's word on the check (shape.mjs, beside this file; #884).
// Last line: yes
// Done: Refuse a failed working tree listing or one with any diagnostic before using its paths.
// Moved word for word out of shape.mjs, with nothing changed (#884); its other parts are shape-config.mjs, shape-baseline.mjs,
// shape-survey.mjs, shape-files.mjs and shape-verdict.mjs.

import { measured, isRust, isPackageFile, PACKAGE_FILES } from "./shape-readers.mjs";
import { isUtf8 } from "node:buffer";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { RETRIED } from "./removal-retries.mjs";
import { inProject } from "./guards.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { refuse } from "./shape-config.mjs";
export { offBy, rowNames, where } from "./reading.mjs";
import { SAFE, guardProcess } from "./revision.mjs";
import { defaultPathspecs, gitExec, gitSync } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
import { copyAside, underCopy } from "./core-path.mjs";
guardProcess();

// ---- the project's files ----

// A restricted host can refuse even an unused synchronous input pipe (#3102).
export const git = (args, opts) => gitExec([...SAFE, ...args], {
  encoding: "utf8", maxBuffer: 1 << 28, stdio: [opts?.input === undefined ? "ignore" : "pipe", "pipe", "ignore"], ...opts,
});
export const tolerant = read => { try { return read(); } catch { return null; } }; // (what the base cannot be read by holds nothing there)
// Selection, extra trials and setup keep their larger listing allowance.
export const LARGE_LIST = 256 * MIB;
export const listArgs = specs => ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...specs];
export function lsFiles(specs, root, maxBuffer = BOUND) {
  if (!specs.length) return [];
  return gitPaths(listArgs(specs), root, maxBuffer);
}
function pathspecLimit(args, code) {
  if (code !== "E2BIG" && code !== "ENAMETOOLONG") return false;
  const separator = args.indexOf("--");
  return args[0] === "ls-files" && separator >= 0 && separator + 1 < args.length;
}
const completePaths = out => out === "" || (typeof out === "string" && out.endsWith("\0") && !out.startsWith("\0") && !out.includes("\0\0"));
// The configured files and the working copy's lists all use Git's NUL-terminated paths.
// Git can omit an unreadable folder and still succeed. Its diagnostic may contain private paths.
// A fixed probe supplies its own matching rules. Project pathspecs keep the caller's.
export function gitPaths(args, root, maxBuffer = BOUND, { fixedPathspecs = false } = {}) {
  if (args.some(s => s.includes("\0"))) refuse("git ls-files cannot take a pathspec containing a NUL", "remove the NUL from the shape config's code or tests and rerun the check");
  let result;
  try {
    result = gitSync([...SAFE, ...args],
      { cwd: root, encoding: "utf8", maxBuffer, caught: true, stdio: ["ignore", "pipe", "pipe"],
        env: fixedPathspecs ? defaultPathspecs(process.env) : process.env });
  } catch (e) {
    if (!e.refused) throw e;
    refuse("Git could not verify the project file list", "check the repository's Git settings locally and rerun the check");
  }
  const diff = args[0] === "diff", command = diff ? "git diff" : "git ls-files";
  if (pathspecLimit(args, result.error?.code)) {
    refuse("git ls-files could not start within the system's command line or path limits",
      "shorten the shape config's pathspecs using equivalent folder or glob patterns, check the environment size and rerun the check");
  }
  if (result.error?.code === "ENOBUFS") refuse(`${command} exceeded ${maxBuffer / MIB} MB`,
    "check the changed files and leave generated files out of the project listing, then rerun the check");
  const out = result.stdout;
  if (result.error || result.status !== 0 || result.stderr !== "" || !completePaths(out)) {
    refuse(`${command} may have returned an incomplete project file list`, diff
      ? "run git diff --name-only --no-renames HEAD locally, fix any access warnings, then rerun the check"
      : "run git ls-files --cached --others --exclude-standard locally, fix any access warnings or invalid shape pathspecs, then rerun the check");
  }
  return out.split("\0").slice(0, -1);
}
// The files of the config's "code" and "tests" are the project's own alone: none in the copy of the core at `root`, which
// is never its code nor its tests (tasks/code-shape.md), whatever the config's pathspecs reach (#2310). Left out of what
// git lists, not added to the pathspecs as ":!core/": git 2.43 lists nothing for an exclusion beside pathspecs that
// share a folder ("tests/"). Nothing is left out in the core's own repository, which holds no copy.
export const outsideCopy = (files, root = ".", copy = copyAside(root)) => files.filter(f => !underCopy(f, copy));
const ownListed = (specs, root, copy, maxBuffer) => outsideCopy(lsFiles(specs, root, maxBuffer), root, copy);
const readable = f => measured(f) || isPackageFile(f);
// A file the check reads in the working folder: a regular file on disk, never a link or a folder (a submodule, a nested
// repository), nor one under a folder that is a link, as standing() reads it: git elsewhere lists a linked folder as
// the link alone, but git for Windows takes a junction for a folder and lists what lies under it (#2041). `folders`
// keeps what each folder on the way was found to be, for one listing.
const onDisk = (f, root, folders, omitted) => {
  const parts = f.split("/");
  for (let i = 1; i < parts.length; i++) {
    const dir = parts.slice(0, i).join("/");
    if (!folders.has(dir)) folders.set(dir, (() => { try { const s = fs.lstatSync(path.join(root, dir)); return s.isDirectory() && !s.isSymbolicLink(); } catch { return null; } })());
    if (!folders.get(dir)) return folders.get(dir);
  }
  try {
    const at = path.join(root, f), stat = fs.lstatSync(at);
    if (omitted && isRust(f) && stat.isSymbolicLink()) {
      omitted.set(f, fingerprint("link", fs.readlinkSync(at, { encoding: "buffer" })));
    }
    return stat.isFile();
  } catch { return null; }
};
// (the test of each file of one listing, sharing what it found of their folders)
const onDiskIn = (root, omitted = null) => { const folders = new Map(); return f => onDisk(f, root, folders, omitted); };
// The files of code its readers know that the check reads under the config's "code" and "tests", in the working folder
// (read-nothing.mjs counts them, so that the two lists cannot drift; #459).
export const codeListed = (config, root = ".") => ownListed([...config.code, ...config.tests], root).filter(measured).filter(onDiskIn(root));
// The files under the config's "tests" alone, of any kind, in the working folder (read-nothing.mjs, of the run of a
// bug's test on its base: bug-fails-first.mjs, readsNone).
export const testsListed = (config, root = ".", maxBuffer = BOUND) => ownListed(config.tests, root, undefined, maxBuffer).filter(onDiskIn(root));

// The most bytes of a file the check reads, its config, its baseline and each file of code or packages (a lock file may
// run to megabytes): the 64 MB of a file the steps read (SECURITY.md, rule 5); one past it in the working folder is refused.
export const BOUND = 64 * MIB;

// Keep comparable evidence of an omission outside the source text. Never
// parse a link's target name or substitute characters for invalid UTF-8.
const fingerprint = (kind, bytes) => kind + ":" + createHash("sha256").update(bytes).digest("hex");
function source(file, bytes, omitted, link = false) {
  if (!link && (!isRust(file) || isUtf8(bytes))) return bytes.toString("utf8");
  omitted.set(file, fingerprint(link ? "link" : "file", bytes));
  return null;
}

// The project's files as they stand in the working folder, never through a link. Keep the first path git
// lists that cannot be inspected: a replay must not take a sparse checkout for a deletion in the change.
// The selector supplies the copy path from the same manifest it used to choose the config.
export function standing(config, root = ".", copy = copyAside(root), maxBuffer = BOUND) {
  const texts = {}, omitted = new Map(), onDiskHere = onDiskIn(root, omitted);
  const listed = specs => ownListed(specs, root, copy, maxBuffer);
  let missing = null;
  for (const f of new Set([...listed([...config.code, ...config.tests]), ...listed(PACKAGE_FILES)].filter(readable))) {
    const present = onDiskHere(f);
    if (present === null) missing ??= f;
    if (!present && isRust(f)) texts[f] = null;
    if (!present) continue; // (listed, not on disk, a link, or under one)
    const text = ownText(path.join(root, f), { root, bound: BOUND, linked: false, bytes: true });
    if (text === null && !isRust(f)) refuse(`${f} stands and is not read: it is past ${BOUND / MIB} MB, or no file of the project's own, so what it holds would not be counted`, `split it into files under ${BOUND / MIB} MB, each a file of the project's own, or take it out of the config's code and tests`);
    texts[f] = text === null ? null : source(f, text, omitted);
  }
  // A runner can discover tests in languages the readers do not parse.
  const tests = new Set(listed(config.tests));
  for (const f of tests) if (!Object.hasOwn(texts, f) && onDiskHere(f) === null) missing ??= f;
  return { texts, tests, missing, omitted };
}

// The same files as a commit holds them, read through an index of its own, so that the pathspecs mean what they mean
// in the working folder. A Rust link supplies only evidence of an omission.
export function standingAt(commit, config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shape-")), env = { ...process.env, GIT_INDEX_FILE: path.join(dir, "index") };
  try {
    git(["read-tree", commit], { env });
    const aFile = m => m && (m[1] !== "120000" || isRust(m[3])) && m[1] !== "160000" && !m[3].includes("\n");
    const staged = specs => (specs.length ? git(["ls-files", "-z", "--stage", "--", ...specs], { env }).split("\0").map(l => /^(\d+) ([0-9a-f]+) \d\t([\s\S]+)$/u.exec(l)).filter(aFile) : []);
    const copy = copyAside(), ownStaged = specs => staged(specs).filter(m => !underCopy(m[3], copy));
    const wanted = new Map([...ownStaged([...config.code, ...config.tests]), ...ownStaged(PACKAGE_FILES)].filter(m => readable(m[3])).map(m => [m[3], m]));
    const out = gitExec([...SAFE, "cat-file", "--batch"], { input: `${[...wanted.values()].map(m => m[2]).join("\n")}\n`, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "ignore"] });
    const texts = {}, omitted = new Map();
    let at = 0;
    for (const [file, entry] of wanted) {
      const end = out.indexOf(10, at), bytes = Number(out.subarray(at, end).toString().split(" ")[2]);
      texts[file] = source(file, out.subarray(end + 1, end + 1 + bytes), omitted, entry[1] === "120000");
      at = end + 1 + bytes + 1;
    }
    return { texts, tests: new Set(ownStaged(config.tests).map(m => m[3])), omitted };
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

// What a project's own scan does about the baseline at `baseline`, whose entries name the project's files by path, where
// that scan counts a path named in its tracked text as a use of that code and fails on it (#1289): the core cannot know
// a project's own scans, so `--first` and the step's writer say it.
export const scanMend = baseline => `where a scan of the project's own that counts a path named in its tracked text as a use of that code (an unused-code or reference check) fails on \`${baseline}\`, which names the project's files by path, have the scan leave \`${baseline}\` out, as a file the shape check writes, and never take out an entry of the scan's own list for it`;
// Printed where `--first` or `--write` wrote a path into the baseline that it did not name before.
export const noteScan = baseline => console.log(own`note ${baseline} names the project's files by path. Mend: ${scanMend(baseline)}`);
