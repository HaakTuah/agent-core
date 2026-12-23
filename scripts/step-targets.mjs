// Evidence for one step writer's destinations, shared across a run and its recovery.
// Last line: yes
// Done: refuse an uncertain, changed or multiply linked destination, including before undoing a writer's work.
// Recheck immediately before the operation. Like Git, require exclusive access during the operation itself.
import fs from "node:fs";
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
  try { r = gitSync(args, { cwd: root, encoding: "utf8", maxBuffer, caught: true }); }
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

function disk(root, f) {
  const at = path.join(root, f);
  try {
    if (!inProject(f) || firstLink(at) || leadsOut(root, at)) changed();
    if (!fs.lstatSync(at, { throwIfNoEntry: false })) return null;
    const bytes = readOwn(at, { root, bytes: true, linked: false, single: true, bound: READ_MOST });
    if (isUtf8(bytes)) return bytes;
  } catch { /* No local path in the refusal. */ }
  changed();
}
export const id = bytes => bytes === null ? null : blobId(bytes);
const matches = (entry, bytes) => entry === null ? bytes === null : bytes !== null &&
  (entry.endsWith(id(bytes)) || entry.endsWith(id(Buffer.from(bytes.toString().replace(/\r\n/gu, "\n")))));

// A run owns only its exact outputs and the pins it verified. An explicit set supplied
// by a stage instead of held() describes the stage's own starting files.
const runs = new WeakMap(), plans = new WeakMap();
export function start(busy) { runs.set(busy, new Map()); }
export function rememberPin(root, busy, f, tree, staged) {
  const index = indexAt(root, f);
  if (!index || !index.endsWith(id(Buffer.from(staged)))) return false;
  runs.get(busy).set(f, { index, digest: id(Buffer.from(tree)) });
  return true;
}

export function plan(p, f, busy) {
  const run = runs.get(busy), prior = run?.get(f), index = indexAt(p.root, f);
  if (run && !prior) checked(p.root, ["--literal-pathspecs", "diff", "--cached", "--quiet", "--", f]);
  const bytes = disk(p.root, f), digest = id(bytes);
  if (prior ? prior.index !== index || prior.digest !== digest : run && !matches(index, bytes)) changed();
  if (!plans.has(p)) plans.set(p, new Map());
  plans.get(p).set(f, { run, index, digest, created: bytes === null });
}

function unchanged(root, f, { index, digest }) {
  if ((!index && ignored(root, f)) || indexAt(root, f) !== index || id(disk(root, f)) !== digest) changed();
}

export function verify(p, f) {
  const target = plans.get(p)?.get(f);
  if (!target) changed();
  unchanged(p.root, f, target);
  return target;
}

export function writtenSoFar(p) {
  return [...(plans.get(p) ?? [])].filter(([, t]) => t.wrote).map(([f]) => f);
}
export function removeCreated(p, f) {
  const target = verify(p, f);
  if (!target.created || !target.wrote) changed();
  try { fs.unlinkSync(path.join(p.root, f)); } catch { changed(); }
  target.wrote = false;
  target.run?.delete(f);
}

// The stash may have staged a writer's own output before it stopped. Never reset
// another version, even if the working copy still holds what the writer wrote.
export function recovery(root, files, busy) {
  const run = runs.get(busy), before = new Map();
  for (const f of files) {
    const index = indexAt(root, f), bytes = disk(root, f), prior = run?.get(f);
    if (!bytes || (run && (!prior || prior.digest !== id(bytes) || prior.index !== index))) changed();
    const tree = checked(root, ["--literal-pathspecs", "ls-tree", "-z", "HEAD", "--", f]).stdout;
    const m = /^(100(?:644|755)) blob ([a-f0-9]{40})\t([^\0]+)\0$/u.exec(tree);
    if (tree && m?.[3] !== f) changed();
    const head = tree ? `${m[1]} ${m[2]}` : null;
    if (!run && index !== head) changed();
    before.set(f, { index, head, digest: id(bytes) });
  }
  for (const [f, target] of before) unchanged(root, f, target);
  return pushed => {
    for (const [f, { index, head, digest }] of before) {
      const now = indexAt(root, f), bytes = disk(root, f);
      if (pushed) {
        if (now !== head || !matches(head, bytes)) changed();
      } else {
        if (id(bytes) !== digest || (now !== index && !matches(now, bytes))) changed();
        if (now !== index) checked(root, ["--literal-pathspecs", "reset", "-q", "--", f]);
        unchanged(root, f, { index: now !== index ? head : index, digest });
        if (head) checked(root, ["--literal-pathspecs", "checkout", "-q", "HEAD", "--", f]);
        else fs.unlinkSync(path.join(root, f));
      }
      if (index && index !== head) {
        if (indexAt(root, f) !== head) changed();
        checked(root, ["update-index", "--cacheinfo", ...index.split(" "), f]);
      }
    }
    return (f, text) => {
      const { index, head } = before.get(f), bytes = Buffer.from(text);
      if (!matches(head, bytes)) changed();
      unchanged(root, f, { index, digest: id(bytes) });
    };
  };
}
