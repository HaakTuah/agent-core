// The number of the pull request a commit of the default branch's first-parent line is the merge of, or null where it
// is none (#1927): what the readers of that line (core-cost.mjs, pruning-read.mjs) share, so that a form the host
// merges by is added in one place. A merge commit, of two parents, names it in its subject, "Merge pull request #N
// from ...", which the host writes; a squash commit's subject is its pull request's title, which anyone who opens one
// writes, so a title that reads as a merge's gives no number but its own last (#N). A squash commit, of one parent (or none: a count has no use for the difference, a reader that diffs against the
// parent asks for one itself), ends its subject with "(#N)", the last such number its own. `parents` is git's %P.
// Node's own modules only.
export function pullNumberOf(subject, parents) {
  const merge = parents.split(" ").length === 2 && /^Merge pull request #(\d+)/.exec(subject);
  if (merge) return Number(merge[1]);
  const squash = parents.split(" ").length === 1 && /\(#(\d+)\)$/.exec(subject);
  return squash ? Number(squash[1]) : null;
}
