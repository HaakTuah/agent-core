// What a review of one commit stands for (tasks/reviews.md, "What a posted review stands for"): the commits a comment
// names, the chain of commits a review stands for the head from (updates from main, proved merges, light commits),
// where that chain stops for want of proof, and how a status says what follows a review's commit. A part of the
// security-review check (security-review.mjs, beside this file) that one who changes it reads alone (#931);
// code-review-wait.mjs, clean-merges.mjs and review-rounds.mjs read it too. It reads; it writes nothing. Node's own
// modules.
// Last line: yes where the paired statuses are required.
// Done: a review counts only for the revisions it covers.
import { flat } from "./review-codex.mjs";
import { blockingOf, firstLine } from "./review-lines.mjs";

export const SHA = /^[0-9a-f]{40}$/u;
// Both paired counts use the same update chain and each duty's own clear-review carry.
// A caller without commits predates revision binding (forTheHead below).
export function completedOn(review, chain, carries) {
  if (review?.status !== "completed") return false;
  if (chain === undefined) return true;
  const at = review.commit_sha;
  return typeof at === "string" && SHA.test(at) && (chain.has(at) || carries(at));
}

// what follows a review's commit where it stands for the head, as a status says it: updates from main alone, or light
// commits too (#1134, point 1; tasks/reviews.md, "What a posted review stands for")
export const since = (chain, at) => (chain === undefined || chain.has(at) ? "updates from main" : "light commits or updates from main");
// the commits a review stands for the head from: the head, and each reached from it through updates from main alone,
// and, of a review that found nothing blocking, through the commits that touch nothing that runs with power too
// (#1134, point 1: `light`, as power.mjs reads them; a review with a blocking finding asks one of the fix, as before;
// given no list of the commits, a workflow older than this script, any review stands for it, as before)
export function forTheHead(pull, commits, sha, merges, posted, light) {
  const chain = commits === undefined ? undefined : standsFrom(pull, flat(commits), sha, merges);
  const carried = chain === undefined || light === undefined ? chain : standsFrom(pull, flat(commits), sha, merges, light);
  // (Codex's review is read at one only where it found nothing open: codexClear)
  const stand = (at) => chain === undefined || carried.has(at);
  const namesHead = comment => named(comment.body).some(at => chain === undefined || chain.has(at)
    || (carried.has(at) && blockingOf(comment.body) === 0));
  const forHead = chain === undefined ? posted : posted.filter(namesHead);
  // the merge from main where the chain stops for want of proof (#323): a review of it, or of a later commit, stands
  const cut = chain === undefined ? undefined : unproved(pull, flat(commits), sha, merges);
  // (whether every posted review that stands names only commits light commits follow, so that the status says so)
  const lightly = chain !== undefined && forHead.length > 0 && !forHead.some((comment) => named(comment.body).some((at) => chain.has(at)));
  return { chain, stand, namesHead, forHead, cut, lightly };
}
// the commits a comment names by their whole SHA, all forty characters (a shorter one can be made to match another),
// on its first line alone, as a posted review's form writes the commit it read (review-marks.mjs's formOf): a commit
// named further down, as a diff's base, is none it read
export const named = (body) => (typeof body === "string" ? firstLine(body).match(/(?<![0-9a-f])[0-9a-f]{40}(?![0-9a-f])/giu) ?? [] : []).map((at) => at.toLowerCase());
// whether the list of commits proves nothing (#2420): a count that is no whole number of at least none, or a list shorter
// than the pull request's count, which the host cut short; clean-merges.mjs reads it too
export const listCutShort = (pull, commits) => !Number.isInteger(pull.commits) || pull.commits < 0 || commits.length < pull.commits;
// the commits a review of which stands for the head (#99): the head, and each reached from it by first parents through
// merges whose second parent is no commit of the pull request's (updates from main, as GitHub's "Update branch" makes:
// nothing is reviewed twice, floor rule 8). Given the merges proved (clean-merges.mjs: each one's tree the merge git
// makes of its parents, #323), it goes past those alone, and a review of the merge where it stops, which saw that
// merge's own tree, still stands. Given `past` (a Set or an array of SHAs), it goes too past each commit of it whose one
// parent is a commit of the pull request's (#1134, point 1). A list GitHub cut short (250 commits) proves no update from
// main: the head alone then. scripts/code-review-wait.mjs and scripts/clean-merges.mjs read it too.
// For checked fixes, a barred ancestor ends reuse regardless of the kind of
// update. The caller judges findings on the head and their resolution separately.
export function standsFrom(pull, commits, head, merges, past, barred) {
  const chain = new Set([head]);
  if (listCutShort(pull, commits)) return chain;
  const proved = merges === undefined ? undefined : new Set(Array.isArray(merges) ? merges : []);
  const by = new Map(commits.filter((commit) => typeof commit.sha === "string").map((commit) => [commit.sha, commit]));
  const passes = new Set(Array.isArray(past) || past instanceof Set ? past : []);
  for (let at = before(head, by, passes, proved); at !== null && !chain.has(at) && chain.size <= by.size; at = before(at, by, passes, proved)) {
    if (barred?.has(at)) break;
    chain.add(at);
  }
  return chain;
}
// the commit a review of `at`'s carries back to, or null: the parent of a commit of `passes` whose one parent is the
// pull request's own, or the first parent of a merge from main, proved where `proved` is given
function before(at, by, passes, proved) {
  const parents = by.get(at)?.parents;
  if (!Array.isArray(parents) || parents.some((parent) => typeof parent?.sha !== "string")) return null;
  if (passes.has(at) && parents.length === 1 && by.has(parents[0].sha)) return parents[0].sha;
  if (parents.length !== 2 || by.has(parents[1].sha) || (proved !== undefined && !proved.has(at))) return null;
  return parents[0].sha;
}
// the update from main where the chain stops for want of proof (#323), or undefined where nothing stops it so: the
// last commit the chain reaches, where without the proof it reaches further
export function unproved(pull, commits, head, merges) {
  if (merges === undefined) return undefined;
  const chain = standsFrom(pull, commits, head, merges);
  return standsFrom(pull, commits, head).size > chain.size ? [...chain].at(-1) : undefined;
}
