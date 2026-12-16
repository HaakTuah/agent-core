// Owner-started qualification in a reviewed core checkout (#2541). Projects omit this file.
// Both Windows tests require their exit codes and full tallies.
import { batched } from "./agent-tools-work.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { gitSync } from "../scripts/git-entry.mjs";
import { CORE_ROOT, MIB } from "../scripts/own-read.mjs";
import { deferred, failed, inside, outside, runQualification } from "../scripts/qualify-local.mjs";
import { RETRIED } from "../scripts/removal-retries.mjs";
import { guardProcess } from "../scripts/revision.mjs";
import { scratchDir } from "../scripts/scratch-core.mjs";
import { started } from "../scripts/started.mjs";
guardProcess();

const files = { commands: "tests/codex-windows-test.mjs", timing: "tests/agent-tools-large-test.mjs" };

// A PowerShell process owns a single unnamed Windows Job Object. It joins before starting
// Node. No child inherits the handle or gets breakaway permission. If the outer deadline
// or output bound kills PowerShell, closing its handle kills the whole job. On normal exit
// only the supervisor itself may remain when it tells the caller to remove scratch.
// Win32 jobapi2.h, JOBOBJECT_EXTENDED_LIMIT_INFORMATION and JOBOBJECT_BASIC_ACCOUNTING_INFORMATION.
const interop = `
using System;
using System.Runtime.InteropServices;

public static class FixtureJob {
  [StructLayout(LayoutKind.Sequential)]
  public struct Limits {
    public long ProcessTime, JobTime;
    public uint Flags;
    public UIntPtr Minimum, Maximum;
    public uint Processes;
    public UIntPtr Affinity;
    public uint Priority, Scheduling;
    public ulong Reads, Writes, Others, BytesRead, BytesWritten, OtherBytes;
    public UIntPtr ProcessMemory, JobMemory, ProcessPeak, JobPeak;
  }
  [StructLayout(LayoutKind.Sequential)]
  public struct Accounting {
    public long User, Kernel, PeriodUser, PeriodKernel;
    public uint Faults, Total, Active, Terminated;
  }
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
  static extern IntPtr CreateJobObject(IntPtr security, string name);
  [DllImport("kernel32.dll")]
  static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
  [DllImport("kernel32.dll")]
  static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
  [DllImport("kernel32.dll")]
  static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32.dll")]
  static extern bool QueryInformationJobObject(IntPtr job, int kind, out Accounting value, int size, IntPtr used);
  static IntPtr job;
  public static bool Enter() {
    job = CreateJobObject(IntPtr.Zero, null);
    Limits limits = new Limits { Flags = 0x2000 }; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
    return job != IntPtr.Zero && SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(typeof(Limits)))
      && AssignProcessToJobObject(job, GetCurrentProcess());
  }
  public static bool Alone() {
    Accounting value;
    if (!QueryInformationJobObject(job, 1, out value, Marshal.SizeOf(typeof(Accounting)), IntPtr.Zero))
      throw new InvalidOperationException();
    return value.Active == 1;
  }
}`;

// Only the static program below is passed as a command. Both paths are literal arguments.
const supervise = `
$ErrorActionPreference = 'Stop'
try {
  Add-Type -TypeDefinition $env:QL_INTEROP
  if (![FixtureJob]::Enter()) { throw 'job refused' }
} catch {
  [Console]::WriteLine('job unavailable')
  exit 125
}
$node = $env:QL_NODE
$test = $env:QL_TEST
Remove-Item Env:QL_INTEROP,Env:QL_NODE,Env:QL_TEST
& $node $test
$code = $LASTEXITCODE
while (![FixtureJob]::Alone()) { Start-Sleep -Milliseconds 50 }
[Console]::WriteLine('job drained')
exit $code`;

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

function revision() {
  try {
    const r = gitSync(["rev-parse", "--verify", "HEAD"], { cwd: CORE_ROOT, env: tools, encoding: "utf8", timeout: 5000, maxBuffer: 256, caught: true });
    return r.status === 0 && /^[a-f0-9]{40}\r?\n$/u.test(r.stdout) ? r.stdout.trim() : null;
  } catch { return null; }
}

const timingLine = /^(ok {3}|FAIL )20,000 Markdown files below agents \((\d{1,6}) ms, (\d{1,6}) headings read, (\d{1,6}) in Git, (\d{1,6}) calls, (\d{1,6}) worker requests\)$/u;

// scratch-core's tally prints each assertion and a final count. The optional title isn't evidence.
const rows = text => text.replace(/\r?\n$/u, "").split(/\r?\n/u);
function complete(kind, lines) {
  if (kind === "timing" && lines[0] === "note the cases with links are run on Linux and macOS alone") lines.shift();
  const summary = lines.pop();
  if (!summary?.startsWith("ok   " + lines.length + " assertions on ") || !lines.every(line => line.startsWith("ok   "))) return false;
  if (kind === "timing") return summary === "ok   7 assertions on large agent tool projects" && lines.length === 7;
  // Seven declaration checks and 28 per shell (including the planted executables).
  return lines.length === 91 && ["cmd", "PowerShell", "pwsh"].every(shell =>
    lines.filter(line => line.startsWith("ok   " + shell + ": ")).length === 28);
}

export function windowsEvidence(kind, result) {
  const { status, error, signal, stdout, stderr } = result;
  const problem = failed("Check the named core test and local tools. No complete passing result.");
  if (error || signal || [stdout, stderr].some(s => typeof s !== "string" || Buffer.byteLength(s) > MIB)) return problem;
  // Use the same LF or CRLF boundaries for the tally and the measurement. A lone CR
  // or Unicode line break must never hide another row inside an assertion.
  const out = rows(stdout), all = out.concat(rows(stderr));
  if (all.some(line => /[\r\u2028\u2029]/u.test(line))) return problem;
  const passed = status === 0 && !stderr && complete(kind, out);
  if (kind === "commands")
    return passed ? { status: "passed", detail: "Kit commands in cmd, Windows PowerShell and PowerShell 7 only." } : problem;
  const stress = all.filter(line => line.includes("20,000"));
  const measured = stress.length === 1 && timingLine.exec(stress[0]);
  if (!measured) return problem;
  const [ms, headings, blobs, calls, requests] = measured.slice(2).map(Number);
  const evidence = { seconds: ms / 1000, headings, blobs, calls, requests };
  return passed && measured[1] === "ok   " && batched(ms, headings, blobs, calls, requests)
    ? { status: "passed", ...evidence, detail: "20,000 files read with batched Git under a minute. Windows skips link cases." }
    : { ...problem, ...evidence };
}

// Constrain scratch-core's sweep to a new directory. No positive drain receipt means no removal,
// including after SIGKILL. A job close requests termination but does not prove it finished.
const uncertain = () => ({ ...failed("Job exit or cleanup unconfirmed. Check the ql- folder only after all fixture work has stopped."), cleanup: "unconfirmed" });
export function windowsFixture(kind, launch = spawnSync) {
  const cwd = scratchDir("ql-", { cleanup: "supervisor" });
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
  if (options.platform !== "win32") return outside("Windows only.");
  if (kind === "commands" && kit.status !== "passed") return deferred("Requires valid kit commands.");
  try {
    if (inside(files[kind]) === null) return failed("Restore the missing or unreadable core test.");
    const needed = ["git.exe", "powershell.exe"];
    if (kind === "commands") needed.push("cmd.exe", "pwsh.exe", "where.exe", "Git Bash");
    const missing = needed.filter(name => !(options.available ?? available)(name));
    if (missing.length) return deferred("Requires " + missing.join(", ") + ".");
    return windowsFixture(kind, options.launch);
  } catch { return failed("Check the Windows tools and temporary space."); }
}

export const core = {
  files: ["tests/qualify-local-fixture.mjs", "scripts/scratch-core.mjs", "tests/agent-tools-work.mjs", files.commands, files.timing],
  revision,
  windows(options, kit) {
    const commands = windows("commands", options, kit);
    const timing = commands.cleanup ? deferred("Previous job cleanup unconfirmed.") : windows("timing", options, kit);
    return { commands, timing };
  },
};

if (started(import.meta.url)) await runQualification(core);
