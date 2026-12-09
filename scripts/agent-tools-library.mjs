// The library that carries the core, for the agent-tools check: the submodule the manifest's "Core:" line names in its
// second form, whose files the check reads none of. core.yml fetches it at the commit pinned, from the address
// .gitmodules gives it, and holds the core it carries to the library's own pin; what else it holds is its own
// repository's to check. So it is left out of the submodules that fail (agent-tools-links.mjs, submodules()) only while
// it is the one the base carried, at the same path and the same address, or where the base carried the core from no
// library, as when a project first moves to a carried core; one the pull request puts at another path or address fails
// as any submodule does (#2348).
import { coreItself, readCore, MANIFEST } from "./core-path.mjs";
import { textAt } from "./git-objects.mjs";
import { gitExec } from "./git-entry.mjs";
import { listing } from "./agent-tools-listing.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

// The path of the library the manifest the commit `rev` holds names as carrying the core, where it names one; else null.
// In the core's own repository, which carries no core, none is.
export function namedLibrary(root, rev) {
  if (coreItself(root)) return null;
  const line = readCore(textAt(root, rev, MANIFEST) ?? "");
  return line.form === "carried" ? line.library.slice(0, -1) : null;
}
// The address .gitmodules at the commit `rev` gives the submodule at the path `at`, every entry that names that path,
// read with git's own reader of its settings, following no include; "" where it gives none or cannot be read.
export function addressOf(root, rev, at) {
  let out = "";
  try { out = gitExec(["--no-replace-objects", "config", "--no-includes", "--blob", `${rev}:.gitmodules`, "-z", "--get-regexp", "^submodule\\."], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; }
  const vars = new Map();
  for (const entry of out.split("\0").filter(Boolean)) {
    // (a key with no value git prints alone, with no newline)
    const cut = entry.includes("\n") ? entry.indexOf("\n") : entry.length, key = entry.slice(0, cut), value = entry.slice(cut + 1), dot = key.lastIndexOf(".");
    const name = key.slice("submodule.".length, dot);
    if (!vars.has(name)) vars.set(name, {});
    vars.get(name)[key.slice(dot + 1)] = value;
  }
  return [...vars.values()].filter(v => v.path === at).map(v => v.url ?? "").join("\n");
}
// The submodule that carries the core at the commit `rev`, as its path, where the manifest there names one the commit
// holds as a submodule and, with a base, the base carried the core from no library or from the same submodule at the same
// address; else null.
export function carriedLibrary(root, rev, base = null) {
  const at = namedLibrary(root, rev);
  if (!at || !listing(root, rev).gitlinks.has(at)) return null;
  if (!base) return at;
  const was = namedLibrary(root, base);
  if (was === null) return at;
  return was === at && listing(root, base).gitlinks.has(at) && addressOf(root, base, at) === addressOf(root, rev, at) ? at : null;
}
// The note that the library carrying the core is not read, where the commit `rev` holds one (carriedLibrary()), as a list
// of none or one; where the base carried the core from no library, the note says the path and address are the pull
// request's own word, for the review of the manifest's change to weigh.
export const libraryUnread = (root, rev, base = null) => [carriedLibrary(root, rev, base)].filter(Boolean).map(at => `${at} is the submodule that carries the core, as the manifest names it, and this check reads none of what it holds beside the core's hooks' scripts: core.yml holds the core it carries to the library's own pin, and the library's own repository checks the rest${base && namedLibrary(root, base) === null ? `; the base carried the core from no library, so its path and address are taken on this pull request's own word, for its review to weigh` : ""}`);
