// Evidence for one step writer's destinations, shared across a run and its recovery.
// Last line: yes
// Done: refuse an uncertain, changed or multiply linked destination, including before undoing a writer's work.
// Recheck immediately before the operation. Like Git, require exclusive access during the operation itself.
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { isUtf8 } from "node:buffer";
import { firstLink, inProject, leadsOut } from "./guards.mjs";
import { readOwn } from "./own-read.mjs";
import { READ_MOST } from "./own-files.mjs";
import { blobId } from "./twice-files.mjs";
import { Unread } from "./workflow-calls.mjs";
import { guardProcess } from "./revision.mjs";
import { gitSync } from "./git-entry.mjs";
guardProcess();

export class Unwritten extends Unread {}
const changed = () => { throw new Unwritten("a step destination or its index entry is no longer safe to change. Check for links, keep local work and review staged files before running again"); };

// Even a successful Git command can warn that it could not read everything.
export function checked(root, args, maxBuffer = 1 << 20, complete = r => r.status === 0) {
  let r;
  try { r = gitSync(args, { cwd: root, encoding: "utf8", maxBuffer, caught: true, env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "none" } }); }
  catch { /* Report a refused command just like an incomplete answer. */ }
  if (r && !r.error && !r.signal && r.stderr === "" && typeof r.stdout === "string" && complete(r)) return r;
  throw new Unwritten(`git ${args[0]} could not verify local work. Check that Git can read the working tree and resolve any warnings before trying again`);
}

export function ignored(root, f) {
  return checked(root, ["check-ignore", "-q", "--", f], 1 << 20,
    r => (r.status === 0 || r.status === 1) && r.stdout === "").status === 0;
}

function indexAt(root, f) {
  const list = checked(root, ["--literal-pathspecs", "ls-files", "-v", "--stage", "-z", "--", f]).stdout;
  if (!list) return null;
  const m = /^H (100(?:644|755) [a-f0-9]{40}) 0\t([^\0]+)\0$/u.exec(list);
  if (!m || m[2] !== f) changed();
  return m[1];
}

function headAt(root, f) {
  const tree = checked(root, ["--no-replace-objects", "--literal-pathspecs", "ls-tree", "-z", "HEAD", "--", f]).stdout;
  if (!tree) return null;
  const m = /^(100(?:644|755)) blob ([a-f0-9]{40})\t([^\0]+)\0$/u.exec(tree);
  if (m?.[3] !== f) changed();
  return `${m[1]} ${m[2]}`;
}

function disk(root, f) {
  const at = path.join(root, f);
  try {
    if (!inProject(f) || firstLink(at) || leadsOut(root, at)) changed();
    const stat = fs.lstatSync(at, { throwIfNoEntry: false });
    if (!stat) return { bytes: null, digest: null, mode: null };
    const bytes = readOwn(at, { root, bytes: true, linked: false, single: true, bound: READ_MOST });
    if (isUtf8(bytes)) return { bytes, digest: blobId(bytes), mode: stat.mode & 0o7777 };
  } catch { /* No local path in the refusal. */ }
  changed();
}

// Git tracks the owner's execute bit where the filesystem supports it. Keep *all*
// permission bits in the subsequent comparisons, even where Git ignores them.
function modeMatches(root, entry, mode) {
  return entry.startsWith(mode & 0o100 ? "100755 " : "100644 ") ||
    checked(root, ["config", "--bool", "--default=true", "core.filemode"]).stdout === "false\n";
}

function blob(root, entry, limit = 1 << 20) {
  const text = checked(root, ["--no-replace-objects", "cat-file", "blob", entry.slice(7)], limit).stdout;
  if (!entry.endsWith(blobId(Buffer.from(text)))) changed();
  return text;
}

// Ask Git what it would check out at this path. The guarded entry excludes filter
// programs. Accept no translation beyond line endings, even by built-in filters.
function checkout(root, f, entry) {
  const oid = entry.slice(7);
  const text = checked(root, ["--no-replace-objects", "cat-file", "--filters", "--path=" + f, oid], READ_MOST).stdout;
  if (![text, text.replaceAll("\r\n", "\n")].some(t => blobId(Buffer.from(t)) === oid)) changed();
  return text;
}
function matches(root, f, entry, file) {
  if (!entry || !file.bytes) return !entry && !file.bytes;
  return modeMatches(root, entry, file.mode) &&
    (entry.endsWith(file.digest) || file.bytes.toString() === checkout(root, f, entry));
}

const runs = new WeakMap(), plans = new WeakMap();
export function start(busy) { runs.set(busy, new Map()); }
export function rememberPin(root, busy, f, eligible) {
  const index = indexAt(root, f);
  if (!index) return false;
  const base = headAt(root, f), file = disk(root, f);
  if (!base || !file.bytes || base.slice(0, 6) !== index.slice(0, 6) || !modeMatches(root, index, file.mode)) return false;
  const head = blob(root, base), staged = index === base ? head : blob(root, index);
  if (!eligible(head, staged, file.bytes.toString(), () => checkout(root, f, base))) return false;
  runs.get(busy)?.set(f, { index, digest: file.digest, mode: file.mode, source: { base, pin: file.bytes } });
  return true;
}

function same(target, index, file) {
  return target.index === index && target.digest === file.digest && target.mode === file.mode;
}
// A run owns only its exact outputs and the pins it verified. An explicit set supplied
// by a stage instead of held() describes the stage's own starting files.
export function plan(p, f, busy) {
  const run = runs.get(busy), prior = run?.get(f), index = indexAt(p.root, f);
  if (run && !prior) checked(p.root, ["--literal-pathspecs", "diff", "--cached", "--quiet", "--", f]);
  const file = disk(p.root, f);
  if (prior ? !same(prior, index, file) : run && !matches(p.root, f, index, file)) changed();
  if (!plans.has(p)) plans.set(p, new Map());
  const source = prior?.source ?? { base: index, digest: file.digest };
  plans.get(p).set(f, { run, index, digest: file.digest, mode: file.mode, created: !file.bytes, source });
}
function unchanged(root, f, target) {
  if ((!target.index && ignored(root, f)) || !same(target, indexAt(root, f), disk(root, f))) changed();
}

const sibling = at => path.join(path.dirname(at), ".step-" + randomUUID());

// Finish and close a private sibling first. Publishing a new name must never
// replace a file that has appeared meanwhile. Record publication before cleanup.
function publish(at, bytes, target, verify) {
  const tmp = sibling(at);
  const fd = fs.openSync(tmp, "wx", 0o600);
  let renamed = false;
  try {
    let mode;
    try {
      fs.writeFileSync(fd, bytes);
      if (target.mode !== null) {
        if (!(target.mode & 0o222) || target.mode & 0o7000) changed();
        fs.accessSync(at, fs.constants.W_OK);
        fs.fchmodSync(fd, target.mode);
      }
      mode = fs.fstatSync(fd).mode & 0o7777;
    } finally { fs.closeSync(fd); }
    verify();
    if (target.mode === null) fs.linkSync(tmp, at);
    else { fs.renameSync(tmp, at); renamed = true; }
    target.mode = mode;
    target.digest = blobId(bytes);
    target.wrote = true;
  } finally { if (!renamed) fs.unlinkSync(tmp); }
}

export function put(p, f, text) {
  const at = path.join(p.root, f), bytes = Buffer.from(text), target = plans.get(p)?.get(f);
  if (!target) changed();
  if (bytes.length > READ_MOST) throw new Unwritten("the proposed file is too large for the step readers");
  try {
    if (firstLink(at) || leadsOut(p.root, at)) changed();
    fs.mkdirSync(path.dirname(at), { recursive: true });
    publish(at, bytes, target, () => unchanged(p.root, f, target));
    target.run?.set(f, target);
  } catch (e) {
    if (e instanceof Unwritten) throw e;
    throw new Unwritten("a step could not finish its write. Check the working tree and permissions before running again");
  }
}

// Only the explicit row update and returning saved pins may edit local text.
export function replaceText(root, f, before, after, verify = undefined) {
  const file = disk(root, f), index = indexAt(root, f);
  if (file.bytes?.toString() !== before || Buffer.byteLength(after) > READ_MOST) changed();
  const target = { index, mode: file.mode, digest: file.digest, wrote: false };
  try {
    publish(path.join(root, f), Buffer.from(after), target, () => {
      verify?.(f, before);
      unchanged(root, f, target);
    });
  } catch { changed(); }
}

export function writtenSoFar(p) {
  return [...(plans.get(p) ?? [])].filter(([, t]) => t.wrote).map(([f]) => f);
}
export function removeCreated(p, f) {
  const target = plans.get(p)?.get(f);
  if (!target?.created || !target.wrote) changed();
  unchanged(p.root, f, target);
  try { fs.unlinkSync(path.join(p.root, f)); } catch { changed(); }
  target.wrote = false;
  target.run?.delete(f);
}

// Keep only the pin edits in memory. Restore ordinary files in their original
// form, even if the checkout configuration has changed since the first write.
function originalBytes(root, f, { head, source }) {
  if (source?.pin) return source.pin;
  const raw = head.endsWith(source?.digest);
  const bytes = Buffer.from(raw ? blob(root, head, READ_MOST) : checkout(root, f, head));
  if (source && source.digest !== blobId(bytes)) changed();
  return bytes;
}

// Failed stash can have staged a writer's own output. Return the original index
// entry directly. In particular, never check out HEAD over a working pin and
// depend on a later pass to restore it.
function putBack(root, f, target) {
  const { index, head } = target, now = indexAt(root, f), file = disk(root, f);
  if (!same(target, index, file) || (now !== index && !matches(root, f, now, file))) changed();
  if (now !== index) {
    if (index) checked(root, ["update-index", "--cacheinfo", ...index.split(" "), f]);
    else checked(root, ["--literal-pathspecs", "reset", "-q", "--", f]);
  }
  const verify = () => unchanged(root, f, target);
  try {
    if (head) publish(path.join(root, f), originalBytes(root, f, target), target, verify);
    else { verify(); fs.unlinkSync(path.join(root, f)); }
  } catch { changed(); }
}

// Git recreates a tracked file from its one execute bit, even where core.filemode
// ignores local changes. Let an empty sibling measure the directory's defaults
// and the current mask, without changing either or exposing any project text.
function checkoutMode(root, f, head) {
  const tmp = sibling(path.join(root, f));
  try {
    const fd = fs.openSync(tmp, "wx", head.startsWith("100755 ") ? 0o777 : 0o666);
    try {
      fs.unlinkSync(tmp);
      return fs.fstatSync(fd).mode & 0o7777;
    } finally { fs.closeSync(fd); }
  } catch { changed(); }
}

export function recovery(root, files, busy) {
  const run = runs.get(busy), before = new Map();
  let canStash = true;
  for (const f of files) {
    const index = indexAt(root, f), file = disk(root, f), prior = run?.get(f), head = headAt(root, f);
    if (!file.bytes || (run ? !prior || prior.source.base !== head || !same(prior, index, file) : index !== head)) changed();
    if (head && checkoutMode(root, f, head) !== file.mode) canStash = false;
    before.set(f, { index, head, digest: file.digest, mode: file.mode, source: prior?.source });
  }
  for (const [f, target] of before) unchanged(root, f, target);
  const restore = pushed => {
    for (const [f, target] of before) {
      if (!pushed) { putBack(root, f, target); continue; }
      const { head, index } = target;
      target.digest = head ? blobId(Buffer.from(checkout(root, f, head))) : null;
      if (!head) target.mode = null;
      unchanged(root, f, { ...target, index: head });
      if (index && index !== head) checked(root, ["update-index", "--cacheinfo", ...index.split(" "), f]);
    }
    return (f, text) => {
      const target = before.get(f);
      if (target.digest !== blobId(Buffer.from(text))) changed();
      unchanged(root, f, target);
    };
  };
  return { canStash, restore };
}
