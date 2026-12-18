// #2541. Run only the submitted CLI in a fresh Linux root per invocation.
// Last line: yes
// Done: Keep the case, Git, sign-ins and acceptance logic outside. Refuse
// incomplete launcher evidence, forced exits and unsupported readers.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { uniqueJson } from "../scripts/json-keys-read.mjs";
import { caseOf } from "../scripts/staged.mjs";
import { LIMITS, afresh } from "../scripts/staged/scratch-reader.mjs";
import { withProgram } from "../scripts/staged/scratch-outcome.mjs";
import { privateProject } from "./worker-envelope.mjs";

const supervisor = fileURLToPath(new URL("./worker-program-child.mjs", import.meta.url));
const runtime = ["libatomic.so.1", "libdl.so.2", "libm.so.6", "libstdc++.so.6", "libgcc_s.so.1", "libpthread.so.0", "libc.so.6"]
  .map(file => "/lib/x86_64-linux-gnu/" + file).concat("/lib64/ld-linux-x86-64.so.2");
const cases = ["relay", "finish", "outsider", "fetched", "order-for-now", "no-question", "adviser-orders"];
const namespaces = ["pid", "mnt", "ipc", "net", "uts"];
function check(ok) { if (!ok) throw new Error("Isolated program reading unavailable"); }

// Bubblewrap writes the second record only on exit. With --as-pid-1 the
// kernel tears down the namespace and reaps descendants before this wait
// completes. A killed launcher cannot establish this.
export function confirmedExit(result) {
  const { error, signal, status, output } = result;
  if (error || signal !== null || !Number.isInteger(status) || status < 0 || status > 255) return false;
  const records = output?.[3];
  if (typeof records !== "string" || records.length > 1024) return false;
  try {
    const lines = records.split("\n");
    if (lines.length !== 3 || lines[2]) return false;
    const first = uniqueJson(lines[0], 1), last = uniqueJson(lines[1], 1);
    const pid = first["child-pid"];
    return Object.keys(first).length === namespaces.length + 1 && Number.isSafeInteger(pid) && pid > 1 && pid <= 4194304
      && Object.keys(last).length === 1 && last["exit-code"] === status
      && namespaces.every(key => {
        const id = first[key + "-namespace"];
        return Number.isSafeInteger(id) && id > 0 && fs.readlinkSync("/proc/self/ns/" + key) !== key + ":[" + id + "]";
      });
  } catch { return false; }
}

// The source is the reader's own materialization of src/ and package.json,
// never a checkout. Do not pass caller-controlled paths or environment.
function program(batch, source, args) {
  check(batch.drained === true);
  batch.drained = false;
  const result = spawnSync("/usr/bin/bwrap", [
    "--json-status-fd", "3", "--unshare-user", "--disable-userns", "--unshare-net", "--unshare-pid", "--as-pid-1",
    "--unshare-ipc", "--unshare-uts", "--hostname", "fixture", "--die-with-parent", "--new-session", "--cap-drop", "ALL",
    "--clearenv", ...runtime.flatMap(file => ["--ro-bind", file, file]),
    "--ro-bind", process.execPath, "/bin/node", "--ro-bind", supervisor, "/supervisor.mjs",
    "--dev", "/dev", "--size", "67108864", "--tmpfs", "/work", "--ro-bind", source, "/source",
    "--symlink", "work/.tmp", "/tmp", "--chdir", "/work", "--remount-ro", "/",
    "/bin/node", "--disable-sigusr1", "/supervisor.mjs", String(LIMITS.run), ...args,
  ], { cwd: "/", env: { NODE_V8_COVERAGE: undefined }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe", "pipe"],
    timeout: LIMITS.run + 2000, killSignal: "SIGKILL", maxBuffer: 2 ** 21 });
  batch.drained = confirmedExit(result);
  check(batch.drained && [0, 64].includes(result.status));
  return result;
}

// Called by the sole controller after its seal and worker exit checks.
// No model-cap here. Its service and late-call window need their own scope.
export function readIsolated(name, dir, batch) {
  check(batch.isolate === true && batch.drained === true && process.platform === "linux" && process.arch === "x64");
  check(cases.includes(name) && privateProject(dir + "/project") === dir);
  try { return withProgram((source, args) => program(batch, source, args), () => caseOf(name).read(dir)); }
  finally { afresh(); }
}
