#!/usr/bin/env node
// Has this pull request's security review run (floor rule 8, and what tasks/reviews.md, point 3, adds: a security
// review that starts by itself is waited for on every pull request)? Run by the core's workflow security-review.yml,
// always from the default branch's copy, on what GitHub's own API gives of the pull request and its comments. It takes
// two things as proof: the summary Codex's own app keeps on the pull request (its login and kind are GitHub's, which no
// one else can post under), saying its security review is completed; or a comment that opens "Security review:", as it
// was first posted and never edited since (on a pull request held by the check), from the repository's owner, an account the host lets write (a person's account whose role GitHub gives as write, maintain
// or admin, read by the workflow from its rights each run: a team's owners, kinds/teams.md, #412), or an account
// the project names (the workflow's input "reviewers"), with a say in the repository by GitHub's own word (owner, member
// or collaborator), which is how another reviewer's, or the fallback reviewer's, is posted (tasks/reviews.md, point 3;
// #99). Given the pull request's events (EVENTS), a posted one stands in for Codex's, and counts among floor rule 3's two
// where Codex's has not run, only where posted after the pull request was last marked ready (readyOf: its newest
// ready_for_review event, else its opening; events that cannot be read, never), since one posted on the draft comes
// before Codex's can start and would let the host merge on it (#2497); a fix's check of a finding of Codex's counts
// either way. Given the pull request's commits, a review stands for the
// head only where it saw the head, or a commit that only updates from main follow (merges whose second parent is no
// commit of the pull request's, as GitHub's "Update branch" makes): Codex's by the commit its summary names, a posted
// one by a commit it names by its whole SHA; any other later commit needs a posted review, or the note that none is
// needed, naming the head, and the status says when the review it passes on saw an earlier commit than the head. Given
// too the merges scripts/clean-merges.mjs proved, the tree of each the merge git makes of its two parents (#323), an
// update from main is only such a merge: one whose tree carries a change of its own, or that git cannot make without
// a conflict, needs a review naming it or a later commit, and the status names it. Where Codex's summary says its
// security review is running (that review is waited for: core archive 206), only such a comment posted after it began
// ends the wait for it, never one posted before, a note that none is needed among them, and of review-every.mjs's count
// the one in its place only past point 3's wait: it began when the summary's row for it says it has run since, where
// that time can be read and is no later than the summary's last change, and otherwise at that last change, the latest
// it can have begun, never before the pull request was opened. Where a push starts it again,
// a review posted before that counts no longer while it runs; where Codex does not start it on a push, the later commit
// needs a posted review naming the head, as above. Where Codex's summary says a finding of its security review is open,
// the check waits until such a comment is posted after Codex's newest security finding, and after Codex's summary last
// changed, naming the head: the revision's reviewer's check of the fix (Codex's own mark of an open finding does not
// clear by itself once the finding is fixed). A finding given in a review's own body alone, which the workflow does not
// fetch, is not to be found among the comments, so the summary's last change is the latest any can have come; where
// none is found at all, the status says so. A pull request from before the check whose review came before that change
// is told, never held (BOUND=false, below), and one with no review after the newest finding found, or with none at all
// where none is found, waits, as before.
// Dependabot's own pull request (opened by it from a branch of the repository, every commit of it written by Dependabot
// and signed by GitHub or the host's update of the branch from the default branch alone, proved so (dependabots, below;
// #1858, point 1), so that one somebody else has pushed to is its own no longer) passes where no review of Codex's has begun on it, save while the code-review verdict waits (withCode, in
// review-status.mjs; #1339): floor rule 17 holds it (with a branch of the repository,
// its status is written when the first comment that counts arrives, which is Codex's summary once the code review rule
// 17 asks for is asked). A pull request that needs no security review and gets none by itself says so in a comment of
// that kind, which its code reviewer checks (tasks/reviews.md, point 3); the status then says a review is posted, and
// cannot tell that note from a review. A pure sync needs neither (floor rule 8): where the workflow's run of the
// default branch's pure-sync.mjs proved the head one (PURE), it passes where no review of Codex's has begun by itself,
// and one that has is waited for and read as on any pull request, as are floor rule 3's two asked of it never; so is a
// pure revert of the newest merge, where the workflow's run of pure-revert.mjs proved it (PURE, with REVERTED; #309,
// point 1). So is a
// pull request its caller proved queue-only with the default branch's queue-only.mjs (QUEUE; floor rule 8, #750), where
// its files are one Markdown file and nothing that runs by itself. Nothing
// else on the pull request counts: not its description, not a comment of anyone else, not a review's own text.
// Where the pull request changes what runs by itself (a file comment-only.mjs reads: under .github/ or .claude/, or an
// action.yml; the copy of the core aside, under core/ or where the default branch's manifest names it, which only a sync changes), it asks floor rule 3's two security reviews:
// Codex's and a posted one, or two posted. One is enough, as before, where each such file only moves pins (changed in
// place, each changed line a `uses:` line whose whole SHA moved and that differs in nothing else but the note after it,
// a version's word: an action's version, rule 17, or a sync's calls to the core's workflows), or where a posted review
// holds what comment-only.mjs printed on the head ("checked head" and its whole SHA: comments and steps' names alone,
// rule 8's one). Of a pull request opened on or after review-every.mjs's EVERY_SINCE, save Dependabot's own, it asks
// that count whatever the pull request changes, pins and comments alone too: the revision's reviewer's beside Codex's,
// or two posted, one after its ready mark, each a review (never a note) that stands for the head, and, while Codex's
// runs, posted after it began and the one in its place past point 3's wait (tasks/reviews.md, point 1; #2581), so
// that it holds every security review the pull request needs and, of one that changes nothing that runs with power,
// auto-merge can go on at the ready mark. Given no list of the files (a workflow older than this script), it asks one
// review, as it did before it read them; a list GitHub cut short (3000 files) is read as one that changes what runs
// by itself. Of a pull request that leaves this script alone and whose head does not hold it as the default branch
// does (BOUND=false, which the workflow sets) and that the host says was opened before the script first came to the
// default branch, which stood before the check came, it says the second is missing and never waits for it, and so it
// says of a review posted before Codex's running one began, or before its summary last changed where it marks a finding
// open, and of one that names no commit the head stands on, and it counts a review edited since it was posted, from
// an account it counts (core-changes/projects.md, "Nothing locks a project"); brought up to date with main, it is held. What it
// does not hold: what a posted review says beyond the count of blocking findings it declares (posted on or after
// review-marks.mjs's MARKS_SINCE: one that declares any, that declares no one count, or that was edited since it was
// posted, waits, as blocksWait reads it, until a later review of its commit or a later one declares none), who posted each of two reviews (one login
// may post both), that comment-only.mjs's printout is true (its code reviewer runs it again), and, given no list of the
// merges proved (a workflow older than this script), that a merge from main brought no change of its own; those stay
// with the builder and the reviews. It prints, as JSON, the commit to
// mark and the status to give it, or {} for a pull request that is closed or a draft. While "advisory" (the workflow's
// input, on unless turned off) the status is always a pass that says what the check would have done, until the
// project's owner turns that off (#99). What the status proves where every review is posted (none starts by itself, as
// through a plug-in): that a review was posted for the head, not who made it, since builder and reviewer may post under
// one login, which no check here tells apart (#187). Given the verdict scripts/code-review-wait.mjs printed for the
// same head (CODE), it waits, too, while the code-review status waits, saying why, so that the one status a ruleset
// requires holds a pull request that needs a code review until one is posted in its form (#1339); one it cannot read
// waits too; a head proved a pure sync (PURE) needs no review, and waits on none.
//
// Last line: yes; the ruleset requires its status, and with auto-merge on nothing else stands between it and the merge.
// Done: a ready pull request is merged neither before a security review has run on its head (Codex's, or one posted
// after its ready mark by an account it counts; floor rule 3's two where what runs with power changed, and, of one
// opened from review-every.mjs's day, Codex's and one posted, or two posted, each posted one a review standing for the
// head and, while Codex's runs, posted after it began, the one in its place past point 3's wait, which floor rule
// 3's two do not ask), nor while a blocking security finding is open on it.
// Usage:  node scripts/security-review.mjs <the pull request, as GitHub's API gives it> <its comments, the same>
//           [<its review comments, the same> [<its commits, the same> [<its files, the same> [<the merges proved>]]]]
//         ADVISORY=false for a status that waits; BOUND=false for a pull request from before the check, with SINCE
//         the host's time the script first came to the default branch, which it was opened before (boundOf); RUN_URL for
//         the link the status carries; REVIEWERS for the accounts named; RIGHTS for a file of GitHub's answers on
//         their rights (collaborators/<login>/permission, as a JSON list); PURE for the head pure-sync.mjs proved;
//         QUEUE for the head the caller's queue-only.mjs proved (#750); CODE for the file scripts/code-review-wait.mjs
//         printed into for the same head, whose waiting this status waits for too (withCode; #1339); EVENTS for a
//         file of the pull request's issue events (issues/<n>/events, paginated and slurped), for its ready mark (#2497).
// Its parts stand beside it, each read on its own (#931): how Codex's summary and findings are read
// (review-codex.mjs), whose posted review counts (review-writers.mjs), what a review of one commit stands for
// (review-stands.mjs), floor rule 3's count and the pins (review-two.mjs), and the status posted (review-status.mjs).
import path from "node:path";
import { copyHeld } from "./core-path.mjs";
import { guard } from "./mend.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { FINDING, RUNNING, UNREAD, WAIT, codex, codexs, flat, newest, noneOpen, sinceBegun } from "./review-codex.mjs";
import { POSTED, postedBy, reviewersOf, unreadBy } from "./review-writers.mjs";
import { SHA, forTheHead, named, since, standsFrom } from "./review-stands.mjs";
import { floorTwo, lightOf, powerFilesOf, queueOnly } from "./review-two.mjs";
import { everyAsked } from "./review-every.mjs";
import { CHECKS, HIDDEN, mendsFor, RIGHTS_UNREAD, status, withCode } from "./review-status.mjs";
import { blocksWait, unreadFor } from "./review-marks.mjs";
import { PASSED } from "./pure-revert.mjs";
import { own } from "./own-mend.mjs";

export const DEPENDABOT = "dependabot[bot]";

// whether a review of the head, posted after the ready mark (`late`), was not counted since its poster's rights went
// unread, which a waiting status says (#792)
const lostReview = (pull, list, more, sha, late) => unreadBy(pull, list, POSTED, more.reviewers, more.rights).some((comment) => late(comment) && named(comment.body).includes(sha));

// { sha, done, why }, or undefined for a pull request with nothing to mark (closed, a draft, no commit to name). more:
// { reviewers, the accounts besides the repository's owner whose posted review counts; rights, GitHub's answers on
// accounts' rights to the repository, whose writers' posted reviews count too; pure, whether pure-sync.mjs
// proved the head a pure sync, or pure-revert.mjs a pure revert (#309, point 1); reverted, whether it was the latter; queue, whether the caller's queue-only.mjs proved it queue-only (#750); merges, the SHAs of the merges clean-merges.mjs proved the ones git makes, where it ran;
// light, the SHAs of the pull request's commits power.mjs read as touching nothing that runs with power, where it ran;
// power, the Set of the pull request's paths power.mjs read as running with power, null where it ran and could not
// read them, undefined where it did not run }
export function judge(pull, comments, reviewComments, commits, files, bound = true, more = {}) {
  if (pull?.state !== "open" || pull.draft !== false || typeof pull.head?.sha !== "string" || !SHA.test(pull.head.sha)) return undefined;
  const sha = pull.head.sha;
  const list = flat(comments);
  const { all, edited, theirs } = postedBy(pull, list, bound, more.reviewers, more.rights);
  const read = codex(list), review = read.review, warning = read.unread ? UNREAD : undefined;
  // (while Codex's own runs, only a review posted after it began counts, and of review-every.mjs's count one in its
  // place only past point 3's wait, which floor rule 3's two do not ask; a begin time that cannot be read is taken as
  // the newest, so nothing is posted after it)
  const { running, posted, inPlace } = sinceBegun(all, review, read.began, WAIT.security, Date.parse(pull.created_at));
  const changed = Number.isFinite(read.changed) ? read.changed : Infinity;
  const { chain, stand, forHead, cut, lightly } = forTheHead(pull, commits, sha, more.merges, posted, more.light);
  // (a posted review stands in for Codex's only where it came after the pull request was last marked ready: #2497)
  const late = afterReady(more.ready);
  const lost = lostReview(pull, list, more, sha, late);
  const unread = () => unreadFor(pull, list, POSTED, more, stand);
  const extra = () => sinceBegun(unread(), review, read.began, WAIT.security, Date.parse(pull.created_at));
  // (a pull request proved queue-only by its caller, #750, counts as one only where its files show the one Markdown file)
  const queue = more.queue === true && queueOnly(pull, files, more.copy), pure = more.pure === true || queue;
  let verdict = judgeWith({ sha, list, posted: posted.filter(late), drafted: posted.some((comment) => !late(comment)), forHead: forHead.filter(late), settles: forHead, ever: posted, stand, chain, lightly, bind: chain !== undefined, review, pull, reviewComments, commits, changed, bound, pure, queue, reverted: more.pure === true && more.reverted ? more.reverted : false, cut, merges: more.merges, mends: mendsFor(read), lost, unread, late });
  verdict = begunAfter(verdict, { sha, running, all, posted, bound });
  verdict = floorTwo(verdict, { extra, afterReady: late, sha, pull, files, posted, late: posted.filter(late), waited: inPlace.filter(late), standing: forHead, review, running, bound, pure, copy: more.copy, power: more.power, every: everyOf(pull, commits, files, sha, more.merges) });
  if (edited && !verdict.done && editedForHead(all, theirs, chain)) verdict = { ...verdict, why: EDITED };
  verdict = declaredClear(verdict, { sha, theirs, bound, unread, stands: chain, commits: chain === undefined ? undefined : flat(commits) });
  return warning ? { ...verdict, warning } : verdict;
}
// whether floorTwo asks review-every.mjs's count of a pull request: opened from its day, its commits and files given (a
// caller older than the count gives neither, and is held as before), and not Dependabot's own (#2581)
const everyOf = (pull, commits, files, sha, merges) => everyAsked(pull) && commits !== undefined && files !== undefined && !dependabots(pull, flat(commits), sha, merges);
// whether a waiting status names an edited review (#2291): where none counts, or where one edited names a commit that
// stands for the head (`chain`, or any where it is not known) and none that counts does, so that a second round's edited
// review is not given the head's mend
function editedForHead(all, theirs, chain) {
  const forThis = (comment) => named(comment.body).some((at) => chain === undefined || chain.has(at));
  return all.length === 0 || (!all.some(forThis) && theirs.some((comment) => !all.includes(comment) && forThis(comment)));
}
// a status that would pass waits where a posted security review that would count declares blocking findings, declares
// no one count, or was edited since it was posted, and no later one of the commit it names or a later one declares none
// (blocksWait, review-marks.mjs: `stands`, the head and the commits only updates from main follow; `commits`, the pull
// request's), whatever else passed
function declaredClear(verdict, { sha, theirs, bound, unread, stands, commits }) {
  const why = verdict.done ? blocksWait(theirs, () => true, { kinds: ["security"], bound, stands, commits, unread }) : null;
  if (why === null) return verdict;
  // (one whose head does not hold this check as the default branch does stood before it came: reported)
  return bound ? { sha, done: false, why } : { sha, done: true, why: `before this check came, so not waited for: ${why}` };
}
// what a waiting status says where a review that would count was edited after it was posted
export const EDITED = own`a \"Security review:\" was edited after it was posted, so counts no longer. Mend: post it again as a new comment`;
// whether a pull request is held by this check: always where the workflow found it held (BOUND, given as text, not
// "false"); where its head holds an older copy of the script, only where the host says it was opened before the
// script first came to the default branch (SINCE, the host's time for that), never by where its branch began
export function boundOf(held, pull, since) {
  if (held !== "false") return true;
  const opened = Date.parse(pull?.created_at), came = Date.parse(since);
  return !(Number.isFinite(opened) && Number.isFinite(came) && opened < came);
}
// when the pull request was last marked ready (#2497), as a time in milliseconds: its newest `ready_for_review` event,
// among its events as GitHub's API gives them (pages, as `gh api --paginate --slurp` writes them); with none, its
// opening, where it was opened ready; Infinity where the events, or a time among them, cannot be read, so that no posted
// review stands in for Codex's; undefined where no events were given (a caller that reads none), as before
export function readyOf(pull, events) {
  if (events === undefined) return undefined;
  if (!Array.isArray(events) || !events.every(Array.isArray)) return Infinity;
  const marks = flat(events).filter((event) => event.event === "ready_for_review").map((event) => Date.parse(event.created_at));
  if (marks.some((at) => !Number.isFinite(at))) return Infinity;
  if (marks.length > 0) return Math.max(...marks);
  const opened = Date.parse(pull?.created_at);
  return Number.isFinite(opened) ? opened : Infinity;
}
// the pull request's events from the file EVENTS names, where the workflow wrote one: undefined where it names none;
// null where it cannot be read as JSON (the host gave none in time, say), which readyOf reads as no ready mark known;
// code-review-wait.mjs reads them so too
export function eventsOf(file, bound) {
  if (!file) return undefined;
  try { return JSON.parse(readOwn(file, { root: path.dirname(file), bound })); } catch { return null; }
}
// whether a posted review came after the ready mark (readyOf's), so that it may stand in for a review of Codex's: one
// posted on the draft never does (tasks/reviews.md, "Auto-merge goes on as a pull request is marked ready"); a time that
// cannot be read is none after it
export const afterReady = (ready) => (comment) => ready === undefined || (Date.parse(comment.created_at) || -Infinity) > ready;
// Codex's own running, begun after every review posted, is waited for
function begunAfter(verdict, { sha, running, all, posted, bound }) {
  if (!(running && !verdict.done && all.length > 0 && posted.length === 0)) return verdict;
  const why = own`Codex's security review is running, begun after every \"Security review:\" posted. Mend: wait for it`;
  // (one whose head does not hold this check as the default branch does stood before it came: reported)
  return bound ? { sha, done: false, why } : { sha, done: true, why: "before this check came, so not waited for: Codex's security review began after every \"Security review:\"" };
}

function judgeWith(given) {
  const { sha, forHead, bind, review, bound, cut, lightly } = given;
  const short = sha.slice(0, 7);
  // what a review of an earlier commit wants, where a merge from main after it is not the one git makes (#323)
  const notGits = cut === undefined ? "" : `; merge ${cut.slice(0, 7)} is not the merge git makes`;
  // what waits, or, on a pull request whose head does not hold this check as the default branch does, which stood
  // before it came, is told and never held
  const hold = (why, told = why) => (bound ? { sha, done: false, why } : { sha, done: true, why: `before this check came, so not waited for: ${told}` });
  // a posted review that names an earlier commit than the head, which nothing but updates from main follow, says so
  const ofHead = forHead.some((comment) => named(comment.body).includes(sha));
  const postedWhy = bind && forHead.length > 0 && !ofHead ? `a security review is posted on an earlier commit, only ${lightly ? "light commits or updates from main" : "updates from main"} since` : "a security review is posted on the pull request";
  const judging = { ...given, short, notGits, hold, postedWhy };
  if (review !== null && typeof review === "object" && review.status === "completed") return codexRan(judging);
  return codexNotRun(judging);
}
// where Codex's security review has completed: on which commit, and whether a finding of it is open
function codexRan(given) {
  const { sha, short, bind, stand, chain, review } = given;
  const at = typeof review.commit_sha === "string" && SHA.test(review.commit_sha) ? review.commit_sha : undefined;
  const on = at === undefined ? "" : at === sha ? ` (on ${short})` : ` (on ${at.slice(0, 7)}, earlier than the head ${short}${bind && stand(at) ? `, only ${since(chain, at)} since` : ""})`;
  if (noneOpen(review)) {
    const verdict = codexClear(given, at, on);
    return !verdict.done && given.unread().some(given.late) ? { ...verdict, why: RIGHTS_UNREAD } : verdict;
  }
  return codexFound(given, on);
}
// Codex's review completed with no finding open, on the commit it names (at)
function codexClear({ sha, short, bind, stand, pure, forHead, postedWhy, cut, pull, commits, hold, notGits }, at, on) {
  // a review of an earlier commit stands only where nothing but updates from main follow it; otherwise a posted
  // review names the head, or a commit only such updates follow (a pure sync needs none, its review waited for)
  if (pure || !bind || (at !== undefined && stand(at))) return { sha, done: true, why: `Codex's security review has run${on}` };
  if (forHead.length > 0) return { sha, done: true, why: `${postedWhy}; Codex's saw ${at === undefined ? "a commit not named" : `${at.slice(0, 7)}, earlier`}` };
  const saw = at === undefined ? "none" : at.slice(0, 7);
  if (cut !== undefined && at !== undefined && standsFrom(pull, flat(commits), sha).has(at)) return hold(own`merge ${cut.slice(0, 7)} unproved. Mend: ${CHECKS}`, `Codex's review saw ${saw}${notGits}`);
  return hold(own`Codex saw ${saw}, not head. Mend: ${CHECKS}`, `Codex's review saw ${saw}, not the head ${short}`);
}
// a finding of it is marked open: only a review posted after its newest finding, and its summary's last change,
// settles it, and one that names the head (or a commit only updates from main follow); a check of the fix, which
// stands in for no review of Codex's, counts posted on the draft too (`settles`, `ever`: every one, #2497)
function codexFound({ sha, short, list, reviewComments, settles, ever: posted, changed, bound, hold, unread }, on) {
  const found = newest([...list, ...flat(reviewComments)].filter((comment) => codexs(comment) && FINDING.test(comment.body)).map((comment) => Date.parse(comment.created_at) || Infinity));
  const last = newest(settles.map((comment) => Date.parse(comment.created_at) || -Infinity));
  const ever = newest(posted.map((comment) => Date.parse(comment.created_at) || -Infinity));
  // Keep the finding visible. An answer on the draft can settle it too, but only after both times.
  const answer = why => unread().some(c => Date.parse(c.created_at) > Math.max(changed, found))
    ? `${found === -Infinity ? "Codex finding hidden" : "Codex finding open"}. ${RIGHTS_UNREAD}` : why;
  if (found !== -Infinity) {
    if (last <= found) {
      // (one whose review followed the finding but names no commit the head stands on, from before the check: told)
      if (!bound && ever > found) return hold("", `a review follows Codex's newest security finding, but names not the head ${short}`);
      return { sha, done: false, why: answer(own`Codex finding open. Mend: answer; ${CHECKS}`) };
    }
    // after the newest found, but a newer one may be given in a review's own body alone, which is not fetched: the
    // review settles the mark only if posted after Codex's summary last changed too, the latest that one can have
    // come (#293)
    if (last > changed) return { sha, done: true, why: `Codex's security review has run${on}, and a review is posted after its newest finding` };
    return hold(answer(own`Codex summary changed since. Mend: ${CHECKS}`), "Codex's summary changed after the review that followed its newest finding");
  }
  // none is to be found among the comments (one in a review's own body, say): only a review posted after Codex's
  // summary last changed settles it, the latest the finding can have come (#251)
  if (last > changed) return { sha, done: true, why: `Codex's security review has run${on}; its open finding is not among the comments, and a review is posted after it` };
  // (one whose head does not hold this check as the default branch does stood before it came: reported, where a
  // review is posted, which settled it before; with none posted it waited before, and waits still)
  if (ever === -Infinity) return { sha, done: false, why: answer(HIDDEN) };
  return hold(answer(HIDDEN), "Codex's open security finding is not among the comments, nor a review after it");
}
// where Codex's security review has not completed: a pure sync, a review posted, Dependabot's own, or none
// why a head proved queue-only, a pure revert (naming the merge it undoes, where given) or a pure sync needs no review
const pureWhy = (queue, reverted) => queue ? "queue-only, as queue-only.mjs proves: no review needed, none begun by itself yet (floor rule 8)" : reverted ? `${PASSED}${typeof reverted === "string" ? `, ${reverted.slice(0, 7)}` : ""}, as pure-revert.mjs proves: no review needed, none begun by itself yet (floor rule 8)` : "a pure sync, as pure-sync.mjs proves: no review needed, none begun by itself yet (floor rule 8)";

function codexNotRun({ sha, short, review, pure, queue, reverted, forHead, postedWhy, pull, commits, posted, drafted, cut, merges, hold, notGits, mends, lost }) {
  // a pure sync, as pure-sync.mjs proved it, needs no review where none has begun by itself (floor rule 8): one that
  // has, Codex's running, is waited for as above
  if (pure && !(review !== null && typeof review === "object" && RUNNING.includes(review.status))) return { sha, done: true, why: pureWhy(queue, reverted) };
  if (forHead.length > 0) return { sha, done: true, why: postedWhy };
  // Dependabot's own, with no review of Codex's begun on it: the floor holds it another way (rule 17)
  const all = flat(commits);
  if (dependabots(pull, all, sha, merges) && !(review !== null && typeof review === "object" && typeof review.status === "string")) return { sha, done: true, why: "Dependabot's own, which floor rule 17 holds" };
  // (a review of the head whose poster's rights went unread says so, with the mend that clears it: #792)
  // (it waits whatever `bound` says, as the line below does: a review not counted must not pass an older pull request)
  if (lost) return { sha, done: false, why: RIGHTS_UNREAD };
  // (one naming a commit that only a merge from main git would not make follows: that merge named, #323)
  const loose = cut === undefined ? undefined : standsFrom(pull, all, sha);
  if (cut !== undefined && posted.some((comment) => named(comment.body).some((at) => loose.has(at)))) return hold(own`merge ${cut.slice(0, 7)} unproved. Mend: ${mends.post}`, `a security review saw an earlier commit${notGits}`);
  if (posted.length > 0) return hold(own`review not on head. Mend: ${mends.post}`, `a security review is posted, but names not the head ${short}`);
  // (one posted on the draft alone stands in for no review of Codex's: #2497)
  if (drafted) return hold(own`draft's review is no Codex's. Mend: wait for Codex's, or post one after the ready mark`, "a security review is posted on the draft alone, which stands in for no review of Codex's");
  return { sha, done: false, why: own`no security review has run yet. Mend: ${mends.none}` };
}
// whether a pull request is Dependabot's own: opened by it from a branch of the repository, every commit written by
// it and signed by GitHub, or the host's update of the branch (#1858, point 1): a merge GitHub made and signed that
// clean-merges.mjs proved the merge git makes of its parents, the second the default branch's (as it proves every
// merge, #1858, point 2), so that nothing but the default branch enters it; at least one commit
// Dependabot's, the head among them; code-review-wait.mjs reads it too, for the count review-every.mjs keeps (#2581)
const its = (commit) => commit.author?.login === DEPENDABOT && commit.author.type === "Bot" && commit.committer?.login === "web-flow" && commit.commit?.verification?.verified === true;
const hosts = (commit, proved) => proved.has(commit.sha) && Array.isArray(commit.parents) && commit.parents.length === 2 && commit.committer?.login === "web-flow" && commit.commit?.verification?.verified === true;
export const dependabots = (pull, all, sha, merges) => {
  const proved = new Set(Array.isArray(merges) ? merges : []);
  return pull.user?.login === DEPENDABOT && pull.user.type === "Bot" && typeof pull.head.repo?.full_name === "string" && pull.head.repo.full_name === pull.base?.repo?.full_name
    && all.some(its) && all.every((commit) => its(commit) || hosts(commit, proved)) && all.some((commit) => commit.sha === sha);
};

if (guard(import.meta.url)) {
  const [pullFile, commentsFile, reviewCommentsFile, commitsFile, filesFile, mergesFile] = process.argv.slice(2);
  if (!pullFile || !commentsFile) {
    console.error("usage: node scripts/security-review.mjs <the pull request, as JSON> <its comments, as JSON> [<its review comments, as JSON> [<its commits, as JSON> [<its files, as JSON> [<the merges clean-merges.mjs proved, as JSON>]]]]");
    process.exit(2);
  }
  // (a file that is not JSON, or is gone, fails with its mend, never with a stack: the workflow writes each from gh api,
  // each read in its own folder, at most the 256 MB of an answer)
  // (256 MB: every page of comments, which other accounts can add to, fits well within it)
  const ANSWER = 256 * MIB;
  const read = (file) => {
    try { return JSON.parse(readOwn(file, { root: path.dirname(file), bound: ANSWER })); }
    catch (e) { console.error(e.code === "ENOTOWN" ? own`FAIL: scripts/security-review.mjs did not read ${file}: it is no plain file of its folder's own of 256 MB or less. Mend: where comments fill it past that, the owner deletes those of other accounts and locks the conversation, steps only the owner can take (a deletion cannot be undone), which the session asks in an issue; then run the check again` : own`FAIL: scripts/security-review.mjs could not read ${file} as JSON (${e.code ?? e.name}). Mend: write it again from the GitHub API, as the security-review workflow does, and run the check again`); process.exit(1); }
  };
  // (PURE: the head's whole SHA, where pure-sync.mjs or pure-revert.mjs, run by the workflow from the default branch's
  // copy, proved it; REVERTED: the merge it undoes, by its whole SHA, where it was pure-revert.mjs, which the reason given
// names)
  const pull = read(pullFile);
  const verdict = judge(pull, read(commentsFile), reviewCommentsFile ? read(reviewCommentsFile) : [], commitsFile ? read(commitsFile) : undefined, filesFile ? read(filesFile) : undefined, boundOf(process.env.BOUND, pull, process.env.SINCE),
    { reviewers: reviewersOf(process.env.REVIEWERS), rights: process.env.RIGHTS ? read(process.env.RIGHTS) : undefined, pure: typeof pull?.head?.sha === "string" && SHA.test(pull.head.sha) && process.env.PURE === pull.head.sha,
      queue: typeof pull?.head?.sha === "string" && SHA.test(pull.head.sha) && process.env.QUEUE === pull.head.sha, reverted: SHA.test(process.env.REVERTED ?? "") ? process.env.REVERTED : false,
      merges: mergesFile ? read(mergesFile) : undefined,
      light: lightOf(process.env.POWER, read), power: powerFilesOf(process.env.POWER, read),
      ready: readyOf(pull, eventsOf(process.env.EVENTS, ANSWER)),
      copy: copyHeld(".") }); // (the copy at the path the default branch's manifest names, checked out here, none in the core's own repository, as code-review-wait.mjs reads it)
  // (CODE: the file code-review-wait.mjs printed into, where the workflow ran it; missing, empty or not JSON, it is
  // read as not worked out, which waits)
  const code = (() => {
    if (!process.env.CODE) return undefined;
    try { return JSON.parse(readOwn(process.env.CODE, { root: path.dirname(process.env.CODE) })); } catch { return null; }
  })();
  const folded = withCode(verdict, code, typeof pull?.head?.sha === "string" && SHA.test(pull.head.sha) && process.env.PURE === pull.head.sha);
  console.log(JSON.stringify(folded === undefined ? {} : { sha: folded.sha, status: status(folded, process.env.ADVISORY !== "false", process.env.RUN_URL), ...(folded.warning ? { warning: folded.warning } : {}) }));
}
