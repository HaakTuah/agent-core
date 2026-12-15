// Every review of one kind a pull request asks, as the statuses count them (tasks/reviews.md, point 1, "The revision's
// reviewer and the second", and point 12, "Auto-merge goes on as a pull request is marked ready"; #2581):
// Codex's, completed, and a posted one that stands for the head; or, where Codex's has not completed, two posted that
// stand for it, one of them after the pull request was last marked ready, by direct delivery or fallback
// (#2497), and, while Codex's runs, both posted after it began, the one in its place once the wait for Codex's has
// passed (tasks/reviews.md, points 2 and 3; the callers filter them so: review-codex.mjs's sinceBegun). The
// security-review status counts security reviews so (review-two.mjs's floorTwo, which asks floor rule 3's two of a pull
// request that changes what runs with power whatever its age, with no such wait), and the code-review status code
// reviews (code-review-wait.mjs). This earlier policy still applies outside the adoption below, from EVERY_SINCE for each
// kind, save Dependabot's own, whose one review floor rule 17 names. So the one status a ruleset requires holds every
// review a builder would otherwise wait for before it turns auto-merge on, and, of one that changes nothing that runs
// with power, auto-merge can go on at the ready mark only under hosted delivery. What it does not hold:
// who posted each (one login may post both, #187), nor that Codex's completed review is of the head, since a later
// commit is the posted one's to review (floor rule 8: nothing is reviewed twice). A part of both statuses that one who
// changes the count reads alone (#931). It reads; it writes nothing. Node's own modules.

// The day from which a pull request opened is asked the count: one opened before is not held (core-changes/projects.md,
// "Nothing locks a project").
import { createHash } from "node:crypto";
import { CORE, CORE_ID } from "./core-address.mjs";
import { assessmentRecord } from "./review-assessment.mjs";
import { own } from "./own-mend.mjs";
export const EVERY_SINCE = "2026-12-12T00:00:00Z";
export const everyAsked = (pull, since = EVERY_SINCE) => direct(pull) || String(pull?.created_at ?? "") >= since;

// What is missing of the count, or null where it is kept: "posted" where no posted review stands for the head
// (`standing`; any posted, where the caller reads no more), "second" where Codex's has not completed and fewer than two
// are posted (`posted`, which the statuses give as those that stand), or none of them in Codex's place (`late`: after
// the ready mark and, while Codex's runs, past its wait).
export function missingOf({ codexDone, posted, late = posted, standing = posted }) {
  if (standing.length === 0) return "posted";
  // Legacy projects and the independent floor retain their original pair.
  const gap = readingGap(2, { posted: posted.length, late: late.length, supplement: codexDone });
  return gap === 0 ? null : "second";
}

// Bind once in the default branch's source, never from a PR, comment, preview or job input.
// A project copying a core with another project's choice keeps its original pair. A malformed
// policy is not evidence for any verdict. The host supplies the target, even for a fork's PR.
// The existing callers still decide applicability, standing, findings and waits.
export function projectCheck(profile) {
  if (profile === null) return (_pull, _kind, evidence) => missingOf(evidence);
  if (![profile?.id, profile?.code, profile?.security].every(n => Number.isSafeInteger(n) && n > 0)
      || typeof profile.name !== "string" || !profile.name.trim() || Object.keys(profile).length !== 4)
    return () => "policy";
  const { id, name, code, security } = profile;
  return (pull, kind, evidence, independent = false) => {
    const base = pull?.base, repo = base?.repo;
    if (!Number.isSafeInteger(repo?.id) || repo.id < 1) return "policy";
    if (repo.id !== id) return missingOf(evidence);
    if (repo.full_name !== name || !branchKnown(repo.default_branch) || !branchKnown(base.ref)) return "policy";
    if (repo.default_branch !== base.ref) return missingOf(evidence);
    if (kind !== "code" && kind !== "security") return "policy";
    const count = Math.max(independent ? 2 : 1, kind === "code" ? code : security);
    if (count === 2) return missingOf(evidence);
    return projectGap(count, evidence);
  };
}

const branchKnown = ref => typeof ref === "string" && ref.trim() !== "";

function projectGap(count, { codexDone, posted, late, ready }) {
  if (!posted.length) return "posted";
  // The caller checked standing. A completed supplement met the pair's own
  // timing requirement even if the host did not return readiness events.
  const timely = Number.isFinite(ready)
    ? late.filter(post => posted.includes(post) && Date.parse(post.created_at) > ready) : [];
  const gap = readingGap(count, { posted: posted.length, late: timely.length, supplement: codexDone }, 2);
  if (gap === 0) return null;
  return timely.length === 0 ? "timing" : "more";
}

// The adapter must authenticate an independent assessment before returning a record.
// Give it only the review coordinates, never the proposal or a preview. An absent
// adoption (undefined) keeps the earlier rules. An unread decision (null) holds.
// Binding the base too matters when the same head is tested against a different tree.
export function assessmentFor(profile, read) {
  if (profile === null) return () => undefined;
  return pull => {
    const base = pull?.base, repo = base?.repo;
    if (!Number.isSafeInteger(repo?.id) || repo.id < 1) return null;
    if (repo.id !== profile?.id) return undefined;
    if (repo.full_name !== profile.name || !branchKnown(repo.default_branch) || !branchKnown(base.ref)) return null;
    if (base.ref !== repo.default_branch) return undefined;
    return onRevision(read, { id: repo.id, number: pull.number, head: pull.head?.sha, base: base.sha });
  };
}

function onRevision(read, key) {
  const revision = s => typeof s === "string" && /^[0-9a-f]{40}$/u.test(s);
  if (!Number.isSafeInteger(key.number) || key.number < 1 || !revision(key.head) || !revision(key.base)) return null;
  try {
    const result = read({ ...key });
    if (!result || Object.keys(key).some(k => result[k] !== key[k])
        || typeof result.reason !== "string" || !result.reason.trim()) return null;
    const effects = result.effects, duties = dutiesOf(effects);
    if (!duties) return null;
    // The two processes must have considered the same facts, including the reason.
    const facts = [key, effects.authority, effects.protection, effects.irreversible, effects.verification, result.reason, result.source];
    return { ...duties, impact: createHash("sha256").update(JSON.stringify(facts)).digest("hex") };
  } catch { return null; }
}

// Default branch policy, scoped to this installation. A sync copies no adoption.
// The host confirms the target, including on a PR from a fork. Its comments are
// independent of the proposed tree. See review-assessment.mjs for the trust boundary.
const adopted = { id: CORE_ID, name: CORE, code: 1, security: 1 };
export function direct(pull) {
  const base = pull?.base, repo = base?.repo;
  return repo?.id === adopted.id && (!branchKnown(repo.default_branch) || !branchKnown(base.ref)
    || base.ref === repo.default_branch);
}
const active = projectCheck(adopted);
export const requiredReview = (pull, kind, evidence, independent) => direct(pull)
  ? Number.isFinite(evidence.ready) ? active(pull, kind, evidence, independent) : "timing"
  : missingOf(evidence);

// Both status scripts receive the same default-branch checkout from the workflow.
// Only the assessment uses it. Keep the original PR data for all other proofs.
// An absent checkout never falls back to the pull API's possibly stale base.sha.
export function impactOf(pull, comments, files, checkout, more = {}) {
  if (!direct(pull)) return undefined;
  let record;
  const duties = assessmentFor(adopted, key => {
    record = assessmentRecord(key, pull, comments, files, more);
    return record;
  })({ ...pull, base: { ...pull.base, sha: checkout } });
  if (!duties || !record || record.prior.some(kind => duties[kind] !== 1)) return null;
  const { ids, scope, prior, coverage } = record;
  return { ...duties, ids, scope, prior, coverage };
}

export function projectWait(missing) {
  if (missing === "scope") return own`review impact unresolved. Mend: verify the independent assessment of this revision`;
  if (missing === "policy") return own`review policy unread. Mend: verify both counts on the default branch`;
  if (missing === "timing") return own`review time unclear. Mend: verify readiness and a timely reading`;
  if (missing === "more") return own`project reviews due. Mend: obtain the remaining independent readings`;
  return null;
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
 * Omit previous where unsure. Existing installations still ask for the original pair.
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
// Classify what a mistake can change. Technical difficulty sets the stance separately.
// Each true flag means a material effect, not merely touching a related file.
// Keep the original explicit security choice for older offline comparisons only.
export function dutiesOf(effects) {
  const keys = ["authority", "protection", "irreversible", "verification"];
  if (!effects || Object.keys(effects).length !== keys.length
      || !keys.every(key => Object.hasOwn(effects, key) && typeof effects[key] === "boolean")) return null;
  return {
    code: effects.verification ? 2 : 1,
    security: effects.authority || effects.protection || effects.irreversible ? 2 : 1,
  };
}

function planDuties(change) {
  if (Object.hasOwn(change, "effects")) return Object.hasOwn(change, "security") ? null : dutiesOf(change.effects);
  if (!["integrated", "independent"].includes(change.security)) return null;
  return { code: 1, security: change.security === "independent" ? 2 : 1 };
}

export function reviewPlan(change, project) {
  if (![change?.rule, change?.step, change?.projectDesign].every(flag => typeof flag === "boolean")
      || !["routine", "significant"].includes(change.consequence)) return null;
  if (![project?.code, project?.security].every(n => Number.isSafeInteger(n) && n > 0)) return null;
  const duties = planDuties(change);
  if (!duties) return null;
  const challenge = change.rule || change.consequence === "significant" || duties.code > 1 || duties.security > 1;
  return {
    stance: challenge ? "adversarial" : "regular",
    code: Math.max(duties.code, project.code),
    security: Math.max(duties.security, project.security),
    design: change.rule || change.step || change.projectDesign,
  };
}
