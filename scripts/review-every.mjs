// Every review of one kind a pull request asks, as the statuses count them (tasks/reviews.md, point 1, "The revision's
// reviewer and the second", and point 12, "Auto-merge goes on as a pull request is marked ready"; #2581):
// Codex's, completed, and a posted one that stands for the head; or, where Codex's has not completed, two posted that
// stand for it, one of them after the pull request was last marked ready, by direct delivery or fallback
// (#2497), and, while Codex's runs, both posted after it began, the one in its place once the wait for Codex's has
// passed (tasks/reviews.md, points 2 and 3; the callers filter them so: review-codex.mjs's sinceBegun). The
// security-review status counts security reviews so (review-two.mjs's floorTwo, which asks floor rule 3's two of a pull
// request that changes what runs with power whatever its age, with no such wait), and the code-review status code
// reviews (code-review-wait.mjs), each of a pull request opened on or after EVERY_SINCE that needs a review of the
// kind, save Dependabot's own, whose one review floor rule 17 names. So the one status a ruleset requires holds every
// review a builder would otherwise wait for before it turns auto-merge on, and, of one that changes nothing that runs
// with power, auto-merge can go on at the ready mark only under hosted delivery. What it does not hold:
// who posted each (one login may post both, #187), nor that Codex's completed review is of the head, since a later
// commit is the posted one's to review (floor rule 8: nothing is reviewed twice). A part of both statuses that one who
// changes the count reads alone (#931). It reads; it writes nothing. Node's own modules.

// The day from which a pull request opened is asked the count: one opened before is not held (core-changes/projects.md,
// "Nothing locks a project").
export const EVERY_SINCE = "2026-12-12T00:00:00Z";
export const everyAsked = (pull, since = EVERY_SINCE) => String(pull?.created_at ?? "") >= since;

// What is missing of the count, or null where it is kept: "posted" where no posted review stands for the head
// (`standing`; any posted, where the caller reads no more), "second" where Codex's has not completed and fewer than two
// are posted (`posted`, which the statuses give as those that stand), or none of them in Codex's place (`late`: after
// the ready mark and, while Codex's runs, past its wait).
export function missingOf({ codexDone, posted, late = posted, standing = posted }) {
  if (standing.length === 0) return "posted";
  if (codexDone) return null;
  return posted.length < 2 || late.length === 0 ? "second" : null;
}

/**
 * Plan independent readings for substantive work before assigning sessions (#2649).
 * A project can require more. Read its minima from adopted policy, never the PR.
 * Require explicit minima even for a project that adopts the base policy unchanged.
 * Counts are by duty: a qualified reader can combine one code and one security reading.
 * Two of either need distinct readers. Design is separate. Set step for any part of
 * a multi-PR line on a releasable main (tasks/planning.md, #1111), and projectDesign for
 * the project's own design scope. Other specialist checks still apply.
 * No plan is a verdict. This does not decide what an existing status accepts.
 */
export function reviewPlan(change, project) {
  if (![change?.rule, change?.step, change?.projectDesign].every(flag => typeof flag === "boolean")
      || !["routine", "significant"].includes(change.consequence)
      || !["integrated", "independent"].includes(change.security)) return null;
  if (![project?.code, project?.security].every(n => Number.isSafeInteger(n) && n > 0)) return null;
  const pair = change.security === "independent";
  const challenge = change.rule || change.consequence === "significant" || pair;
  return {
    stance: challenge ? "adversarial" : "regular",
    code: project.code,
    security: Math.max(pair ? 2 : 1, project.security),
    design: change.rule || change.step || change.projectDesign,
  };
}
