// #278. Compare one supplied Cargo graph with HEAD by exact claims. GitHub's dependency
// graph doesn't reconcile private metadata. No build output can establish trust here.
import { fstatSync } from "node:fs";
import { posix } from "node:path";
import { parseArgs } from "node:util";
import { cargoAtHead } from "./cargo-committed.mjs";
import { lockIdentity, nameOk } from "./cargo-inventory.mjs";
import { originOf, table, versionOk } from "./cargo-origins.mjs";
import { gitSync } from "./git-entry.mjs";
import { DEEPEST, inProject, reportRules } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { inputText, MIB } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const LIMIT = 4 * MIB;
const badInput = own`FAIL: Cargo metadata unresolved. Mend: redirect one complete UTF-8 format 1 JSON file up to 4 MiB from a successful isolated frozen run. Check unique keys, package identities, workspace members, resolution root and nodes.`;
const duplicate = own`FAIL: ambiguous Cargo metadata. Mend: reconcile duplicate package IDs, name/version/source triples or manifest paths in the isolated workspace.`;
const badOwner = own`FAIL: Cargo owner unresolved. Mend: give one committed project-relative Cargo.lock and the absolute isolated checkout root. Check workspace_root and each local package name and explicit version in HEAD. Missing or inherited versions need independent verification.`;
const badInventory = own`FAIL: Cargo inventory unresolved. Mend: check the project root, local HEAD, locked TOML reader, committed lists and duplicate identities before comparing.`;
const text = s => typeof s === "string" && s.length > 0 && s.length <= 4096 && !/[\p{Cc}\p{Cs}\ufffd<>]/u.test(s);

// Require the producer's spelling. Never resolve metadata paths against this machine.
function absolute(path) {
  if (!text(path)) return null;
  const drive = /^[A-Za-z]:\\/u.test(path);
  const name = drive ? path.slice(2).replaceAll("\\", "/") : path;
  if (!name.startsWith("/") || name.includes("\\") || name.includes(":")) return null;
  if (posix.normalize(name) !== name || name.endsWith("/")) return null;
  return drive ? path.slice(0, 2) + name : name;
}

function selection(args, { manifests, localPackages, locks }) {
  let pair;
  try { pair = parseArgs({ args, allowPositionals: true }).positionals; }
  catch { return null; }
  const [file, checkout] = pair, root = absolute(checkout);
  if (args.length !== 2 || !root || !text(file) || !inProject(file) || file.includes("\\")) return null;
  const lock = locks.find(l => l.lockPath === file);
  const dir = posix.dirname(file), manifest = posix.join(dir, "Cargo.toml");
  if (!lock || !manifests.includes(manifest)) return null;
  const local = new Map(manifests.map(f => [root + "/" + f, localPackages.get(f)]));
  return { lock, workspace: dir === "." ? root : root + "/" + dir, local };
}

function validPackage(p) {
  if (!table(p) || !text(p.id) || !nameOk(p.name) || !versionOk(p.version)) return false;
  if (p.source === null) return true;
  // Cargo gives a source string without the registry checksum held in the lock.
  const [kind, conflict] = originOf({ source: p.source });
  return !conflict && (kind === "git" || kind === "missing");
}

// IDs are opaque. Compare both dependency views by destination, allowing for aliases.
// Reachability catches detached rows. It cannot prove the actual features or edge kinds.
function destinationsOf(nodes, ids) {
  if (!Array.isArray(nodes) || nodes.length !== ids.size) return null;
  const edges = new Map();
  for (const node of nodes) {
    if (!ids.has(node?.id) || edges.has(node.id)) return null;
    if (!Array.isArray(node.dependencies) || !Array.isArray(node.deps)) return null;
    const destinations = new Set(node.dependencies);
    const named = new Set(node.deps.map(d => d?.pkg));
    if (destinations.size !== named.size) return null;
    for (const id of destinations) if (!ids.has(id) || !named.has(id)) return null;
    edges.set(node.id, destinations);
  }
  return edges;
}

function connected(resolve, members, ids, { workspace, local }) {
  if (!table(resolve)) return false;
  const edges = destinationsOf(resolve.nodes, ids);
  const reached = new Set(members);
  if (!edges || !reached.size || reached.size !== members.length) return false;
  for (const id of reached) if (!ids.get(id)?.startsWith(workspace + "/")) return false;
  const root = workspace + "/Cargo.toml";
  // The producer selects the owning manifest. Only a virtual workspace lacks a root package.
  if (local.get(root)) {
    if (!reached.has(resolve.root) || ids.get(resolve.root) !== root) return false;
  } else if (resolve.root !== null) return false;
  for (const id of reached) for (const next of edges.get(id)) reached.add(next);
  return reached.size === ids.size;
}

function formatOne(raw) {
  if (typeof raw !== "string" || Buffer.byteLength(raw) > LIMIT || raw.includes("\ufffd")) return null;
  const data = uniqueJson(raw, DEEPEST);
  if (data?.version !== 1) return null;
  // A JSON fraction can round to 1. The wire version must be the integer token.
  if (/"\s*:\s*\d+[.Ee]/u.test(raw)) {
    try {
      const checked = JSON.parse(raw, (k, v, context) => k === "version" && v === 1 && context.source !== "1" ? null : v);
      if (checked.version !== 1) return null;
    } catch { return null; }
  }
  return data;
}

function packagesOf(raw, owner) {
  const { packages: crates, workspace_members, workspace_root, resolve } = formatOne(raw) ?? {};
  if (!Array.isArray(crates) || !Array.isArray(workspace_members)) return badInput;
  if (absolute(workspace_root) !== owner.workspace) return badOwner;
  const ids = new Map(), paths = new Set(), rows = new Map();
  for (const [i, p] of crates.entries()) {
    if (!validPackage(p)) return badInput;
    const path = absolute(p.manifest_path);
    if (!path?.endsWith("/Cargo.toml")) return badInput;
    const identity = lockIdentity(p);
    if (paths.has(path) || ids.has(p.id) || rows.has(identity)) return duplicate;
    if (p.source === null) {
      const declaration = owner.local.get(path);
      if (declaration?.name !== p.name || declaration.version !== p.version) return badOwner;
    }
    paths.add(path);
    ids.set(p.id, p.source === null ? path : null);
    rows.set(identity, i + 1);
  }
  return connected(resolve, workspace_members, ids, owner) ? rows : badInput;
}

function comparison(rows, metadata) {
  const total = metadata.size;
  let local = 0, missing = 0, first = 0;
  for (const [i, p] of rows.entries()) {
    if (!metadata.delete(lockIdentity(p))) { missing++; first ||= i + 1; }
    else if (p.source === null) local++;
  }
  const lines = [`Cargo claims only. ${total - metadata.size} of ${total} metadata packages agree with HEAD by name, version and source field.`];
  if (local) lines.push(`${local} local path(s) with null source remain unverified.`);
  if (missing) lines.push(`${missing} lock-only (from row ${first}) unresolved. Feature or target selection may omit packages.`);
  if (metadata.size) lines.push(`${metadata.size} metadata-only (from package ${metadata.values().next().value}) unresolved. Check for a different name, version, source or lock.`);
  lines.push(own`Run, ownership, build, edges, origin, archives, safety and licences unchecked. Mend: verify the exact frozen build inputs and sources independently. Reconcile every gap before relying on a dependency.`);
  return lines.join("\n");
}

export function compareMetadata(inventory, args, raw) {
  if (inventory.unread.length) return badInventory;
  if (!inventory.manifests.length && !inventory.locks.length) return own`FAIL: no Cargo lists in HEAD. Mend: check the project and commit before requesting a Cargo comparison.`;
  const owner = selection(args, inventory);
  if (!owner) return badOwner;
  const rows = packagesOf(raw, owner);
  return typeof rows === "string" ? rows : comparison(owner.lock.rows, rows);
}

export function cargoMetadata(args, from = 0) {
  let raw;
  try {
    const file = fstatSync(from);
    if (!file.isFile() || file.size > LIMIT) return badInput;
    raw = inputText({ from, bound: LIMIT });
  } catch { return badInput; }
  // Refuse a subdirectory or an unsafe repository before the inventory's Git
  // calls. A missing parser must not start the copy's installer on this path.
  const prior = process.env.CORE_PACKAGES_UNREACHED;
  try {
    process.env.CORE_PACKAGES_UNREACHED = "1";
    const here = gitSync(["--no-replace-objects", "rev-parse", "--show-prefix"], {
      caught: true, timeout: 10000, maxBuffer: 4096, encoding: "utf8",
      env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
    });
    if (here.status !== 0 || here.stderr || here.stdout !== "\n") return badInventory;
    return compareMetadata(cargoAtHead("."), args, raw);
  } catch { return badInventory; }
  finally {
    if (prior === undefined) delete process.env.CORE_PACKAGES_UNREACHED;
    else process.env.CORE_PACKAGES_UNREACHED = prior;
  }
}

if (guard(import.meta.url)) {
  const result = cargoMetadata(process.argv.slice(2));
  if (result.startsWith("FAIL")) { reportRules([]); console.error(result); process.exitCode = 1; }
  else console.log(result);
}
