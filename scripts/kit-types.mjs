// The starter takes just the two type steps. It owns neither a config nor a baseline the project held,
// even if ignored or deleted. Only a new pair measured on the proposed code may be staged with the kit.
// Last line: yes
// Done: keep staged work intact and leave type setup pending when local files cannot be verified.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { RETRIED } from "./removal-retries.mjs";
import { ownFiles, READ_MOST } from "./own-files.mjs";
import { ownText, readOwn } from "./own-read.mjs";
import { firstLink, inProject, parseBounded } from "./guards.mjs";
import { blobId } from "./twice-files.mjs";
import { held } from "./step-writers.mjs";
import { plain } from "./step-checks.mjs";
import types, { TYPESCRIPT } from "./steps/832-the-project-s-own-code-has-its-types-checked.mjs";
import python, { PYTHON_STEP } from "./steps/833-the-project-s-own-python-has-its-types-checked.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

// TypeScript may import the Python check's config and baseline too.
const languages = [{ step: python, ...PYTHON_STEP }, { step: types, ...TYPESCRIPT }];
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

function blob(root, id, maxBuffer) {
  try { return gitExec(["--no-replace-objects", "cat-file", "blob", id], { cwd: root, maxBuffer, stdio: ["ignore", "pipe", "ignore"] }); }
  catch { throw new Error(`check the indexed ${maxBuffer === READ_MOST ? "file" : "link target"} is readable and no larger than ${maxBuffer} bytes, then finish the type step.`); }
}

// Sources and enclosing manifests must also match the disk. Read other inputs by blob id if the disk has changed.
function bytesOf(p, f, id, match) {
  if (!inProject(f) || /[\\:\ufffd]/u.test(f) || path.posix.normalize(f) !== f) return null;
  if (!id) return null;
  const data = ownText(path.join(p.root, f), { root: p.root, bytes: true, linked: false, bound: READ_MOST });
  if (data !== null && blobId(data) === id) return data;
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

// Charge the generated inputs against the same limits as the indexed ones.
export function inputFits(size, used) {
  return Number.isSafeInteger(size) && size >= 0 && size <= READ_MOST && Number.isSafeInteger(used) && used >= 0 && used + size <= (1 << 28);
}

// Untracked sources need the actual working tree, including local imports. The step already wrote
// its config there. Preview only the two missing outputs, never overwriting an existing file.
function diskView(root) {
  const previews = new Map();
  const remove = file => {
    if (firstLink(file) || ownText(file, { root, linked: false, single: true, bound: READ_MOST }) !== previews.get(file))
      throw new Error("a new type or size file changed during setup. Check the files and finish the type step.");
    fs.unlinkSync(file);
    previews.delete(file);
  };
  const put = (f, data, replace = false) => {
    if (f === TYPESCRIPT.config) return;
    const file = path.join(root, f);
    if (![TYPESCRIPT.baseline, "checks/sizes.json"].includes(f) || firstLink(file) || !inputFits(Buffer.byteLength(data), 0))
      throw new Error("check the new type and size files are regular files inside the project, each within 64 MiB.");
    if (replace) remove(file);
    fs.writeFileSync(file, data, { flag: "wx" });
    previews.set(file, data);
  };
  return { root, put, disk: true, discard: () => { for (const file of previews.keys()) remove(file); } };
}

function compilerView(root) {
  let used = 0;
  const put = (f, data, replace = false) => {
    if (!inProject(f)) throw new Error("keep compiler inputs inside the project.");
    const size = Buffer.byteLength(data);
    if (!inputFits(size, used)) throw new Error("keep each compiler input within 64 MiB and their total within 256 MiB, then finish the type step.");
    used += size;
    const dest = path.join(root, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data, { flag: replace ? "w" : "wx" });
  };
  return { root, put };
}

// Imports can resolve outside the paths given to the compiler. Include its other inputs too,
// never an ignored declaration, generated module or link from the working tree.
function projectInputs(p, index, sources, code, view) {
  if (!fileLinks(p, index)) return false;
  const mustMatch = required(p.root, index, sources, code);
  const inputs = new Set(mustMatch);
  const extra = code === TYPESCRIPT.code ? /\.json$/iu : /(?:^|\/)py\.typed$|\.(?:pyd|so)$/iu;
  for (const f of index.keys()) if (code.test(f) || extra.test(f)) inputs.add(f);
  for (const f of inputs) {
    if (f.split("/").includes("node_modules")) {
      if (mustMatch.has(f)) return false;
      continue;
    }
    const data = bytesOf(p, f, index.get(f), mustMatch.has(f));
    if (data === null) return false;
    view.put(f, data);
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

function writeFirst(p, busy, step, index, sources, code, result, marks) {
  if (!index && code !== TYPESCRIPT.code) return step.write(p, busy, { first: true });
  const view = index ? compilerView(fs.mkdtempSync(path.join(os.tmpdir(), "kit-types-"))) : diskView(p.root);
  try {
    if (index && !projectInputs(p, index, sources, code, view)) throw new Error("the type inputs could not be verified against the index. Check the selected sources, links and package settings on a clean checkout before finishing the type step.");
    if (code === TYPESCRIPT.code) {
      if (index) for (const f of result.staged) view.put(f, readOwn(path.join(p.root, f), { root: p.root, bound: READ_MOST, bytes: true, linked: false }));
      if (marks) {
        // Match init's final order, with staged pairs before disk-only pairs.
        const files = [...result.staged, ...result.unstaged];
        files.splice(index ? result.staged.length : files.length, 0, TYPESCRIPT.baseline);
        view.put("checks/sizes.json", marks(files));
      }
    }
    return step.write(p, busy, { first: true, view });
  } finally {
    if (index) fs.rmSync(view.root, { recursive: true, force: true, ...RETRIED });
    else view.discard();
  }
}

// An earlier pin has no kit writer. Its own verdict says what it needs.
function hasTypeStep(root, files) {
  return fs.existsSync(path.join(root, "core/scripts/kit-types.mjs")) && languages.some(l => files.some(f => l.code.test(f)));
}

export function firstTypes(root, files, marks) {
  const result = { staged: [], unstaged: [], pending: false };
  if (!hasTypeStep(root, files)) return result;
  let busy;
  try { busy = held(root); } catch {
    console.log("note type setup pending. Keep the staged kit, check Git warnings and errors, then run node core/scripts/steps.mjs --write again.");
    return { ...result, pending: true };
  }
  const { listed, read } = ownFiles(root), { index, links } = indexOf(root), reserved = claimed(root, index);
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
      output.push(...writeFirst(p, busy, step, staged ? index : null, sources, code, result, marks));
    } catch (e) { console.log(`note ${config} left to set up: ${plain(e.message, root)}`); }
  }
  if (result.unstaged.length) console.log(`Type setup on disk only, unstaged: ${result.unstaged.join(", ")}. Include these files with their sources in the first pull request. Check the counts again if the sources change.`);
  return result;
}
