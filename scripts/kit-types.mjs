// The starter takes just the two type steps. It owns neither a config nor a baseline the project held,
// even if ignored or deleted. Only a new pair measured on the proposed code may be staged with the kit.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { ownFiles, READ_MOST } from "./own-files.mjs";
import { ownText } from "./own-read.mjs";
import { firstLink, inProject, parseBounded } from "./guards.mjs";
import { blobId } from "./twice-files.mjs";
import { held } from "./step-writers.mjs";
import { plain } from "./step-checks.mjs";
import types, { TYPESCRIPT } from "./steps/832-the-project-s-own-code-has-its-types-checked.mjs";
import python, { PYTHON_STEP } from "./steps/833-the-project-s-own-python-has-its-types-checked.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

const languages = [{ step: types, ...TYPESCRIPT }, { step: python, ...PYTHON_STEP }];
export const TYPE_FILES = languages.flatMap(l => [l.config, l.baseline]);

// Read the index itself. A diff can miss skipped files, or apply a filter the compiler never sees.
function indexOf(root) {
  const entries = gitExec(["ls-files", "--stage", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  const index = new Map(), links = new Map();
  for (const entry of entries.split("\0").filter(Boolean)) {
    const at = entry.indexOf("\t"), [mode, id, stage] = entry.slice(0, at).split(" ");
    if (mode === "120000") links.set(entry.slice(at + 1), id);
    index.set(entry.slice(at + 1), /^100(?:644|755)$/u.test(mode) && stage === "0" ? id : null);
  }
  // An intent to add shows up as an empty blob but contributes no file to the commit.
  const intents = gitExec(["diff", "--ita-invisible-in-index", "--diff-filter=A", "--name-only", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
  for (const f of intents.split("\0")) index.delete(f);
  return { index, links };
}

// TypeScript uses the nearest package.json to decide each file's module kind (NodeNext).
function required(root, index, sources, code) {
  const inputs = new Set(sources);
  if (code === TYPESCRIPT.code) for (const f of sources) {
    for (let dir = path.posix.dirname(f); ; dir = path.posix.dirname(dir)) {
      const file = path.posix.join(dir, "package.json");
      if (index.has(file) || fs.existsSync(path.join(root, file))) { inputs.add(file); break; }
      if (dir === ".") break;
    }
  }
  return inputs;
}

const blob = (root, id, maxBuffer) => gitExec(["--no-replace-objects", "cat-file", "blob", id], { cwd: root, maxBuffer, stdio: ["ignore", "pipe", "ignore"] });

// Sources and enclosing manifests must also match the disk. The kit's fresh copy is about
// to be staged too. Read other inputs by blob id if the disk has changed.
function bytesOf(p, f, id, match) {
  if (!inProject(f) || /[\\:\ufffd]/u.test(f) || path.posix.normalize(f) !== f) return null;
  const copy = f.startsWith(p.copyPath);
  if (!copy && !id) return null;
  const data = ownText(path.join(p.root, f), { root: p.root, bytes: true, linked: false, bound: READ_MOST });
  if (copy || (data !== null && blobId(data) === id)) return data;
  return match ? null : blob(p.root, id, READ_MOST);
}

// A tracked directory link can supply a whole import path. An ordinary link to another
// tracked file outside the compiler's inputs supplies none.
function fileLinks(p, index) {
  for (const [f, id] of p.links) {
    const to = blob(p.root, id, 4096).toString("utf8");
    if (path.posix.isAbsolute(to) || !index.get(path.posix.join(path.posix.dirname(f), to))) return false;
  }
  return true;
}

// Imports can resolve outside the paths given to the compiler. Include its other inputs too,
// never an ignored declaration, generated module or link from the working tree.
function projectInputs(p, index, sources, code, view) {
  if (!fileLinks(p, index)) return false;
  const mustMatch = required(p.root, index, sources, code);
  const inputs = new Set(mustMatch);
  const extra = code === TYPESCRIPT.code ? /\.json$/iu : /(?:^|\/)py\.typed$|\.(?:pyd|so)$/iu;
  for (const f of index.keys()) if (extra.test(f)) inputs.add(f);
  for (const f of p.files) if (f.startsWith(p.copyPath) && (code.test(f) || extra.test(f))) inputs.add(f);
  let total = 0;
  for (const f of inputs) {
    if (f.split("/").includes("node_modules")) {
      if (mustMatch.has(f)) return false;
      continue;
    }
    const data = bytesOf(p, f, index.get(f), mustMatch.has(f));
    if (data === null || (total += data.length) > (1 << 28)) return false;
    const dest = path.join(view, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data, { flag: "wx" });
  }
  return true;
}

// A missing file can already belong to another checker. Reserve what either version of its config names.
// An unreadable config gives no assurance either destination is free.
function claimed(root, index) {
  const reserved = new Set();
  const take = text => {
    const name = parseBounded(text)?.baseline;
    if (typeof name !== "string") return;
    // A link can name either destination indirectly, even before the baseline exists.
    if (name.length > 4096 || !inProject(name) || firstLink(path.join(root, name))) throw new Error("uncertain baseline path");
    const file = path.posix.normalize(name.replaceAll("\\", "/"));
    for (const [at, id] of index) if (id === null && (file === at || file.startsWith(`${at}/`))) throw new Error("uncertain indexed path");
    reserved.add(path.resolve(root, name).toLowerCase());
  };
  for (const { config } of languages) {
    try {
      const file = path.join(root, config);
      if (fs.lstatSync(file, { throwIfNoEntry: false })) {
        const text = ownText(file, { root, linked: false, bound: READ_MOST });
        if (text === null) return TYPE_FILES;
        take(text);
      }
      if (index.has(config)) take(gitExec(["show", `:${config}`], { cwd: root, encoding: "utf8", maxBuffer: READ_MOST, stdio: ["ignore", "pipe", "ignore"] }));
    } catch { return TYPE_FILES; }
  }
  return TYPE_FILES.filter(f => reserved.has(path.resolve(root, f).toLowerCase()));
}

function writeFirst(p, busy, step, index, sources, code) {
  if (!index) return step.write(p, busy, { first: true });
  const view = fs.mkdtempSync(path.join(os.tmpdir(), "kit-types-"));
  try {
    if (!projectInputs(p, index, sources, code, view)) throw new Error("the type inputs could not be verified against the index. Check the selected sources, links and package settings on a clean checkout before finishing the type step.");
    return step.write(p, busy, { first: true, view });
  } finally { fs.rmSync(view, { recursive: true, force: true, ...RETRIED }); }
}

export function firstTypes(root, files) {
  const result = { staged: [], unstaged: [], pending: false };
  // An earlier pin has no kit writer. Its own verdict says what it needs.
  if (!fs.existsSync(path.join(root, "core/scripts/kit-types.mjs")) || !languages.some(l => files.some(f => l.code.test(f)))) return result;
  const { listed, read } = ownFiles(root), busy = held(root), { index, links } = indexOf(root), reserved = claimed(root, index);
  const p = { root, links, files: listed, read, manifest: read("core-manifest.md"), copyPath: "core/" };
  for (const { step, config, baseline, code } of languages) {
    const sources = files.filter(f => code.test(f));
    if (!sources.length) continue;
    const staged = sources.some(f => index.has(f));
    // An incomplete setup still needs reporting if the last source was deleted on disk.
    if (!step.check(p)) {
      if (staged && step.check({ ...p, files: sources })) result.pending = true;
      continue;
    }
    if ([config, baseline].some(f => files.includes(f) || fs.lstatSync(path.join(root, f), { throwIfNoEntry: false }))) continue;
    if (reserved.includes(config) || reserved.includes(baseline)) {
      console.log(`note ${config} left to set up: check the existing type configs and give each checker a separate baseline before writing either.`);
      continue;
    }
    try {
      const output = staged ? result.staged : result.unstaged;
      output.push(...writeFirst(p, busy, step, staged ? index : null, sources, code));
    } catch (e) { console.log(`note ${config} left to set up: ${plain(e.message, root)}`); }
  }
  if (result.unstaged.length) console.log(`Type setup on disk only, unstaged: ${result.unstaged.join(", ")}. Include these files with their sources in the first pull request. Check the counts again if the sources change.`);
  return result;
}
