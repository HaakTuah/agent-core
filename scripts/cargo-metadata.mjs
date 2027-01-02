// #278. Compare one supplied Cargo graph with HEAD by exact claims. GitHub's dependency
// graph doesn't reconcile private metadata. No build output can establish trust here.
import { fstatSync } from "node:fs";
import { posix } from "node:path";
import { parseArgs } from "node:util";
import { pinnedCargo } from "./cargo-committed.mjs";
import { lockIdentity, nameOk, unreadCargo } from "./cargo-inventory.mjs";
import { originOf, table, versionOk } from "./cargo-origins.mjs";
import { DEEPEST, inProject, reportRules } from "./guards.mjs";
import { uniqueJson } from "./json-keys-read.mjs";
import { licenceOk, policy } from "./licences.mjs";
import { guard } from "./mend.mjs";
import { own } from "./own-mend.mjs";
import { inputText, MIB } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

const LIMIT = 4 * MIB;
const badInput = own`FAIL: Cargo metadata unresolved. Mend: redirect one complete UTF-8 format 1 JSON file up to 4 MiB from a successful isolated frozen run. Check unique keys, package identities, workspace members, resolution root and nodes.`;
const duplicate = own`FAIL: ambiguous Cargo metadata. Mend: reconcile duplicate package IDs, name/version/source triples or manifest paths in the isolated workspace.`;
const badOwner = own`FAIL: Cargo owner unresolved. Mend: give one committed project-relative Cargo.lock and the absolute isolated checkout root. Check workspace_root and each local package name and version in HEAD. For inheritance check workspace.package.version and the exact list of direct members at the selected root.`;
const badInventory = own`FAIL: Cargo inventory unresolved. Mend: run at the checkout root and check local HEAD, the locked TOML reader, committed lists, dependency declarations and duplicate identities.`;
const boundedText = s => typeof s === "string" && s.length > 0 && s.length <= 4096 && !/[\p{Cs}\ufffd<>]/u.test(s);
const text = s => boundedText(s) && !/\p{Cc}/u.test(s);

// Require the producer's spelling. Never resolve metadata paths against this machine.
function absolute(path) {
  if (!text(path)) return null;
  const drive = /^[A-Za-z]:\\/u.test(path);
  const name = drive ? path.slice(2).replaceAll("\\", "/") : path;
  if (!name.startsWith("/") || name.includes("\\") || name.includes(":")) return null;
  if (posix.normalize(name) !== name || name.endsWith("/")) return null;
  return drive ? path.slice(0, 2) + name : name;
}

// Start from HEAD. The supplied graph might have omitted the only
// declared member that inherits the workspace version.
function sharedVersion(workspace, local, declaration) {
  if (!declaration) return null;
  const root = workspace + "/Cargo.toml";
  const paths = new Set(declaration.members.map(dir => workspace + "/" + dir + "/Cargo.toml"));
  if (local.get(root)) paths.add(root);
  for (const path of paths) if (local.get(path)?.inherits) return { version: declaration.version, paths };
  return null;
}

function selection(args, { manifests, localPackages, workspaces, locks }) {
  let pair;
  try { pair = parseArgs({ args, allowPositionals: true }).positionals; }
  catch { return null; }
  const [file, checkout] = pair, root = absolute(checkout);
  if (args.length !== 2 || !root || !text(file) || !inProject(file) || file.includes("\\")) return null;
  const lock = locks.find(l => l.lockPath === file);
  const dir = posix.dirname(file), manifest = posix.join(dir, "Cargo.toml");
  if (!lock || !manifests.includes(manifest)) return null;
  const local = new Map(manifests.map(f => [root + "/" + f, localPackages.get(f)]));
  const workspace = dir === "." ? root : root + "/" + dir;
  return { lock, workspace, local, shared: sharedVersion(workspace, local, workspaces.get(manifest)) };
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

function connectedEdges(resolve, members, ids, { workspace, local }) {
  if (!table(resolve)) return null;
  const edges = destinationsOf(resolve.nodes, ids);
  const reached = new Set(members);
  if (!edges || !reached.size || reached.size !== members.length) return null;
  for (const id of reached) if (!ids.get(id)?.startsWith(workspace + "/")) return null;
  const root = workspace + "/Cargo.toml";
  // The producer selects the owning manifest. Only a virtual workspace lacks a root package.
  if (local.get(root)) {
    if (!reached.has(resolve.root) || ids.get(resolve.root) !== root) return null;
  } else if (resolve.root !== null) return null;
  for (const id of reached) for (const next of edges.get(id)) reached.add(next);
  return reached.size === ids.size ? edges : null;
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

function localMatch({ local, shared }, path, p) {
  const declaration = local.get(path);
  if (declaration?.name !== p.name) return false;
  if (!declaration.inherits) return declaration.version === p.version;
  return shared?.paths.has(path) && shared.version === p.version;
}

// Check membership before reachability. An ordinary dependency may be
// reachable without belonging to the workspace that supplies this version.
function sameMembers({ workspace, shared, local }, members, ids) {
  if (shared.paths.size !== members.length) return false;
  const names = new Set();
  for (const id of members) {
    const path = ids.get(id);
    if (!shared.paths.has(path)) return false;
    const pkg = local.get(path);
    if (path !== workspace + "/Cargo.toml" && !pkg.directChild) return false;
    if (names.has(pkg.name)) return false;
    names.add(pkg.name);
  }
  return true;
}

function packageIndex(crates, owner) {
  const ids = new Map(), paths = new Set(), rows = new Map();
  for (const [i, p] of crates.entries()) {
    if (!validPackage(p)) return badInput;
    const path = absolute(p.manifest_path);
    if (!path?.endsWith("/Cargo.toml")) return badInput;
    const identity = lockIdentity(p);
    if (paths.has(path) || ids.has(p.id) || rows.has(identity)) return duplicate;
    if (p.source === null && !localMatch(owner, path, p)) return badOwner;
    paths.add(path);
    ids.set(p.id, p.source === null ? path : null);
    rows.set(identity, { id: p.id, position: i + 1, license: p.license });
  }
  return { rows, ids };
}

function packagesOf(raw, owner) {
  const { packages: crates, workspace_members, workspace_root, resolve } = formatOne(raw) ?? {};
  if (!Array.isArray(crates) || !Array.isArray(workspace_members)) return badInput;
  if (absolute(workspace_root) !== owner.workspace) return badOwner;
  const index = packageIndex(crates, owner);
  if (typeof index === "string") return index;
  const { rows, ids } = index;
  if (owner.shared && !sameMembers(owner, workspace_members, ids)) return badOwner;
  const edges = connectedEdges(resolve, workspace_members, ids, owner);
  return edges ? { rows, edges } : badInput;
}

// Index only literal spellings of the validated lock fields. A short reference
// has to identify one row in the whole lock, even if Cargo reported fewer packages.
function pairReport(rows, ids, edges) {
  const references = new Map();
  for (const [i, p] of rows.entries()) {
    const versioned = `${p.name} ${p.version}`;
    for (const key of [p.name, versioned]) references.set(key, references.has(key) ? undefined : i);
    if (p.source !== null) references.set(`${versioned} (${p.source})`, i);
  }
  let both = 0, locked = 0, supplied = 0;
  for (const next of edges.values()) supplied += next.size;
  for (const [i, row] of rows.entries()) {
    // Deduplicate by row, without expanding long IDs or sources into each pair.
    const destinations = new Set();
    for (const ref of row.dependencies) destinations.add(references.get(ref));
    if (row.replace || destinations.has(undefined)) {
      return own`Direct dependency pairs unresolved at lock row ${i + 1}. Mend: check for missing or ambiguous lock references and verify replacements in the frozen graph.`;
    }
    const next = edges.get(ids[i]);
    locked += destinations.size;
    for (const j of destinations) if (next?.has(ids[j])) both++;
  }
  return `Direct dependency pairs by package fields: ${both} in both, ${locked - both} lock-only, ${supplied - both} metadata-only.`;
}

// #764. One hypothetical use for every match. Never open license_file or inherit npm classifications.
function licenceReport(matches) {
  if (!matches.some(Boolean)) return "No matching packages for the licence screen.";
  let allowed;
  try { allowed = policy().allowedFor("", true, null); }
  catch { return "Rule 10 licence screen unavailable. Restore the core's licence list and retry."; }
  const missing = { count: 0, first: "" }, outside = { count: 0, first: "" };
  let fit = 0;
  for (const [i, claim] of matches.entries()) {
    if (!claim) continue;
    const { license, position } = claim;
    // Bound the raw claim first. licenceOk permits tabs and line endings only at the edges.
    if (boundedText(license) && licenceOk(license, allowed)) { fit++; continue; }
    const gap = license === null || license === undefined ? missing : outside;
    gap.count++;
    gap.first ||= ` (lock row ${i + 1}, package ${position})`;
  }
  return `Rule 10 screen of matched claims as ordinary shipped code: ${fit} fit, ${missing.count} missing${missing.first}, ${outside.count} outside or unreadable${outside.first}. No permission inferred.`;
}

function comparison(rows, { rows: metadata, edges }) {
  const total = metadata.size;
  const matches = [];
  let local = 0, missing = 0, first = 0;
  for (const [i, p] of rows.entries()) {
    const identity = lockIdentity(p);
    matches.push(metadata.get(identity));
    if (!metadata.delete(identity)) { missing++; first ||= i + 1; }
    else if (p.source === null) local++;
  }
  const lines = [`Cargo claims only. ${total - metadata.size} of ${total} metadata packages agree with HEAD by name, version and source field.`];
  if (local) lines.push(`${local} local path(s) with null source remain unverified.`);
  if (missing) lines.push(`${missing} lock-only (from row ${first}) unresolved. Feature or target selection may omit packages.`);
  if (metadata.size) lines.push(`${metadata.size} metadata-only (from package ${metadata.values().next().value.position}) unresolved. Check for a different name, version, source or lock.`);
  lines.push(pairReport(rows, matches.map(p => p?.id), edges));
  lines.push(own`${licenceReport(matches)} Run, ownership, build, effective graph, origin, archives, safety and licences unchecked. Mend: verify the exact frozen build inputs and sources independently. Check features and targets for one-sided pairs. Check each package's terms and actual use against rule 10. Reconcile every gap before relying on a dependency.`);
  return lines.join("\n");
}

export function compareMetadata(inventory, args, raw) {
  if (unreadCargo(inventory)) return badInventory;
  if (!inventory.manifests.length && !inventory.locks.length) return own`FAIL: no Cargo lists in HEAD. Mend: check the project and commit before requesting a Cargo comparison.`;
  const owner = selection(args, inventory);
  if (!owner) return badOwner;
  const graph = packagesOf(raw, owner);
  return typeof graph === "string" ? graph : comparison(owner.lock.rows, graph);
}

export function cargoMetadata(args, from = 0) {
  let raw;
  try {
    const file = fstatSync(from);
    if (!file.isFile() || file.size > LIMIT) return badInput;
    raw = inputText({ from, bound: LIMIT });
  } catch { return badInput; }
  // A missing parser must not start the copy's installer on this path.
  const prior = process.env.CORE_PACKAGES_UNREACHED;
  try {
    process.env.CORE_PACKAGES_UNREACHED = "1";
    const snapshot = pinnedCargo(".");
    return snapshot ? compareMetadata(snapshot.inventory, args, raw) : badInventory;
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
