// Dependabot proposes Rust updates. The monthly check reports exact pins and whether
// the checkout asks for those updates. Configuration alone cannot prove a host run.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { coreText, ownText } from "./own-read.mjs";
import { copyOf } from "./core-path.mjs";
import { gitPaths, LARGE_LIST, listArgs } from "./shape-files.mjs";
import { fill, TEMPLATES } from "./kit-files.mjs";
import { RUST_TEMPLATE, keepsRustTargets, listedRustTarget, rustBlocks, rustFiles } from "./rust-updates.mjs";
import { installed, notInstalled } from "./packages.mjs";
import { parseToml } from "./toml.mjs";
import { parseYaml } from "./parse-yaml.mjs";
import { LONGEST } from "./yaml-keys.mjs";

function pin(root, file) {
  const text = ownText(path.join(root, file), { root, linked: false, bound: 16384 });
  if (!text) return null;
  let version;
  if (file.endsWith(".toml")) {
    const table = parseToml(text).toolchain;
    if (table?.path !== undefined) return null;
    version = table?.channel;
  } else version = text.trim();
  return typeof version === "string" && /^[1-9]\d{0,4}\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/u.test(version) ? version : null;
}

// Require the common shape before selecting ecosystems. The host checks each
// updater's full schema, including its own optional fields.
function updateEntry(entry) {
  const ecosystem = entry?.["package-ecosystem"];
  if (typeof ecosystem !== "string" || !/^[a-z][a-z0-9_-]*$/u.test(ecosystem)) return false;
  const folder = value => typeof value === "string" && value.startsWith("/");
  const { directory, directories, schedule } = entry;
  if (directory === undefined) {
    if (!Array.isArray(directories) || !directories.length || !directories.every(folder)) return false;
  } else if (!folder(directory) || directories !== undefined) return false;
  return typeof schedule?.interval === "string" && schedule.interval.trim() !== "";
}

function policy(text) {
  if (!text || Buffer.byteLength(text) > LONGEST) return null;
  const data = parseYaml(text, { strict: true });
  return data.version === 2 && Array.isArray(data.updates) && data.updates.every(updateEntry) ? data.updates : null;
}

// The cutoff can hide an entire ecosystem. Its kit settings still apply
// to a returning directory that both Git and the old policy named.
function earlierTemplate(old, expected, required, inputs) {
  const ecosystem = old["package-ecosystem"];
  const matches = entry => entry["package-ecosystem"] === ecosystem;
  const before = expected.find(matches);
  if (before) return before;
  const current = required.find(matches);
  const held = new Set(old.directories ?? [old.directory]);
  if (current?.directories?.some(dir => held.has(dir) && listedRustTarget(inputs, ecosystem, dir))) return current;
}

// An old difference only excuses a change that preserves Rust coverage.
// On a partial base, the retained targets may differ from the render by design,
// so require a separate settings difference such as an edited schedule.
export function inheritedPolicy(held, proposed, prior, rust, want) {
  try {
    const previous = policy(held), current = policy(proposed);
    const expected = policy(prior.text), required = policy(want);
    if (!previous || !current || !expected || !required) return false;
    if (rust && !keepsRustTargets(previous, current, rust.inputs, expected, required, prior.inputs)) return false;
    if (!prior.defer) return true;
    const settings = ({ directory: _directory, directories: _directories, ...rest }) => rest;
    return previous.some(old => {
      const template = earlierTemplate(old, expected, required, prior.inputs);
      return template && !isDeepStrictEqual(settings(old), settings(template));
    });
  } catch { return false; } // Neither an unreadable policy nor an unavailable parser proves old drift.
}

// Only confirm the kit's exact policy. A custom file may update another branch,
// disable updates or ignore some packages even if the right directory is present.
function matchesKit(root, rust) {
  const updates = policy(ownText(path.join(root, ".github/dependabot.yml"), { root, linked: false, bound: LONGEST }));
  if (!updates) return false;
  const supplied = updates.filter(u => ["cargo", "rust-toolchain"].includes(u["package-ecosystem"]));
  const template = coreText(`${TEMPLATES}/${RUST_TEMPLATE}`);
  return isDeepStrictEqual(supplied, parseYaml(rustBlocks(rust, template, fill).join("")));
}

function inherits(dir, pins) {
  let at = dir;
  while (!pins.has(at) && at !== "/") at = path.posix.dirname(at);
  return pins.has(at);
}

function checkPins(root, { pins, gaps }, report) {
  for (const [dir, file] of pins) {
    if (file.endsWith(".toml") && !installed("smol-toml")) {
      gaps.add(`TOML toolchain read did not run: ${notInstalled("smol-toml")}`);
      continue;
    }
    let version = null;
    try { version = pin(root, file); } catch { /* Do not quote parser errors or project input. */ }
    if (version) report(`Rust ${version} in ${file}`);
    else gaps.add(`check ${dir} for a readable exact toolchain channel such as 1.90.0`);
  }
}

export function rustVersions(root, report, warn) {
  const copy = copyOf(root);
  const files = gitPaths(listArgs([]), root, LARGE_LIST);
  const rust = rustFiles(root, files.filter(f => !f.startsWith(copy)));
  const { cargo, pins, gaps } = rust;
  if (!cargo.size && !pins.size && !gaps.size) return;
  checkPins(root, rust, report);
  for (const dir of cargo) if (!inherits(dir, pins)) gaps.add(`no toolchain file at or above ${dir}`);
  if (!installed("yaml")) gaps.add(`Dependabot comparison did not run: ${notInstalled("yaml")}`);
  else {
    let configured = false;
    try { configured = matchesKit(root, rust); } catch { /* Do not quote parser errors or project input. */ }
    if (!configured) gaps.add("compare .github/dependabot.yml with the kit for this project's folders and default branch");
  }
  for (const gap of gaps) warn(`Rust update coverage unverified: ${gap}`);
  if (!gaps.size) report("Rust update configuration matches the kit. Check Dependabot's runs for actual coverage.");
}
