// Rust test targets can live outside the shape config's paths. Count Git's candidates,
// even a linked or missing path, without opening any of them or running Cargo (#3392).
import { copyAside } from "./core-path.mjs";
import { rustListing, rustSource } from "./rust-files.mjs";
import { gitPaths } from "./shape-files.mjs";
export { rustPath } from "./rust-files.mjs";

export function rustPaths(root = ".", copy = copyAside(root), limit = undefined) {
  // Literal matching would silently treat the globs as file names.
  return rustListing(args => gitPaths(args, root, limit, { fixedPathspecs: true }), copy);
}

export function rustGap(root = ".") {
  const listed = rustPaths(root);
  if (!listed.size) return null;
  let files = 0;
  for (const file of listed) if (rustSource(file)) files++;
  return `Rust coverage missing. Git path counts are ${files} for .rs and ${listed.size - files} for Cargo.toml or Cargo.lock. The shape check does not measure Rust functions or check Rust system boundaries`;
}
