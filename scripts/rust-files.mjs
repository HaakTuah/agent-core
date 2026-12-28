// #3392. The copies command needs the same Rust candidates as shape and
// selection, without loading the language readers or the parser.
import path from "node:path";
import { underCopy } from "./core-path.mjs";

const SOURCE = ".rs", CARGO = ["cargo.toml", "cargo.lock"];
const paths = [`*${SOURCE}`, ...CARGO].map(name => `:(glob,icase)**/${name}`);
export const rustSource = file => file.slice(-SOURCE.length).toLowerCase() === SOURCE;
export const rustPath = file => rustSource(file) || CARGO.includes(path.posix.basename(file).toLowerCase());

// Each caller checks the Git result and disables inherited pathspec modes.
export function rustListing(list, copy) {
  const files = list(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...paths]);
  return new Set(files.filter(f => rustPath(f) && !underCopy(f, copy)));
}
