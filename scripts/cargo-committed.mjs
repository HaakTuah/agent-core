// #764. Each commit supplies its own Cargo paths, copy identity, exclusions and bytes.
// The index is still the licence check's authority for npm.
import { readBlobs } from "./blobs.mjs";
import { SETTINGS } from "./cargo-config.mjs";
import { CARGO_FILE, FILES, cargoInventory } from "./cargo-inventory.mjs";
import { MANIFEST, OWN, readCore } from "./core-path.mjs";
import { gitSync } from "./git-entry.mjs";
import { trackedIn } from "./licence-locks.mjs";
import { OID, REVISION, guardProcess } from "./revision.mjs";
guardProcess();

const MAX = 16 << 20;
const unavailable = "Git checkout unavailable or 16 MiB listing or batch limit exceeded";
const runIn = (root, caught = false) => (args, ids, maxBuffer = MAX) => {
  const result = gitSync(["--no-replace-objects", ...args], {
    cwd: root, caught, timeout: 10000, maxBuffer, input: ids ? ids.join("\n") + "\n" : undefined,
    stdio: [ids ? "pipe" : "ignore", "pipe", "pipe"],
    env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
  });
  if (result.status !== 0 || result.error || result.signal || result.stderr.length) throw new Error(unavailable);
  return result.stdout;
};

function listing(data) {
  const rows = data.toString("utf8").split("\0");
  if (rows.pop() !== "") throw new Error(unavailable);
  return rows;
}

// As in select.mjs, include HEAD so even a staged deletion triggers a tree read.
// M can mean either an unmerged index entry or an overlaid path. On ambiguity
// use the unchanged npm listing and ask HEAD directly.
export function licencePaths(root) {
  const run = runIn(root);
  try {
    const rows = listing(run(["ls-files", "-tz", "--with-tree=HEAD"], null, 1 << 29));
    if (rows.every(row => /^[HS] /u.test(row))) {
      const tracked = rows.map(row => row.slice(2));
      return { tracked, cargo: tracked.some(f => CARGO_FILE.test(f)) ? scope(run) : null };
    }
  } catch { /* No HEAD yet, or the combined listing failed. */ }
  const tracked = trackedIn(root);
  return { tracked, cargo: scope(run, tracked) };
}

function blobs(ids, run) {
  const { text } = readBlobs(ids, run);
  if (!text) throw new Error("Cargo blobs unavailable");
  return text;
}

function tree(run, revision) {
  const entries = new Map();
  for (const line of listing(run(["ls-tree", "-rtz", revision]))) {
    const tab = line.indexOf("\t"), file = line.slice(tab + 1);
    if (tab < 0 || !file) throw new Error(unavailable);
    if (file !== MANIFEST && file !== OWN && !CARGO_FILE.test(file) && !SETTINGS.test(file)) continue;
    const [mode, type, id] = line.slice(0, tab).split(" ");
    if (type === "tree" && /(?:^|\/)\.cargo$/u.test(file)) continue;
    const regular = type === "blob" && /^100(644|755)$/u.test(mode) && OID.test(id);
    entries.set(file, regular && !file.includes("\ufffd") && !entries.has(file) ? id : null);
  }
  return entries;
}

function scope(run, fallback = null, revision = "HEAD") {
  try {
    // An empty, newly initialized checkout can have no HEAD yet. A staged
    // Cargo list there still needs the unavailable-evidence report.
    if (fallback && !fallback.some(f => CARGO_FILE.test(f)) && !run(["rev-parse", "--revs-only", "HEAD"]).length) return null;
    const entries = tree(run, revision);
    let files = [...entries.keys()].filter(f => CARGO_FILE.test(f));
    const unread = [];
    if (files.length && entries.has(MANIFEST) && !entries.get(OWN)) {
      const id = entries.get(MANIFEST);
      const text = blobs([id], run).get(id);
      const copy = text && !text.includes("\ufffd") && readCore(text).path;
      if (copy) {
        for (const file of entries.keys()) if (file.startsWith(copy)) entries.delete(file);
        files = files.filter(f => entries.has(f));
      } else unread.push(`${MANIFEST} unreadable or invalid in ${revision === "HEAD" ? "HEAD" : "the base"}, no copy excluded`);
    }
    return { files, unread, entries, run };
  } catch { return { files: [], unread: [unavailable], entries: null, run: null }; }
}

// A standalone Cargo report needs no npm or index listing. Use the same HEAD
// snapshot for the paths and the blob reads, even after a staged deletion.
export function cargoAtHead(root) {
  const cargo = scope(runIn(root));
  return committedCargo(root, { tracked: cargo.files, cargo });
}

// Other consumers can use the same inventory directly. The licence check passes
// its own listing so a clean project with no Cargo lists needs no second call.
export function committedCargo(root, { cargo } = licencePaths(root)) {
  if (cargo === null) return cargoInventory([]);
  return readInventory(cargo ?? scope(runIn(root)));
}

function readInventory({ files, unread, entries, run }) {
  if (!files.length) return { ...cargoInventory([]), unread };
  try {
    const text = blobs(files.slice(0, FILES).map(f => entries.get(f)), run);
    const result = cargoInventory(files, f => text.get(entries.get(f)));
    result.unread.unshift(...unread);
    return result;
  } catch { return { ...cargoInventory([]), unread: [...unread, unavailable] }; }
}

// Resolve once, through the same guarded Git as the tree read. A tree alone,
// an option, a path or a replacement object cannot supply a base commit.
function commit(run, ref) {
  if (typeof ref !== "string" || ref.length > 1024 || !REVISION.test(ref)) return null;
  const id = run(["rev-parse", "--verify", "--end-of-options", ref + "^{commit}"]).toString().trim();
  return OID.test(id) && (!OID.test(ref) || id === ref) ? id : null;
}

// A shallow boundary or a replacement can hide a merge from baseOf. Read
// just enough of the original commit to distinguish zero, one or more parents.
function firstOfMerge(run) {
  const [tree, first, second] = run(["cat-file", "commit", "HEAD"]).toString("latin1").split("\n", 3);
  const id = tree.slice(5);
  if (!tree.startsWith("tree ") || !OID.test(id)) throw new Error(unavailable);
  for (const line of [first, second]) {
    if (line?.startsWith("author ")) return null;
    if (!line?.startsWith("parent ") || line.length !== id.length + 7 || !OID.test(line.slice(7))) throw new Error(unavailable);
  }
  return first.slice(7);
}

// Only the CLI supplies LOOKUP_BASE. Its HEAD^1 means the first parent of
// a merge. Never silently substitute a different base for a named one.
function baseCommit(run, base, named) {
  if (named === null) return commit(run, base);
  if (typeof named !== "string") return null;
  const first = firstOfMerge(run);
  if (base !== null && (base !== "HEAD^1" || !first)) return null;
  if (!named || named === "HEAD^1") return first && commit(run, first);
  if (named.length !== 40 || !OID.test(named)) return null;
  return first && first !== named ? null : commit(run, named);
}

export function cargoBase(root, base, named = null) {
  const run = runIn(root);
  try {
    const id = baseCommit(run, base, named);
    if (!id) return null;
    const cargo = scope(run, null, id);
    return cargo.entries ? readInventory(cargo) : null;
  } catch { return null; }
}

// For a private comparison, reject a subdirectory and take the tree and blob
// IDs from the same commit even if HEAD moves. Report no paths or Git settings.
export function pinnedCargo(root) {
  const run = runIn(root, true);
  try {
    const head = run(["rev-parse", "--is-inside-work-tree", "--show-prefix", "--verify", "HEAD^{commit}"]);
    const [inside, prefix, commit, ...end] = head.toString("utf8").split("\n");
    if (inside !== "true" || prefix !== "" || !OID.test(commit) || end.length !== 1 || end[0] !== "") return null;
    const cargo = scope(run, null, commit);
    if (!cargo?.entries) return null;
    return { commit, entries: cargo.entries, inventory: readInventory(cargo) };
  } catch { return null; }
}
