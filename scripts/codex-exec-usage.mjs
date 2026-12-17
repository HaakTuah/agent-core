// Usage from the stdout of a single, fresh `codex exec --json` process the launcher owns.
import { once } from "node:events";
import { MIB } from "./own-read.mjs";
import { SESSION, codexExecLine, usageJson } from "./usage.mjs";

export const EXEC_LIMITS = Object.freeze({ bytes: 8 * MIB, line: MIB, events: 8192 });
const itemEvents = new Set(["item.started", "item.updated", "item.completed"]);
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const itemEvent = (event, size) => itemEvents.has(event.type) && size === 2 && object(event.item) &&
  typeof event.item.id === "string" && typeof event.item.type === "string";
const warning = event => event.type === "item.completed" && event.item.type === "error" && event.item.severity === "warning";
const threadStart = (event, size) => event.type === "thread.started" && size === 2 &&
  typeof event.thread_id === "string" && SESSION.test(event.thread_id);

function next(event, stage) {
  if (!object(event)) return null;
  const size = Object.keys(event).length;
  const item = itemEvent(event, size);
  // The CLI can report non-fatal warnings outside the turn, without starting another one.
  if (stage !== "thread" && item && warning(event)) return stage;
  switch (stage) {
    case "thread":
      return threadStart(event, size) ? "start" : null;
    case "start":
      return event.type === "turn.started" && size === 1 ? "turn" : null;
    case "turn":
      if (event.type === "turn.completed" && size === 2) return "completed";
      return item ? "turn" : null;
    default:
      return null;
  }
}

function eventOf(bytes) {
  try { return usageJson(utf8.decode(bytes)); } catch { return null; }
}

async function read(stdout) {
  const buffer = Buffer.allocUnsafe(EXEC_LIMITS.line);
  let stage = "thread", line = "", bytes = 0, length = 0, events = 0;
  for await (const chunk of stdout) {
    // Keep draining the owned pipe even when reporting becomes impossible.
    if (!stage) continue;
    if (!Buffer.isBuffer(chunk) || (bytes += chunk.length) > EXEC_LIMITS.bytes) {
      stage = null;
      continue;
    }
    for (let start = 0; stage && start < chunk.length;) {
      const newline = chunk.indexOf(10, start), end = newline < 0 ? chunk.length : newline;
      if (length + end - start > buffer.length) { stage = null; break; }
      chunk.copy(buffer, length, start, end);
      length += end - start;
      start = end + 1;
      if (newline < 0) break;
      if (++events > EXEC_LIMITS.events) { stage = null; break; }
      const event = eventOf(buffer.subarray(0, length));
      stage = next(event, stage);
      if (stage === "completed" && event.type === "turn.completed") line = codexExecLine(event.usage);
      length = 0;
    }
  }
  return stage === "completed" && length === 0 ? line : "";
}

/** Attach when the child is spawned, with piped stdout. The child's `close` follows stdout EOF.
 *  The launcher owns process lifetime and may listen for stdout `data` for its usual private work. */
export async function codexExecUsage(child) {
  if (!child?.stdout || child.exitCode != null || child.signalCode != null) return "";
  const closed = once(child, "close").then(([code, signal]) => code === 0 && signal === null, () => false);
  const [successful, line] = await Promise.all([closed, read(child.stdout).catch(() => "")]);
  return successful ? line : "";
}
