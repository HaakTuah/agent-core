// Only a native report can bind usage to the launcher's current assignment.
// File selections can disagree with record identities. Keep them on explicit --usage only.
import { CLAUDE_SDK_SOURCE, usageObservation } from "./usage.mjs";

export function currentUsage(env = process.env) {
  const { CODEX_THREAD_ID: id, CLAUDE_CODE_SESSION_ID: session } = env;
  if (id === undefined && session) {
    return usageObservation(env.AGENT_CORE_USAGE, report => report.expectedId === session && report.source === CLAUDE_SDK_SOURCE);
  }
  if (!id || session !== undefined) return null;
  return usageObservation(env.AGENT_CORE_USAGE, report => report.expectedId === id &&
    (report.source === "codex-thread" || report.source === "codex-account" && report.snapshot &&
      Object.keys(report.snapshot).every(k => k === "threadUsage")));
}
