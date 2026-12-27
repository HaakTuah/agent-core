// The files a commit or the working tree holds, as git lists them (listing, whose answers the readers of the project and
// its links share), and what a path holds in a commit: its entry, its kind, whether it is a file, a link or a library's.
import { createHash } from "node:crypto";
import path from "node:path";
import { textAt, exactPath, objectAt as objectIn, originalBlob } from "./git-objects.mjs";
import { own } from "./own-mend.mjs";
import { show } from "./agent-tools-entries.mjs";
import { parentFolders } from "./rule-files.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

// A commit's files as its one listing holds them, nothing followed: what a path is (reached()), a file's text, the names
// in a folder, and what a name holds, by its kind and git's object (a file's text, a link's target, a submodule's commit).
export function commitReader(root, rev, alias = f => f) {
  const l = listing(root, rev), resolve = f => reached(alias(f), l.blobs, l.dirs, l.others);
  const read = f => (l.blobs.has(alias(f)) ? committedText(root, rev, alias(f)) : null);
  const names = dir => (dir === "." || l.dirs.has(alias(dir)) ? [...(l.children.get(alias(dir)) ?? [])] : []);
  const holds = f => `${resolve(f)?.type ?? (l.linked.has(f) ? "link" : "nothing")}\0${l.ids.get(f) ?? ""}`;
  return { resolve, read, names, holds };
}
// Whether a commit's listing holds `at` as anything but a plain file: a link, a folder or a submodule's entry.
export const notFile = (l, at) => l.linked.has(at) || l.dirs.has(at) || l.others.has(at);
// Whether what git shows at `rev:at` is no plain file, asked of git for that path alone, so one broken entry elsewhere
// cannot empty what the listing gives: its mode and object, the same object git show resolves, a link's, a folder's (an empty one too, which the listing leaves out)
// or a submodule's; or the object it resolves to, of another kind than a file's whatever its mode says. Replace objects
// are not read, as the kit's form reads none; git asked once a path a commit, and a path it holds nothing at is no
// script either way.
export const shown = new Map();
// (git asked in a process, in the repository at `gitDir` where it is given, replace objects left unread; "" where it fails)
const askGit = (root, gitDir, args, input = "") => { try { return gitExec([...(gitDir ? ["--git-dir", gitDir] : []), "--no-replace-objects", ...args], { cwd: root, encoding: "utf8", input, stdio: ["pipe", "pipe", "ignore"] }); } catch { return ""; } };
// The entry's mode and object `git ls-tree` names for this path alone: read from the commit's own listing, which git gave
// once for all, where the path is one git takes as written and that listing is whole; else asked for this path.
function entryAt(root, rev, at, gitDir) {
  const whole = gitDir || !exactPath(at) ? null : listing(root, rev);
  if (whole && !whole.failed) return whole.first.get(at) ?? ["", ""];
  const [mode = "", , oid = ""] = askGit(root, gitDir, ["ls-tree", "-z", rev, "--", at]).split("\0")[0].split("\t")[0].split(" ");
  return [mode, oid];
}
// The object git show resolves at `rev:at` and its kind, by the long-lived `cat-file --batch-check` where it can be asked,
// else in a process: "<object> <kind> <size>", or "<name> missing" (nothing); a path that holds a line's end could not be
// asked so, and is no plain file either.
function objectKindAt(root, rev, at, gitDir) {
  if (/[\r\n]/u.test(at)) return ["?", "?"];
  const held = objectIn(root, rev, at, { gitDir });
  if (held !== undefined) return held ? [held.oid, held.type] : [];
  return /^([0-9a-f]{40,64}) (\w+) \d+$/u.exec(askGit(root, gitDir, ["cat-file", "--batch-check"], `${rev}:${at}\n`).trim())?.slice(1) ?? [];
}
export function shownNotBlob(root, rev, at, gitDir = null) {
  const key = `${root}\0${rev}\0${at}\0${gitDir}`;
  if (!shown.has(key)) {
    const [mode, oid] = entryAt(root, rev, at, gitDir), [resolved = "", type = ""] = objectKindAt(root, rev, at, gitDir);
    // (and the entry named must be the object git show resolves: where a tree git would refuse holds two of a name, or
    // out of order, the two can differ, and then nothing shows what is run)
    shown.set(key, resolved !== oid || (mode !== "" && mode !== "100644" && mode !== "100755") || (type !== "" && type !== "blob"));
  }
  return shown.get(key);
}
// What the commit that `rev` pins of the submodule `library` holds at `rest` there, read in the superproject's own
// module repository (the one the hook's command names; never a folder of the working tree, which a branch commits): "file",
// "other" (anything but a plain file: a link, a folder, a submodule's entry), "link" where `rev` holds the library's path
// itself as a link, "unread" where that repository or the commit is not at hand, { refused } where git refuses to start
// in that repository (git-entry.mjs's text, its reason and mend), null where `rev` holds no submodule at that path (the
// first path the hook reads is then main's own).
export function libraryHolds(root, rev, library, rest) {
  const l = listing(root, rev), commit = l.gitlinks.get(library);
  // (the library's own path committed as a link: the folder it stands in is the branch's to choose)
  if (l.linked.has(library)) return "link";
  if (commit === undefined) return null;
  const dir = once(`${root}\0${library}`, () => { try { return path.resolve(root, gitExec(["rev-parse", "--git-path", `modules/${library}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()); } catch { return null; } });
  if (dir === null) return "unread";
  const held = once(`${dir}\0${commit}`, () => { try { gitExec(["--git-dir", dir, "--no-replace-objects", "cat-file", "-e", `${commit}^{commit}`], { cwd: root, stdio: "ignore", caught: true }); return true; } catch (e) { return e.refused ? { refused: e.message } : "unread"; } });
  if (held !== true) return held;
  return shownNotBlob(root, commit, rest, dir) ? "other" : "file";
}
// (each library's module repository, and whether it holds a commit, git asked once a run for each hook that reads there)
export const modules = new Map();
const once = (key, ask) => { if (!modules.has(key)) modules.set(key, ask()); return modules.get(key); };
// A path read alone can see a replacement object or fail. Share only complete,
// unreplaced Git bodies within one repository, and only for paths prefetched.
export const texts = new Map();
const byRoot = new Map();
const TEXT_KEPT = 1 << 16, TEXT_ALL = 1 << 26, BATCH = 4096, BODY_BYTES = 1 << 22;
let textsHeld = 0;
export const forgetTexts = () => { texts.clear(); byRoot.clear(); textsHeld = 0; };
const textKey = (root, rev, at) => `${root}\0${rev}\0${at}`;
function keep(cache, key, text) {
  if (text !== null && (text.length > TEXT_KEPT || textsHeld + text.length > TEXT_ALL)) {
    // Remember the reader even when its answer is too large. A later prefetch
    // of this path must not substitute an alias's unreplaced object.
    cache.set(key, undefined);
    return text;
  }
  if (text !== null) textsHeld += text.length;
  cache.set(key, text);
  return text;
}
export function textOf(root, rev, at) {
  const key = textKey(root, rev, at), held = texts.get(key);
  return held === undefined ? keep(texts, key, textAt(root, rev, at)) : held;
}

// Verify the original bytes before decoding, which can lose information.
function matches(id, body) {
  return createHash(id.length === 64 ? "sha256" : "sha1")
    .update(`blob ${body.length}\0`).update(body).digest("hex") === id;
}
function originals(root) {
  if (!byRoot.has(root)) byRoot.set(root, new Map());
  return byRoot.get(root);
}
export function committedText(root, rev, at) {
  const l = listing(root, rev), id = l.ids.get(at);
  if (id === undefined) return null;
  const cache = originals(root), cached = cache.get(id);
  if (cached !== undefined) return cached;
  const body = originalBlob(root, id);
  if (body && matches(id, body)) return keep(cache, id, body.toString("utf8"));
  // An incomplete comparison cannot establish a baseline, even if both
  // commits have the same gap. Report it independently of the findings.
  l.unread ??= own`git could not verify ${show(at)} at ${show(rev)} for the agent inventory. Mend: restore the complete Git objects and retry with files of at most 256 MiB`;
  return null;
}

// Allow room for a full object id, type, size and line ends per body.
// Any error leaves those objects to the individual reader.
function batch(root, mode, ids) {
  try {
    return gitExec(["--no-replace-objects", "cat-file", mode, "--buffer"], {
      cwd: root, input: ids.join("\n") + "\n", maxBuffer: BODY_BYTES + 80 * BATCH, stdio: ["pipe", "pipe", "ignore"],
    });
  } catch { return null; }
}

// Require the whole ordered reply, including each final newline, before
// admitting any body. Even a truncation between objects loses the batch.
function bodies(root, cache, entries) {
  const out = batch(root, "--batch", entries.map(e => e.id));
  if (!out) return;
  const complete = [];
  let offset = 0;
  for (const { id, size } of entries) {
    const header = `${id} blob ${size}\n`, start = offset + header.length, end = start + size;
    if (out[end] !== 10 || out.toString("utf8", offset, start) !== header) return;
    const body = out.subarray(start, end);
    if (!matches(id, body)) return;
    complete.push([id, body]);
    offset = end + 1;
  }
  if (offset !== out.length) return;
  for (const [id, body] of complete) keep(cache, id, body.toString("utf8"));
}

// UTF-8 byte length bounds decoded code units. Reserve bytes before asking for
// bodies, charge actual text lengths afterwards, and leave larger files to the worker.
function fetchFitting(root, cache, ids) {
  const lines = batch(root, "--batch-check", ids)?.toString("utf8").split("\n");
  if (!lines || lines.pop() !== "" || lines.length !== ids.length) return;
  let entries = [], bytes = 0;
  for (const [i, id] of ids.entries()) {
    const found = /^([0-9a-f]{40,64}) blob (\d+)$/u.exec(lines[i]);
    if (!found || found[1] !== id) continue;
    const size = Number(found[2]);
    if (size > TEXT_KEPT || textsHeld + bytes + size > TEXT_ALL) continue;
    if (bytes + size > BODY_BYTES) {
      bodies(root, cache, entries);
      entries = [];
      bytes = 0;
    }
    entries.push({ id, size });
    bytes += size;
  }
  if (entries.length) bodies(root, cache, entries);
}

export function prefetch(root, rev, paths) {
  const l = listing(root, rev), pending = new Map(), want = new Set();
  const cache = originals(root);
  for (const at of paths) {
    if (!l.blobs.has(at) && !l.linked.has(at)) continue;
    const key = textKey(root, rev, at), id = l.ids.get(at);
    if (texts.has(key)) continue;
    pending.set(key, id);
    if (!cache.has(id)) want.add(id);
  }
  const ids = [...want];
  for (let from = 0; from < ids.length && textsHeld < TEXT_ALL; from += BATCH)
    fetchFitting(root, cache, ids.slice(from, from + BATCH));
  for (const [key, id] of pending) if (cache.has(id)) texts.set(key, cache.get(id));
}
// The path a walk at a commit reached, and what it is there: the checkout's root, which no listing names (as a link to
// ".." from a folder at the root leads to), and any folder a "tree", a file a "blob", anything else a submodule's.
function reached(f, blobs, dirs, others) {
  if (f === "." || dirs.has(f)) return { f, type: "tree" };
  if (blobs.has(f)) return { f, type: "blob" };
  return others.has(f) ? { f, type: "commit" } : null;
}
// The files and links of the commit `rev`, git asked once for each commit: { blobs, links, linked, ids, others, dirs,
// children, first, failed }; its bound (bytes of names) may be lowered for a test.
export const listings = new Map(), LISTING_MAX = Number(process.env.AGENT_TOOLS_LISTING_MAX) > 0 ? Number(process.env.AGENT_TOOLS_LISTING_MAX) : 1 << 28;
export function listing(root, rev) {
  const key = `${root}\0${rev}`;
  if (listings.has(key)) return listings.get(key);
  let out = "", failed = false;
  // (a commit git cannot list, an error or names past the bound, is said, never read as one with nothing in it; where
  // there is no such commit, as before a project's first, there is nothing to list)
  const git = (args, opts = {}) => gitExec(["--no-replace-objects", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], ...opts });
  try { out = git(["ls-tree", "-r", "-t", "-z", rev], { maxBuffer: LISTING_MAX }); } catch { try { git(["rev-parse", "-q", "--verify", `${rev}^{commit}`]); failed = true; } catch { /* (no commit) */ } }
  const listed = out.split("\0").filter(Boolean).map(l => { const tab = l.indexOf("\t"), [mode, , id] = l.slice(0, tab).split(" "); return [mode, l.slice(tab + 1), id]; });
  // (each path's first entry, a folder's too, an empty one among them, as `git ls-tree rev -- path` names it first; the
  // folders are no file, link or submodule, so the rest of the listing reads the other entries)
  const first = new Map();
  for (const [mode, at, id] of listed) if (!first.has(at)) first.set(at, [mode, id]);
  const entries = listed.filter(([mode]) => mode !== "040000");
  // (a file is a plain or an executable blob; a submodule's entry, 160000, is no file the commit holds)
  const found = { blobs: new Set(entries.filter(([mode]) => mode === "100644" || mode === "100755").map(([, at]) => at)), links: entries.filter(([mode]) => mode === "120000").map(([, at]) => at) };
  found.linked = new Set(found.links);
  // (each entry's object, a file's blob or a submodule's commit, by its path)
  found.ids = new Map(entries.map(([, at, id]) => [at, id]));
  // (and any other entry, a submodule's among them, and the folders on every entry's way, each by its path)
  found.others = new Set(entries.filter(([mode]) => mode !== "100644" && mode !== "100755" && mode !== "120000").map(([, at]) => at));
  // (a submodule's entry by its path, with the commit it names)
  found.gitlinks = new Map(entries.filter(([mode]) => mode === "160000").map(([, at, id]) => [at, id]));
  found.dirs = parentFolders(found.ids.keys());
  // (the names in each folder, "." the root's, built once)
  found.children = new Map();
  for (const at of [...entries.map(([, a]) => a), ...found.dirs]) {
    const cut = at.lastIndexOf("/"), dir = cut < 0 ? "." : at.slice(0, cut);
    if (!found.children.has(dir)) found.children.set(dir, new Set());
    found.children.get(dir).add(at.slice(cut + 1));
  }
  found.first = first;
  found.failed = failed;
  listings.set(key, found);
  return found;
}
