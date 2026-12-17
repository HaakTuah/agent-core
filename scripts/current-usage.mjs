// Only a native thread report can bind usage to the launcher's current assignment.
// File selections can disagree with record identities. Keep them on explicit --usage only.
import { observation, usageJson } from "./usage.mjs";

export function currentUsage(env = process.env) {
  const { CODEX_THREAD_ID: id, CLAUDE_CODE_SESSION_ID: session } = env;
  if (!id || session !== undefined) return null;
  const report = usageJson(env.AGENT_CORE_USAGE);
  if (report?.expectedId !== id) return null;
  if (report.source === "codex-thread") return observation(report);
  if (report.source !== "codex-account" || !report.snapshot ||
      Object.keys(report.snapshot).some(k => k !== "threadUsage")) return null;
  return observation(report);
}
