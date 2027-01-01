// Last line: yes
// Done: Refuse unknown project lock versions, unreadable package maps, invalid extension records and patches.
// The single reader of a project's npm lock file (#2473, floor topic 5). npm 12.2.3's Arborist 10.0.5,
// lib/shrinkwrap.js and lib/arborist/load-virtual.js: version 4 still records the effective graph in
// packages. Extensions repair edges before resolution, without rewriting the installed manifest.
// npm ci checks the hashes against project policy. Never run an extension or open a patch here.
import { DEEPEST, loggedCause, parseBounded } from "./guards.mjs";
import { own as ownMend } from "./own-mend.mjs";

const LOCK_NEWEST = 4;
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);

// Before npm 5 there was no number. npm 12 writes 4 automatically, but its lockfile-version option
// still takes only 1, 2 or 3. A future version might need other features removed too.
function checkVersion(v, name) {
  if (v === undefined || (Number.isInteger(v) && v >= 1 && v <= LOCK_NEWEST)) return;
  if (typeof v === "number" && v > LOCK_NEWEST)
    throw new Error(ownMend`${name}: its "lockfileVersion" is ${v}, newer than the ${LOCK_NEWEST} this check knows, so nothing of it is read. Mend: report the newer version to the core (core/README.md, "Reporting to the core"). To return to version 3, remove features requiring a newer format, including patchedDependencies and packageExtensions in package.json and the root's .npm-extension.mjs or .npm-extension.cjs (or configured extension-file), set aside the unsupported lock file, then regenerate with npm's install given --ignore-scripts --package-lock-only --lockfile-version 3. Review the dependency changes before committing package-lock.json`);
  throw new Error(ownMend`${name}: its "lockfileVersion" is no version npm writes (a whole number from 1 to ${LOCK_NEWEST}, or none), so nothing of it is read. Mend: regenerate with npm's install given --ignore-scripts --package-lock-only, never by hand`);
}

// Arborist resolves the root's patch selectors by iterating this map. An empty map changes no files.
export function hasPatches(manifest) {
  const patches = manifest?.patchedDependencies;
  return patches !== undefined && (!object(patches) || Object.keys(patches).length > 0);
}

// A registry integrity value covers only the original archive, not files changed by a local patch.
export function patchProblem(name) {
  return ownMend`${name}: a patch changes the installed files, whose contents and terms the registry record cannot establish. Mend: remove patchedDependencies from the root package.json, use an unpatched version and regenerate with npm's install given --ignore-scripts --package-lock-only`;
}

// (a name as npm's registry gives one, an old one in capitals too: at most a scope and a name, nothing an address reads)
export const NPM_NAME = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/iu;
const HASH = /^sha512-[A-Za-z0-9+/]{86}==$/u;
export const EDGE_KINDS = ["dependencies", "optionalDependencies", "peerDependencies"];
// lib/package-extensions.js and lib/npm-extension.js: each changed field lists names. Only an
// imperative extension may delete one. An absent edge then imposes no version to check.
function validNames(names, map, imperative) {
  if (!Array.isArray(names) || !names.length) return false;
  if (map !== undefined && !object(map)) return false;
  return names.every(n => typeof n === "string" && n.length <= 214 && NPM_NAME.test(n) &&
    (imperative || (map && Object.hasOwn(map, n))));
}

function validChange(record, entry, imperative) {
  if (!object(record)) return false;
  if (imperative ? record.extensionPoint !== "transformManifest" : typeof record.selector !== "string" || !record.selector) return false;
  for (const [field, names] of Object.entries(record)) {
    if (field === (imperative ? "extensionPoint" : "selector")) continue;
    if (!EDGE_KINDS.includes(field) && field !== "peerDependenciesMeta") return false;
    if (!validNames(names, entry[field], imperative)) return false;
  }
  return true;
}

function validHash(hash, v) {
  return hash === undefined || (v === 4 && typeof hash === "string" && HASH.test(hash));
}

function validState(entries, v, file) {
  const root = entries[""];
  if (v === 4 && !object(root)) return false;
  const kinds = ["npmExtension", "packageExtensions"];
  if (!kinds.every(kind => validHash(root?.[`${kind}Hash`], v))) return false;
  for (const [path, entry] of Object.entries(entries)) {
    if (entry?.patched !== undefined) throw new Error(patchProblem(file));
    if (v === 4 && !object(entry)) return false;
    for (const kind of kinds) {
      const applied = entry?.[`${kind}Applied`];
      if (applied === undefined) continue;
      if (!root?.[`${kind}Hash`] || !path || entry.link || !validChange(applied, entry, kind === "npmExtension")) return false;
    }
  }
  return true;
}

/** Return only the package map, never the unverified file. Callers supply bounded text and handle
 *  the refusal at their own boundary (a check fails, a tool cannot be inferred, a base proves nothing). */
export function npmEntries(name, read, { installed = false, requireModern = false } = {}) {
  let lock;
  try { lock = parseBounded(read()); } catch (e) {
    if (installed) throw new Error(ownMend`cannot read ${name} as JSON, nested no deeper than ${DEEPEST} objects and lists. Mend: regenerate with npm's install given --ignore-scripts --package-lock-only`);
    throw new Error(ownMend`${name} cannot be read as JSON (${loggedCause(e.message)}). Mend: regenerate with npm's install given --ignore-scripts --package-lock-only`);
  }
  const v = lock?.lockfileVersion;
  checkVersion(v, name);
  // The core's entry check must know npm actually reads this packages map.
  if (requireModern && (v === undefined || v === 1))
    throw new Error(ownMend`${name}: no supported "lockfileVersion" for a package map (2 to ${LOCK_NEWEST}). Mend: regenerate with npm 7 or later using --ignore-scripts --package-lock-only`);
  // npm 12, docs/content/configuring-npm/package-lock-json.md: it ignores shrinkwrap files.
  if (v === 4 && /(^|[/\\])npm-shrinkwrap\.json$/iu.test(name))
    throw new Error(ownMend`${name}: npm 12 ignores npm-shrinkwrap.json. Mend: use package-lock.json in its place and name it in the licence config`);
  const entries = lock?.packages;
  if (!object(entries)) throw new Error(ownMend`${name} ${installed ? "has" : "holds"} no "packages" (lockfileVersion 2 to ${LOCK_NEWEST}). Mend: use npm 7 or later and regenerate with its install given --ignore-scripts --package-lock-only`);
  if (!validState(entries, v, name)) throw new Error(ownMend`${name}: invalid npm extension state or package entries. Mend: check the root's manifest extensions and regenerate the lock file with npm 12, never by hand`);
  return entries;
}
