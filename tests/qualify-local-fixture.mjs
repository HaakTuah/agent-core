// Windows workloads for a reviewed core checkout. Project copies omit this module and the tests.
export const files = { commands: "tests/codex-windows-test.mjs", timing: "tests/agent-tools-large-test.mjs" };

// A PowerShell process owns a single unnamed Windows Job Object. It joins before starting
// Node. No child inherits the handle or gets breakaway permission. If the outer deadline
// or output bound kills PowerShell, closing its handle kills the whole job. On normal exit
// only the supervisor itself may remain when it tells the caller to remove scratch.
// Win32 jobapi2.h, JOBOBJECT_EXTENDED_LIMIT_INFORMATION and JOBOBJECT_BASIC_ACCOUNTING_INFORMATION.
export const interop = `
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
export const supervise = `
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
