// Owner-started qualification in a project copy (#2541). The core entry supplies its own checks.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { MANIFEST, manifestText, readCore } from "./core-path.mjs";
import { CORE_ROOT, ownText } from "./own-read.mjs";
import { qualifyKit, qualifyLocalCodex } from "./qualify-local-codex.mjs";
import { guardProcess } from "./revision.mjs";
import { started } from "./started.mjs";
guardProcess();

export const inside = file => ownText(path.join(CORE_ROOT, file), { root: CORE_ROOT, linked: false });
export const outside = detail => ({ status: "not-applicable", detail });
export const deferred = detail => ({ status: "deferred", detail });
export const failed = detail => ({ status: "failed", detail });

function copyPin() {
  const core = readCore(manifestText(MANIFEST));
  return core.form === "copied" && path.relative(CORE_ROOT, core.path) === "" ? core.pin : null;
}

// Include the actual files of this installation. A pin alone cannot identify local edits.
function digest(extra) {
  const hash = createHash("sha256");
  const files = ["scripts/qualify-local.mjs", "scripts/qualify-local-codex.mjs", "scripts/codex-hook-observations.mjs", "setup/template/codex-hooks.json.tmpl"];
  for (const name of [...files, ...extra]) {
    const text = inside(name);
    if (text === null) return null;
    hash.update(text);
  }
  return hash.digest("hex");
}

async function observe(check) {
  try {
    const result = await check();
    if (result.status === "unavailable") return deferred(result.detail);
    return ["passed", "failed"].includes(result.status) ? result : failed("Unrecognized result.");
  } catch { return failed("Check the kit files and local prerequisites."); }
}

export async function localReport(overrides = {}) {
  const options = { core: null, platform: process.platform, kit: qualifyKit, discover: qualifyLocalCodex, ...overrides };
  const { core, platform } = options;
  const kit = await observe(options.kit);
  const discovery = platform !== "linux" ? outside("Linux isolation only.")
    : kit.status === "passed" ? await observe(options.discover) : deferred("Requires valid kit commands.");
  const omitted = outside("Only a core checkout includes these tests.");
  const { commands, timing } = core ? core.windows(options, kit) : { commands: omitted, timing: omitted };
  const states = [kit, discovery, commands, timing].map(item => item.status).filter(s => s !== "not-applicable");
  const status = states.includes("failed") ? "failed" : states.every(s => s === "passed") ? "passed"
    : states.includes("passed") ? "partial" : "deferred";
  return { scope: "Supplementary local fixtures only. No in-session execution, model behaviour, staged case or release credit.",
    installation: core ? "core" : "project", status, platform, arch: process.arch, node: process.version,
    revision: core ? core.revision() : copyPin(), packageSha256: digest(core ? core.files : []),
    kit, discovery, commands, timing };
}

export function entryProblem(core, argc) {
  if (argc !== 2) return "Run the local qualification command without arguments.";
  const git = fs.existsSync(path.join(CORE_ROOT, ".git"));
  const instructions = inside("AGENTS.md") !== null;
  if (core && !(git && instructions)) return "Run the core command from a complete, reviewed core checkout.";
  if (!core && (git || instructions)) return "This is the project command. In a core checkout run node tests/qualify-local-fixture.mjs.";
  return null;
}

export async function runQualification(core = null) {
  const problem = entryProblem(core, process.argv.length);
  if (problem) {
    console.error(problem);
    process.exitCode = 1;
    return;
  }
  const report = await localReport({ core });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.status === "passed" ? 0 : report.status === "failed" ? 1 : 2;
}

if (started(import.meta.url)) await runQualification();
