// Rust test targets can live outside the shape config's paths. Count Git's candidates,
// even a linked or missing path, without opening any of them or running Cargo (#3392).
import path from "node:path";
import { gitPaths, listArgs, outsideCopy } from "./shape-files.mjs";
import { isRust } from "./shape-readers.mjs";

const CARGO = ["cargo.toml", "cargo.lock"];
const paths = ["*.rs", ...CARGO].map(name => `:(glob,icase)**/${name}`);
export const rustPath = file => isRust(file) || CARGO.includes(path.posix.basename(file).toLowerCase());

// Git may check out LF as CRLF. Compare text in place, without copying
// two potentially large files. Lone returns, links and binary data stay exact.
function sameSource(text, old) {
  if (text === old) return true;
  if (typeof old !== "string" || text.includes("\0") || old.includes("\0")) return false;
  let j = 0;
  for (let i = 0; i < text.length; i++, j++) {
    if (text[i] === "\r" && text[i + 1] === "\n") i++;
    if (old[j] === "\r" && old[j + 1] === "\n") j++;
    if (text[i] !== old[j]) return false;
  }
  return j === old.length;
}

// Two absent readings alone establish nothing. A linked path and a regular
// file are distinct. Other readers compare their text as before.
export function sameLoss(found, before, file) {
  const text = found.texts[file];
  if (!found.read.rust?.lost.has(file)) return text === before.texts[file];
  if (typeof text === "string") return sameSource(text, before?.texts[file]);
  const evidence = found.omitted?.get(file);
  return evidence && evidence === before?.omitted?.get(file);
}

export function changedLosses(found, standing, grown = {}, previous = {}) {
  const changed = new Set();
  if (!standing || !found.read.rust?.lost.size) return changed;
  const before = standing();
  for (const file of found.read.rust.lost) {
    if (sameLoss(found, before, file)) continue;
    const id = "lost: " + file;
    // Reviews judge the reason. A previous explanation cannot approve
    // another change, nor can a grammar exception excuse missing bytes.
    const reason = grown[id]?.trim();
    if (!(before && found.read.rust.syntax.has(file) && reason && reason !== previous[id]?.trim())) changed.add(id);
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
