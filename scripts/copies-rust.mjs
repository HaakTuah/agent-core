// #3392. Keep a project's own Git selection authoritative. Only the starter's empty
// code selection picks up Rust by default. The check still reads tracked files alone.
import { atCopy, underCopy } from "./core-path.mjs";
import { coreText, MIB } from "./own-read.mjs";
import { rustListing, rustSource } from "./rust-files.mjs";
import { defaultPathspecs, gitSync } from "./git-entry.mjs";
import { logged } from "./guards.mjs";
import { guardProcess, SAFE } from "./revision.mjs";
guardProcess();

export function starterRust(config, copy) {
  if (!copy || !Array.isArray(config?.code) || config.code.length !== 0) return false;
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
  if (matches([copy + "floor/*.md", modules])) return true;
  names.delete(modules);
  return matches(prose) || matches(prose.filter(spec => !spec.startsWith(copy + "kinds/")));
}

export function rustTracked(list, copy) {
  return list(["."]).filter(f => rustSource(f) && !underCopy(f, copy));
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

// Git's candidates include untracked files outside ignored folders. Reject a
// partial result or a warning without passing private diagnostic text through.
function candidates(root, args) {
  const result = gitSync([...SAFE, ...args], { cwd: root, maxBuffer: 64 * MIB, encoding: "utf8", caught: true,
    stdio: ["ignore", "pipe", "pipe"], env: defaultPathspecs(process.env) });
  const out = result.stdout;
  if (result.error || result.status !== 0 || result.stderr || (out && (!out.endsWith("\0") || out.startsWith("\0") || out.includes("\0\0")))) throw new Error("incomplete Rust file listing");
  return out.split("\0").slice(0, -1);
}

const sample = files => logged(files.slice(0, 5).join(", ")) + (files.length > 5 ? " and more" : "");
export function rustCoverage(root, copy, read) {
  let paths;
  try { paths = [...rustListing(args => candidates(root, args), copy)].filter(rustSource); }
  catch { return "::warning::Rust copies coverage unknown. Check Git's tracked and untracked file listing for warnings and rerun."; }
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
