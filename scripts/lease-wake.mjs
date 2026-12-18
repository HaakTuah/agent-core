// #2697, #1106: advisory only. No inference of work from silence, age or a count of builders.
import { timeOf } from "./moment.mjs";

const SKEW = 5 * 60000; // Allow five minutes for the clocks of the host and the scheduled job.
export const wakeTime = value => typeof value === "string" && value.length === 20 && value.endsWith("Z") ? timeOf(value) : null;

// A prefix match is not the stop switch. An unreadable switch must not clear a previous finding.
export function stopped(refs) {
  const stop = "refs/heads/agents-stop";
  if (!Array.isArray(refs) || refs.some(r => typeof r?.ref !== "string" || !r.ref.startsWith(stop))) throw new Error("cannot check the stop switch");
  return refs.some(r => r.ref === stop);
}

// A newer lease acknowledges the last wake. A hand-over replaces its expectation with a
// claim due within the term for a named successor, or no expectation for an open release.
export function overdue(lease, now) {
  if (!lease) return null;
  if (lease.at > now || lease.noteAt > now) throw new Error("the lease changed after the look started");
  if (lease.handedTo) {
    if (!lease.stranded) return null;
    return `The hand-over to ${lease.handedTo} at ${new Date(lease.noteAt).toISOString()} has no recorded claim within its term.`;
  }
  if (lease.expect === undefined) return null;
  const due = wakeTime(lease.expect);
  if (due === null || due <= lease.at) throw new Error("invalid expected wake on the latest lease");
  return now > due + SKEW ? `${lease.holder} expected a wake at ${lease.expect}. No later lease or hand-over is recorded.` : null;
}
