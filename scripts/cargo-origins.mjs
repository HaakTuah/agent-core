// #278. Classify committed claims only. The host dependency graph does not establish
// source integrity. Keep paths and references inert, even for aliases and overrides.
import { own } from "./own-mend.mjs";
import { SEMVER } from "./semver.mjs";

export const table = v => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
export const visible = s => typeof s === "string" && s.length <= 2048 && !/[^!-~]|[<>"`\\]/u.test(s);
// Cargo bounds major, minor and patch. Prerelease and build identifiers stay literal.
const componentsOk = parts => parts.every(n => !/^0\d/u.test(n) && BigInt(n) <= 0xffff_ffff_ffff_ffffn);
export function versionOk(version) {
  const parts = visible(version) && SEMVER.exec(version);
  return Boolean(parts && componentsOk(parts.slice(1, 4)));
}

const registry = own`Mend: verify the exact registry, trusted index entry and SHA-256 of the original archive against the lock`;
const git = own`Mend: review the approved remote, pinned revision and source bytes independently`;
const path = own`Mend: confirm the owning workspace and lock, review paths outside the project and verify source bytes against the approved revision`;
const override = own`Mend: compare the replacement and original package with the effective frozen graph and verified source trees`;
const pin = own`Mend: check the requirement in the owning manifest. For a registry pin use a complete equality such as =1.2.3 and verify the full locked version in the frozen build`;
const advice = {
  registry: ["registry checksum unverified", registry],
  missing: ["registry checksum missing", own`Mend: check the trusted registry index and archive, then regenerate the owning lock in an authorised update`],
  malformed: ["registry checksum malformed", own`Mend: compare with the trusted index and archive SHA-256 and regenerate the lock with a 64-digit lowercase hexadecimal checksum`],
  badRegistry: ["unsupported registry source", registry],
  git: ["Git source", git],
  badGit: ["unsupported Git source or revision", git],
  local: ["no source field, owner and path unknown", path],
  unexpected: ["unexpected checksum without a registry source", own`Mend: check the declared source and regenerate the owning lock from independently verified inputs`],
  owner: ["lock owner unresolved", own`Mend: locate the owning workspace manifest and verify the lock it uses in the frozen build`],
  unknown: ["unknown source", own`Mend: identify the actual source and verify its origin and bytes before using this lock`],
  duplicate: ["duplicate identity", own`Mend: reconcile each occurrence and checksum with the owning frozen graph before refreshing the lock`],
  replacement: ["replacement reference", override],
  patch: ["manifest override", override],
  gitKey: ["Git declaration", git],
  pathKey: ["path declaration", path],
  registryKey: ["registry declaration", registry],
  workspace: ["inherited dependency", own`Mend: trace the alias to workspace.dependencies in the owning workspace and verify its resolved source`],
  bare: ["bare version requirement", own`Mend: a bare version allows a range. For an exact requirement use a complete equality such as =1.2.3 and verify the full locked version`],
  partial: ["incomplete equality (a missing minor or patch can allow a range)", pin],
  other: ["range or unsupported version requirement", pin],
  absent: ["missing version requirement", pin],
  metadata: ["equality with ignored build metadata", own`Mend: Cargo ignores build metadata when matching requirements. Compare the full locked version including metadata and verify the source bytes`],
  equality: ["complete equality, lock match unverified", own`Mend: verify the full locked version and source against the owning workspace and frozen build`],
  unread: ["unsupported dependency declaration", own`Mend: check the dependency tables and source fields in the committed manifest before resolving them`],
};

// Limit examples separately so even a late missing checksum has a location.
// Only a fixed category, a guarded list path and a position reach the report.
export function note(origins, reason, file, position) {
  if (!origins.has(reason)) origins.set(reason, { count: 0, examples: [] });
  const group = origins.get(reason);
  group.count++;
  if (group.examples.length < 5) group.examples.push(`${file} ${position}`);
}

export function originReports(origins) {
  return Array.from(origins, ([reason, { count, examples }]) => {
    const [what, mend] = advice[reason], more = count - examples.length;
    return `Cargo ${what} at ${examples.join(", ")}${more ? " and " + more + " more" : ""}. ${mend}`;
  });
}

export function originGap({ origins, unread }) {
  const reasons = Array.from(origins.keys(), key => advice[key][0]);
  if (unread.length) reasons.push("incomplete package evidence");
  return reasons.length ? own`Cargo lists need review for ${reasons.join(", ")}. Mend: use the licence report to locate affected entries and verify each origin with its owning lock` : null;
}

// Keep the origin observation even if some other field makes the row unread.
export function originOf(row) {
  if (!table(row)) return ["unknown"];
  const { source, checksum } = row;
  const extra = checksum === undefined ? null : "unexpected";
  if (source === undefined) return ["local", extra];
  if (!visible(source)) return ["unknown"];
  if (source.startsWith("git+")) {
    return [/^git\+https:\/\/[^#]+#[0-9a-f]{40}$/u.test(source) ? "git" : "badGit", extra];
  }
  if (!/^(registry|sparse)\+/u.test(source)) return ["unknown"];
  const unsupported = /^(registry|sparse)\+https:\/\/.+/u.test(source) ? null : "badRegistry";
  if (checksum === undefined) return ["missing", unsupported];
  const complete = typeof checksum === "string" && /^[0-9a-f]{64}$/u.test(checksum);
  return [complete ? "registry" : "malformed", unsupported];
}

const text = s => typeof s === "string" && s.length > 0 && s.length <= 2048;

// Recognise the spelling of a single equality only. Cargo can ignore build
// metadata, and a conjunction may constrain a version without using this form.
function requirement(version) {
  if (!text(version) || /[^ -~]/u.test(version) || !version.trim()) return "unread";
  const request = version.trim(), equal = request.startsWith("=");
  const number = equal ? request.slice(1).trimStart() : request;
  const parts = SEMVER.exec(number);
  if (!parts && (!equal || !/^\d+(?:\.\d+)?$/u.test(number))) return "other";
  const components = parts ? parts.slice(1, 4) : number.split(".");
  if (!componentsOk(components)) return "unread";
  if (!parts) return "partial";
  if (!equal) return "bare";
  return number.includes("+") ? "metadata" : "equality";
}

// Key presence warrants review. Do not interpret a Cargo requirement as npm
// semver or try to resolve a path, target, inherited key or patch here.
function declaration(value, report) {
  if (typeof value === "string") value = { version: value };
  if (!table(value)) return report("unread");
  let invalid = false;
  if (value.workspace === true) {
    report("workspace");
    invalid = value.version !== undefined;
  } else if (value.workspace !== undefined) invalid = true;
  else if (value.version !== undefined) {
    const reason = requirement(value.version);
    if (reason === "unread") invalid = true;
    else report(reason);
  } else if (value.path === undefined && value.git === undefined) report("absent");
  for (const key of ["git", "path", "registry"]) {
    if (!Object.hasOwn(value, key)) continue;
    report(key + "Key");
    if (!text(value[key])) invalid = true;
  }
  if (invalid) report("unread");
}

// JavaScript lists integer keys first, regardless of their position in TOML.
// A null group means even an entry number within that group would be ambiguous.
const numericKeys = values => Object.keys(values).some(key => /^\d+$/u.test(key));

function entries(section, values, record, group = "") {
  if (values === undefined) return;
  const at = section + (group ?? "");
  if (!table(values)) return record("unread", at);
  const numbered = group !== null && !numericKeys(values);
  for (const [i, value] of Object.values(values).entries()) {
    const position = numbered ? at + " entry " + (i + 1) : at;
    declaration(value, reason => record(reason, position));
  }
}

export function manifestOrigins(data, origins, file) {
  const record = (reason, at) => note(origins, reason, file, at);
  const dependencies = (owner, prefix, group = "") => {
    if (!table(owner)) return record("unread", prefix);
    for (const key of ["dependencies", "build-dependencies", "dev-dependencies", "build_dependencies", "dev_dependencies"]) {
      entries(prefix + key, owner[key], record, group);
    }
  };
  dependencies(data, "");
  entries("workspace.dependencies", data.workspace?.dependencies, record);
  entries("replace", data.replace, record);
  for (const key of ["patch", "replace"]) if (Object.hasOwn(data, key)) record("patch", key);
  for (const key of ["target", "patch"]) {
    if (!Object.hasOwn(data, key)) continue;
    if (!table(data[key])) { record("unread", key); continue; }
    const numbered = !numericKeys(data[key]);
    for (const [i, value] of Object.values(data[key]).entries()) {
      const group = numbered ? " group " + (i + 1) : null;
      if (key === "target") dependencies(value, "target.", group);
      else entries("patch", value, record, group);
    }
  }
}
