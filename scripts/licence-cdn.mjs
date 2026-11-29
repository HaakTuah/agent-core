// The scripts a page loads from a content network by an address that names an npm package at its exact version, for
// the licence scan (licence-scan.mjs, beside this file): floor/topics/dependencies.md, "Code of another publisher is
// named in a lock file" (#701). It reads only that form, and guesses nothing: a range, a tag, no version, a host not
// listed here and a name a network gives that no registry names exactly (cdnjs's) are left to the review. Node's own
// modules only (none).
import { attributesOf } from "./licence-pages.mjs";

// (host, then what stands before the package's name in the path: jsDelivr serves other registries too, npm's under /npm/)
const NETWORKS = { "unpkg.com": "", "cdn.jsdelivr.net": "npm/", "esm.sh": "" };
const NAME = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/u;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9a-z][0-9a-z.-]*)?(?:\+[0-9a-z.-]+)?$/iu;

/** The package and exact version an address names, or null where it is none of the form. */
export function packageOf(src) {
  let url;
  try { url = new URL(src.trim().replace(/^\/\//u, "https://")); } catch { return null; }
  const prefix = NETWORKS[url.hostname];
  if (url.protocol !== "https:" || prefix === undefined || !url.pathname.startsWith(`/${prefix}`)) return null;
  const parts = url.pathname.slice(prefix.length + 1).split("/");
  const named = parts[0].startsWith("@") ? `${parts[0]}/${parts[1] ?? ""}` : parts[0];
  const at = named.lastIndexOf("@");
  const name = named.slice(0, at), version = named.slice(at + 1);
  return at > 0 && NAME.test(name) && VERSION.test(version) ? { name, version } : null;
}

/** The packages the script tags of the page `text` load from a content network, each once, as { name, version }; a tag
 *  is read wherever "<script" stands, in a comment too, as `executable` (licence-pages.mjs) reads a page. */
export function cdnScripts(text) {
  const found = new Map(), lower = text.toLowerCase();
  for (let k = lower.indexOf("<script"); k >= 0; k = lower.indexOf("<script", k + 7)) {
    if (/[^\t\n\f\r />]/u.test(lower[k + 7] ?? ">")) continue; // (a longer tag name)
    const src = attributesOf(text, k + 7).attributes.find(([n]) => n.toLowerCase() === "src")?.[1];
    const p = src === undefined ? null : packageOf(src);
    if (p) found.set(`${p.name}@${p.version}`, p);
  }
  return [...found.values()];
}

/** Whether one of the lock files' `packages` (npm's form, each a map of "node_modules/<name>" to its entry) names the
 *  package at that version. */
export const named = (locks, { name, version }) => locks.some((packages) => Object.entries(packages ?? {}).some(([k, v]) => (k === `node_modules/${name}` || k.endsWith(`/node_modules/${name}`)) && v?.version === version));
