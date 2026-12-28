// Rust test targets can live outside the shape config's paths. Count Git's candidates,
// even a linked or missing path, without opening any of them or running Cargo (#3392).
import path from "node:path";
import { lsFiles, outsideCopy } from "./shape-files.mjs";

const SOURCE = ".rs", CARGO = ["cargo.toml", "cargo.lock"];
const paths = [`*${SOURCE}`, ...CARGO].map(name => `:(glob,icase)**/${name}`);
const source = file => file.slice(-SOURCE.length).toLowerCase() === SOURCE;
export const rustPath = file => source(file) || CARGO.includes(path.posix.basename(file).toLowerCase());

export function rustPaths(root = ".", copy = undefined, limit = undefined) {
  return new Set(outsideCopy(lsFiles(paths, root, limit), root, copy).filter(rustPath));
}

export function rustGap(root = ".") {
  const listed = rustPaths(root);
  if (!listed.size) return null;
  let files = 0;
  for (const file of listed) if (source(file)) files++;
  return `Rust coverage missing. Git path counts are ${files} for .rs and ${listed.size - files} for Cargo.toml or Cargo.lock. The shape check does not measure Rust functions or check Rust system boundaries`;
}
