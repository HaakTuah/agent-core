// #278. Give Dependabot the actual directories, never a glob or an inferred workspace.
// Its Cargo updater reads the dependency graph. The kit needs only the files' locations.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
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

// Compare the request for each directory independently of grouping and day
// of the week. Only the kit or an unchanged request proves coverage here.
function request({ directory: _directory, directories: _directories, schedule: { day: _day, ...schedule }, ...rest }) {
  return { ...rest, schedule };
}

function requests(updates, ecosystem) {
  const targets = new Map();
  for (const entry of updates) {
    if (entry["package-ecosystem"] !== ecosystem) continue;
    const settings = request(entry);
    for (const dir of entry.directories ?? [entry.directory]) {
      if (!targets.has(dir)) targets.set(dir, []);
      targets.get(dir).push(settings);
    }
  }
  return targets;
}

function retained(previous, proposed, kit) {
  if (!proposed) return false;
  if (kit && proposed.some(next => isDeepStrictEqual(next, kit))) return true;
  // Another branch can coexist with a default branch request but cannot replace it.
  const defaults = previous.filter(old => old["target-branch"] === undefined);
  return (defaults.length ? defaults : previous).every(old => proposed.some(next => isDeepStrictEqual(next, old)));
}

// Both inventories include the paths beyond the read limit. A request
// alone can predate the first real input in its directory.
export function listedRustTarget(inputs, ecosystem, dir) {
  const prefix = dir === "/" ? "" : dir.slice(1) + "/";
  return Object.hasOwn(targetNames, ecosystem) && targetNames[ecosystem].some(file => inputs?.has(prefix + file));
}

export function keepsRustTargets(previous, proposed, inputs, prior, expected, priorInputs) {
  for (const ecosystem of Object.keys(targetNames)) {
    const needed = requests(previous, ecosystem), now = requests(proposed, ecosystem);
    // The kit renders one entry per ecosystem. A newly required directory
    // has no earlier omission or restriction to inherit.
    const matches = entry => entry["package-ecosystem"] === ecosystem;
    const before = prior.find(matches), current = expected.find(matches);
    const template = current ?? before, kit = template && request(template);
    const existing = new Set(before?.directories);
    for (const dir of current?.directories ?? []) {
      if (existing.has(dir)) continue;
      if (needed.has(dir) && listedRustTarget(priorInputs, ecosystem, dir)) continue;
      needed.set(dir, [kit]);
    }
    // Even beyond the cutoff, only a removal from the Git listing retires a target.
    for (const [dir, old] of needed) {
      if (listedRustTarget(inputs, ecosystem, dir) && !retained(old, now.get(dir), kit)) return false;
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
