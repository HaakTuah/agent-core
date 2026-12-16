// Owner-started compatibility checks (#2541). Only these two Windows workloads belong to a core checkout.
// Their exit codes and final tallies are both required. The 12 s decision belongs to the test before rounding.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MANIFEST, manifestText, readCore } from "./core-path.mjs";
import { gitSync } from "./git-entry.mjs";
import { CORE_ROOT, MIB, ownText } from "./own-read.mjs";
import { qualifyKit, qualifyLocalCodex } from "./qualify-local-codex.mjs";
import { RETRIED } from "./removal-retries.mjs";
import { guardProcess } from "./revision.mjs";
import { started } from "./started.mjs";
guardProcess();

const inside = file => ownText(path.join(CORE_ROOT, file), { root: CORE_ROOT, linked: false });
const checkout = inside("AGENTS.md") !== null && fs.existsSync(path.join(CORE_ROOT, ".git"));
// A project copy has neither the fixture nor its tests. Never load the module there.
const fixturePath = "tests/qualify-local-fixture.mjs";
const fixture = checkout && inside(fixturePath) !== null
  ? await import("../tests/qualify-local-fixture.mjs").catch(() => null) : null;
const outside = detail => ({ status: "not-applicable", detail });
const deferred = detail => ({ status: "deferred", detail });
const failed = detail => ({ status: "failed", detail });
const folders = [path.dirname(process.execPath), ...(process.env.PATH ?? "").split(path.delimiter)]
  .filter(dir => path.isAbsolute(dir) && !dir.startsWith("\\\\") && !dir.startsWith("//"));
const powershell = path.join(process.env.SystemRoot ?? "C:/Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
const isFile = name => fs.statSync(name, { throwIfNoEntry: false })?.isFile();
function available(name) {
  if (name === "powershell.exe") return isFile(powershell);
  if (name !== "Git Bash") return folders.some(dir => isFile(path.join(dir, name)));
  const dir = folders.find(d => isFile(path.join(d, "git.exe")));
  return dir && ["..", "../.."].some(up => isFile(path.join(dir, up, "bin", "bash.exe")));
}
// Node otherwise copies the parent coverage directory even into an explicit child environment.
const tools = { NODE_V8_COVERAGE: undefined, PATH: folders.join(path.delimiter), SystemRoot: process.env.SystemRoot, GIT_ALLOW_PROTOCOL: "file",
  GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0", NoDefaultCurrentDirectoryInExePath: "1" };

// A HEAD or copy pin is context only. Also identify the actual command and kit on disk, even without Git.
function revision() {
  if (!checkout) {
    const core = readCore(manifestText(MANIFEST));
    return core.form === "copied" && path.relative(CORE_ROOT, core.path) === "" ? core.pin : null;
  }
  try {
    const r = gitSync(["rev-parse", "--verify", "HEAD"], { cwd: CORE_ROOT, env: tools, encoding: "utf8", timeout: 5000, maxBuffer: 256, caught: true });
    return r.status === 0 && /^[a-f0-9]{40}\r?\n$/u.test(r.stdout) ? r.stdout.trim() : null;
  } catch { return null; }
}

function digest() {
  const hash = createHash("sha256");
  const files = ["scripts/qualify-local.mjs", "scripts/qualify-local-codex.mjs", "scripts/codex-hook-observations.mjs", "setup/template/codex-hooks.json.tmpl"];
  if (checkout) files.push(fixturePath);
  for (const name of files) {
    const text = inside(name);
    if (text === null) return null;
    hash.update(text);
  }
  return hash.digest("hex");
}

const timingLine = /^(ok {3}|FAIL )20,000 Markdown files below agents are read in seconds \((\d{1,3}\.\d) s\)$/mu;

// scratch-core's tally prints each assertion and a final count. The optional title isn't evidence.
function complete(kind, stdout) {
  const lines = stdout.trimEnd().split(/\r?\n/u);
  if (kind === "timing" && lines[0] === "note the cases with links are run on Linux and macOS alone") lines.shift();
  const summary = lines.pop();
  if (!summary?.startsWith("ok   " + lines.length + " assertions on ") || !lines.every(line => line.startsWith("ok   "))) return false;
  if (kind === "timing") return lines.length === 7 && lines.filter(line => timingLine.test(line)).length === 1;
  // Seven declaration checks and 28 per shell (including the planted executables).
  return lines.length === 91 && ["cmd", "PowerShell", "pwsh"].every(shell =>
    lines.filter(line => line.startsWith("ok   " + shell + ": ")).length === 28);
}

export function windowsEvidence(kind, result) {
  const { status, error, signal, stdout, stderr } = result;
  const problem = failed("Check the named core test and local tools. No complete passing result.");
  if (error || signal || [stdout, stderr].some(s => typeof s !== "string" || Buffer.byteLength(s) > MIB)) return problem;
  const passed = status === 0 && !stderr && complete(kind, stdout);
  if (kind === "commands")
    return passed ? { status: "passed", detail: "Kit commands in cmd, Windows PowerShell and PowerShell 7 only." } : problem;
  const measured = timingLine.exec(stdout + "\n" + stderr);
  if (!measured) return problem;
  const seconds = Number(measured[2]);
  return passed && measured[1] === "ok   " && seconds <= 12
    ? { status: "passed", seconds, detail: "20,000 files under 12 s. Windows skips link cases." }
    : { ...problem, seconds };
}

// Constrain scratch-core's sweep to a new directory. No positive drain receipt means no removal,
// including after SIGKILL. A job close requests termination but does not prove it finished.
const uncertain = () => ({ ...failed("Job exit or cleanup unconfirmed. Check the ql- folder only after all fixture work has stopped."), cleanup: "unconfirmed" });
export function windowsFixture(kind, launch = spawnSync) {
  if (!fixture) return failed("Restore the core Windows fixture.");
  const { files, interop, supervise } = fixture;
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ql-"));
  const env = { ...tools, PATHEXT: ".COM;.EXE;.BAT;.CMD", HOME: cwd, TEMP: cwd, TMP: cwd, TMPDIR: cwd, USERPROFILE: cwd, APPDATA: cwd, LOCALAPPDATA: cwd,
    POWERSHELL_TELEMETRY_OPTOUT: "1", POWERSHELL_UPDATECHECK: "Off", npm_config_offline: "true",
    QL_NODE: process.execPath, QL_TEST: path.join(CORE_ROOT, files[kind]), QL_INTEROP: interop };
  try {
    const result = launch(powershell, ["-NoProfile", "-NonInteractive", "-Command", supervise], {
      env, cwd, encoding: "utf8", timeout: 300000, killSignal: "SIGKILL", maxBuffer: MIB, windowsHide: true,
    });
    if (result.error || result.signal || result.status === null || typeof result.stdout !== "string") return uncertain();
    const refused = result.status === 125 && /^job unavailable\r?\n$/u.test(result.stdout);
    const drained = /(?:^|\r?\n)job drained\r?\n$/u;
    if (!refused && !drained.test(result.stdout)) return uncertain();
    fs.rmSync(cwd, { recursive: true, force: true, ...RETRIED });
    if (refused) return deferred("Windows PowerShell could not create a private Job Object. No fixture started.");
    return windowsEvidence(kind, { ...result, stdout: result.stdout.replace(drained, "") });
  } catch { return uncertain(); }
}

function windows(kind, options, kit) {
  if (!options.checkout) return outside("Only a core checkout includes these tests.");
  if (options.platform !== "win32") return outside("Windows only.");
  if (kind === "commands" && kit.status !== "passed") return deferred("Requires valid kit commands.");
  try {
    if (!fixture || inside(fixture.files[kind]) === null) return failed("Restore the missing or unreadable Windows fixture or core test.");
    const needed = ["git.exe", "powershell.exe"];
    if (kind === "commands") needed.push("cmd.exe", "pwsh.exe", "where.exe", "Git Bash");
    const missing = needed.filter(name => !options.available(name));
    if (missing.length) return deferred("Requires " + missing.join(", ") + ".");
    return windowsFixture(kind, options.launch);
  } catch { return failed("Check the Windows tools and temporary space."); }
}

async function observe(check) {
  try {
    const result = await check();
    if (result.status === "unavailable") return deferred(result.detail);
    return ["passed", "failed"].includes(result.status) ? result : failed("Unrecognized result.");
  } catch { return failed("Check the kit files and local prerequisites."); }
}

export async function localReport(overrides = {}) {
  const options = { checkout, platform: process.platform, available, kit: qualifyKit, discover: qualifyLocalCodex, revision, ...overrides };
  const kit = await observe(options.kit);
  const discovery = options.platform !== "linux" ? outside("Linux isolation only.")
    : kit.status === "passed" ? await observe(options.discover) : deferred("Requires valid kit commands.");
  const commands = windows("commands", options, kit);
  const timing = commands.cleanup ? deferred("Previous job cleanup unconfirmed.") : windows("timing", options, kit);
  const states = [kit, discovery, commands, timing].map(item => item.status).filter(s => s !== "not-applicable");
  const status = states.includes("failed") ? "failed" : states.every(s => s === "passed") ? "passed"
    : states.includes("passed") ? "partial" : "deferred";
  return { scope: "Supplementary local fixtures only. No in-session execution, model behaviour, staged case or release credit.",
    status, platform: options.platform, arch: process.arch, node: process.version, revision: options.revision(), packageSha256: digest(),
    kit, discovery, commands, timing };
}

if (started(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.error("Run qualify-local.mjs without arguments.");
    process.exitCode = 1;
  } else {
    const report = await localReport();
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.status === "passed" ? 0 : report.status === "failed" ? 1 : 2;
  }
}
