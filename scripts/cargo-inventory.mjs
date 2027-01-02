// #764. Report-only evidence from Cargo lists. Neither TOML syntax nor a lock entry proves a resolved
// edge, owner, source, digest, licence or advisory result. Retain every row in order, including duplicates.
// Only use sources and dependency strings as data. Never follow them or expose them in a report.
import { posix } from "node:path";
import { manifestOrigins, note, originOf, originReports, table, versionOk, visible } from "./cargo-origins.mjs";
import { logged, noSignInWhole, unmarkedEnd } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { typedToml, TomlUnreached } from "./toml.mjs";
import { BLOB_MAX } from "./blobs.mjs";

export const CARGO_FILE = /(^|\/)Cargo\.(toml|lock)[ .]*$/iu;
export const FILES = 128;
export const label = f => f.length > 1024 ? "(Cargo path over 1024 characters)" : unmarkedEnd(logged(noSignInWhole(f)));
export const nameOk = n => typeof n === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(n);

// Preserve each raw dependency reference without guessing which identity or role it denotes.
function referenceOk(ref) {
  if (typeof ref !== "string" || ref.length > 4096) return false;
  const [name, version, source, extra] = ref.split(" ");
  if (!nameOk(name) || extra !== undefined) return false;
  if (version !== undefined && !versionOk(version)) return false;
  return source === undefined || (visible(source) && /^\((registry|git|sparse)\+https:\/\/.+\)$/u.test(source));
}

function packageRow(row, origin) {
  if (!["local", "git", "registry"].includes(origin)) return null;
  const { name, version, source = null, checksum = null, dependencies = [] } = row;
  if (!nameOk(name) || !versionOk(version)) return null;
  if (!Array.isArray(dependencies) || !dependencies.every(referenceOk)) return null;
  if (row.replace !== undefined && !referenceOk(row.replace)) return null;
  return { name, version, source, checksum, dependencies, ...(row.replace !== undefined ? { replace: row.replace } : {}) };
}

export const lockIdentity = p => JSON.stringify([p.name, p.version, p.source]);

// A readable manifest can still contain an unread dependency table.
export const unreadCargo = ({ unread, origins }) => unread.length > 0 || origins.has("unread");

function readLock(file, data, result) {
  if (![3n, 4n].includes(data.version)) return "unsupported Cargo.lock version (expected integer 3 or 4)";
  if (!Array.isArray(data.package) || !data.package.length) return "no locked package list";
  const seen = new Set();
  let malformed = 0, duplicate = 0;
  const where = label(file), origins = new Array(data.package.length);
  const rows = data.package.map((row, i) => {
    const at = "row " + (i + 1);
    const [origin, conflict] = originOf(row);
    if (conflict) note(result.origins, conflict, where, at);
    origins[i] = origin;
    note(result.origins, origin, where, at);
    const p = conflict ? null : packageRow(row, origin);
    if (!p) { malformed ||= i + 1; return null; }
    if (p.replace !== undefined) note(result.origins, "replacement", where, at);
    const id = lockIdentity(p);
    if (seen.has(id)) {
      duplicate ||= i + 1;
      note(result.origins, "duplicate", where, at);
    }
    seen.add(id);
    return p;
  });
  result.locks.push({ lockPath: file, rows, origins });
  if (malformed) result.unread.push(`${label(file)} malformed or unsupported package evidence from row ${malformed}`);
  if (duplicate) result.unread.push(`${label(file)} duplicate identity from row ${duplicate}`);
  return null;
}

function parseList(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > BLOB_MAX || text.includes("\ufffd")) return "missing, unreadable or over 1 MiB";
  try { return typedToml(text); } catch (e) {
    return e instanceof TomlUnreached ? "TOML reader unavailable" : "invalid TOML";
  }
}

// A version marker alone says nothing about the owner. Keep the selected
// root's evidence separate, including for workspaces with no package of their own.
function declarations(file, { workspace, package: pkg, project }, result) {
  const alternate = project !== undefined || pkg?.workspace !== undefined;
  if (pkg) {
    const { name, version } = pkg;
    const inherits = table(version) && version.workspace === true && Object.keys(version).length === 1;
    const directChild = workspace === undefined && !alternate;
    result.localPackages.set(file, { name, version: versionOk(version) ? version : null, inherits, directChild });
  }
  if (alternate || !table(workspace?.package) || workspace.exclude !== undefined) return;
  const { members = [], package: { version } } = workspace;
  if (!versionOk(version) || !Array.isArray(members) || members.length > FILES) return;
  // A single literal directory component. No expansion, normalization or traversal.
  if (!members.every(nameOk) || new Set(members).size !== members.length) return;
  result.workspaces.set(file, { version, members });
}

function readList(file, data, result) {
  if (typeof data === "string") return data;
  if (posix.basename(file) === "Cargo.lock") return readLock(file, data, result);
  if (posix.basename(file) !== "Cargo.toml") return "nonstandard Cargo file name";
  if (data.workspace !== undefined && !table(data.workspace)) return "invalid workspace table";
  if ((!data.workspace || data.package !== undefined) && !nameOk(data.package?.name)) return "no readable package name";
  manifestOrigins(data, result.origins, label(file));
  declarations(file, data, result);
  result.manifests.push(file);
  return null;
}

/** Project paths and a bounded reader of committed bytes decoded as text. A null package is an unread row.
 *  No path is bound to an owner until the effective workspace has been independently verified. */
export function cargoInventory(tracked, read) {
  const result = { manifests: [], localPackages: new Map(), workspaces: new Map(), locks: [], unread: [], origins: new Map() };
  const files = tracked.filter(f => CARGO_FILE.test(f));
  if (files.length > FILES) result.unread.push(`${files.length - FILES} Cargo files beyond the ${FILES} file limit`);
  // A single blob can occur under several owners. Parse those bytes once,
  // but charge every occurrence and preserve its own positions and unknowns.
  const lists = files.slice(0, FILES).map(file => [file, read(file)]);
  const last = new Map(lists.map(([file, text]) => [text, file])), parsed = new Map();
  let remaining = 16 * BLOB_MAX;
  for (const [file, text] of lists) {
    if (typeof text === "string") remaining -= Buffer.byteLength(text);
    if (remaining < 0) { result.unread.push(`${label(file)}: 16 MiB total read limit exceeded`); continue; }
    if (!parsed.has(text)) parsed.set(text, parseList(text));
    const fault = readList(file, parsed.get(text), result);
    if (last.get(text) === file) parsed.delete(text);
    if (fault) result.unread.push(`${label(file)}: ${fault}`);
  }
  const adjacent = new Set(result.manifests.map(f => posix.dirname(f)));
  for (const { lockPath } of result.locks) {
    if (!adjacent.has(posix.dirname(lockPath))) note(result.origins, "owner", label(lockPath), "(no adjacent manifest read)");
  }
  return result;
}

export function cargoReports({ manifests, locks, unread, origins }) {
  if (!manifests.length && !locks.length && !unread.length) return [];
  const reports = locks.map(l => `${label(l.lockPath)}: ${l.rows.length} locked rows (including any unread rows)`);
  const directories = new Set(locks.map(l => posix.dirname(l.lockPath)));
  for (const f of manifests) {
    if (!directories.has(posix.dirname(f))) reports.push(`${label(f)}: no adjacent lock read, workspace ownership unknown`);
  }
  if (!locks.length) reports.push("no Cargo.lock read");
  if (!manifests.length) reports.push("no Cargo.toml read");
  for (const why of unread.slice(0, 5)) reports.push(own`Cargo evidence unavailable: ${why}. Mend: check the committed lists, reader installation and reported limits`);
  if (unread.length > 5) reports.push(`${unread.length - 5} more Cargo evidence problems`);
  reports.push(...originReports(origins));
  reports.push(own`Cargo inventory only (${manifests.length} manifests). Owners, resolution, sources, licences and vulnerabilities unchecked. Mend: verify every crate against the effective locked build, trusted source bytes, rule 10 and current advisories before relying on it`);
  return reports;
}
