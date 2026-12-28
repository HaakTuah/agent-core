// Cargo can change a transitive source without changing Cargo.lock. GitHub's dependency
// graph lists Cargo.toml and Cargo.lock. Flag separate configuration inputs for review.
// Presence alone proves neither what Cargo used nor a policy violation.
// https://doc.rust-lang.org/cargo/reference/config.html
import { readBlobs } from "./blobs.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
import { parseToml, TomlUnreached } from "./toml.mjs";
guardProcess();

export const SETTINGS = /(?:^|[\\/])\.cargo[ .]*(?:[\\/]config(?:\.toml)?[ .]*)?$/iu;
const REVIEW = own`Cargo sources and build inputs remain unverified, even with a lock. Mend: compare the frozen build's sources and bytes with independent registry and project evidence. Check the invocation directory, ancestors, CARGO_HOME, environment, --config and build-writable settings. Review Git sources and paths that may leave the project`;
const UNREAD = own`Cargo configuration coverage is incomplete. Mend: restore the complete local Git objects and retry with a readable HEAD tree listing within 16 MiB and at most 128 settings paths`;

// Report keys, never their names from the project, values or parser diagnostics.
// A section is a reason to check it, regardless of whether Cargo would accept its shape.
const concerns = new Map([
  ["paths", "path overrides"], ["patch", "patch overrides"], ["source", "source definitions"],
  ["registry", "registry settings"], ["registries", "registry settings"], ["credential-alias", "credential providers"],
  ["include", "configuration includes"], ["alias", "command aliases"], ["env", "environment"],
  ["build", "build options"], ["target", "target options"], ["profile", "profile options"],
  ["net", "network settings"], ["http", "network settings"], ["resolver", "resolver options"],
]);
const table = value => value && typeof value === "object" && !Array.isArray(value);
function presentation(term) {
  return table(term) && Object.entries(term).every(([key, value]) =>
    key === "color" ? ["auto", "always", "never"].includes(value) :
      ["quiet", "verbose"].includes(key) && typeof value === "boolean");
}
function sourcesOf(sources, risks) {
  if (!table(sources)) return;
  for (const source of Object.values(sources)) {
    if (!table(source)) continue;
    if (Object.hasOwn(source, "replace-with")) risks.add("source replacement");
    if (Object.hasOwn(source, "git")) risks.add("Git source");
    if (Object.hasOwn(source, "path")) risks.add("local path");
    if (Object.hasOwn(source, "registry")) risks.add("registry source");
    if (Object.hasOwn(source, "directory") || Object.hasOwn(source, "local-registry")) risks.add("directory or local registry");
  }
}
function settings(text) {
  // readBlobs decodes UTF-8 with substitution. A replacement character is ambiguous.
  if (text === undefined || text.includes("\ufffd")) return ["unread settings (use UTF-8 within 1 MiB per file and 4 MiB per batch)"];
  let config;
  try { config = parseToml(text); }
  catch (e) { return [e instanceof TomlUnreached ? "unread TOML (restore the core's locked packages)" : "unread TOML (check syntax and duplicate keys)"]; }
  const risks = new Set();
  for (const key of Object.keys(config)) {
    if (key === "term" && presentation(config.term)) continue;
    risks.add(concerns.get(key) ?? "unsupported settings");
  }
  sourcesOf(config.source, risks);
  if (table(config.patch)) for (const patches of Object.values(config.patch)) sourcesOf(patches, risks);
  return [...risks];
}

// Invocation from a workspace root and invocation inside a member can consult different
// ancestors. Do not merge across directories or follow an include. Keep location classes
// only, so neither paths nor names chosen by a project can become log instructions.
function reviews(files, text) {
  const notes = new Set([REVIEW]), seen = new Map(), reasons = new Set();
  for (const [path, id] of files) {
    const at = path.search(SETTINGS) > 0 ? "nested" : "root";
    if (!id) {
      reasons.add("unread links, non-files or path aliases");
      notes.add(own`Cargo configuration at a ${at} path is unread (link, non-file or path alias). Mend: check the exact spelling and use a regular committed .cargo/config.toml under a plain directory`);
      continue;
    }
    if (shadowed(files, path)) {
      reasons.add("legacy configuration precedence");
      notes.add(own`Cargo ${at} .cargo/config takes precedence over config.toml in the same directory. Mend: review the legacy settings first and consolidate the two files`);
      continue;
    }
    if (!seen.has(id)) seen.set(id, settings(text.get(id)));
    const risks = seen.get(id);
    for (const risk of risks) reasons.add(risk);
    const name = path.endsWith(".toml") ? ".cargo/config.toml" : ".cargo/config";
    if (risks.length) notes.add(own`Cargo ${at} ${name} needs review for ${risks.join(", ")}. Mend: inspect these settings at the build's working directory and its ancestors and verify any alternate sources independently`);
  }
  const gap = reasons.size ? `${REVIEW}. Review committed settings for ${[...reasons].join(", ")}` : REVIEW;
  return { reports: [...notes], gap };
}

const shadowed = (files, path) => path.endsWith(".toml") && files.get(path.slice(0, -5));

// Use the inventory's project scope and object IDs. A large or missing settings
// batch must never prevent the package inventory from reporting its evidence.
export function cargoConfig(cargo) {
  const unread = { reports: [UNREAD], gap: UNREAD };
  if (cargo && !cargo.entries) return unread;
  if (!cargo?.files.length) return { reports: [], gap: null };
  const files = new Map();
  for (const [path, id] of cargo.entries) {
    if (!SETTINGS.test(path)) continue;
    if (files.size >= 128) return unread;
    const canonical = /(?:^|\/)\.cargo\/config(?:\.toml)?$/u.test(path) && !/[\\:]|[ .]\//u.test(path);
    files.set(path, canonical ? id : null);
  }
  const ids = [...files].filter(([path]) => !shadowed(files, path)).map(([, id]) => id);
  const { text } = readBlobs(ids, (args, batch) => cargo.run(args, batch, 4 << 20));
  return reviews(files, text ?? new Map());
}
