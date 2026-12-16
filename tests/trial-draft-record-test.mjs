// Historical draft counts retain their verdicts. They no longer authorize a release.
import { historicalTrialAt as trialAt, trialRecord } from "../scripts/release-trial.mjs";
import { DRAFT_COUNTS } from "../scripts/trial-draft-record.mjs";
import { tally } from "../scripts/scratch-core.mjs";
const { ok, done } = tally();
const SHA = n => String(n).repeat(40);
const TRIED = SHA("a");
// (the record, and the cut it holds)
const one = [{ "a.yml/x": "passed" }, { "a.yml/x": "passed" }], SYNC = { pure: true, from: "release-7" };
const clean = Object.fromEntries(DRAFT_COUNTS.map(k => [k, 0]));
const at = r => trialAt(TRIED, args => (args[0] === "show" ? JSON.stringify(r) : ""));
const passed = trialRecord(TRIED, "2026-11-26", [one, one], [SYNC, SYNC], [{ answer: { ...clean, draftPassedBoth: 3, draftPassedAlone: 1 } }, { none: "another-owner" }], 1);
ok(passed.drafts === 1 && passed.draftsAnotherOwner === 1 && passed.ownProjects === 1 && at(passed).held === null && /1 read of 1 such projects found, 1 projects of another owner's with none[\s\S]*3 checks passed on main and the draft/.test(at(passed).said),
  "a draft read in the owner's own project and none in another owner's: the record counts them and holds nothing", at(passed).said);
const failed = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ answer: { ...clean, draftFailedAlone: 1 } }], 1);
ok(/1 check failed on the draft of the sync in the owner's own projects, 0 of them passing on main and 1 run on the draft alone/.test(at(failed).held ?? ""), "a check failed on the draft alone held that trial", at(failed).held);
const after = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ answer: { ...clean, draftFailedAfter: 1 } }], 1), gated = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ answer: { ...clean, draftGated: 1, draftFailedBoth: 1 } }], 1);
const skips = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ answer: { ...clean, draftPassedBoth: 1, draftSkipped: 2 } }], 1), skipsAfter = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ answer: { ...clean, draftPassedBoth: 1, draftSkipped: 2, draftSkippedAfter: 1 } }], 1);
ok(at(after).held !== null && at(gated).held === null && at(skips).held === null && /2 more were skipped on the draft, measuring nothing there, 0 of them passing on main/.test(at(skips).said) && /1 passed on main and skipped on the draft/.test(at(skipsAfter).held ?? "") && /3 more were skipped on the draft, measuring nothing there, 1 of them passing on main and so not run after/.test(at(skipsAfter).said),
  "  as one that passed on main does, and so does one that passed on main and was skipped on the draft, not run after, while one failed on both, named as a draft's gate or skipped on the draft where it did not pass on main, holds nothing", [at(skips).said, at(skipsAfter).held]);
const missing = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ none: "another-owner" }], 2), stopped = trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ none: "stop-switch" }], 1);
ok(/2 of the owner's own projects that take the core were tried with no draft of the sync read/.test(at(missing).held ?? "") && at(stopped).held === null, "a record with fewer drafts than the owner's own projects found holds the cut; a stop switch that stood counts as none to open", at(missing).held);
ok([{ ...passed, drafts: 2 }, { ...passed, draftsAnotherOwner: 0 }, { ...passed, ownProjects: -1 }, { ...trialRecord(TRIED, "2026-11-26", [one], [SYNC], [{ none: "another-owner" }], 0), draftPassedBoth: 1 }, (({ drafts, ...rest }) => rest)(passed)].every(r => /no form/.test(at(r).said) && at(r).held !== null),
  "a record whose drafts and their lack are not one for each project, a count of no form, counts of checks with no draft read, or no drafts' counts at all, is in no form");

done("the record of historical drafts");
