// The marks reviews leave, as a check reads them (#551), for every project that takes the core:
//   - What a posted review declares (tasks/reviews.md, point 3): of the comments that open "Security review:", "Code
//     review:" or "Design check:" from an account whose review counts (`whose`, review-writers.mjs's counted: the
//     repository's owner, an account the project names, or a person the host's rights let write, never GitHub's
//     association alone, which in an organisation a member who may only read also has), posted on or after MARKS_SINCE, the newest of
//     each kind declares its blocking findings and its other findings on lines of their own, as review-record.mjs,
//     beside this file, reads them (blockingOf, otherOf), and, posted on or after SCORE_SINCE, its score on a line
//     of its own (scoreOf; roles/shared/review-guidelines.md, "Every reviewer"; #710), save from ROUTINE_SINCE on a
//     routine pull request, each of its posted code reviews saying "Stance: regular." (#2043, point 2), and, of a code review posted on
//     or after STANCE_SINCE, its stance on a line of its own, "Stance: adversarial." or "Stance: regular." (stanceOf;
//     the guidelines' "Its stance is its brief's"), and, of a code review posted on or after JOBS_SINCE, a line "Job:"
//     naming one of the four jobs for each finding it declares (unjobbed; the guidelines' "A reviewer does four jobs";
//     #2554); a note that none is needed declares nothing, and Codex's app,
//     which posts in its own form under an account of its own, is not read here. Where that newest declares blocking
//     findings, or was edited since it was posted, the status waits until a new review of the push declares none
//     (blocksWait).
//   - The design check (tasks/reviews.md, point 4): in the core's own repository, a pull request that changes a file
//     under floor/, roles/, tasks/ or tools/ (its *design-checked PRs*) has a "Design check:" from such an account,
//     as first posted, naming by its whole SHA the head or a commit that only updates from main follow; one opened
//     before MARKS_SINCE is not asked. In a project, which pull requests are design-checked is its manifest's slot,
//     none by default, which no check reads without guessing, so none is asked.
//   - A late review (tasks/reviews.md, "A late review is still read"): of Codex's findings in the last week (inline,
//     with a priority badge), those made after their pull request merged with no reply, which the scheduled look lists
//     (look.mjs, beside this file); a posted review's findings, written in its comment's text, are no check's to read.
// The first two are read by code-review-wait.mjs, beside this file, into the code-review status, and the newest
// security review's blocking count by security-review.mjs into its own. What a review says,
// and whether its counts are true, stay the reviewer's, and so do whether a stance declared is the one its brief gave
// and whether a finding's job is the right one.
// Node's own modules only.
import { blockingOf, codexFind, jobsIn, otherOf, postedKind, scoreOf, stanceOf } from "./review-record.mjs";
import { named } from "./review-stands.mjs";
import { WRITERS, asPosted, unreadBy } from "./review-writers.mjs";
import { RIGHTS_UNREAD } from "./review-status.mjs";
import { own } from "./own-mend.mjs";

// The day from which a posted review is asked its lines, and a pull request opened then its design check.
export const MARKS_SINCE = "2026-11-18T00:00:00Z";
// The day from which a posted review is asked its score too (#710): reviews posted before it was asked are not held.
export const SCORE_SINCE = "2026-11-20T00:00:00Z";
// The day from which a review posted on a routine pull request, one with a posted code review and each saying
// "Stance: regular.", is asked no score (tasks/reviews.md, "A routine pull request's reviews leave the score out, on
// trial"; #2043, point 2): a trial, ended or made the rule at the pruning after twenty such have merged.
export const ROUTINE_SINCE = "2026-12-05T00:00:00Z";
// The day from which a posted code review is asked its stance as a check reads it (#1118, the sweep's eighth batch):
// reviews posted before the check came are not held.
export const STANCE_SINCE = "2026-11-30T00:00:00Z";
// What the code-review status says where the newest posted code review declares no stance, its mend within GitHub's
// 140 characters with "Advisory: " or "Waiting: " before it.
export const UNSTANCED = own`Code review declares no stance. Mend: repost it with a line "Stance: regular." or "Stance: adversarial."`;
// The day from which a posted code review is asked a line "Job:" for each finding it declares (the guidelines' "A
// reviewer does four jobs"; #2554): reviews posted before the check came are not held.
export const JOBS_SINCE = "2026-12-12T00:00:00Z";
// What the code-review status says where it holds too few, its mend within GitHub's 140 characters as UNSTANCED's.
export const UNJOBBED = own`Code review's findings lack Job lines. Mend: repost, each finding ending "Job: asked", unforeseen, unchecked rule or next check`;
// The folders whose change makes a pull request of the core's design-checked (AGENTS.md's slot *design-checked PRs*).
export const DESIGNED = /^(?:floor|roles|tasks|tools|kinds|setup\/rules)\//u;
const KINDS = { security: "Security review", code: "Code review", design: "Design check" };
// A posted review's form, as review-status.mjs's form() writes it with the score's line after (#710), for each kind:
// each mend that names it says it whole within GitHub's 140 characters, the situation before it worded short to leave
// it room; the code-review status's own mends name it too (code-review-wait.mjs). (The security-review status's own
// mends, worded to that limit already, name the form without the score: a review posted by one of them is asked its
// score here.)
export const formOf = kind => `${kind}: <whole SHA>⏎Blocking findings: N.⏎Other findings: M.⏎Score: S of 10.`;
const counts = (c, whose) => typeof whose === "function" && whose(c?.user) === true;

// Of the posted reviews among `comments` (an issue's, as GitHub's API gives them) by an account whose review counts
// (`whose`, a function of a comment's user), posted on or after `since`, the kinds whose newest declares no line of
// its blocking findings or of its other findings, or, posted on or after `scored`, of its score: ["Code review", ...].
// A review posted on or after `routine` is asked no score where the pull request is routine: it has such a posted code
// review, and each says "Stance: regular." (one adversarial, or one whose stance cannot be read, makes it none).
export function undeclared(comments, whose, since = MARKS_SINCE, scored = SCORE_SINCE, routine = ROUTINE_SINCE) {
  return missingLines([...newestOf(comments, whose, since)], comments, whose, since, scored, routine);
}

// A selected earlier verdict must meet the same declaration rules as the newest.
// Determine the routine exception once against the whole PR, including earlier stances.
export function declaredSelection(selected, comments, whose) {
  const entries = selected.map(c => [postedKind(c.body), c]);
  return !missingLines(entries, comments, whose, MARKS_SINCE, SCORE_SINCE, ROUTINE_SINCE).length
    && selected.every(c => !unjobbed([c], whose));
}
function missingLines(entries, comments, whose, since, scored, routine) {
  const codes = postedOf(comments, whose, since).filter(c => postedKind(c.body) === "code");
  const regular = codes.length > 0 && codes.every(c => stanceOf(c.body) === "regular");
  const scoreAsked = c => String(c.created_at) >= scored && !(regular && String(c.created_at) >= routine);
  return entries.filter(([, c]) => blockingOf(c.body) === null || otherOf(c.body) === null || (scoreAsked(c) && scoreOf(c.body) === null)).map(([kind]) => KINDS[kind]);
}

// Whether the newest posted code review among `comments` by an account whose review counts (`whose`), posted on or
// after `since`, declares no stance, or two that disagree (stanceOf null): the guidelines' "Its stance is its brief's",
// "a posted code review says "Stance: adversarial." or "Stance: regular." on a line of its own".
export const unstanced = (comments, whose, since = STANCE_SINCE) => {
  const code = newestOf(comments, whose, since).get("code");
  return code !== undefined && stanceOf(code.body) === null;
};

// Whether the newest posted code review among `comments` by an account whose review counts (`whose`), posted on or
// after `since`, holds fewer lines "Job:" naming one of the four jobs (jobsIn, review-comments.mjs, which reads no
// quoted or fenced line) than the blocking and other findings it declares: the guidelines' "Each finding ends with a
// line `Job:`". One whose counts cannot be read is undeclared's to name. Left to reviews: whether a finding's job is
// the right one, and whether the reviewer looked for all four.
export const unjobbed = (comments, whose, since = JOBS_SINCE) => {
  const code = newestOf(comments, whose, since).get("code");
  const n = code === undefined ? null : [blockingOf(code.body), otherOf(code.body)];
  return n !== null && !n.includes(null) && jobsIn(code.body).filter(j => j.job).length < n[0] + n[1];
};

// Of the posted reviews among `comments` by an account whose review counts (`whose`), posted on or after `since`, the
// newest of each kind: a Map of the kind ("security", "code", "design") to its comment.
// The posted reviews among `comments` by an account whose review counts, posted on or after `since`, in order.
const postedOf = (comments, whose, since) => (Array.isArray(comments) ? comments : [])
  .filter(c => KINDS[postedKind(c?.body)] && counts(c, whose) && String(c.created_at ?? "") >= since);
function newestOf(comments, whose, since) {
  const newest = new Map();
  for (const c of postedOf(comments, whose, since)) {
    const kind = postedKind(c.body);
    if (!newest.has(kind) || String(c.created_at) >= String(newest.get(kind).created_at)) newest.set(kind, c);
  }
  return newest;
}

// What a status waits on where a posted review of a kind (of `kinds`, by an account whose review counts, posted on or
// after `since`) declares blocking findings, or its count cannot be read as posted: edited since it was posted (where
// the pull request is held, `bound`: of one from before the check an edited review counts, as security-review.mjs
// counts one), or no one count declared; a line with its mend, or null where none does. Such a review stays open until
// a review of its kind posted after it, as posted and declaring none, names each commit it names or one after it on the
// pull request's line (`commits`, the pull request's, as GitHub's API gives them), as a fix's review does; one that
// names no commit of the pull request's, only one that names a commit of `stands` (the head and the commits only
// updates from main follow, review-stands.mjs's standsFrom). Never settles it: a review of an earlier commit, of none
// named or of another pull request. Given no list of the commits (a workflow older than this script), any review
// posted after it that declares none settles it. The security-review status reads it too (security-review.mjs), so that
// neither passes while a review it reads says something blocks that no later review settled.
export const BLOCKS = own`a posted review declares blocking findings. Mend: fix them and have the reviewer post a new review of the push`;
export function blocksWait(comments, whose, { kinds = Object.keys(KINDS), bound = true, stands, commits, since = MARKS_SINCE, unread = undefined, order = comments } = {}) {
  const posted = (Array.isArray(comments) ? comments : []).filter(c => counts(c, whose) && String(c?.created_at ?? "") >= since);
  const settles = settlerOf(commits, stands);
  for (const kind of kinds) {
    const open = openOf(byPost(posted.filter(c => postedKind(c?.body) === kind)), KINDS[kind], bound, settles);
    if (open.length) {
      if (bound && unread && open.every(o => o.missing) && replacesMissing(open, kind, unread(), order, settles)) return RIGHTS_UNREAD;
      return open.at(-1).why;
    }
  }
  return null;
}
// the reviews of one kind in the order posted; of two posted at one time, the later in the list as the newer
const byPost = list => list.map((c, i) => [c, i]).sort(([a, i], [b, j]) => (String(a.created_at) < String(b.created_at) ? -1 : String(a.created_at) > String(b.created_at) ? 1 : i - j)).map(([c]) => c);
// A replacement must follow the newest open post, even when their timestamps tie.
// The security reader's counted list alone has lost the position of the unread post.
function replacesMissing(open, kind, unread, order, settles) {
  const last = open.at(-1).c, candidates = new Set(unread.filter(c => postedKind(c.body) === kind));
  const posts = byPost(order.filter(c => c === last || candidates.has(c)));
  return posts.slice(posts.indexOf(last) + 1).some(c => open.every(o => settles(c, o.c)));
}
// of reviews of one kind (`name`) in the order posted, those still open, each with what its status says: one that blocks,
// declares no one count or was edited, settled by none posted after it that declares none (`settles`)
function openOf(ofKind, name, bound, settles) {
  let open = [];
  for (const c of ofKind) {
    const edited = bound && !asPosted(c), n = blockingOf(c.body);
    if (!edited && n === 0) open = open.filter(o => !settles(c, o.c));
    else open.push({ c, missing: !edited && n === null, why: edited ? own`a ${name} was edited after it was posted. Mend: post it again as a new comment` : n === null ? own`${name} lacks lines. Mend: repost: ${formOf(name)}` : BLOCKS });
  }
  return open;
}
// whether a later review settles an open one: it names, for each commit of the pull request's the open one names, that
// commit or one after it on the pull request's line (`commits`), or, where the open one names none of the pull
// request's, a commit of `stands`; any does given no list of the commits. Each names a commit on its first line alone,
// as its form writes it and review-stands.mjs's named reads it: a commit named further down, as a diff's base, is none it read.
function settlerOf(commits, stands) {
  if (commits === undefined) return () => true;
  const parents = new Map((Array.isArray(commits) ? commits : []).filter(c => typeof c?.sha === "string").map(c => [c.sha.toLowerCase(), Array.isArray(c.parents) ? c.parents.map(p => String(p?.sha ?? "").toLowerCase()) : []]));
  const mine = c => named(c.body).filter(sha => parents.has(sha));
  // (whether `at` is `from` or follows it: `from` reached from `at` by parents among the pull request's commits)
  const follows = (at, from) => {
    const seen = new Set(), todo = [at];
    while (todo.length) { const sha = todo.pop(); if (sha === from) return true; if (!seen.has(sha) && parents.has(sha)) { seen.add(sha); todo.push(...parents.get(sha)); } }
    return false;
  };
  return (later, open) => {
    const was = mine(open);
    return was.length === 0 ? named(later.body).some(sha => stands?.has(sha)) : was.every(w => mine(later).some(a => follows(a, w)));
  };
}

// Whether a pull request of the core's (`core`: its base is the core's own repository) asks the design check: opened on
// or after `since`, and changing a file under DESIGNED, by its name now or before (`files`, as GitHub's API gives them).
export const designAsked = (pull, files, core, since = MARKS_SINCE) => core && String(pull?.created_at ?? "") >= since
  && files.some(f => [f?.filename, f?.previous_filename].some(n => typeof n === "string" && DESIGNED.test(n)));

// Whether a "Design check:" from an account whose review counts (`whose`), as first posted, names on its first line, as
// its form writes the commit it read, a commit of `chain` (the head and the commits that only updates from main follow,
// as review-stands.mjs's standsFrom gives them), or, declaring no blocking finding, one of `carried` (those the pull
// request's own fixes follow too, #1134, point 1).
export const designed = (comments, whose, chain, carried = chain) => comments.some(c => postedKind(c?.body) === "design" && counts(c, whose) && asPosted(c)
  && named(c.body).some(sha => chain.has(sha) || (carried.has(sha) && blockingOf(c.body) === 0)));

// Only for explaining a wait (#2510). A post must stand for this head and be a review as first posted.
export function unreadFor(pull, comments, pattern, more, stands) {
  return unreadBy(pull, comments, pattern, more.reviewers, more.rights).filter(c =>
    asPosted(c) && KINDS[postedKind(c.body)] && named(c.body).some(stands)
    && (String(c.created_at) < MARKS_SINCE || blockingOf(c.body) === 0));
}

// Consider naming one account at a time. A different unread writer's incomplete
// review cannot disqualify it. The original comments and actual rights stay intact.
export const unreadPosters = posts => [...new Set(posts.map(c => c.user.login.toLowerCase()))];

// What the marks make a pull request wait on, a line with its mend, or null where they are kept.
// (the first kind missing is named, so that its form fits; once it is posted again, the next is named)
export function marksWait(given) {
  const why = marksOf(given);
  const { comments: list, whose, bound, chain, commits } = given;
  if (!why) return blocksWait(list, whose, { bound, unread: given.unread, stands: chain, commits: chain === undefined ? undefined : commits });
  if (!given.unread || !bound) return why;
  const lost = unreadPosters(given.unread()).some(login => marksOf({
    ...given, whose: user => whose(user) || (typeof user?.login === "string" && user.login.toLowerCase() === login),
  }) === null);
  return lost ? RIGHTS_UNREAD : why;
}
function marksOf({ integrated = false, pull, comments, files, chain, carried, whose, core }) {
  const missing = undeclared(comments, whose);
  if (missing.length) return own`${missing[0]} lacks lines. Mend: repost: ${formOf(missing[0])}`;
  if (unstanced(comments, whose)) return UNSTANCED;
  if (unjobbed(comments, whose)) return UNJOBBED;
  // The combined record requires its own Design line. A separate duty still holds on dissent.
  if (!integrated && files !== undefined && chain !== undefined && designAsked(pull, files, core) && !designed(comments, whose, chain, carried ?? chain)) return own`no design check. Mend: new comment opens: ${formOf(KINDS.design)}`;
  return null;
}

// The pull request a review comment stands on, by its number, from GitHub's API's pull_request_url.
export const pullOf = c => Number(/\/pulls\/(\d+)$/u.exec(String(c?.pull_request_url ?? ""))?.[1]);

// The late findings (tasks/reviews.md, "A late review is still read"): of `inline` (review comments, any pull
// request's, as GitHub's API gives them), Codex's findings made on or after `since` and after their pull request merged
// (`merged`, a Map of the pull request's number to when it merged), with no reply from an account the host lets write
// (`writers`, the logins in lower case that review-writers.mjs's writersOf reads from the host's rights: another
// account's reply is data, floor rule 4, and in an organisation a member or collaborator may only read):
// [{ pull, url, review, at }]. (A finding Codex posts as an issue comment is not read: an issue comment has no reply
// GitHub ties to it, so whether it was answered could only be guessed.)
export function lateOf(inline, merged, since = "", writers = new Set()) {
  const answered = new Set(inline.filter(c => c?.user?.type === "User" && typeof c.user.login === "string" && writers.has(c.user.login.toLowerCase())).map(c => c?.in_reply_to_id).filter(id => id !== undefined && id !== null));
  return inline.flatMap(c => {
    const find = codexFind(c), pull = pullOf(c), at = merged.get(pull), made = String(c?.created_at ?? "");
    return find && at && made >= since && made > at && !answered.has(c.id) ? [{ pull, url: String(c.html_url ?? ""), review: find.review, at: made }] : [];
  });
}

// The logins whose rights lateOf needs: of `inline`, the people (accounts of type User, with a login in GitHub's own
// form, so that it can stand in a request's route) whose association GitHub gives as one that may write (WRITERS) and
// who replied to one of the selected findings of Codex's, in lower case.
export function repliersOf(inline, findings = inline.filter(c => codexFind(c))) {
  const finds = new Set(findings.map(c => c.id));
  return [...new Set(inline.filter(c => finds.has(c?.in_reply_to_id) && c?.user?.type === "User" && typeof c.user.login === "string" && /^[a-z\d](?:[a-z\d-]{0,38})$/iu.test(c.user.login) && WRITERS.includes(c.author_association)).map(c => c.user.login.toLowerCase()))];
}

// The body of the look's issue for them, or null where none stands.
export const lateBody = late => (late.length ? `Findings of a reviewer the project asks, made after their pull request merged, with no reply (tasks/reviews.md, "A late review is still read"). A session answers each as point 5 of that file says: what holds is a bug, filed and fixed (a weakness: floor rule 9, never described in public), and its reply on the finding says what was done.\n\n${late.map(l => (l.review === "security" ? `- #${l.pull}, a finding of Codex's security review, ${l.at.slice(0, 10)}: read it on the pull request; nothing of it is written here (floor rule 9)` : `- #${l.pull}, Codex's code review, ${l.at.slice(0, 10)}: ${l.url}`)).join("\n")}` : null);
