// Counts and verdicts in historical project trials (#1334). No host access or draft instructions.
// Each class of a check by what it said on main and on the draft; failed on the draft after passing on main, or run on
// it alone (the dependency review) and failed, is the release's and holds the cut; `--gate` sets a failure or a skip
// apart, for a condition that stood before the sync.
export const DRAFT_COUNTS = ["draftPassedBoth", "draftFixedAfter", "draftFailedBoth", "draftFailedAfter", "draftFailedAlone", "draftPassedAlone", "draftGated", "draftSkipped", "draftSkippedAfter"];

// Why no draft was opened, as `none` reads it, with the record's count it adds to.
export const NO_DRAFT = { "another-owner": "draftsAnotherOwner", "stop-switch": "draftsStopped" };

// The record's counts of the drafts, from each pair's reading.
export function draftRecord(readings) {
  const out = { drafts: 0, draftsAnotherOwner: 0, draftsStopped: 0, ...Object.fromEntries(DRAFT_COUNTS.map(k => [k, 0])) };
  for (const r of readings) {
    if (r.none) { out[NO_DRAFT[r.none]]++; continue; }
    out.drafts++;
    for (const k of DRAFT_COUNTS) out[k] += r.answer[k];
  }
  return out;
}

// Whether a record's counts of the drafts are in their form: one reading a project, no checks' counts with no draft;
// too few drafts is in its form and holds the cut (draftHeld).
export function draftFormed(r) {
  const keys = ["ownProjects", "drafts", "draftsAnotherOwner", "draftsStopped", ...DRAFT_COUNTS];
  return keys.every(k => Number.isInteger(r[k]) && r[k] >= 0) && r.drafts + r.draftsAnotherOwner + r.draftsStopped === r.projects
    && (r.drafts > 0 || DRAFT_COUNTS.every(k => r[k] === 0));
}

// What a record says of them, the gated checks in a sentence of their own.
export const draftSaid = r => (r.projects === 0 ? "" : `On the drafts of the sync in the owner's own projects, ${r.drafts} read of ${r.ownProjects} such projects found, ${r.draftsAnotherOwner} projects of another owner's with none and ${r.draftsStopped} with none for a stop switch: ${r.draftPassedBoth} checks passed on main and the draft, ${r.draftFixedAfter} failed on main and passed on it, ${r.draftFailedBoth} failed on both (standing before), ${r.draftFailedAfter} passed on main and failed on the draft (the release's), ${r.draftFailedAlone} ran on the draft alone and failed (the release's too), and ${r.draftPassedAlone} ran on it alone and passed. ${r.draftGated} failed on the draft, or were skipped there after passing on main, and were set apart by its builder as doing so for being a draft, or for the check's own event or path condition, which a pure sync's pull request never meets, each a condition that stood the same on main before the sync, holding nothing: the record's pull request names each, why, and where its condition stands. ${r.draftSkipped + r.draftSkippedAfter} more were skipped on the draft, measuring nothing there, ${r.draftSkippedAfter} of them passing on main and so not run after (the release's too).`);

// Why the drafts hold the cut, or null: a check the release's, or one of the owner's own projects found with no draft
// read and no stop switch.
export function draftHeld(r) {
  const failed = r.draftFailedAfter + r.draftFailedAlone, missing = r.ownProjects - r.drafts - r.draftsStopped;
  return [
    failed && `${failed} check${failed === 1 ? "" : "s"} failed on the draft of the sync in the owner's own projects, ${r.draftFailedAfter} of them passing on main and ${r.draftFailedAlone} run on the draft alone`,
    r.draftSkippedAfter && `${r.draftSkippedAfter} passed on main and skipped on the draft`,
    missing > 0 && `${missing} of the owner's own projects that take the core ${missing === 1 ? "was" : "were"} tried with no draft of the sync read`,
  ].filter(Boolean).join("; and ") || null;
}
