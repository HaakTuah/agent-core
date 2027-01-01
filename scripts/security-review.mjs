#!/usr/bin/env node
// Report protection coverage for this revision. The workflow runs the installed
// reader on the default branch and supplies its SHA (REVIEW_BASE). One combined
// review covers ordinary work. Material effects also need a focused answer
// (tasks/reviews.md, review-assessment.mjs). A separate start or finding still
// binds. Policy and counts for a project retaining pairs: review-every.mjs,
// review-two.mjs. No count proves a session's independence, qualifications,
// observations or what its checks actually ran.
//
// Only original posts from counted accounts stand (review-writers.mjs). The
// paired policy accepts GitHub's authenticated hosted summary or additional
// posted reviews. A replacement follows the latest ready mark and a running
// review's wait. A posted resolution of a hosted finding must follow both
// the finding and the last summary edit. Carry over updates and light commits
// needs the workflow's own proofs (review-stands.mjs). Queue-only, pure sync
// and pure revert use floor rule 8. Rule 17 never replaces a combined review.
//
// Last line: yes where required. Projects may run it as advice. The core checks
// both statuses by procedure. Advisory reports the same wait with a green state.
// Done: the applicable reviews stand, with no blocking security finding left
// open, and code-review agrees on the revision and evidence (withCode, #1339).
// Core record hold (#3193, core-changes/hosts.md): --trial-path main head
// before submission, --trial-merge main head result before merge (full IDs).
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
import { SHA, completedOn, forTheHead, named, since, standsFrom } from "./review-stands.mjs";
import { floorTwo, lightOf, powerFilesOf, queueOnly } from "./review-two.mjs";
import { direct, everyAsked, impactOf, incomplete, policyOf } from "./review-every.mjs";
import { CHECKS, HIDDEN, mendsFor, RIGHTS_UNREAD, status, withCode } from "./review-status.mjs";
import { blocksWait, unreadFor } from "./review-marks.mjs";
import { postedKind } from "./review-comments.mjs";
import { PASSED } from "./pure-revert.mjs";
import { reportRules } from "./guards.mjs";
import { own } from "./own-mend.mjs";
import { trialPath, trialStatus } from "./review-trial.mjs";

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
const readyPull = pull => pull?.state === "open" && pull.draft === false && typeof pull.head?.sha === "string" && SHA.test(pull.head.sha);
export function judge(pull, comments, reviewComments, commits, files, bound = true, more = {}) {
  if (!readyPull(pull)) return undefined;
  ({ more, bound } = binding(pull, more, bound));
  const sha = pull.head.sha;
  const list = flat(comments);
  const { all, edited, theirs } = postedBy(pull, list, bound, more.reviewers, more.rights);
  const read = codex(list), review = read.review, warning = read.unread ? UNREAD : undefined;
  // (while Codex's own runs, only a review posted after it began counts, and of review-every.mjs's count one in its
  // place only past point 3's wait, which floor rule 3's two do not ask; a begin time that cannot be read is taken as
  // the newest, so nothing is posted after it)
  const { running, posted, inPlace } = sinceBegun(all, review, read.began, WAIT.security, Date.parse(pull.created_at));
  const changed = Number.isFinite(read.changed) ? read.changed : Infinity;
  const { chain, stand, namesHead, forHead, cut, lightly } = forTheHead(pull, commits, sha, more.merges, posted, more.light);
  // (a posted review stands in for Codex's only where it came after the pull request was last marked ready: #2497)
  const late = afterReady(more.ready);
  const lost = lostReview(pull, list, more, sha, late);
  const unread = () => unreadFor(pull, list, POSTED, more, stand);
  const extra = () => sinceBegun(unread(), review, read.began, WAIT.security, Date.parse(pull.created_at));
  // (a pull request proved queue-only by its caller, #750, counts as one only where its files show the one Markdown file)
  const queue = more.queue === true && queueOnly(pull, files, more.copy), pure = more.pure === true || queue;
  const integrated = !pure && direct(pull, more);
  let verdict = judgeWith({ sha, integrated, list, posted: posted.filter(late), drafted: posted.some((comment) => !late(comment)), forHead: forHead.filter(late), settles: forHead, ever: posted, stand, chain, lightly, bind: chain !== undefined, review, pull, reviewComments, commits, changed, bound, pure, queue, reverted: more.pure === true && more.reverted ? more.reverted : false, cut, merges: more.merges, mends: mendsFor(read), lost, unread, late });
  verdict = begunAfter(verdict, { sha, running, all, posted, bound });
  if (integrated) {
    verdict = combined(verdict, { pull, list, files, more, read, reviewComments, lost, running, forHead, inPlace });
  } else {
    const codexDone = completedOn(review, chain, at => noneOpen(review) && stand(at));
    verdict = floorTwo(verdict, { extra, afterReady: late, sha, pull, files, notes: posted, posted: forHead, late: forHead.filter(late), waited: inPlace.filter(late), codexDone, running, bound, pure, copy: more.copy, power: more.power, every: pairedCount(pull, commits, files, sha, more.merges) });
  }
  if (edited && !verdict.done && editedForHead(all, theirs, namesHead)) verdict = { ...verdict, why: EDITED };
  verdict = declaredClear(verdict, { sha, list, theirs, bound, unread, stands: chain, commits: chain === undefined ? undefined : flat(commits) });
  return warning ? { ...verdict, warning } : verdict;
}
// All open PRs under the active policy use the checks on the default branch.
const binding = (pull, more, bound) => direct(pull, more)
  ? { more: { ...more, merges: more.merges ?? [], light: more.power instanceof Set ? more.light : undefined }, bound: true } : { more, bound };

// A current combined primary can replace a timed-out supplement after its wait.
// It cannot settle a security finding in lieu of the answer to that finding.
function covered({ pull, more, read, forHead, inPlace, running }, primary, found) {
  const review = read.review;
  const eligible = forHead.filter(c => postedKind(c.body) === "security"
    && (!running || (inPlace.includes(c) && afterReady(more.ready)(c))));
  if (review?.has_unresolved_findings === true || (running && found !== -Infinity)) {
    const after = Math.max(found, read.changed);
    return eligible.some(c => named(c.body).includes(pull.head.sha) && Date.parse(c.created_at) > after);
  }
  return !running || eligible.length > 0
    || sinceBegun([primary], review, read.began, WAIT.security, Date.parse(pull.created_at)).inPlace.length > 0;
}

// Keep open findings, unknown outcomes and unread rights. Clear history gives
// no credit and creates no new duty. declaredClear still checks separate dissent.
function combined(verdict, given) {
  const { pull, list, files, more, read, reviewComments, lost, running } = given;
  const { sha } = verdict, found = latestFinding(list, reviewComments);
  if (read.unread || (!read.review?.status && found !== -Infinity))
    return { sha, done: false, why: own`hosted review unresolved. Mend: verify its outcome and answer any findings` };
  if (!verdict.done && (lost || (read.review?.status === "completed" && !noneOpen(read.review)))) return verdict;
  const duties = impactOf(pull, list, flat(files), more.checkout, more);
  if (!duties) return { sha, done: false, why: list.length || more.mode === null ? incomplete
    : own`no security review has run yet. Mend: post the combined Code review covering applicable protections` };
  if (!covered(given, duties.selected[0], found))
    return { sha, done: false, why: running ? own`security review running. Mend: wait for it or use the timed fallback and settle any findings` : HIDDEN };
  return { sha, done: true, impact: duties.impact, why: "combined review covers protections on this revision" };
}

// Both statuses keep the older count in paired mode only: opened from its day, its commits and files given (a
// caller older than the count gives neither, and is held as before), and not Dependabot's own (#2581)
export const pairedCount = (pull, commits, files, sha, merges) => everyAsked(pull) && commits !== undefined && files !== undefined && !dependabots(pull, flat(commits), sha, merges);
// Explain an edit when nothing counts or only edited reviews name a commit that stands for the head.
// Include counted reviews posted before a running review began, so its wait keeps its own reason (#2298).
function editedForHead(all, theirs, namesHead) {
  return all.length === 0 || (!all.some(namesHead) && theirs.some(namesHead));
}
// a status that would pass waits where a posted security review that would count declares blocking findings, declares
// no one count, or was edited since it was posted, and no later one of the commit it names or a later one declares none
// (blocksWait, review-marks.mjs: `stands`, the head and the commits only updates from main follow; `commits`, the pull
// request's), whatever else passed
function declaredClear(verdict, { sha, list, theirs, bound, unread, stands, commits }) {
  const why = verdict.done ? blocksWait(theirs, () => true, { kinds: ["security"], bound, stands, commits, unread, order: list }) : null;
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
const latestFinding = (list, reviewComments) => newest([...list, ...flat(reviewComments)]
  .filter(c => codexs(c) && FINDING.test(c.body)).map(c => Date.parse(c.created_at) || Infinity));
// a finding of it is marked open: only a review posted after its newest finding, and its summary's last change,
// settles it, and one that names the head (or a commit only updates from main follow); a check of the fix, which
// stands in for no review of Codex's, counts posted on the draft too (`settles`, `ever`: every one, #2497)
function codexFound({ sha, integrated, short, list, reviewComments, settles, ever: posted, changed, bound, hold, unread }, on) {
  const found = latestFinding(list, reviewComments);
  const last = newest(settles.map((comment) => Date.parse(comment.created_at) || -Infinity));
  const ever = newest(posted.map((comment) => Date.parse(comment.created_at) || -Infinity));
  // Keep the finding visible. An answer on the draft can settle it too, but only after both times.
  // Like covered(), a combined resolution must name this exact head.
  const answer = why => unread().some(c => (!integrated || named(c.body).includes(sha)) && Date.parse(c.created_at) > Math.max(changed, found))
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

function codexNotRun({ sha, integrated, short, review, pure, queue, reverted, forHead, postedWhy, pull, commits, posted, drafted, cut, merges, hold, notGits, mends, lost }) {
  // a pure sync, as pure-sync.mjs proved it, needs no review where none has begun by itself (floor rule 8): one that
  // has, Codex's running, is waited for as above
  if (pure && !(review !== null && typeof review === "object" && RUNNING.includes(review.status))) return { sha, done: true, why: pureWhy(queue, reverted) };
  if (forHead.length > 0) return { sha, done: true, why: postedWhy };
  // Only the earlier paired check credits bot provenance here (rule 17).
  const all = flat(commits);
  if (!integrated && dependabots(pull, all, sha, merges) && typeof review?.status !== "string") return { sha, done: true, why: "Dependabot's own, which floor rule 17 holds" };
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
// Dependabot's, the head among them; both statuses use this proof for pairedCount (#2581)
const its = (commit) => commit.author?.login === DEPENDABOT && commit.author.type === "Bot" && commit.committer?.login === "web-flow" && commit.commit?.verification?.verified === true;
const hosts = (commit, proved) => proved.has(commit.sha) && Array.isArray(commit.parents) && commit.parents.length === 2 && commit.committer?.login === "web-flow" && commit.commit?.verification?.verified === true;
export const dependabots = (pull, all, sha, merges) => {
  const proved = new Set(Array.isArray(merges) ? merges : []);
  return pull.user?.login === DEPENDABOT && pull.user.type === "Bot" && typeof pull.head.repo?.full_name === "string" && pull.head.repo.full_name === pull.base?.repo?.full_name
    && all.some(its) && all.every((commit) => its(commit) || hosts(commit, proved)) && all.some((commit) => commit.sha === sha);
};

if (guard(import.meta.url)) {
  const [pullFile, commentsFile, reviewCommentsFile, commitsFile, filesFile, mergesFile] = process.argv.slice(2);
  const merge = pullFile === "--trial-merge";
  if (merge || pullFile === "--trial-path") {
    const stop = trialPath(process.argv.slice(3), merge);
    if (stop) console.error("FAIL " + stop);
    else console.log(merge ? "Proposal and result show no record change. No release authority granted."
      : "Proposal shows no record change. Check the result with --trial-merge before merging. No release authority granted.");
    process.exit(stop ? 1 : 0);
  }
  if (!pullFile || !commentsFile) {
    reportRules([]);
    console.error("usage: node scripts/security-review.mjs <the pull request, as JSON> <its comments, as JSON> [<its review comments, as JSON> [<its commits, as JSON> [<its files, as JSON> [<the merges clean-merges.mjs proved, as JSON>]]]]");
    process.exit(2);
  }
  // The workflow saves API responses and generates local evidence. Read each file within its own folder and bound.
  // (256 MB: every page of comments, which other accounts can add to, fits well within it)
  const ANSWER = 256 * MIB;
  const read = (file, source) => {
    try { return JSON.parse(readOwn(file, { root: path.dirname(file), bound: ANSWER })); }
    catch (e) {
      reportRules([]);
      if (e.code === "ENOTOWN") {
        console.error(own`FAIL: scripts/security-review.mjs did not read ${file}: it needs a readable regular file inside its folder, at most 256 MiB. Mend: pass a readable regular JSON file within that limit and run the check again`);
      } else {
        const failure = `FAIL: scripts/security-review.mjs could not read ${file} as JSON (${e.code ?? e.name}).`;
        if (source === "merges") console.error(own`${failure} Mend: regenerate the merge proof with clean-merges.mjs as in security-review.yml and run the check again`);
        else if (source === "rights") console.error(own`${failure} Mend: rebuild the rights list from collaborator permissions as in security-review.yml and run the check again`);
        else if (source === "power") console.error(own`${failure} Mend: regenerate the power report with power.mjs as in security-review.yml and run the check again`);
        else console.error(own`${failure} Mend: save the complete GitHub API response as a regular JSON file, as in security-review.yml, and run the check again`);
      }
      process.exit(1);
    }
  };
  const readPower = file => read(file, "power");
  // (PURE: the head's whole SHA, where pure-sync.mjs or pure-revert.mjs, run by the workflow from the default branch's
  // copy, proved it; REVERTED: the merge it undoes, by its whole SHA, where it was pure-revert.mjs, which the reason given
// names)
  const pull = read(pullFile);
  const policy = { mode: policyOf(), checkout: process.env.REVIEW_BASE };
  const pure = typeof pull?.head?.sha === "string" && SHA.test(pull.head.sha) && process.env.PURE === pull.head.sha;
  const files = filesFile ? read(filesFile) : undefined;
  const verdict = judge(pull, read(commentsFile), reviewCommentsFile ? read(reviewCommentsFile) : [], commitsFile ? read(commitsFile) : undefined, files, boundOf(process.env.BOUND, pull, process.env.SINCE),
    { ...policy, reviewers: reviewersOf(process.env.REVIEWERS), rights: process.env.RIGHTS ? read(process.env.RIGHTS, "rights") : undefined, pure,
      queue: typeof pull?.head?.sha === "string" && SHA.test(pull.head.sha) && process.env.QUEUE === pull.head.sha, reverted: SHA.test(process.env.REVERTED ?? "") ? process.env.REVERTED : false,
      merges: mergesFile ? read(mergesFile, "merges") : undefined,
      light: lightOf(process.env.POWER, readPower), power: powerFilesOf(process.env.POWER, readPower),
      ready: readyOf(pull, eventsOf(process.env.EVENTS, ANSWER)),
      copy: copyHeld(".") }); // (the copy at the path the default branch's manifest names, checked out here, none in the core's own repository, as code-review-wait.mjs reads it)
  // (CODE: the file code-review-wait.mjs printed into, where the workflow ran it; missing, empty or not JSON, it is
  // read as not worked out, which waits)
  const code = (() => {
    if (!process.env.CODE) return undefined;
    try { return JSON.parse(readOwn(process.env.CODE, { root: path.dirname(process.env.CODE) })); } catch { return null; }
  })();
  // Under combined review both statuses receive the proof, so a code hold
  // still needs attention. Preserve older callers' pure-sync exception.
  const folded = withCode(verdict, code, pure && !direct(pull, policy));
  const stop = folded && trialStatus(pull, files, process.env);
  if (stop) Object.assign(folded, { done: false, why: stop });
  console.log(JSON.stringify(folded === undefined ? {} : { sha: folded.sha, status: status(folded, process.env.ADVISORY !== "false", process.env.RUN_URL), ...(folded.warning ? { warning: folded.warning } : {}) }));
}
