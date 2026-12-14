// The status the security-review workflow posts (security-review.mjs, beside this file, works out its verdict): its
// name, the mends a waiting status names with the form of a posted review, the code-review verdict folded in, and
// the commit status GitHub is given. A part of the check that one who changes it reads alone (#931);
// code-review-wait.mjs and step-checks-host.mjs read it too. It reads; it writes nothing. Node's own modules.
import { RUNNING } from "./review-codex.mjs";
import { own } from "./own-mend.mjs";

// who posts the review a waiting status asks for, and when, the actor first, since a commit status shows only a short
// description (#395; tasks/reviews.md, point 3). Where Codex's app starts the review by itself (its summary holds
// a security review, or cannot be read), the revision's reviewer (tasks/reviews.md, point 1; #2048), after its own check
// of the newest commit, never Codex asked by a comment, which it answers with a code review, and the fallback reviewer
// where Codex's never began; elsewhere, the security reviewer the project uses, asked again.
// (what a posted review carries, which the count of reviews reads: its kind and the whole SHA it read, and the lines
// "Blocking findings: N." and "Other findings: M." (or "No blocking finding.", "No other finding."; #299, #403), "⏎"
// between them for a new line, named here as one so that each mend says it whole within GitHub's 140 characters, the
// situation before it worded short to leave it room; the code-review wait names its own kind. The mend says the
// reviewer reviews before it posts: a review is what the line stands for, never the line alone. "⏎" is never typed:
// each line stands on its own, with no quotes, as the count of reviews reads it)
export const NEW_LINE = "⏎";
export const form = kind => [`${kind} review: <whole SHA>`, "Blocking findings: N.", "Other findings: M."].join(NEW_LINE);
const FORM = form("Security");
const POSTS = "opens: "; // (the review line opens the comment, before any opener line: review-writers.mjs reads a body that begins with it)
export const CHECKS = `reviewer reviews, ${POSTS}${FORM}`;
export const HIDDEN = own`Codex open finding hidden. Mend: ${CHECKS}`;
export function mendsFor(read) {
  const app = read.unread === true || (read.review !== null && typeof read.review === "object");
  // (one begun gets about 30 minutes, one not begun about 5: point 3)
  const begun = RUNNING.includes(read.review?.status);
  return app ? { post: CHECKS, none: `wait ${begun ? "30 min for Codex's" : "5 min"}; then the fallback reviewer reviews, posts one` }
    : { post: `your reviewer reviews, ${POSTS}${FORM}`, none: "your security reviewer reviews; with Codex's app, the fallback reviewer after 5 min" };
}
// what a status says where a posted review of the head went uncounted since the host's rights of its poster went unread
// (#792): the job's reading of them is capped (twenty accounts, thirty seconds) and can fail, and only its log said so
// (no login in it: a login of 39 characters and the "; summary unreadable" a status may add would cut the mend, which
// GitHub's 140 characters leave room for only whole)
export const RIGHTS_UNREAD = own`posted review not counted, poster's rights unread. Mend: run the job again, or name the poster in reviewers`;
export const CONTEXT = "security-review";

// the code-review status's verdict folded in (#1339): the security-review status, which a ruleset requires (the core's; a
// project's where its owner makes it so), also waits while the code-review status waits, which none requires,
// so that a pull request that needs a code review merges only after one is posted, in its form. `code` is
// what scripts/code-review-wait.mjs printed for the same head ({ sha, done, why }), or undefined where the workflow ran
// none (a default branch whose core is older); one it ran that cannot be read is read as waiting, never as a pass;
// `pure`, where pure-sync.mjs proved the head a pure sync, which needs no review at all (floor rule 8), whatever the
// code-review status reads of a shape it does not prove (a workflow the kit renders anew, beyond its pins), so that the
// sync, merged by hand, is held by no wait of a review
// (its why carried whole where it fits, with room for "Advisory: " and "; summary unreadable" in GitHub's 140
// characters; else what it waits for with a mend that points to that status's own, which GitHub shows beside this
// one; else that pointer alone)
export const CODE_UNREAD = own`code-review not worked out. Mend: run this job again; failing again, mend scripts/code-review-wait.mjs`;
export const CODE_WAITS = own`code-review waits. Mend: do what the code-review status's own mend says; this status then follows it`;
const POINTS = own`Mend: do what the code-review status's own mend says`;
export function withCode(verdict, code, pure = false) {
  if (verdict === undefined || !verdict.done || pure) return verdict;
  if (verdict.impact !== code?.impact)
    return { ...verdict, done: false, why: own`review assessments differ. Mend: confirm one assessment of this base and head` };
  if (code === undefined) return verdict;
  const read = code !== null && typeof code === "object" && code.sha === verdict.sha && typeof code.done === "boolean" && typeof code.why === "string";
  if (read && code.done) return verdict;
  if (!read) return { ...verdict, done: false, why: CODE_UNREAD };
  const whole = `code-review waits: ${code.why}`, short = `code-review waits: ${code.why.split(/\. Mend: /u)[0]}. ${POINTS}`;
  return { ...verdict, done: false, why: [whole, short].find((why) => why.length <= 110) ?? CODE_WAITS };
}

// the commit status GitHub is given: while advisory always a pass, saying what the check would have done (context: the
// status's name, this check's unless scripts/code-review-wait.mjs gives its own)
export function status(verdict, advisory, url, context = CONTEXT) {
  const state = verdict.done || advisory ? "success" : "pending";
  // (where Codex's summary cannot be read, the status says so too, where the owner sees it; GitHub takes 140 characters,
  // and a prefix of about the same length either way leaves each mend room whole, advisory or not: #403)
  const description = `${advisory ? "Advisory: " : verdict.done ? "" : "Waiting: "}${verdict.why}${verdict.warning ? "; summary unreadable" : ""}`.slice(0, 140);
  return { state, description, context, ...(typeof url === "string" && /^https:\/\/[\w./-]{1,200}$/u.test(url) ? { target_url: url } : {}) };
}
