// Last line: yes
// Done: Identify the exact script sources below and withhold an earlier omission when a base package identity is unreadable.
// The scripts a page loads from a content network by an address that names an npm package at its exact version, for
// the licence scan (licence-scan.mjs, beside this file): floor/topics/dependencies.md, "Code of another publisher is
// named in a lock file" (#701). It reads only that form, and guesses nothing: a range, a tag, no version, a host not
// listed here and a name a network gives that no registry names exactly (cdnjs's) are left to the review. Node's own
// modules only.
import { NPM_NAME } from "./npm-lock.mjs";
import { attribute, attributesOf, scriptStarts } from "./licence-pages.mjs";

// (host, then what stands before the package's name in the path: jsDelivr serves other registries too, npm's under /npm/)
const NETWORKS = { "unpkg.com": "", "cdn.jsdelivr.net": "npm/", "esm.sh": "" };
const PART = "[a-z0-9][a-z0-9._~-]*"; // (npm's names: lowercase, digits and . _ ~ -)
const NAME = new RegExp(`^(?:@${PART}/)?${PART}$`, "u");
// (semver as npm writes it: no leading zeros, no build metadata, which npm drops from a lock file's version)
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9a-z-][0-9a-z.-]*)?$/iu;
const ADDRESS = new RegExp(`(?:https:)?//(?:${Object.keys(NETWORKS).map((h) => h.replaceAll(".", "\\.")).join("|")})\\.?/[^\\s"'<>]*`, "giu");
const REFERENCES = { amp: "&", commat: "@", sol: "/", colon: ":", period: ".", lowbar: "_", tilde: "~" };
/** An attribute value as a browser reads it: the numeric and the few named character references an address may hold. */
const decoded = (v) => v.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));?/giu, (m, d, h, n) => {
  const code = d !== undefined ? Number(d) : h !== undefined ? parseInt(h, 16) : null;
  return code !== null ? (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m) : REFERENCES[n.toLowerCase()] ?? m;
});

/** The package and exact version an address names, or null where it is none of the form. */
export function packageOf(src) {
  let url;
  try { url = new URL(decoded(src).trim().replace(/^\/\//u, "https://")); } catch { return null; }
  const prefix = NETWORKS[url.hostname.replace(/\.$/u, "")];
  if (url.protocol !== "https:" || prefix === undefined || !url.pathname.startsWith(`/${prefix}`)) return null;
  const path = url.pathname.replace(/%40/giu, "@"); // (a scope's "@" only: any other escape might be read by a server as a separator)
  const parts = path.slice(prefix.length + 1).split("/");
  const named = parts[0].startsWith("@") ? `${parts[0]}/${parts[1] ?? ""}` : parts[0];
  const at = named.lastIndexOf("@");
  const name = named.slice(0, at), version = named.slice(at + 1);
  return at > 0 && NAME.test(name) && VERSION.test(version) ? { name, version } : null;
}

/** The packages the script tags of the page `text` load from a content network, each once, as { name, version }; a tag
 *  is read wherever "<script" stands, in a comment too, as `executable` (licence-pages.mjs) reads a page. */
export function cdnScripts(text) {
  const found = new Map();
  const starts = [...scriptStarts(text)];
  let cut = false; // (whether a tag before was cut off at the next start: from the first, every span is searched for addresses)
  for (const [i, k] of starts.entries()) {
    // (each tag is read to the next "<script" at most, so a tag left open, or one in a comment or a value, neither hides the
    // tag after it nor makes the reading quadratic)
    const limit = starts[i + 1] ?? text.length, tag = attributesOf(text, k + 7, limit);
    const src = attribute(tag.attributes, "src");
    // (a tag cut off or left open is not read to its end, and a "<script" in a quoted value cuts the tag it stands in short of
    // its src: every address of a listed host in the text of such a tag, and of each tag after it, is read as well, so they
    // fail closed)
    const addresses = tag.end < 0 || cut ? decoded(text.slice(k, limit)).match(ADDRESS) ?? [] : [];
    cut ||= tag.end < 0;
    for (const a of [...(src === undefined ? [] : [src]), ...addresses]) {
      const p = packageOf(a);
      if (p) found.set(`${p.name}@${p.version}`, p);
    }
  }
  return [...found.values()];
}

// An earlier omission needs readable identities. Local packages can have no version, and
// npm records a workspace link with just its target. Neither names a registry package here.
function readable(entry, tail, packages) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
  if (tail === null) return true;
  if (entry.link !== undefined) return entry.link === true && typeof entry.resolved === "string" &&
    entry.resolved !== "" && Object.hasOwn(packages, entry.resolved) && entry.version === undefined;
  if (entry.name !== undefined && (typeof entry.name !== "string" || !NPM_NAME.test(entry.name))) return false;
  return typeof entry.version === "string" && VERSION.test(entry.version);
}

/** The packages the lock files' `packages` (npm's form, each a map of "node_modules/<name>" to its entry) name, as a set
 *  of "name@version", built once. A nested entry names its own package. An alias never proves
 *  its key's identity. When asked for evidence of a prior omission, return null on an unreadable entry. */
export function named(locks, { evidence = false } = {}) {
  const set = new Set();
  for (const packages of locks) for (const [k, v] of Object.entries(packages ?? {})) {
    const at = k.lastIndexOf("node_modules/"); // (a key's own name follows its last, which starts the key or follows a "/")
    const tail = at >= 0 && (at === 0 || k[at - 1] === "/") ? k.slice(at + 13) : null;
    if (evidence && !readable(v, tail, packages)) return null;
    if (tail !== null && typeof v?.version === "string" && (v.name === undefined || v.name === tail)) set.add(`${tail}@${v.version}`);
  }
  return set;
}
export const has = (set, { name, version }) => set.has(`${name}@${version}`);
