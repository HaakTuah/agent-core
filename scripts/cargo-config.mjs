// Cargo can change a transitive source without changing Cargo.lock. GitHub's dependency
// graph lists Cargo.toml and Cargo.lock. Flag separate configuration inputs for review.
// Presence alone proves neither what Cargo used nor a policy violation.
// https://doc.rust-lang.org/cargo/reference/config.html
import { isUtf8 } from "node:buffer";
import { readBlobs } from "./blobs.mjs";
import { defaultPathspecs, gitSync } from "./git-entry.mjs";
import { MIB } from "./own-read.mjs";
import { own } from "./own-mend.mjs";
import { guardProcess } from "./revision.mjs";
import { parseToml, TomlUnreached } from "./toml.mjs";
guardProcess();

const LIST = /(?:^|\/)Cargo\.(?:toml|lock)[ .]*$/iu;
const SETTINGS = /(?:^|[\\/])\.cargo[ .]*(?:[\\/]config(?:\.toml)?[ .]*)?$/iu;
const REVIEW = own`Cargo sources and build inputs remain unverified, even with a lock. Mend: compare the frozen build's sources and bytes with independent registry and project evidence. Check the invocation directory, ancestors, CARGO_HOME, environment, --config and build-writable settings. Review Git sources and paths that may leave the project`;
const UNREAD = own`Cargo configuration coverage is incomplete. Mend: restore the complete local Git objects and retry with a readable HEAD tree listing within 64 MiB and at most 128 settings paths`;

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

// Read only the Git entry and object ID. The index and a build's edits cannot vouch
// for the committed settings. Nothing here opens package lists, links or submodules.
function entries(tree) {
  const files = new Map();
  let cargo = false;
  for (const row of tree) {
    const split = row.indexOf("\t"), path = row.slice(split + 1);
    if (split < 0 || !path) return null;
    if (LIST.test(path) && !row.startsWith("040000 ")) cargo = true;
    if (!SETTINGS.test(path)) continue;
    const entry = row.slice(0, split);
    if (entry.startsWith("040000 ") && /(?:^|\/)\.cargo$/u.test(path)) continue;
    if (files.size >= 128 || files.has(path)) return null;
    const id = /^100(?:644|755) blob ([0-9a-f]{40}|[0-9a-f]{64})$/u.exec(entry)?.[1];
    const canonical = /(?:^|\/)\.cargo\/config(?:\.toml)?$/u.test(path) && !/[\\:]|[ .]\//u.test(path);
    files.set(path, canonical && id ? id : null);
  }
  return { cargo, files };
}

// Include staged deletions in this cheap probe. It can only ask for the committed
// tree to be checked, never supply settings. A fresh repository may have no HEAD.
function possibleLists(run, tracked) {
  if (tracked?.some(file => LIST.test(file))) return true;
  const probe = run(["ls-files", "-z", "--with-tree=HEAD", "--", ":(glob,icase)**/Cargo.*"]);
  if (probe.status !== 0) {
    const head = run(["rev-parse", "--verify", "-q", "HEAD"]);
    if (!head.error && head.status === 1 && !head.stderr.length) return false;
  }
  if (probe.error || probe.status !== 0 || probe.stderr.length || (probe.stdout.length && probe.stdout.at(-1) !== 0)) throw new Error("incomplete Git listing");
  return probe.stdout.toString().split("\0").some(file => LIST.test(file));
}

export function cargoConfig(root, tracked) {
  const none = { reports: [], gap: null }, unread = { reports: [UNREAD], gap: UNREAD };
  const env = defaultPathspecs(process.env);
  const run = (args, ids) => gitSync(["--no-replace-objects", "--no-lazy-fetch", ...args], {
    cwd: root, env, timeout: 10000, maxBuffer: (ids ? 4 : 64) * MIB, input: ids && ids.join("\n") + "\n",
    stdio: ["pipe", "pipe", "pipe"], caught: true,
  });
  const ask = (args, ids = undefined) => {
    const r = run(args, ids);
    if (r.error || r.status !== 0 || r.stderr.length || (!ids && !isUtf8(r.stdout))) throw new Error("incomplete Git read");
    return r.stdout;
  };
  try {
    if (!possibleLists(run, tracked)) return none;
    const rows = ask(["ls-tree", "-r", "-t", "-z", "HEAD", "--"]).toString().split("\0");
    if (rows.pop() !== "") return unread;
    const listed = entries(rows);
    if (!listed) return unread;
    if (!listed.cargo) return unread;
    const { files } = listed;
    const { text } = readBlobs([...files].filter(([path]) => !shadowed(files, path)).map(([, id]) => id), ask);
    return reviews(files, text ?? new Map());
  } catch { return unread; }
}
