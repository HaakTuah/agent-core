// Every review of one kind a pull request asks, as the statuses count them (tasks/reviews.md, point 1, "One review
// session a revision, Codex the second", and point 12, "Auto-merge goes on as a pull request is marked ready"; #2581):
// Codex's, completed, and a posted one that stands for the head; or, where Codex's has not completed, two posted, one
// of them after the pull request was last marked ready, the fallback reviewer's in Codex's place (#2497). The
// security-review status counts security reviews so (review-two.mjs's floorTwo, which asks it of a pull request that
// changes what runs with power whatever its age, floor rule 3's two), and the code-review status code reviews
// (code-review-wait.mjs), each of a pull request opened on or after EVERY_SINCE that needs a review of the kind, save
// Dependabot's own, whose one review floor rule 17 names. So the one status a ruleset requires holds every review a
// builder would otherwise wait for before it turns auto-merge on, and auto-merge can go on at the ready mark. What it
// does not hold: who posted each (one login may post both, #187), and, of security reviews, which commit a posted one
// read beyond the one Codex's or another stands for the head on, which the code review the revision's reviewer gives
// beside it shows. A part of both statuses that one who changes the count reads alone (#931). It reads; it writes
// nothing. Node's own modules.

// The day from which a pull request opened is asked the count: one opened before is not held (core-changes/projects.md,
// "Nothing locks a project").
export const EVERY_SINCE = "2026-12-12T00:00:00Z";
export const everyAsked = (pull, since = EVERY_SINCE) => String(pull?.created_at ?? "") >= since;

// What is missing of the count, or null where it is kept: "posted" where no posted review stands for the head
// (`standing`; any posted, where the caller reads no more), "second" where Codex's has not completed and fewer than two
// are posted (`posted`), or none of them after the ready mark (`late`).
export function missingOf({ codexDone, posted, late = posted, standing = posted }) {
  if (standing.length === 0) return "posted";
  if (codexDone) return null;
  return posted.length < 2 || late.length === 0 ? "second" : null;
}
