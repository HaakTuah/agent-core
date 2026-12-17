// One reporting invocation, scoped by the launcher. See setup/reference-checks.md, "Session usage".
// An explicit report wins even when invalid. Never try a different account, session or source.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CORE_ROOT, MIB } from "./own-read.mjs";
import { firstLink, liesOutside, underGit } from "./guards.mjs";
import { observation, SESSION, usageJson } from "./usage.mjs";
import { guardProcess } from "./revision.mjs";
guardProcess();

function supplied(text, expectedId) {
  const report = usageJson(text);
  if (report?.expectedId !== expectedId) return null;
  if (report.source === "codex-thread") return observation(report);
  if (report.source !== "codex-account" || !report.snapshot ||
      Object.keys(report.snapshot).some(k => k !== "threadUsage")) return null;
  return observation(report);
}

// Neither a checkout's executable nor a checkout's provider directory. Refuse ambiguous paths,
// including Claude's list of configuration directories. Only the launcher can opt in.
function external(at) {
  if (process.platform === "win32" && !/^[a-z]:\\/iu.test(at)) return false;
  return path.isAbsolute(at) && path.resolve(at) === at && !at.includes(",") && !firstLink(at) &&
    liesOutside(CORE_ROOT, at) && liesOutside(".", at);
}

function offline(env, tool, expectedId, run) {
  const file = env.AGENT_CORE_CCUSAGE;
  const name = process.platform === "win32" ? "ccusage.exe" : "ccusage";
  if (!external(file) || path.basename(file) !== name || underGit(path.dirname(file))) return null;
  const info = fs.statSync(file);
  if (!info.isFile() || info.nlink !== 1) return null;
  const key = tool === "codex" ? "CODEX_HOME" : "CLAUDE_CONFIG_DIR";
  const root = env[key] ?? path.join(env.HOME ?? env.USERPROFILE, "." + tool);
  if (!external(root) || !fs.statSync(root).isDirectory() || underGit(root)) return null;

  // The install directory stands in for home so config discovery misses the project and the
  // user's other tools. --offline controls pricing only. Telemetry has its own switch.
  const cwd = path.dirname(file);
  const options = { cwd, env: { HOME: cwd, CCUSAGE_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "ignore"], encoding: "utf8", maxBuffer: MIB, timeout: 5000, killSignal: "SIGKILL" };
  if (run(file, ["--version"], options).trim() !== "ccusage 20.1.3") return null;
  const args = [tool, "session", "--id", expectedId, "--json", "--offline", "--no-cost"];
  const text = run(file, args, { ...options, env: { ...options.env, [key]: root } });
  return observation({ source: "ccusage-" + tool, expectedId, snapshot: usageJson(text) });
}

/** The private groups and public counts for the current session, or null if unobserved. */
export function currentUsage(env = process.env, run = execFileSync) {
  try {
    const { CODEX_THREAD_ID: thread, CLAUDE_CODE_SESSION_ID: session } = env;
    if (thread !== undefined && session !== undefined) return null;
    const id = thread ?? session;
    if (typeof id !== "string" || !SESSION.test(id)) return null;
    if (env.AGENT_CORE_USAGE !== undefined) return thread ? supplied(env.AGENT_CORE_USAGE, id) : null;
    return env.AGENT_CORE_CCUSAGE ? offline(env, thread ? "codex" : "claude", id, run) : null;
  } catch { return null; }
}
