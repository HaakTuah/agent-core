// GitHub's dependency graph cannot compare an operator's offline archive
// with a separately supplied digest and one committed Cargo.lock row.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pinnedCargo } from "./cargo-committed.mjs";
import { lockIdentity } from "./cargo-inventory.mjs";
import { firstLink, inProject, liesOutside } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { MIB, ownText } from "./own-read.mjs";
import { installed } from "./packages.mjs";
import { OID, guardProcess } from "./revision.mjs";
import { started } from "./started.mjs";
import { typedToml } from "./toml.mjs";
guardProcess();

const folder = own`FAIL: No separate Cargo evidence directory. Mend: set CORE_CARGO_EVIDENCE to a canonical absolute local directory outside the checkout with no links`;
const reference = own`FAIL: Missing or invalid Cargo reference. Mend: supply a separate reference.toml of at most 8192 bytes as in setup/reference-rust.md, with a verified registry checksum`;
const incomplete = own`FAIL: Incomplete committed Cargo evidence. Mend: run at the checkout root and check Git access, inventory limits, missing lists, invalid rows and duplicates`;

function separate(root, dir) {
  if (!dir || dir.length > 4096 || !path.isAbsolute(dir) || /^[\\/]{2}/u.test(dir)) return false;
  try {
    return !firstLink(dir) && fs.realpathSync.native(dir) === dir && liesOutside(root, dir) && liesOutside(dir, root);
  } catch { return false; }
}

// The inventory identifies registry and sparse rows. An @ in the path is
// data. Reject userinfo, even an empty @ that URL would silently strip.
// Check delimiters directly since URL.search and URL.hash hide bare ? and #.
function registry(source) {
  const literal = source.slice(source.indexOf("+") + 1);
  if (/[?#]/u.test(literal)) return false;
  try {
    const url = new URL(literal);
    return url.protocol === "https:" && !url.username && !url.password && url.href === literal;
  } catch { return false; }
}

function evidence(dir, name, bound, bytes = false) {
  const file = path.join(dir, name);
  if (firstLink(file)) return null;
  return ownText(file, { root: dir, linked: false, single: true, bound, bytes });
}

const lockPath = file => inProject(file) && file.length <= 1024 && !/[\\<>]/u.test(file) && path.posix.normalize(file) === file;

function readReference(text) {
  if (!text || text.includes("\ufffd")) return null;
  try {
    const ref = typedToml(text);
    const strings = ["commit", "blob", "lock", "source", "name", "version", "checksum"];
    if (Object.keys(ref).length !== 8 || !strings.every(k => typeof ref[k] === "string")) return null;
    if (!OID.test(ref.commit) || !OID.test(ref.blob) || !/^[a-f0-9]{64}$/u.test(ref.checksum)) return null;
    if (!lockPath(ref.lock)) return null;
    if (typeof ref.row !== "bigint" || ref.row < 1n || ref.row > BigInt(MIB)) return null;
    return ref;
  } catch { return null; }
}

function compareRow({ commit, entries, inventory }, ref) {
  const { unread, locks, manifests } = inventory;
  if (unread.length || inventory.origins.has("unread")) return incomplete;
  if (commit !== ref.commit || entries.get(ref.lock) !== ref.blob) {
    return own`FAIL: Cargo lock pin differs. Mend: confirm the reviewed HEAD commit, lock path and full Git blob ID`;
  }
  const lock = locks.find(l => l.lockPath === ref.lock);
  if (!lock || !manifests.includes(path.posix.join(path.posix.dirname(ref.lock), "Cargo.toml"))) return incomplete;
  const at = Number(ref.row) - 1, row = lock.rows[at];
  if (lock.origins[at] !== "registry" || row.replace !== undefined || !registry(row.source)) {
    return own`FAIL: Unsupported Cargo row. Mend: choose a numbered registry row with a plain HTTPS index and no replacement and review other origins separately`;
  }
  const identity = lockIdentity(ref);
  if (lockIdentity(row) !== identity) return own`FAIL: Cargo identity differs. Mend: compare the row number, literal source, name and complete version with the independent record`;
  if (locks.some(l => l.rows.some(p => lockIdentity(p) === identity && p.checksum !== ref.checksum))) {
    return own`FAIL: Cargo lock checksum conflicts with the reference. Mend: reconcile every lock for this identity with independently authenticated registry data before updating`;
  }
  return null;
}

// A match concerns only these bytes and this claim. The caller controls both
// files separately from the candidate and must authenticate the reference.
export function compareArchive(root, dir, snapshot) {
  if (!snapshot) return incomplete;
  if (!separate(root, dir)) return folder;
  const ref = readReference(evidence(dir, "reference.toml", 8192));
  if (!ref) return reference;
  const mismatch = compareRow(snapshot, ref);
  if (mismatch) return mismatch;
  const bytes = evidence(dir, "package.crate", 16 * MIB, true);
  if (!bytes?.length) return own`FAIL: Cargo archive unavailable. Mend: supply the original nonempty package.crate as a regular unlinked file of at most 16 MiB`;
  if (createHash("sha256").update(bytes).digest("hex") !== ref.checksum) {
    return own`FAIL: Cargo archive SHA-256 differs. Mend: obtain the original compressed bytes independently and investigate any substitution`;
  }
  return null;
}

if (started(import.meta.url)) {
  const dir = process.env.CORE_CARGO_EVIDENCE;
  delete process.env.CORE_CARGO_EVIDENCE;
  // A synced copy normally attempts an install on demand. Stay offline here.
  process.env.CORE_PACKAGES_UNREACHED = "1";
  let failure;
  try {
    if (process.argv.length !== 2 || !dir) failure = folder;
    else if (!installed("smol-toml")) failure = own`FAIL: Cargo reader unavailable. Mend: use a verified core with its locked TOML reader already installed`;
    else failure = compareArchive(".", dir, pinnedCargo("."));
  } catch { failure = incomplete; }
  if (failure) {
    console.error(failure);
    process.exitCode = 1;
  } else console.log("Cargo archive SHA-256 matches the supplied reference and one pinned lock row. Provider authentication, source selection, resolution, contents, build inputs, licences, advisories and policy unchecked.");
}
