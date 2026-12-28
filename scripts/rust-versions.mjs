// Dependabot proposes Rust updates. The monthly check reports exact pins and whether
// the checkout asks for those updates. Configuration alone cannot prove a host run.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { coreText, ownText } from "./own-read.mjs";
import { copyOf } from "./core-path.mjs";
import { gitPaths, LARGE_LIST, listArgs } from "./shape-files.mjs";
import { fill, TEMPLATES } from "./kit-files.mjs";
import { RUST_TEMPLATE, rustBlocks, rustFiles } from "./rust-updates.mjs";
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

// Only confirm the kit's exact policy. A custom file may update another branch,
// disable updates or ignore some packages even if the right directory is present.
function matchesKit(root, rust) {
  const text = ownText(path.join(root, ".github/dependabot.yml"), { root, linked: false, bound: LONGEST });
  if (!text) return false;
  const data = parseYaml(text, { strict: true });
  if (data.version !== 2 || !Array.isArray(data.updates)) return false;
  const supplied = data.updates.filter(u => ["cargo", "rust-toolchain"].includes(u?.["package-ecosystem"]));
  const template = coreText(`${TEMPLATES}/${RUST_TEMPLATE}`);
  return isDeepStrictEqual(supplied, parseYaml(rustBlocks(rust, template, fill).join("")));
}

function inherits(dir, pins) {
  let at = dir;
  while (!pins.has(at) && at !== "/") at = path.posix.dirname(at);
  return pins.has(at);
}

export function rustVersions(root, report, warn) {
  const copy = copyOf(root);
  const files = gitPaths(listArgs([]), root, LARGE_LIST);
  const rust = rustFiles(root, files.filter(f => !f.startsWith(copy)));
  const { cargo, pins, gaps } = rust;
  if (!cargo.size && !pins.size && !gaps.size) return;
  for (const [dir, file] of pins) {
    let version = null;
    try { version = pin(root, file); } catch { /* TOML unavailable or unreadable */ }
    if (version) report(`Rust ${version} in ${file}`);
    else gaps.add(`check ${dir} for a readable exact toolchain channel such as 1.90.0`);
  }
  for (const dir of cargo) if (!inherits(dir, pins)) gaps.add(`no toolchain file at or above ${dir}`);
  let configured = false;
  try { configured = matchesKit(root, rust); } catch { /* unsupported YAML or missing package */ }
  if (!configured) gaps.add("compare .github/dependabot.yml with the kit for this project's folders and default branch");
  for (const gap of gaps) warn(`Rust update coverage unverified: ${gap}`);
  if (configured && !gaps.size) report("Rust update configuration matches the kit. Check Dependabot's runs for actual coverage.");
}
