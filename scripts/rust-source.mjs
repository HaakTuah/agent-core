// Rust test targets can live outside the shape config's paths. Count Git's candidates,
// even a linked or missing path, without opening any of them or running Cargo (#3392).
import path from "node:path";
import { gitPaths, listArgs, outsideCopy } from "./shape-files.mjs";

const SOURCE = ".rs", CARGO = ["cargo.toml", "cargo.lock"];
const paths = [`*${SOURCE}`, ...CARGO].map(name => `:(glob,icase)**/${name}`);
const source = file => file.slice(-SOURCE.length).toLowerCase() === SOURCE;
export const rustPath = file => source(file) || CARGO.includes(path.posix.basename(file).toLowerCase());

export function rustPaths(root = ".", copy = undefined, limit = undefined) {
  // Literal matching would silently treat the globs as file names.
  const listed = gitPaths(listArgs(paths), root, limit, { fixedPathspecs: true });
  return new Set(outsideCopy(listed, root, copy).filter(rustPath));
}

export function rustGap(root = ".") {
  const listed = rustPaths(root);
  if (!listed.size) return null;
  let files = 0;
  for (const file of listed) if (source(file)) files++;
  return `Rust coverage missing. Git path counts are ${files} for .rs and ${listed.size - files} for Cargo.toml or Cargo.lock. The shape check does not measure Rust functions or check Rust system boundaries`;
}
