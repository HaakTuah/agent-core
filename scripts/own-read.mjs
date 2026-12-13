// The one reader of the files the core's scripts read (#1579; floor/topics/weaknesses.md, "A weakness fixed twice is
// fixed at its root"): every script of `scripts/` reads a file's content here and nowhere else, which
// scripts/one-reader.mjs holds. A file is read only where it lies inside the folder its reader names (`root`, the
// project's by default), every link on its way followed (guards.mjs, leadsOut), and only where it is a regular file
// within a bound, through one descriptor opened without waiting, so that a link out of the project, a device, a pipe, a
// folder or a file past the bound is never read. Node's own modules and guards.mjs beside it.
//
//   import { ownText, readOwn } from "./own-read.mjs";
//   ownText(file, { root, bound, bytes, linked, head, tail, single })   the text, or null where it is not read
//   readOwn(file, { root, bound, bytes, linked })   the text, or it throws, as fs.readFileSync does, saying why
//   named(file, root)                               a file's name for a refusal, from root
//   coreText(file, { bound, bytes })                a file of the core's own, from the core's root, or it throws
//   inputText()                                     what the script was given on its standard input
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leadsOut } from "./guards.mjs";
import { own } from "./own-mend.mjs";

export const MIB = 1 << 20;

// Temporary #2684 diagnostic. Only the working tree caller supplies a tally, for one synchronous read at a time.
let tally;
function timed(key, call) {
  if (!tally) return call();
  const start = performance.now();
  try { return call(); } finally {
    const elapsed = performance.now() - start;
    const row = tally[key] ??= [0, 0];
    row[0] += elapsed;
    row[1]++;
  }
}
export function readerTimes(totals, call) {
  const previous = tally;
  tally = totals;
  try { return timed("total", call); } finally { tally = previous; }
}

/** The text of the file at `file`, where it lies inside the folder `root` (the folder the script runs in where none is
 *  given), every link on its way followed, and is a regular file of at most `bound` bytes (a mebibyte where none is
 *  given); else null. Given `bytes`, its bytes, as a Buffer. Given `{ linked: false }`, a link itself is no regular
 *  file, whatever it leads to. Given `head`, a count of bytes, the first `head` bytes of it alone, whatever its size,
 *  so that a file's kind is told without reading it whole; given `tail`, its last `tail` bytes alone so (given both,
 *  `head`). Given `{ single: true }`, a file that has a second name (a hard link) is no regular file. So a link inside
 *  the folder reads as the file it leads to, and one that leads out of it, or to a device, a pipe or a folder, reads as
 *  none. */
export const ownText = (file, options = {}) => attempt(file, options).value;

/** As ownText, but where nothing is read it throws, as fs.readFileSync does: an Error with `code` "ENOENT" where nothing
 *  stands at `file`, else "ENOTOWN", its message naming the file and why it was not read, and its mend. */
export function readOwn(file, options = {}) {
  const got = attempt(file, options);
  if (got.value !== null) return got.value;
  throw Object.assign(new Error(`${JSON.stringify(named(file, options.root))} ${got.why}`), { code: got.code });
}

// How a refusal names the file (readOwn's, and a caller's that words its own): from `root` where one is given (so a
// person's home folder is never in it), else as given; a file that lies out of `root` by its name, only by its own name.
export function named(file, root) {
  const text = String(file);
  if (typeof root !== "string" || (typeof file !== "string" && !(file instanceof URL))) return text;
  const rel = path.relative(path.resolve(root), path.resolve(file instanceof URL ? fileURLToPath(file) : file));
  return rel === "" || rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel) ? path.basename(text) : rel;
}

/** The core's own folder, which holds `scripts/` (the copy's, in a project), and a file of it, from that folder, as
 *  readOwn reads it there: so a link in the copy that leads out of it is not read. */
export const CORE_ROOT = fileURLToPath(new URL("..", import.meta.url));
export const coreText = (file, options = {}) => readOwn(path.join(CORE_ROOT, file), { ...options, root: CORE_ROOT });

/** The bound on a standard input: 64 mebibytes, so that a hook's whole input is read (the hooks that run alone write it
 *  again, each held in step by its test). */
export const STDIN = 64 * MIB;
/** What the script was given on its standard input, as text: at most `bound` bytes (STDIN), else it throws. `from`, the
 *  descriptor read, is the standard input's where none is given. */
export function inputText({ bound = STDIN, from = 0 } = {}) {
  const text = readAtMost(from, bound);
  if (text === null) throw Object.assign(new Error(`the standard input is past ${bound} bytes, and is not read`), { code: "ENOTOWN" });
  return text.toString("utf8");
}

const NOT_OWN = own`is no regular file inside the folder it is read from, within its bound (a link that leads out of it, a device, a folder, a pipe, a file too large), so it is not read. Mend: put the file itself there, at most its bound in size`;

// The read: { value } where it was read, else { value: null, code, why }.
function attempt(file, { root = ".", bound = MIB, bytes = false, linked = true, head, tail, single = false } = {}) {
  const missing = { value: null, code: "ENOENT", why: "is not there" };
  if (typeof file !== "string" && !(file instanceof URL)) return { value: null, code: "ENOTOWN", why: "is no path" };
  const at = file instanceof URL ? fileURLToPath(file) : file;
  // (only a path where nothing stands is missing, a file standing where a folder of it should be among them; one that
  // cannot be looked at otherwise, a folder on its way not searchable, is not read, and says why)
  const failed = (() => { try { timed("lstat", () => fs.lstatSync(at)); return null; } catch (e) { return e.code ?? "an error"; } })();
  if (failed === "ENOENT" || failed === "ENOTDIR") return missing;
  if (failed) return { value: null, code: "ENOTOWN", why: own`cannot be looked at (${failed}), so it is not read. Mend: let this user read each folder on its way, and name it by a path the system takes` };
  if (timed("before", () => leadsOut(root, at))) return { value: null, code: "ENOTOWN", why: NOT_OWN };
  const value = regular(at, { root, linked, bound, head, tail, single });
  if (value === null) return { value: null, code: "ENOTOWN", why: NOT_OWN };
  return { value: bytes ? value : timed("decode", () => value.toString("utf8")) };
}

const isLink = file => { try { return fs.lstatSync(file).isSymbolicLink(); } catch { return false; } };

// The bytes of the regular file at `file`, read through one descriptor so that what is checked is what is read: opened
// once, without following a link where `linked` is false and without waiting (a pipe swapped in stops nothing), where
// the platform gives those flags, then checked open: its kind, its size, its count of names where `single` asks one,
// that the path, looked at again, still lies inside `root` and leads to the file open, and, where the system names an
// open file (openedInside), that the file open lies inside `root` too. At most `bound` bytes of it
// are read, or its first `head` or last `tail` alone. Null where it is not there, is no regular file (a link, where
// `linked` is false), is past the bound or cannot be read.
function regular(file, { root, linked, bound, head, tail, single }) {
  const part = partOf(head, tail), most = part === undefined ? bound : Number.MAX_SAFE_INTEGER;
  // (where the platform gives no flag that refuses a link as it opens, as Windows, the link is refused before it)
  if (!linked && fs.constants.O_NOFOLLOW === undefined && isLink(file)) return null;
  // (where it follows a link, what the link leads to is looked at first, and opened only where it is a regular file)
  const seen = linked ? timed("stat", () => lookedAt(file, most)) : undefined;
  if (seen === null) return null;
  let fd;
  try { fd = timed("open", () => fs.openSync(file, flags(linked))); } catch { return null; }
  try {
    const stat = timed("fstat", () => fs.fstatSync(fd));
    if (!timed("same", () => same(stat, most, seen ?? lookedAt(file, most))) || (single && stat.nlink !== 1) || timed("after", () => leadsOut(root, file)) || !timed("inside", () => openedInside(fd, root))) return null;
    return timed("content", () => readPart(fd, stat.size, { bound, head, tail, part }));
  } catch { return null; } finally { timed("close", () => fs.closeSync(fd)); }
}
// The folder where the system names each open descriptor's own file (Linux's), or null where it names none.
const FDS = process.platform === "linux" && fs.existsSync("/proc/self/fd") ? "/proc/self/fd" : null;
/** Whether the file open at `fd` lies inside `root`, read from the descriptor itself where the system names its file
 *  (Linux): the name the system gives it, read once and walked no further, against root's real place, so that where it
 *  lies is that of the file read; a name that is not whole or of a file removed is none. Elsewhere true, the path's
 *  own look after the open standing alone. */
export function openedInside(fd, root) {
  if (FDS === null) return true;
  let name, top;
  try { name = fs.readlinkSync(`${FDS}/${fd}`); top = fs.realpathSync.native(root); } catch { return false; }
  if (!path.isAbsolute(name) || name.endsWith(" (deleted)")) return false;
  const rel = path.relative(top, name);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}
// The part of a file read alone, its first bytes or its last, by which count was given, `head` before `tail`: a file of
// any size is read so, never past them. Undefined where neither was.
const partOf = (head, tail) => [["head", head], ["tail", tail]].find(([, n]) => Number.isSafeInteger(n) && n >= 0)?.[0];
// What is read of the open file: all of it within `bound`, or its first `head` or last `tail` bytes, as `part` names.
const readPart = (fd, size, { bound, head, tail, part }) => (part === undefined ? readAtMost(fd, bound, false, size) : part === "tail" ? readEnd(fd, size, tail) : readAtMost(fd, head, true));
// The flags a file is opened with: to read, without waiting, and without following a link where `linked` is false, where
// the platform gives those flags.
const flags = linked => { const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants; return O_RDONLY | (linked ? 0 : O_NOFOLLOW ?? 0) | (O_NONBLOCK ?? 0); };
// Whether the file open is a regular file within `most` bytes, and the one its path leads to when looked at (`seen`).
const same = (stat, most, seen) => seen !== null && stat.isFile() && stat.size <= most && stat.dev === seen.dev && stat.ino === seen.ino;
// What the path leads to, where it is a regular file within `bound` bytes; else null.
function lookedAt(file, bound) {
  try { const seen = fs.statSync(file); return seen.isFile() && seen.size <= bound ? seen : null; } catch { return null; }
}
// The last `n` bytes of the open descriptor of a file of `size` bytes, read from where they start.
function readEnd(fd, size, n) {
  const from = Math.max(0, size - n), b = Buffer.alloc(size - from);
  let got = 0;
  for (let k; got < b.length && (k = fs.readSync(fd, b, got, b.length - got, from + got)) > 0;) got += k;
  return b.subarray(0, got);
}
// The bytes an open descriptor holds, or null past `bound` bytes: one byte past it is asked, so that a file grown since
// it was checked is read as past it. Given `first`, its first `bound` bytes, never null.
function readAtMost(fd, bound, first = false, size = Infinity) {
  const chunks = [];
  let total = 0;
  while (first ? total < bound : total <= bound) {
    // (use the open file's size only to save allocating two full chunks for a small file. Ask beyond it too,
    // and once past it take full chunks again, still within the caller's bound and the byte that tests it)
    const room = total <= size ? size + 1 - total : Infinity;
    const chunk = timed("allocate", () => Buffer.alloc(Math.min(1 << 16, bound + (first ? 0 : 1) - total, room)));
    let n;
    // (a pipe on Windows ends with the error EOF, where elsewhere a read of none ends it)
    try { n = timed(total === 0 ? "firstRead" : "laterRead", () => fs.readSync(fd, chunk, 0, chunk.length, null)); } catch (e) { if (e.code === "EOF") break; throw e; }
    if (n === 0) break;
    chunks.push(chunk.subarray(0, n)); total += n;
  }
  return total > bound ? null : timed("assemble", () => Buffer.concat(chunks));
}
