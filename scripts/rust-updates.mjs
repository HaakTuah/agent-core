// #278. Give Dependabot the actual directories, never a glob or an inferred workspace.
// Its Cargo updater reads the dependency graph. The kit needs only the files' locations.
import path from "node:path";
import { ownText } from "./own-read.mjs";

export const RUST_TEMPLATE = "dependabot-rust.yml.tmpl";
const targetNames = { cargo: ["Cargo.toml"], "rust-toolchain": ["rust-toolchain", "rust-toolchain.toml"] };
const names = new Set(["Cargo.lock", ...Object.values(targetNames).flat()]);
const folder = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/u;

// A lock can flag a missing manifest, but only manifests and toolchains name
// update targets. Check those first so a new lock cannot crowd out a target.
const targetsFirst = (a, b) => Number(a.endsWith("Cargo.lock")) - Number(b.endsWith("Cargo.lock")) || (a < b ? -1 : a > b ? 1 : 0);

// Input is the same Git list the kit and the sync use for other package systems.
// Cap the rendered lists well under the YAML reader's 256 KiB, including both ecosystems.
// A check of a commit supplies its tree's file type instead of probing the working copy.
export function rustFiles(root, files, regular = file => ownText(path.join(root, file), { root, linked: false, head: 1 }) !== null) {
  const cargo = new Set(), locks = new Set(), pins = new Map(), gaps = new Set();
  const inputs = new Set(files.filter(f => names.has(path.posix.basename(f)) && !f.split("/").includes("node_modules")));
  let count = 0;
  for (const file of [...inputs].sort(targetsFirst)) {
    const parts = file.split("/"), name = parts.pop();
    if (++count > 256) { gaps.add("more than 256 Rust inputs"); break; }
    if (file.length > 256 || !parts.every(part => folder.test(part)) || !regular(file)) {
      gaps.add("use plain Rust files and simple relative paths up to 256 characters in a full checkout");
      continue;
    }
    const dir = "/" + parts.join("/");
    if (name === "Cargo.toml") cargo.add(dir);
    else if (name === "Cargo.lock") locks.add(dir);
    // The other name can be past the read limit. Neither pin is unambiguous.
    else if (inputs.has(name === "rust-toolchain" ? file + ".toml" : file.slice(0, -5))) {
      gaps.add("both toolchain files in one folder, keep just rust-toolchain.toml");
    } else pins.set(dir, file);
  }
  for (const dir of locks) if (!cargo.has(dir)) gaps.add("Cargo.lock without Cargo.toml beside it");
  return { cargo, pins, gaps, inputs };
}

// An omitted path may be unreadable or beyond the cutoff. Only its absence
// from the project's Git listing lets a changed policy retire its coverage.
export function keepsRustTargets(previous, proposed, inputs) {
  for (const [ecosystem, files] of Object.entries(targetNames)) {
    const folders = updates => updates.filter(u => u["package-ecosystem"] === ecosystem)
      .flatMap(u => u.directories ?? [u.directory]);
    const kept = new Set(folders(proposed));
    for (const dir of folders(previous)) {
      const prefix = dir === "/" ? "" : dir.slice(1) + "/";
      if (!kept.has(dir) && files.some(file => inputs.has(prefix + file))) return false;
    }
  }
  return true;
}

// A discovery gap needs review even with the exact kit file or a declared custom policy.
export function rustAdvice(rust) {
  return [...(rust?.gaps ?? [])].map(gap => `Rust updates incomplete: ${gap}`);
}

export function rustBlocks(rust, template, fill) {
  const targets = { cargo: [...rust.cargo], "rust-toolchain": [...rust.pins.keys()] };
  return Object.entries(targets).filter(([, dirs]) => dirs.length).map(([ecosystem, dirs]) =>
    fill(template, { ecosystem, directories: JSON.stringify(dirs.sort()) }));
}
