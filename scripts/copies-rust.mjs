// #3392. Keep a project's own Git selection authoritative. Only the starter's empty
// code selection picks up Rust by default. The check still reads tracked files alone.
import { isDeepStrictEqual } from "node:util";
import { atCopy, underCopy } from "./core-path.mjs";
import { coreText, MIB } from "./own-read.mjs";
import { rustListing, rustSource } from "./rust-files.mjs";
import { readPaths } from "./git-paths.mjs";
import { logged } from "./guards.mjs";

export function starterRust(config, copy) {
  // The key merge supplies [] when this optional key is absent.
  if (!copy || !config || (config.code !== undefined && (!Array.isArray(config.code) || config.code.length))) return false;
  if (config.proseFromSecurity !== true || !Array.isArray(config.prose)) return false;
  let prose;
  try { ({ prose } = JSON.parse(atCopy(coreText("setup/template/copies.json.tmpl", { bound: MIB }), copy))); }
  catch { return false; } // No template to identify a starter. Report the selection gap below.
  // The rules moved out of modules/ and later into kinds/. Their steps keep
  // older patterns, sometimes in a different order from the fresh template.
  if (!Array.isArray(prose) || !prose.every(x => typeof x === "string") || config.prose.length > prose.length + 1) return false;
  const names = new Set(config.prose), modules = copy + "modules/*.md";
  const matches = paths => paths.length === names.size && paths.every(spec => names.has(spec));
  if (names.size !== config.prose.length) return false;
  // The kinds move can stand even when the earlier folder move is still due.
  const kind = spec => spec.startsWith(copy + "kinds/");
  const kinds = prose.filter(kind);
  const withOrWithoutKinds = paths => matches(paths) || matches([...paths, ...kinds]);
  if (withOrWithoutKinds([copy + "floor/*.md", modules])) return true;
  names.delete(modules);
  return withOrWithoutKinds(prose.filter(spec => !kind(spec)));
}

// In a recognized starter, undo the writers' exact insertions in reverse order.
// Step 870 adds the missing kinds pattern immediately after tasks.
export function completedKinds(previous, current, copy) {
  const prose = [...current.prose], at = prose.indexOf(copy + "tasks/*.md") + 1;
  if (!at || ![copy + "kinds/*.md", copy + "kinds/game/*.md"].includes(prose[at])) return false;
  prose.splice(at, 1);
  // The later key merge can supply an omitted code list, never remove it.
  const before = current.code === undefined ? previous : { code: [], ...previous };
  const matches = () => isDeepStrictEqual(before, { ...current, prose });
  if (matches()) return true;
  // Step 450 may have supplied tasks in the same write (step-checks-moved.mjs).
  const after = prose.indexOf(copy + "modules/*.md") + 1;
  const folders = ["floor/topics", "roles", "roles/shared", "tasks", "tools"].map(dir => copy + dir + "/*.md");
  return after > 0 && isDeepStrictEqual(prose.splice(after, folders.length), folders) && matches();
}

export function rustTracked(list, copy) {
  return [...new Set(list(["."]).filter(f => rustSource(f) && !underCopy(f, copy)))];
}

// A tracked alias can point into the core or to an ignored file. Check the
// physical target against the same selection before comparing any text.
export function rustPlace(place, files) {
  const tracked = new Set(files);
  return file => {
    const real = place(file);
    return tracked.has(real) ? real : null;
  };
}

// Count a physical file in its own position, never at an earlier alias.
// Both trees charge the same per-source and aggregate budgets in that order.
export function rustFiles(files, place, size, bound, total, unread = new Set()) {
  const target = rustPlace(place, files);
  let left = total;
  return files.filter(file => {
    if (target(file) !== file) return false;
    const bytes = size(file);
    if (!(bytes <= bound && bytes <= left)) {
      unread.add(file);
      return false;
    }
    left -= bytes;
    return true;
  });
}

// Git's candidates include untracked files outside ignored folders. Reject a
// partial result or a warning without passing private diagnostic text through.
function candidates(root, args) {
  const { paths } = readPaths(args, root, 64 * MIB, { fixedPathspecs: true });
  if (!paths) throw new Error("incomplete Rust file listing");
  return paths;
}

export const UNKNOWN_RUST = "::warning::Rust copies coverage unknown. Check Git's tracked and untracked file listing for warnings and rerun.";
const sample = files => logged(files.slice(0, 5).join(", ")) + (files.length > 5 ? " and more" : "");
export function rustCoverage(root, copy, read) {
  let paths;
  try { paths = [...rustListing(args => candidates(root, args), copy)].filter(rustSource); }
  catch { return UNKNOWN_RUST; }
  if (!paths.length) return null;
  const seen = [], left = [];
  for (const file of paths) (read.has(file) ? seen : left).push(file);
  const covered = seen.length ? ` (${sample(seen)})` : "";
  const gap = left.length ? `. Skipped untracked, unselected, linked or unreadable paths including ${sample(left)}. Check Git tracking and the config's "code"` : "";
  return `note Rust copies read ${seen.length} of ${paths.length} .rs paths as text${covered}${gap}`;
}

// The old starter never read a code window. A pull request adopting that debt
// must prove each window in the base's Rust sources, at least as many times.
// A listed window can never gain another place, even on the adopting change.
export function rustAllowance(old, current, previous) {
  let held;
  return (hash, count) => {
    if (Object.hasOwn(old, hash) || !current.has(hash)) return false;
    return ((held ??= previous()).get(hash)?.length ?? 0) >= count;
  };
}

export const RUST_NOTE = /^note Rust copies need a first listing /mu;
