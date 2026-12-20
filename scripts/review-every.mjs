// #2649. One policy for the two statuses. Their workflow runs the installed code in
// a checkout of the default branch. No PR field, proposed file or review can set policy.
import { inputText, MIB, readOwn } from "./own-read.mjs";
import { parseBounded } from "./guards.mjs";
import { needsHistory, sameCopy } from "./review-score.mjs";
import { assessmentRecord } from "./review-assessment.mjs";
import { own } from "./own-mend.mjs";
import { started } from "./started.mjs";
export { reviewPlan } from "./review-assessment.mjs";

// A single mode and no other fields, including duplicate keys.
export function modeOf(text) {
  if (typeof text !== "string" || Buffer.byteLength(text) > 1024) return null;
  return /^\s*\{\s*"mode"\s*:\s*"(combined|paired)"\s*\}\s*$/u.exec(text)?.[1] ?? null;
}

// The earlier caller never supplied the checkout. Preserve its paired policy until
// it is upgraded. A failed checkout read (empty string) is different from absence.
export function policyOf(checkout = process.env.REVIEW_BASE) {
  if (checkout === undefined) return "paired";
  try {
    const file = readOwn(".github/review-policy.json", { linked: false, bound: 1024 });
    return modeOf(file);
  } catch (e) { return e.code === "ENOENT" ? "combined" : null; }
}

// Old offline inputs also use the earlier rules. A broken policy holds, never
// selecting an easier path. A different target branch keeps the prior rules.
export function direct(pull, more) {
  if (more.mode === "paired" || !Object.hasOwn(more, "checkout")) return false;
  const base = pull?.base;
  return !base?.ref || !base.repo?.default_branch || base.ref === base.repo.default_branch;
}

export function impactOf(pull, comments, files, checkout, more = {}) {
  if (!direct(pull, more)) return undefined;
  if (more.mode === null) return null;
  return assessmentRecord(pull, comments, files, checkout, more);
}

export const incomplete = own`combined review incomplete. Mend: verify the current Code review and any required Focus in tasks/reviews.md`;

// Earlier policy (#2581). The statuses filter for standing and for reviews posted
// after a real start. One posted review must also follow readiness and the wait,
// unless a hosted review completed. Floor rule 3 may require the pair separately.
export const EVERY_SINCE = "2026-12-12T00:00:00Z";
export const everyAsked = (pull, since = EVERY_SINCE) => String(pull?.created_at ?? "") >= since;
export function missingOf({ codexDone, posted, late = posted, standing = posted }) {
  if (standing.length === 0) return "posted";
  if (codexDone) return null;
  return posted.length < 2 || late.length === 0 ? "second" : null;
}

// The workflow asks the installed module before fetching trees for power.mjs.
// An older module prints nothing and the workflow keeps the proof.
if (started(import.meta.url)) {
  if (process.argv[2] === "--policy") console.log(policyOf() ?? "unknown");
  if (process.argv[2] === "--score-manifest") {
    const previous = Buffer.from(inputText({ bound: 2 * MIB }), "base64").toString("utf8");
    if (sameCopy(previous, process.env.ROOT)) console.log("same");
  }
  if (process.argv[2] === "--score-history") {
    try {
      const pages = parseBounded(inputText({ bound: 256 * MIB }));
      if (Array.isArray(pages) && needsHistory(pages.flat())) console.log("needed");
    } catch { console.log("unknown"); } // The status readers handle missing or invalid comments.
  }
}
