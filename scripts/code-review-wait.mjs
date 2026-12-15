#!/usr/bin/env node
// Has a code review that is running on this pull request finished (tasks/reviews.md, point 2: a review already
// running is waited for, and one that hangs is taken over, so none can hold a pull request for long)? Run by the core's
// workflow security-review.yml beside scripts/security-review.mjs, in the same job, always from the default branch's
// copy, on what GitHub's own API gives of the pull request and its comments. It waits only while the summary Codex's
// own app keeps on the pull request says its code review is running on the pull request's head commit. The wait ends
// when Codex's code review finishes, or when a comment that opens "Code review:", as first posted and never edited
// since, from an account the security-review status counts (the repository's owner, an account the project names, or
// a person the host's rights let write, REVIEWERS and RIGHTS) names that commit by its whole SHA, all forty
// characters, since a commit can be made to share a short one's first characters: how the next reviewer, or the
// fallback reviewer, posts the review it took over. Given the pull request's events (EVENTS), such a comment counts
// in Codex's place only where posted after the pull request was last marked ready (readyOf in security-review.mjs),
// never on the draft alone (#2497).
// Given the pull request's commits and files, it also waits while a pull request that needs a code review
// (tasks/reviews.md, "Which") has had none: neither Codex's code review completed nor such a comment names the head
// commit, or one that only updates from `main` follow (merges whose second parent is no commit of the pull request's,
// as GitHub's "Update branch" makes; floor rule 8: nothing is reviewed twice), and, given the merges
// scripts/clean-merges.mjs proved, only through merges whose tree is the one git makes of their parents (#323), the
// status naming the one where that stops it; a review that found nothing blocking stands too across a nit's fix that a
// note opening "Code review: none needed" proves with the line scripts/nit-fix.mjs printed (#2048, point 3), a note
// that is no review of its own. No commit counts as reviewed, nor does a review stand from or across it, that Codex's
// code review found something blocking in (a finding with a blocking badge made on it, as its original_commit_id names
// it, else its commit_id, since GitHub moves the latter forward to later heads; and, while the summary holds something
// unresolved, the commit GitHub moved it to too; or its completed review of it not read as clear); while one such is
// the head or a commit only updates from main lead from to it, the status holds on it, whatever else passed, save where
// a code review posted after that finding names one of those commits and declares none blocking, as a security review after Codex's newest security finding settles that; nor does a review stand from or
// across one Codex's code review is still running on, save the head (#2074). None is needed where every changed file
// is a Markdown file outside the rule files (docs alone; the rule files: floor rule 3's names in any folder, such as
// CLAUDE.local.md too, the copy under core/ or the path the default branch's manifest names, .github/, .claude/ and
// each agent tool's own folder (.agents/, .agent/, .kiro/, .codex/ and the like: rule-files.mjs, RULES), each link on
// the way to a tool's or floor file or folder, and those the project's SECURITY.md adds; never in the core's own repository, where every file is protected, nor in a project whose SECURITY.md names none, where only a sync's shape needs none), nor where the pull request has
// a sync's shape: the copy at that path, the manifest's pin and workflows whose pins alone move (floor rule 8: a pure
// sync gets no review; that its copy is the core's is scripts/pure-sync.mjs's to prove, not this check's), nor where
// the caller proved it queue-only with the default branch's queue-only.mjs (QUEUE, its files one Markdown file: floor
// rule 8, #750), nor where the workflow proved it a pure revert of the newest merge (REVERT: the head pure-revert.mjs
// proved; #309). Given
// neither list, it waits only for a review running, as it did before it read them. A list GitHub cut short (3000
// files, 250 commits) is read as needing a review and as proving no update from main. A pull request that leaves this
// script alone and whose head does not hold it as the default branch does (BOUND=false, which the workflow sets), and
// that the host says was opened before the script first came to the default branch (SINCE; boundOf in security-review.mjs), stood
// before the check came:
// its missing review is said in the status, never waited for (core-changes/projects.md, "Nothing locks a project"); brought up to
// date with main, it is held. A summary whose state cannot be read counts as no review of Codex's, with a warning. It
// does not hold what a review says, that docs another provider built got their code review, nor, given no list of the
// merges proved (a workflow older than this script), that a merge from `main` brought no change of its own: those stay
// with the builder and the reviews. Once a review has run, it waits too on the marks reviews leave (review-marks.mjs,
// beside this file; #551): the newest posted review of each kind declaring its lines and its score (#710; none asked
// of a routine pull request's from 5 December 2026: tasks/reviews.md, point 3), the newest
// posted code review its stance (#1118), and, in the core's own
// repository, a design-checked pull request's design check of its head; a review counts for these only as the
// security-review status counts one (REVIEWERS, RIGHTS). Of a pull request opened on or after review-every.mjs's
// EVERY_SINCE that needs a code review, save Dependabot's own, it waits last for the count that file keeps: a posted
// code review that stands for the head, the revision's reviewer's, beside Codex's, or two posted where Codex's has not
// completed (withEvery; #2581). It prints, as JSON, the commit to
// mark, the status to give it, named "code-review", and the verdict (done, why), which the security-review status,
// required where this one is not, waits on too (review-status.mjs, withCode; #1339), or {} for a pull request that
// is closed or a draft. While
// "advisory" (the workflow's input, on unless turned off) the status is always a pass that says what the check would
// have done, as the security-review status's.
//
// Last line: yes; the `security-review` status waits for it, and with auto-merge on nothing else stands between it and
// the merge.
// Done: a ready pull request that needs a code review is merged neither before one has run on its head (Codex's, one
// posted after its ready mark, or a check of a fix of a blocking finding of Codex's; of one opened from
// review-every.mjs's day, Codex's and one posted that stands for the head, or two posted that stand so, one after its
// ready mark and, while Codex's runs, both after it began, the one in its place past point 2's wait), nor while
// Codex's runs there with none posted after the ready mark, nor while a blocking finding of Codex's code review is
// open on it.
// Usage:  node scripts/code-review-wait.mjs <the pull request, as GitHub's API gives it> <its comments, the same>
//           [<its commits, the same> <its files, the same> [<the merges clean-merges.mjs proved>]]
//         ADVISORY=false for a status that waits; BOUND=false and SINCE for a pull request from before the check; RUN_URL for
//         the link the status carries; REVIEWERS, the accounts the project names, and RIGHTS, the host's rights of
//         those who posted a review (a JSON list), as security-review.mjs reads them; QUEUE for the head the
//         caller's queue-only.mjs proved; FINDINGS, the pull request's review comments (a JSON list), for whether
//         Codex's code review found anything blocking; EVENTS, the pull request's issue events, for its ready mark
//         (#2497).
import path from "node:path";
import { CORE } from "./core-address.mjs";
import { copyHeld, coreItself } from "./core-path.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { PROVED, RECEIPT, REVIEWED, blockingOf, codexFind, postedKind } from "./review-comments.mjs";
import { formOf, marksWait } from "./review-marks.mjs";
import { codexAsksWait } from "./codex-asks.mjs";
import { folded, inToolFolder, ruleByName, ruleFiles, toolFolders, wayLinks } from "./rule-files.mjs";
import { CODE_SINCE, RUNNING, UNREAD, WAIT, beganOf, codexState, codexs, newest, sinceBegun } from "./review-codex.mjs";
import { WRITERS, asPosted, counted, reviewersOf, unreadBy, writersOf } from "./review-writers.mjs";
import { named, standsFrom, unproved } from "./review-stands.mjs";
import { pinsAlone, queueOnly, whole } from "./review-two.mjs";
import { RIGHTS_UNREAD, status } from "./review-status.mjs";
import { afterReady, boundOf, dependabots, eventsOf, readyOf } from "./security-review.mjs";
import { assigned } from "./review-assessment.mjs";
import { direct, everyAsked, impactOf, requiredReview, projectWait } from "./review-every.mjs";
import { guard } from "./mend.mjs";
import { PASSED } from "./pure-revert.mjs";
import { own } from "./own-mend.mjs";

export const CONTEXT = "code-review";
const SHA = /^[0-9a-f]{40}$/u;
const POSTED = /^(?:\*\*)?Code review:/u;
// a posted review of any kind, which may check a fix (#1134, point 1)
const ANY = /^(?:\*\*)?(?:Security review|Code review|Design check):/u;
const flat = (pages) => (Array.isArray(pages) ? pages.flat() : []).filter((entry) => entry !== null && typeof entry === "object");

// { sha, done, why, warning? }, or undefined for a pull request with nothing to mark (closed, a draft, no commit to name);
// merges: the SHAs of the merges clean-merges.mjs proved the ones git makes, where it ran (#323)
export function judge(pull, comments, commits, files, rules = [], bound = true, merges = undefined, copy = null, more = {}) {
  if (pull?.state !== "open" || pull.draft !== false || typeof pull.head?.sha !== "string" || !SHA.test(pull.head.sha)) return undefined;
  if (direct(pull)) {
    bound = true;
    merges ??= []; // only a proved update carries a direct assignment
  }
  const sha = pull.head.sha;
  const read = codexState(flat(comments));
  // (the pull request's commits, against which a receipt of Codex's names its commit: foundNothing)
  const every = everyOf(pull, sha, { commits, files, merges, copy, more });
  const duties = every ? impactOf(pull, flat(comments), flat(files), more.checkout, more) : undefined;
  more = { ...more, every, duties, bound, shas: flat(commits).map((commit) => commit.sha).filter((at) => typeof at === "string") };
  // (one reading of Codex's code review, commit by commit, every path takes: no carry passes a commit it bars, neither
  // from it nor across it, save the head, whose own review judgeWith judges, a posted one taking over Codex's running
  // there; and no commit it found something blocking in counts as reviewed while that finding is open: on the head or a
  // commit only updates from main lead from to it, the status holds on it, whatever else passed; #2074)
  const { blocked, barred } = verdictOf(flat(comments), read.state?.code_review, more, read.at);
  // (the newest of the times verdictOf marks, commit by commit, each the newest blocking finding of Codex's there, after
  // which a posted check of its fix counts on the draft too: lateShas; with none marked, never)
  more = { ...more, found: blocked.size === 0 ? Infinity : Math.max(...blocked.values()) };
  const chain = standsFrom(pull, flat(commits), sha, merges);
  const open = new Set([...blocked].filter(([at, when]) => !chain.has(at) || !settled(flat(comments), pull, bound, more, chain, when)).map(([at]) => at));
  const held = [...chain].find((at) => open.has(at));
  // A clear reading on another duty says nothing about what this revision changed.
  // Preserve the older projects' checked fixes. Direct assignments carry code and
  // design across an update proved clean or a proved nit fix, never a generic post.
  const fixes = direct(pull) ? [] : checkedOf(flat(comments), read.state, pull, bound, more);
  const checked = new Set([...fixes, ...nitFixes(flat(comments), commits, pull, bound, more, clearOf(flat(comments), read.state?.code_review, pull, bound, more, barred), barred)]);
  for (const at of barred) if (at !== sha) checked.delete(at);
  const marked = withMarks(judgeWith(sha, flat(comments), read.state?.code_review, pull, commits, files, rules, bound, merges, copy, more, checked, barred, open, held), pull, flat(comments), commits, files, bound, merges, more, checked);
  const verdict = withEvery(marked, { pull, list: flat(comments), review: read.state?.code_review, began: beganOf(read, CODE_SINCE), commits, files, rules, bound, merges, copy, more, checked });
  // (a summary whose state cannot be read is no review of Codex's, running or done: the check warns, and goes on)
  return read.unread ? { ...verdict, warning: UNREAD } : verdict;
}
// the marks reviews leave (review-marks.mjs; #551), once the review has run: a posted review's lines and score where
// one is asked, and, in the
// core, a design-checked pull request's design check of the head; a review counts for them only as security-review.mjs
// counts one (more: the accounts the project names, and the host's rights read for those who posted one), never by
// GitHub's association alone, since in an organisation a member who may only read has it too
function withMarks(verdict, pull, list, commits, files, bound, merges, more, checked) {
  if (!verdict.done) return verdict;
  const chain = commits === undefined ? undefined : new Set(standsFrom(pull, flat(commits), verdict.sha, merges));
  const carried = commits === undefined ? undefined : standsFrom(pull, flat(commits), verdict.sha, merges, fixesOf(commits, checked));
  const core = String(pull.base?.repo?.full_name).toLowerCase() === CORE.toLowerCase();
  const whose = counted(pull, more?.reviewers, writersOf(more?.rights));
  const why = marksWait({ pull, comments: list, files: files === undefined ? undefined : flat(files), chain, carried, whose, core, bound, commits: commits === undefined ? undefined : flat(commits) }) ?? codexAsksWait(pull, list, whose);
  if (why === null) return verdict;
  return bound ? { sha: verdict.sha, done: false, why } : { sha: verdict.sha, done: true, why: `before this check came, so not waited for: ${why}` };
}
// every code review the pull request asks (review-every.mjs; #2581), once the rest has passed: of one opened from the
// count's day that needs a code review (not docs alone, queue-only, a pure revert or Dependabot's own), a posted code
// review that names a commit of the head's chain or, declaring no blocking finding, one the pull request's checked
// fixes lead from (as the design check is read: review-marks.mjs's designed), the revision's reviewer's, and, where
// Codex's code review has not completed, a second posted that stands so too, the one after the ready mark that
// judgeWith already asks; while Codex's runs, each posted after it began and the one in its place past point 2's wait
// (review-codex.mjs's sinceBegun, as the security-review status counts its own)
function withEvery(verdict, { pull, list, review, began, commits, files, rules, bound, merges, copy, more, checked }) {
  if (!verdict.done || !more.every) return verdict;
  const { duties } = more;
  if (duties === null) return { sha: verdict.sha, done: !bound, why: projectWait("scope") };
  if (duties) verdict = { ...verdict, impact: duties.impact };
  // An input used as evidence can look like documentation. A material effect takes precedence.
  if (docsAlone(pull, files, rules, copy, more, duties)) return verdict;
  const chain = standsFrom(pull, flat(commits), verdict.sha, merges);
  const carried = standsFrom(pull, flat(commits), verdict.sha, merges, fixesOf(commits, checked));
  const { running, posted, inPlace } = sinceBegun(postedOf(list, pull, bound, more), review, began, WAIT.code, Date.parse(pull.created_at));
  const pair = duties?.code === 2;
  const stands = posted.filter(comment => named(comment.body).some(at => pair ? at === verdict.sha
    : chain.has(at) || (carried.has(at) && blockingOf(comment.body) === 0)));
  const standing = assigned(duties, "code", stands, { comments: list, chain: carried });
  const late = duties ? afterReady(more.ready) : () => true;
  const missing = requiredReview(pull, "code", {
    ready: more.ready, codexDone: duties ? duties.prior.includes("code") : review?.status === "completed",
    posted: standing, late: standing.filter(comment => late(comment) && inPlace.includes(comment)), standing,
  }, pair);
  if (missing === null) return verdict;
  return waitForReading(verdict, bound, missing, running);
}

function waitForReading(verdict, bound, missing, running) {
  // (while Codex's runs, on any commit, the mend is to wait for it first, as point 2 says, and as the security side's)
  const why = running ? own`Codex's runs. Mend: start+${WAIT.code / 60000}m, fallback posts: ${formOf("Code review")}`
    : projectWait(missing) ?? (missing === "posted" ? own`code review not posted. Mend: new comment opens: ${formOf("Code review")}` : own`second code review due. Mend: fallback posts: ${formOf("Code review")}`);
  return bound ? { sha: verdict.sha, done: false, why } : { sha: verdict.sha, done: true, why: `before this check came, so not waited for: ${why}` };
}
// whether withEvery asks its count of a pull request: opened from the count's day, its commits and files read, needing a
// code review, and none of the kinds held as before
function docsAlone(pull, files, rules, copy, more, duties) {
  if (duties?.code === 2 || duties?.security === 2) return false;
  return whole(pull, files) && !needs(pull, flat(files), rules, copy, more?.folders ?? [], more?.all === true);
}
function everyOf(pull, sha, { commits, files, merges, copy, more }) {
  if (!everyAsked(pull) || more?.revert === true) return false;
  if (commits === undefined || files === undefined) return direct(pull);
  return !(more?.queue === true && queueOnly(pull, files, copy)) && !dependabots(pull, flat(commits), sha, merges);
}
// the whole SHAs a posted code review names, never a prefix: an old review naming the first characters of another
// commit must not stand for this one; only from an account security-review.mjs counts (more: the accounts the
// project names, and the host's rights read); and, where the pull request is held (bound), only as it was first posted
// (clear: only those of a review that declares no blocking finding, review-record.mjs's reading); a note that none is
// needed is no review (a nit's fix counts only as nitFixes reads it)
function postedOf(list, pull, bound, more, clear = false, kind = POSTED) {
  const whose = counted(pull, more?.reviewers, writersOf(more?.rights));
  return list.filter((comment) => typeof comment.body === "string" && kind.test(comment.body) && postedKind(comment.body) !== "none-needed" && WRITERS.includes(comment.author_association) && whose(comment.user) && (!bound || asPosted(comment)) && (!clear || blockingOf(comment.body) === 0));
}
const postedShas = (list, pull, bound, more, clear = false, kind = POSTED) => new Set(postedOf(list, pull, bound, more, clear, kind).flatMap((comment) => named(comment.body)));
// those of a posted code review that may stand in for Codex's: posted after the pull request was last marked ready
// (more.ready, readyOf's in security-review.mjs), never on the draft (#2497); save a check of a fix, one declaring no
// blocking finding posted after the newest blocking finding of Codex's (more.found, judge's), which stands in for no
// review of Codex's, counted wherever it was posted, as security-review.mjs's codexFound counts one, save to end the
// wait on Codex's running review (judgeWith)
const lateShas = (list, pull, bound, more, clear = false) => {
  const late = afterReady(more?.ready), found = more?.found ?? Infinity;
  const check = (comment) => blockingOf(comment.body) === 0 && (Date.parse(comment.created_at) || -Infinity) > found;
  return new Set(postedOf(list, pull, bound, more, clear).filter((comment) => late(comment) || check(comment)).flatMap((comment) => named(comment.body)));
};
// whether a code review posted after `after` (the newest time Codex found something blocking in a commit: verdictOf's)
// names a commit of `chain` (the head and those only updates from main lead from to it, standsFrom's) and declares no
// blocking finding: its reviewer's answer to the finding, as a security review posted after Codex's newest security
// finding, naming such a commit, settles that (security-review.mjs, codexFound); so an update from main loses no settle
const settled = (list, pull, bound, more, chain, after) => postedOf(list, pull, bound, more, true).some((comment) => (Date.parse(comment.created_at) || -Infinity) > after && named(comment.body).some((at) => chain.has(at)));
// the commits a review checked and found nothing blocking in (#1134, point 1: a commit that answers a blocking finding
// is checked by that finding's reviewer, on its diff, and every other review stands across it): each named by its whole
// SHA in a review of any kind posted by an account security-review.mjs counts (as first posted, where the pull request
// is held) that declares no blocking finding; the commit of Codex's completed code review with nothing blocking; and
// that of its completed security review that found nothing (`state`, its summary's, as codexState reads it)
// whether Codex's completed security review found nothing: false, or null in both fields, the state it gives where it
// found nothing (as security-review.mjs reads it); any other value is read as a finding
const clean = (review) => (review.has_any_findings === false || review.has_any_findings === null) && (review.has_unresolved_findings === false || review.has_unresolved_findings === null);
function checkedOf(list, state, pull, bound, more) {
  const checked = postedShas(list, pull, bound, more, true, ANY);
  const code = state?.code_review, security = state?.security_review;
  if (code !== null && typeof code === "object" && code.status === "completed" && typeof code.commit_sha === "string" && codexClear(code, list, more)) checked.add(code.commit_sha);
  if (security !== null && typeof security === "object" && security.status === "completed" && clean(security) && typeof security.commit_sha === "string") checked.add(security.commit_sha);
  return checked;
}
// the commits of a nit's fix (tasks/reviews.md, "A fix of a nit gets no new review"; #2048, point 3): those a note
// proves, one that opens "Code review: none needed" (review-comments.mjs's postedKind), from an account
// security-review.mjs counts and, where the pull request is held, as first posted, holding the line nit-fix.mjs prints
// ("Nit fix proved: <head> on <the commit>"): each commit of the pull request's own from that head back to that
// commit, one parent each; none where the line does not lead back to it so, or that commit is neither one a code
// review found nothing blocking in (`reviewed`, clearOf's: a review of another kind that passed it is not enough) nor
// the head of a proof that counts, save a commit Codex's code review bars (`barred`, verdictOf's): a commit inside
// another proof's run was never itself compared, so a proof on it carries nothing. A review of that commit stands across
// them only where it found nothing blocking (fixesOf, reviewRan), as across a checked fix
function nitFixes(list, commits, pull, bound, more, reviewed = new Set(), barred = new Set()) {
  const whose = counted(pull, more?.reviewers, writersOf(more?.rights));
  const by = new Map(flat(commits).filter((commit) => typeof commit.sha === "string").map((commit) => [commit.sha, commit]));
  const proofs = list.filter((comment) => typeof comment.body === "string" && postedKind(comment.body) === "none-needed" && /^\s*(?:\*\*)?Code review:/u.test(comment.body)
    && WRITERS.includes(comment.author_association) && whose(comment.user) && (!bound || asPosted(comment)))
    .map((comment) => PROVED.exec(comment.body)).filter(Boolean)
    .map((proved) => ({ head: proved[1], base: proved[2], walked: walkedOf(proved[1], proved[2], by) })).filter((proof) => proof.walked.length > 0);
  const out = new Set(), anchors = new Set(reviewed);
  for (let grew = true; grew;) {
    grew = false;
    for (const proof of proofs) {
      if (proof.counted || !anchors.has(proof.base)) continue;
      proof.counted = grew = true;
      if (!barred.has(proof.head)) anchors.add(proof.head);
      for (const sha of proof.walked) out.add(sha);
    }
  }
  return out;
}
// Codex's code-review verdict, commit by commit, whatever a posted review said (#2071, #2074). `blocked`: each commit a
// finding of its code review with a blocking badge was made on (onOf's, given as `inline`), and the one its summary
// names where that review completed and, its findings given, is not read as clear (codexClear's: a blocking finding
// countsOn reads on it, or findings its summary says it has and none read here), or is still running and, its findings
// given, has such a finding, each with the newest time it was so found: of each such finding, or, only where no finding read gives one, the
// summary's last change (`changed`), which a later security review of Codex's moves too; Infinity where none can be read. `barred`,
// which no carry passes: those, the one it is still running on, and the one whose completed review's findings were not
// given at all
function verdictOf(list, review, more, changed) {
  const inline = more?.findings, summary = review !== null && typeof review === "object";
  const blocked = movedTo(findsOn(list, inline), summary && review.has_unresolved_findings === true, inline);
  const barred = new Set(blocked.keys()), at = summary && typeof review.commit_sha === "string" ? review.commit_sha : null;
  if (at === null) return { blocked, barred };
  // (while it runs on a commit, as once it completed there, a blocking finding countsOn reads on that commit counts at its
  // own time, so a re-run opens no window in which one posted after a clean review holds nothing: #2092)
  const found = review.status === "completed" && !codexClear(review, list, more);
  if (!found && !RUNNING.includes(review.status)) return { blocked, barred };
  barred.add(at);
  if (inline !== undefined) {
    for (const comment of [...list, ...flat(inline)]) if (countsOn(comment, review) && blocks(comment)) marked(blocked, at, Date.parse(comment.created_at));
    if (found && !blocked.has(at)) marked(blocked, at, Date.parse(changed));
  }
  return { blocked, barred };
}
// `blocked` with each blocking finding GitHub moved forward marked too on the commit it moved it to, the newest its line
// stands on, wherever the summary's commit is, where the summary holds something unresolved (`unresolved`): an update
// from main moves it to the new head, where Codex may never run (#2092)
function movedTo(blocked, unresolved, inline) {
  if (!unresolved) return blocked;
  for (const comment of flat(inline)) if (typeof comment.commit_id === "string" && comment.commit_id !== onOf(comment) && blocks(comment)) marked(blocked, comment.commit_id, Date.parse(comment.created_at));
  return blocked;
}
// the commits a finding of Codex's code review with a blocking badge was made on, each with the newest time one was made
function findsOn(list, inline) {
  const blocked = new Map();
  for (const comment of [...list, ...flat(inline)]) {
    const on = onOf(comment);
    if (on !== undefined && blocks(comment)) marked(blocked, on, Date.parse(comment.created_at));
  }
  return blocked;
}
// the commit a finding was made on: its original_commit_id where given, else its commit_id (GitHub moves an inline
// comment's commit_id forward to each later head while its line stands, so that one may name a commit it never saw);
// undefined where it names none (an issue comment)
const onOf = (comment) => [comment.original_commit_id, comment.commit_id].find((sha) => typeof sha === "string");
// whether a comment is a finding of Codex's code review with a blocking badge
const blocks = (comment) => { const find = codexFind(comment); return find?.review === "code" && find.blocking === true; };
const marked = (blocked, sha, at) => blocked.set(sha, Math.max(blocked.get(sha) ?? -Infinity, Number.isNaN(at) ? Infinity : at));
// the commits from `head` back to `base`, `base` left out, each of one parent among `by` (the pull request's own);
// none where the run does not reach `base` so
function walkedOf(head, base, by) {
  const walked = [];
  for (let at = head; at !== base;) {
    const parents = by.get(at)?.parents;
    if (!Array.isArray(parents) || parents.length !== 1 || typeof parents[0]?.sha !== "string" || walked.length >= by.size) return [];
    walked.push(at);
    at = parents[0].sha;
  }
  return walked;
}
// the commits of the pull request's own after which a review that found nothing blocking still stands (#1134, point 1):
// each with one parent, a commit of the pull request's, that a review checked (`checked`, checkedOf's); any other asks
// a review of what it changes, as before; a merge stands as standsFrom reads it
const fixesOf = (commits, checked) => {
  const all = flat(commits), ours = new Set(all.map((commit) => commit.sha));
  return all.filter((commit) => typeof commit.sha === "string" && checked.has(commit.sha) && Array.isArray(commit.parents) && commit.parents.length === 1 && ours.has(commit.parents[0]?.sha)).map((commit) => commit.sha);
};
// whether a finding counts on the commit of Codex's code review (`review`, from its summary): made on it, or on none
// named (one posted as an issue comment); or made on an earlier commit whose line still stands on it, GitHub having
// moved its commit_id to it, only where the summary holds something unresolved, a flag of the whole pull request's, so
// such a finding whose thread was resolved still counts while another stands unresolved, which a code review posted
// after it releases (#2092)
const countsOn = (comment, review) => {
  const on = onOf(comment);
  return on === undefined || on === review.commit_sha || (review.has_unresolved_findings === true && comment.commit_id === review.commit_sha);
};
// whether Codex's completed code review (`review`) found nothing blocking: no finding of its code review with a
// blocking badge that countsOn its commit among `list` and `more.findings` (its review comments, given by the workflow
// as FINDINGS); with none given, or where its summary says it found something, or holds something unresolved, and none
// of it is read here on that commit (a finding in a review's body alone, say), it is not read as clear, save where
// foundNothing reads Codex's own word that its run there found nothing
const codexClear = (review, list, more) => {
  if (more?.findings === undefined) return false;
  const all = [...list, ...flat(more.findings)];
  const finds = all.filter((comment) => countsOn(comment, review)).map(codexFind).filter((find) => find?.review === "code");
  if ((review.has_any_findings === true || review.has_unresolved_findings === true) && finds.length === 0 && !foundNothing(review.commit_sha, all, more)) return false;
  return !finds.some((find) => find.blocking);
};
// whether Codex's receipt, posted as an issue comment, says its code review of `at` found nothing (#2092): the summary's
// two fields are the whole pull request's, so a finding on an earlier commit, settled or not, keeps them true after a run
// that found nothing. Only where a finding of its code review is read here, on some commit, which the fields can stand
// for; fail closed where none is, since what they stand for may then apply to `at`. The receipt names its commit by the
// first characters Codex writes, at least ten, which must name `at` alone among the pull request's commits (`shas`),
// so an older receipt counts for no later commit made to share them; it must follow every finding of its code review,
// so it cannot vouch for a run that found one; and, where the pull request is held (`bound`), count as first posted, as
// a posted review does
const NOTHING = /^Codex Review: Didn't find any major issues\b/mu; // (a receipt's words where its run found nothing, as Codex's app writes them)
const foundNothing = (at, all, { shas = [], bound = true } = {}) => {
  const finds = all.filter((comment) => codexFind(comment)?.review === "code");
  if (finds.length === 0) return false;
  const last = newest(finds.map((comment) => Date.parse(comment.created_at) || Infinity));
  const names = (prefix) => typeof prefix === "string" && prefix.length >= 10 && shas.filter((sha) => sha.startsWith(prefix)).length === 1 && at.startsWith(prefix);
  return all.some((comment) => codexs(comment) && (!bound || asPosted(comment)) && RECEIPT.test(comment.body) && NOTHING.test(comment.body) && names(REVIEWED.exec(comment.body)?.[1]) && Date.parse(comment.created_at) > last);
};
function judgeWith(sha, list, review, pull, commits, files, rules, bound, merges, copy, more, checked = new Set(), barred = new Set(), open = new Set(), held = undefined) {
  const posted = lateShas(list, pull, bound, more);
  // (a check of a fix posted on the draft never ends the wait on Codex's running review: only one after the ready mark)
  if (review !== null && typeof review === "object" && review.commit_sha === sha && RUNNING.includes(review.status)) return whileRunning(sha, lateShas(list, pull, bound, { ...more, found: Infinity }), bound, held);
  if (commits === undefined || files === undefined || docsAlone(pull, files, rules, copy, more, more.duties)) return { sha, done: true, why: "no code review is running" };
  // (one its caller proved queue-only, its files as queueOnly reads them, needs none: floor rule 8, #750)
  if (more?.queue === true && queueOnly(pull, files, copy)) return { sha, done: true, why: "queue-only, as queue-only.mjs proves: no code review needed" };
  // (nor one the workflow proved a pure revert of the newest merge with the default branch's pure-revert.mjs: #309)
  if (more?.revert === true) return { sha, done: true, why: `${PASSED}, as pure-revert.mjs proves: no code review needed` };
  const drafted = postedShas(list, pull, bound, more).size > posted.size;
  // (a review of the head, posted after the ready mark, not counted since its poster's rights went unread is named by the status that waits: #792)
  const late = afterReady(more?.ready);
  const lost = unreadBy(pull, list, POSTED, more?.reviewers, more?.rights).some((comment) => late(comment) && postedKind(comment.body) !== "none-needed" && named(comment.body).includes(sha));
  return reviewRan(sha, posted, review, pull, commits, bound, merges, clearOf(list, review, pull, bound, more, barred), checked, open, held, drafted, lost);
}
// while Codex's code review runs on the head: a code review of the head posted ends the wait, save where a finding of
// Codex's is open on the head's line (`held`), which the status names, since Codex's run ending settles it not; from
// before the check, the run is waited for as before
function whileRunning(sha, posted, bound, held) {
  const short = sha.slice(0, 7);
  if (held !== undefined && bound) return { sha, done: false, why: openWhy(held) };
  if (posted.has(sha) && held === undefined) return { sha, done: true, why: `a code review of ${short} is posted, so Codex's running one is not waited for` };
  return { sha, done: false, why: own`Codex's code review of ${short} is still running. Mend: wait for it` };
}
// the commits a code review that found nothing blocking ran on, from which a review stands across checked fixes and a
// nit's fix may start: posted with no blocking finding, or Codex's completed review with none of its findings blocking;
// never one Codex's code review bars (`barred`, verdictOf's), which nitFixes holds to each proof's head too
function clearOf(list, review, pull, bound, more, barred) {
  const clear = lateShas(list, pull, bound, more, true);
  if (review !== null && typeof review === "object" && review.status === "completed" && typeof review.commit_sha === "string" && codexClear(review, list, more)) clear.add(review.commit_sha);
  for (const at of barred) clear.delete(at);
  return clear;
}
// whether a code review has run on the head, or on a commit only updates from main follow: posted, or Codex's
// completed; or one that found nothing blocking (`clear`) on a commit only the pull request's own commits that a
// review checked (`checked`) follow; never one Codex's code review found something blocking in (`open`: verdictOf's
// blocked, save where a review settled it), and none at all while such a one is the head or a commit only updates from
// main lead from to it (`held`), whatever else passed it
function reviewRan(sha, posted, review, pull, commits, bound, merges, clear = new Set(), checked = new Set(), open = new Set(), held = undefined, drafted = false, lost = false) {
  const why = held !== undefined ? openWhy(held) : ranWhy(sha, posted, review, pull, commits, merges, clear, checked, open, drafted, lost);
  if (typeof why !== "string") return why;
  // a pull request whose head does not hold this check as the default branch does stood before it came: reported only
  return bound ? { sha, done: false, why } : { sha, done: true, why: `before this check came, so not waited for: ${why}` };
}
// why the status holds on `held`, a commit with a blocking finding of Codex's code review open
const openWhy = (held) => own`Blocked ${held.slice(0, 7)}. Mend: fix; new comment opens: ${formOf("Code review")}`;
// reviewRan's verdict where it is done, else why it holds
function ranWhy(sha, posted, review, pull, commits, merges, clear, checked, open, drafted = false, lost = false) {
  const seen = new Set(posted);
  if (review !== null && typeof review === "object" && review.status === "completed" && typeof review.commit_sha === "string") seen.add(review.commit_sha);
  for (const at of open) seen.delete(at);
  // (a review stands for the head where only updates from main follow it, as security-review.mjs reads them)
  if ([...standsFrom(pull, flat(commits), sha, merges)].some((at) => seen.has(at))) return { sha, done: true, why: "a code review has run, and nothing but updates from main since" };
  if ([...standsFrom(pull, flat(commits), sha, merges, fixesOf(commits, checked))].some((at) => clear.has(at))) return { sha, done: true, why: "a code review found nothing blocking, and only checked fixes or updates from main since" };
  if (lost) return RIGHTS_UNREAD;
  // (where a merge from main that git would not make stops it, the status names that merge: #323)
  const cut = unproved(pull, flat(commits), sha, merges);
  return cut !== undefined && [...standsFrom(pull, flat(commits), sha)].some((at) => seen.has(at))
    ? own`merge ${cut.slice(0, 7)} unproved. Mend: new comment opens: ${formOf("Code review")}`
    // (one posted on the draft alone stands in for no review of Codex's: #2497)
    : drafted ? own`draft's review is no Codex's. Mend: wait for Codex's, or post one after the ready mark`
    : own`no code review. Mend: new review comment opens: ${formOf("Code review")}`;
}

// whether a pull request needs a code review: not where it holds docs alone, or has a sync's shape (the manifest's pin
// moved alone among them)
const MANIFEST = /^(Core: \S+ at )[0-9a-f]{40}(, copied whole under \S[^\s/]*\/.*)$/u; // (at the path the manifest names: core-path.mjs)
// A rule file: by the pattern, by the project's own list, or a file of the core's copy where the default branch's
// manifest names it (`copy`, given apart from the list, which names files alone), a path under one the list names (a
// link on the way to a tool's folder, which a host may read as a folder), or a file under a folder a tool
// takes its instructions from, where its links lead (`folders`: rule-files.mjs's toolFolders), added by the pull request too;
// each as the loosest host reads a name (rule-files.mjs's folded), since such a host puts the file where that one lies.
const isRule = (name, rules, copy, folders) => {
  const at = folded(name);
  return ruleByName(name) || rules.some((rule) => at === folded(rule) || at.startsWith(`${folded(rule)}/`)) || (copy !== null && at.startsWith(folded(copy))) || inToolFolder(name, folders);
};
// The copy's path: as the default branch's manifest names it; else as the base's line the pull request moves names
// it; else core/ (core-path.mjs).
const copyIn = (files, copy) => copy
  ?? /^-Core: \S+ at [0-9a-f]{40}, copied whole under ((?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)+)(?= |$)/mu.exec(files.find((file) => file.filename === "core-manifest.md")?.patch ?? "")?.[1] ?? "core/";
function needs(pull, files, rules, copy, folders = [], all = false) {
  const names = files.flatMap((file) => [file.filename, file.previous_filename]).filter((name) => name !== undefined);
  if (names.length === 0 || names.some((name) => typeof name !== "string")) return names.length > 0;
  // (in the core's own repository every file is protected, its SECURITY.md says, and every pull request gets its code
  // review: AGENTS.md, "How changes are made here")
  if (String(pull.base?.repo?.full_name).toLowerCase() === CORE.toLowerCase()) return true;
  const rule = (name) => isRule(name, rules, copy, folders);
  // (where a project's own list cannot be read, all, no Markdown file is docs alone; a sync's shape reads no list)
  if (!all && names.every((name) => /\.md$/iu.test(name) && !rule(name))) return false;
  // (the copy at the path the manifest's line names, which a sync's patch shows beside the pin it moves: core-path.mjs)
  const at = copyIn(files, copy);
  const sync = files.every((file) => (file.filename === "core-manifest.md" && pinsAlone(file, MANIFEST)) || (file.filename.startsWith(at) && (file.previous_filename ?? at).startsWith(at))
    || (/^\.github\/workflows\/[^/]+\.ya?ml$/u.test(file.filename) && pinsAlone(file)));
  return !(sync && files.some((file) => file.filename === "core-manifest.md"));
}
if (guard(import.meta.url)) {
  const [pullFile, commentsFile, commitsFile, filesFile, mergesFile] = process.argv.slice(2);
  if (!pullFile || !commentsFile) {
    console.error("usage: node scripts/code-review-wait.mjs <the pull request, as JSON> <its comments, as JSON> [<its commits, as JSON> <its files, as JSON> [<the merges clean-merges.mjs proved, as JSON>]]");
    process.exit(2);
  }
  // (a file that is not JSON, or is gone, fails with its mend, never with a stack: the workflow writes each from gh api,
  // and each is read where it stands, within 256 mebibytes, since the comments, commits and files are every page of them)
  // (256 MB: every page of comments, which other accounts can add to, fits well within it)
  const ANSWER = 256 * MIB;
  const read = (file) => {
    try { return JSON.parse(readOwn(file, { root: path.dirname(file), bound: ANSWER })); }
    catch (e) { console.error(e.code === "ENOTOWN" ? own`FAIL: scripts/code-review-wait.mjs did not read ${file}: it is no plain file of its folder's own of 256 MB or less. Mend: where comments fill it past that, the owner deletes those of other accounts and locks the conversation, steps only the owner can take (a deletion cannot be undone), which the session asks in an issue; then run the check again` : own`FAIL: scripts/code-review-wait.mjs could not read ${file} as JSON (${e.code ?? e.name}). Mend: write it again from the GitHub API, as the security-review workflow does, and run the check again`); process.exit(1); }
  };
  // (the project's own rule files, as its SECURITY.md names them: where it names none, every file is read as protected,
  // as in the core, saying the mend, since a list read as empty would let a change to one pass as docs alone, and a
  // hold would keep the pull request that adds the line from ever passing; the core's own repository names none there,
  // every file of it protected, and its list stays empty. Known limits, each needing what the default branch already
  // holds: a repository that tracks scripts/core-path.mjs at its root reads as the core here, so keeps that empty list,
  // as every project did before; and in the core, as below for the links on the way and the tools' folders, a list that
  // cannot be read is read as empty)
  let rules = [], all = false;
  try { rules = ruleFiles(undefined, undefined, { tools: true }); } catch (e) { if (!coreItself(".")) { console.error(`WARNING: ${e.message}. Until it stands on the default branch, every file is read as protected, so each pull request needs its code review`); all = true; } }
  // (and each link on the way to a tool's folder or file or a floor file, which a pull request may point elsewhere)
  try { rules = rules.concat(wayLinks()); } catch { /* (none read) */ }
  // (and the core's copy, at the path the default branch's manifest names, checked out here, none in the core's own
  // repository: core-path.mjs)
  const copy = copyHeld(".");
  const pull = read(pullFile);
  const more = { all, checkout: process.env.REVIEW_BASE, reviewers: reviewersOf(process.env.REVIEWERS), rights: process.env.RIGHTS ? read(process.env.RIGHTS) : undefined, findings: process.env.FINDINGS ? read(process.env.FINDINGS) : undefined,
    folders: (() => { try { return toolFolders(); } catch { return []; } })(),
    queue: typeof pull?.head?.sha === "string" && /^[0-9a-f]{40}$/u.test(pull.head.sha) && process.env.QUEUE === pull.head.sha,
    revert: typeof pull?.head?.sha === "string" && /^[0-9a-f]{40}$/u.test(pull.head.sha) && process.env.REVERT === pull.head.sha,
    ready: readyOf(pull, eventsOf(process.env.EVENTS, ANSWER)) };
  const verdict = judge(pull, read(commentsFile), commitsFile ? read(commitsFile) : undefined, filesFile ? read(filesFile) : undefined, rules, boundOf(process.env.BOUND, pull, process.env.SINCE), mergesFile ? read(mergesFile) : undefined, copy, more);
  // (done and why, the verdict itself, which security-review.mjs folds into its own status: #1339)
  console.log(JSON.stringify(verdict === undefined ? {} : { sha: verdict.sha, done: verdict.done, why: verdict.why, impact: verdict.impact, status: status(verdict, process.env.ADVISORY !== "false", process.env.RUN_URL, CONTEXT), ...(verdict.warning ? { warning: verdict.warning } : {}) }));
}
