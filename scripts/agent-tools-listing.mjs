// The files a commit or the working tree holds, as git lists them (listing, whose answers the readers of the project and
// its links share), and what a path holds in a commit: its entry, its kind, whether it is a file, a link or a library's.
import path from "node:path";
import { textAt, exactPath, objectAt as objectIn } from "./git-objects.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
import { own } from "./own-mend.mjs";
guardProcess();

// A commit's files as its one listing holds them, nothing followed: what a path is (reached()), a file's text, the names
// in a folder, and what a name holds, by its kind and git's object (a file's text, a link's target, a submodule's commit).
export function commitReader(root, rev, alias = f => f) {
  const l = listing(root, rev), resolve = f => reached(alias(f), l.blobs, l.dirs, l.others);
  const read = f => (l.blobs.has(alias(f)) ? textOf(root, rev, alias(f)) : null);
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
// A run keeps small blobs by git object within their repository (#2460). Above that budget, textOf still reads a
// batch at a time, holding only the current batch's bytes and decoding each file when asked for it. A single path's
// fallback (which may see replace objects) takes precedence only for that path and revision.
export const texts = new Map();
const TEXT_KEPT = 1 << 16, TEXT_ALL = 1 << 26, BATCH = 4096, BYTES = 1 << 23;
// Only prefetched paths use the listing's object. A null source keeps an unretained single read
// on that path's reader. For a displaced batch, known holds only the verified headers, never the bodies.
const sources = new Map(), planned = new Map(), known = new Map();
let textsHeld = 0, current = new Map();
export const forgetTexts = () => { texts.clear(); textsHeld = 0; sources.clear(); planned.clear(); known.clear(); current.clear(); };
const keyOf = (root, id) => `${root}\0${id}`;
const pathOf = (root, rev, at) => `${root}\0${rev}\0${at}`;
const blobAt = (l, at) => l.blobs.has(at) || l.linked.has(at) ? l.ids.get(at) : null;
function keep(key, text) {
  if (text !== null && (text.length > TEXT_KEPT || textsHeld + text.length > TEXT_ALL)) return text;
  if (text !== null) textsHeld += text.length;
  // (copy a retained slice so that it keeps no other part of the batch alive)
  texts.set(key, Buffer.isBuffer(text) ? Buffer.from(text) : text);
  known.delete(key);
  return text;
}
export function textOf(root, rev, at) {
  const pathKey = pathOf(root, rev, at);
  if (texts.has(pathKey)) return texts.get(pathKey);
  const key = sources.get(pathKey);
  if (texts.has(key)) return texts.get(key).toString("utf8");
  if (planned.has(key)) current = fetchBatch(root, planned.get(key));
  const body = current.get(key);
  if (body) return keep(key, body).toString("utf8");
  const item = known.get(key);
  if (item) {
    // A path lookup here could silently substitute a replacement. Never displace the active batch for a reread.
    const again = fetchBatch(root, [item]).get(key);
    if (!again) throw new Error(own`FAIL: git could not reread blob ${item.id} for the agent-tools check. Mend: restore the missing or damaged object and run the check again`);
    return keep(key, again).toString("utf8");
  }
  sources.set(pathKey, null);
  return keep(pathKey, textAt(root, rev, at));
}
// The listing names the objects directly, replace objects unread. Leave a failed first read to textAt for each
// path. A batch has at most BATCH headers (SHA-256, type, size and both line ends fit in 80 bytes each).
function askBatch(root, mode, ids) {
  try { return gitExec(["--no-replace-objects", "cat-file", mode], { cwd: root, input: `${ids.join("\n")}\n`, maxBuffer: BYTES + BATCH * 80, stdio: ["pipe", "pipe", "ignore"] }); }
  catch { return null; }
}
// No answer is used unless every header matches what git reported and the last body ends at the last byte.
function fetchBatch(root, batch) {
  for (const { key } of batch) planned.delete(key);
  const out = askBatch(root, "--batch", batch.map(b => b.id)), got = new Map();
  if (!out) return got;
  let at = 0;
  for (const { key, header, size } of batch) {
    const start = at + header.length + 1, end = start + size;
    if (out.toString("utf8", at, start) !== `${header}\n` || out[end] !== 10) return new Map();
    got.set(key, out.subarray(start, end));
    at = end + 1;
  }
  if (at !== out.length) return new Map();
  for (const item of batch) known.set(item.key, item);
  return got;
}
// Plan by byte count before fetching any bodies, in the order of the reader's walk (which may run backwards).
// A file larger than a batch, a missing object or a non-blob stays with the single reader.
function plan(root, ids) {
  const headers = askBatch(root, "--batch-check", ids)?.toString("utf8").split("\n");
  if (!headers || headers.length !== ids.length + 1 || headers.at(-1) !== "") return;
  let batch = [], bytes = 0;
  for (const [i, id] of ids.entries()) {
    const header = headers[i], match = /^([0-9a-f]{40,64}) blob (\d+)$/u.exec(header);
    if (!match || match[1] !== id || Number(match[2]) > BYTES) continue;
    const size = Number(match[2]), key = keyOf(root, id);
    if (bytes + size > BYTES) { batch = []; bytes = 0; }
    batch.push({ key, id, header, size });
    bytes += size;
    planned.set(key, batch);
  }
}
export function prefetch(root, rev, paths) {
  const l = listing(root, rev), ids = new Set();
  for (const at of paths) {
    const pathKey = pathOf(root, rev, at);
    if (sources.get(pathKey) === null) continue;
    const id = blobAt(l, at);
    if (!id) continue;
    const key = keyOf(root, id);
    sources.set(pathKey, key);
    if (!texts.has(key) && !planned.has(key)) ids.add(id);
  }
  const want = [...ids];
  for (let from = 0; from < want.length; from += BATCH) plan(root, want.slice(from, from + BATCH));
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
  // (each folder is built once, from the entry's own path cut at its last slash, up to one already held, whose own ways are
  // held too, so the cost is what the folders are and not the depth of each entry's way)
  found.dirs = new Set();
  for (const [, at] of entries) {
    for (let cut = at.lastIndexOf("/"); cut > 0; cut = at.lastIndexOf("/", cut - 1)) {
      const dir = at.slice(0, cut);
      if (found.dirs.has(dir)) break;
      found.dirs.add(dir);
    }
  }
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
