// #764. Report-only evidence from Cargo lists. Neither TOML syntax nor a lock entry proves a resolved
// edge, owner, source, digest, licence or advisory result. Retain every row in order, including duplicates.
// Only use sources and dependency strings as data. Never follow them or expose them in a report.
import { posix } from "node:path";
import { logged } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { typedToml, TomlUnreached } from "./toml.mjs";
import { BLOB_MAX } from "./blobs.mjs";

export const CARGO_FILE = /(^|\/)Cargo\.(toml|lock)$/iu;
export const FILES = 128;
const label = f => f.length > 1024 ? "(Cargo path over 1024 characters)" : logged(f);
const nameOk = n => typeof n === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(n);
const table = v => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
const visible = s => typeof s === "string" && s.length <= 2048 && !/[^!-~]|[<>"`\\]/u.test(s);
const numeric = s => /^(0|[1-9][0-9]*)$/u.test(s);

// A conservative lexical screen only. Leave Cargo's range semantics and the lock's freshness to Cargo.
function versionOk(version) {
  if (!visible(version)) return false;
  const [body, build, extra] = version.split("+");
  if (extra !== undefined || (build !== undefined && !segments(build, false))) return false;
  const dash = body.indexOf("-");
  if (dash >= 0 && !segments(body.slice(dash + 1), true)) return false;
  const parts = (dash < 0 ? body : body.slice(0, dash)).split(".");
  return parts.length === 3 && parts.every(numeric);
}

const segments = (s, pre) => s.split(".").every(v => /^[a-zA-Z0-9-]+$/u.test(v) && !(pre && /^0[0-9]+$/u.test(v)));

function originOk(source, checksum) {
  if (source === null) return checksum === null;
  if (!visible(source)) return false;
  if (source.startsWith("git+")) return checksum === null && /^git\+https:\/\/[^#]+#[0-9a-f]{40}$/u.test(source);
  return /^(registry|sparse)\+https:\/\/.+/u.test(source) && typeof checksum === "string" && /^[0-9a-f]{64}$/u.test(checksum);
}

// Preserve each raw dependency reference without guessing which identity or role it denotes.
function referenceOk(ref) {
  if (typeof ref !== "string" || ref.length > 4096) return false;
  const [name, version, source, extra] = ref.split(" ");
  if (!nameOk(name) || extra !== undefined) return false;
  if (version !== undefined && !versionOk(version)) return false;
  return source === undefined || (visible(source) && /^\((registry|git|sparse)\+https:\/\/.+\)$/u.test(source));
}

function packageRow(row) {
  if (!table(row)) return null;
  const { name, version, source = null, checksum = null, dependencies = [] } = row;
  if (!nameOk(name) || !versionOk(version) || !originOk(source, checksum)) return null;
  if (!Array.isArray(dependencies) || !dependencies.every(referenceOk)) return null;
  return { name, version, source, checksum, dependencies };
}

function readLock(file, data, result) {
  if (![3n, 4n].includes(data.version)) return "unsupported Cargo.lock version (expected integer 3 or 4)";
  if (!Array.isArray(data.package) || !data.package.length) return "no locked package list";
  const seen = new Set();
  let malformed = 0, duplicate = 0;
  const packages = data.package.map(packageRow);
  result.locks.push({ lockPath: file, packages });
  for (const [i, p] of packages.entries()) {
    if (!p) { malformed ||= i + 1; continue; }
    const id = JSON.stringify([p.name, p.version, p.source]);
    if (seen.has(id)) duplicate ||= i + 1;
    seen.add(id);
  }
  if (malformed) result.unread.push(`${label(file)} malformed or unsupported package evidence from row ${malformed}`);
  if (duplicate) result.unread.push(`${label(file)} duplicate identity from row ${duplicate}`);
  return null;
}

function readList(file, text, result) {
  if (typeof text !== "string" || Buffer.byteLength(text) > BLOB_MAX || text.includes("\ufffd")) return "missing, unreadable or over 1 MiB";
  let data;
  try { data = typedToml(text); } catch (e) {
    return e instanceof TomlUnreached ? "TOML reader unavailable" : "invalid TOML";
  }
  if (posix.basename(file) === "Cargo.lock") return readLock(file, data, result);
  if (posix.basename(file) !== "Cargo.toml") return "nonstandard Cargo file name";
  if (data.workspace !== undefined && !table(data.workspace)) return "invalid workspace table";
  if ((!data.workspace || data.package !== undefined) && !nameOk(data.package?.name)) return "no readable package name";
  result.manifests.push(file);
  return null;
}

/** Project paths and a bounded reader of committed bytes decoded as text. A null package is an unread row.
 *  No path is bound to an owner until the effective workspace has been independently verified. */
export function cargoInventory(tracked, read) {
  const result = { manifests: [], locks: [], unread: [] };
  const files = tracked.filter(f => CARGO_FILE.test(f));
  if (files.length > FILES) result.unread.push(`${files.length - FILES} Cargo files beyond the ${FILES} file limit`);
  let remaining = 16 * BLOB_MAX;
  for (const f of files.slice(0, FILES)) {
    const text = read(f);
    if (typeof text === "string") remaining -= Buffer.byteLength(text);
    const fault = remaining < 0 ? "16 MiB total read limit exceeded" : readList(f, text, result);
    if (fault) result.unread.push(`${label(f)}: ${fault}`);
  }
  return result;
}

export function cargoReports({ manifests, locks, unread }) {
  if (!manifests.length && !locks.length && !unread.length) return [];
  const reports = locks.map(l => `${label(l.lockPath)}: ${l.packages.length} locked rows (including any unread rows)`);
  const directories = new Set(locks.map(l => posix.dirname(l.lockPath)));
  for (const f of manifests) {
    if (!directories.has(posix.dirname(f))) reports.push(`${label(f)}: no adjacent lock read, workspace ownership unknown`);
  }
  if (!locks.length) reports.push("no Cargo.lock read");
  if (!manifests.length) reports.push("no Cargo.toml read");
  for (const why of unread.slice(0, 5)) reports.push(own`Cargo evidence unavailable: ${why}. Mend: check the committed lists, reader installation and reported limits`);
  if (unread.length > 5) reports.push(`${unread.length - 5} more Cargo evidence problems`);
  reports.push(own`Cargo inventory only (${manifests.length} manifests). Owners, resolution, sources, licences and vulnerabilities unchecked. Mend: verify every crate against the effective locked build, trusted source bytes, rule 10 and current advisories before relying on it`);
  return reports;
}
