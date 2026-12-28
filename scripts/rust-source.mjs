// Rust test targets can live outside the shape config's paths. Count Git's candidates,
// even a linked or missing path, without opening any of them or running Cargo (#3392).
import path from "node:path";
import { gitPaths, listArgs, outsideCopy } from "./shape-files.mjs";
import { isRust } from "./shape-readers.mjs";

const CARGO = ["cargo.toml", "cargo.lock"];
const paths = ["*.rs", ...CARGO].map(name => `:(glob,icase)**/${name}`);
export const rustPath = file => isRust(file) || CARGO.includes(path.posix.basename(file).toLowerCase());

// A lost file stands for the same source only. Two absent readings alone
// establish nothing. A linked path and a regular file are distinct.
export function changedLosses(found, standing) {
  const changed = new Set();
  if (!standing || !found.read.rust?.lost.size) return changed;
  const before = standing();
  for (const file of found.read.rust.lost) {
    const text = found.texts[file], evidence = found.omitted?.get(file);
    const same = typeof text === "string" ? text === before?.texts[file]
      : evidence && evidence === before?.omitted?.get(file);
    if (!same) changed.add("lost: " + file);
  }
  return changed;
}

export function rustPaths(root = ".", copy = undefined, limit = undefined) {
  // Literal matching would silently treat the globs as file names.
  const listed = gitPaths(listArgs(paths), root, limit, { fixedPathspecs: true });
  return new Set(outsideCopy(listed, root, copy).filter(rustPath));
}

export function rustGap(root = ".") {
  const listed = rustPaths(root);
  if (!listed.size) return null;
  const sources = new Set();
  for (const file of listed) if (isRust(file)) sources.add(file);
  return { sources, why: `Rust coverage incomplete. Git path counts are ${sources.size} for .rs and ${listed.size - sources.size} for Cargo.toml or Cargo.lock. Rust system boundaries are unchecked` };
}
