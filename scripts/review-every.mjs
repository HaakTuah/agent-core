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
  // The status asks for the adopted pair, even on a PR proposing another count. Neither the
  // PR nor the planner supplies this number. Keep the legacy messages for existing consumers.
  const gap = readingGap(2, { posted: posted.length, late: late.length, supplement: codexDone });
  return gap === 0 ? null : "second";
}

/**
 * How many more eligible readings of ONE duty (#2649), or null for an unread count.
 * Call only after filtering for scope, standing, timing and any findings. This counts
 * evidence, never reviewer identity, qualifications, other duties or merge eligibility.
 * A completed supplementary reading may occupy one place beside the primary post.
 * For a pair that receipt meets the second reading's timing requirement. Otherwise
 * one of the posts must be in the eligible window. A missing timely post can also
 * fill one of the remaining places. An assessment cannot change a status's minimum.
 *
 * On adoption supply the previous count only for the same duty and scope, after
 * rechecking the earlier evidence against this head and the old timing rules.
 * A qualifying pair still covers a single. A lone early post never does.
 * Omit previous where unsure. The statuses still ask for the original pair.
 */
export function readingGap(required, evidence, previous = undefined) {
  const { posted, late, supplement } = evidence ?? {};
  if (![required, posted, late].every(Number.isSafeInteger) || required < 1 || posted < 0
      || late < 0 || late > posted || typeof supplement !== "boolean") return null;
  const credit = supplement && required >= 2 ? 1 : 0;
  const pair = required === 2 || (required === 1 && previous === 2);
  const timely = late > 0 || (pair && supplement);
  return Math.max(required - credit - posted, timely ? 0 : 1);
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
