// #3063. Read-only cross-check of observations from the current hand-off, not authority or a durable record.
// node core/scripts/session-watch.mjs --recovery <temporary JSON file outside the clone>
// Example after two failed remedies, a missed assignment and growth in retained exits:
// {"work":"due","local":["failed","failed","failed"],"independent":["unavailable"],
//  "assigned":[1],"running":[],"ended":[],"complete":false,"room":[[16,10,8]],"retained":[1,2,3]}
// Work is due, wait, stop (including replaced), or uncertain. Use consistent positive numbers for worker identities. Include every assigned worker, even if missing now.
// Set complete only after checking all sources. For each resource give [available,next demand,reserve]
// in like units. Give retained exits at three comparable drained points. Omit unavailable measurements.
// For each path, in order since the incident: failed, lost (cannot resume), unavailable (no safe remedy),
// pending (operation unresolved), result (current useful execution verified at source), or status (everything
// else, including renewals). One failed entry per failed execution, including each unsuccessful remedy.
// Keep each pending marker until you verify that operation at source. Replace it with its actual
// outcome then. Later events (even useful execution elsewhere) cannot settle it.
// When checked, add "checkpoint":"saved" or "gaps", "recipient":"verified" or "unnamed", "cancelled":true.
// Optional for one operation: before a single scan with fleeting evidence, add "proof":"transient".
// This records no start. On return, for example, with the scan complete and another operation pending:
// {"work":"wait","local":["result","pending"],"independent":["unavailable"],"assigned":[],"running":[],
//  "ended":[],"complete":true,"checkpoint":"gaps","proof":"missing"}
// Use "missing" only after a complete lookup found no proof, "unavailable" for a failed or refused lookup.
// Keep that diagnostic out of both execution histories. Omit proof once resolved.
// Omit unresolved facts. Never give text of evidence, identifiers from the host or settings.
import path from "node:path";
import { uniqueJson } from "./json-keys-read.mjs";
import { readOwn } from "./own-read.mjs";
import { own } from "./own-mend.mjs";

const MAX = 65536;
const count = n => Number.isSafeInteger(n) && n >= 0;
const list = (items, check) => Array.isArray(items) && items.every(check);
const sample = items => list(items, count) && items.length === 3;
const identities = ids => list(ids, id => count(id) && id > 0) && new Set(ids).size === ids.length;
const history = events => list(events, e => ["failed", "lost", "unavailable", "pending", "result", "status"].includes(e));
const fields = new Set(["work", "local", "independent", "assigned", "running", "ended", "complete",
  "room", "retained", "checkpoint", "recipient", "cancelled", "proof"]);

function readings({ room = [], retained }) {
  return list(room, sample) && (retained === undefined || sample(retained));
}

function valid(s) {
  return s && Object.keys(s).every(k => fields.has(k)) && ["due", "wait", "stop", "uncertain"].includes(s.work)
    && history(s.local) && history(s.independent) && [s.assigned, s.running, s.ended].every(identities)
    && typeof s.complete === "boolean" && readings(s)
    && [undefined, "transient", "missing", "unavailable"].includes(s.proof)
    && [undefined, "saved", "gaps"].includes(s.checkpoint) && [undefined, "verified", "unnamed"].includes(s.recipient)
    && [undefined, false, true].includes(s.cancelled);
}

function capacity(s) {
  if ((s.room ?? []).some(([free, next, reserve]) => free - next < reserve))
    return "Insufficient room for the load and hand-off.";
  const [a, b, c] = s.retained ?? [0, 0, 0];
  return a < b && b < c ? "Retained exits keep growing after drain." : "";
}

function execution(events) {
  const evidence = events.filter(e => e !== "status");
  const latest = evidence.at(-1);
  if (!latest || latest === "pending") return "unknown";
  if (latest === "result") return "productive";
  const failures = evidence.slice(evidence.lastIndexOf("result") + 1).filter(e => e === "failed" || e === "lost");
  return latest === "unavailable" || failures.length >= 3 ? "exhausted" : "recover";
}

function workers(s) {
  if (s.running.length) return "Keep live assignments. Do not replace workers or hand over.";
  const ended = new Set(s.ended);
  if (!s.complete || s.assigned.some(id => !ended.has(id)))
    return "Reconcile missing assignments against the launcher, local work and remote results. No restart or hand-over.";
  return "";
}

function succession(s) {
  if (!s.checkpoint) return "Protect work and record any unverified gaps before hand-over.";
  if (!s.recipient) return "Check recipient access or record that no recipient is confirmed.";
  if (!s.cancelled) return "Verify cancellation of your continuations. Leave the independent look alone.";
  const to = s.recipient === "verified" ? "the verified successor" : "any";
  return "Recheck authority, stop switch, holds and workers. Use the lease once for " + to + ", verify and stay stopped.";
}

function preservation({ checkpoint, proof }) {
  const lines = [];
  if (proof === "transient")
    lines.push("Before a one-use operation, protect transient inputs and arrange to capture the result and evidence as it runs. "
      + "Where permitted, put the plan in the issue or pushed commit's Next: line now, even before a draft.");
  if (proof === "missing") lines.push("Required evidence is missing from the checked source.");
  if (proof === "unavailable") lines.push("Evidence lookup unavailable. Its contents remain unknown. Respect refusals.");
  if (checkpoint === "gaps" || proof === "missing" || proof === "unavailable") {
    lines.push("Checkpoint gap. Protect originals now and recover the evidence from them where permitted. Hold only dependent steps.");
    lines.push("Verify current authority at source for any fresh execution. Never bypass a refusal or reuse a spent permission.");
  }
  if (lines.length) lines.push("Preserve useful results and evidence immediately in permitted project records. "
    + "Where safe, link the branch, revision and paths. Check contents in the receiving workspace. "
    + "Name the outstanding proof and next safe step in the hand-off without restricted details.");
  return lines;
}

function advice(s) {
  const states = [execution(s.local), execution(s.independent)];
  const waiting = s.work === "wait";
  const pending = s.local.includes("pending") || s.independent.includes("pending");
  const guidance = [];
  if (waiting) guidance.push("Respect the wait. No takeover.");
  else if (states.includes("productive")) guidance.push("Continue verified work. Keep failed paths separate.");
  if (pending || (!waiting && states.includes("unknown")))
    guidance.push("Verify unresolved execution at source if any. Do not assume a start or failure. Never repeat an unresolved operation.");
  if (guidance.length) return guidance.join(" ");
  if (states.includes("recover")) return "Try only a remaining safe changed path within the limit. Require useful execution.";
  return workers(s) ? "No further retries. Prepare succession." : succession(s);
}

function assessment(s) {
  if (s.work === "stop") return ["Stop. Do not restart or hand over."];
  if (s.work === "uncertain") return ["Resolve authority, interruption or missing evidence. No restart or hand-over."];
  const risk = capacity(s);
  const caution = risk && risk + " Checkpoint now and stop adding affected load.";
  return [caution, workers(s), ...preservation(s), advice(s)].filter(Boolean);
}

export function recovery(file) {
  try {
    const s = uniqueJson(readOwn(file, { root: path.dirname(file), bound: MAX }), 3);
    if (valid(s)) return { lines: assessment(s) };
  } catch { /* Refuse without quoting private input. */ }
  return { problem: own`unreadable recovery observations. Mend: use the example in core/scripts/session-recovery.mjs with verified observations, at most 65536 bytes` };
}
