#!/usr/bin/env node
// Which updates from main of a pull request are the merges git makes (#323)? The review statuses
// (scripts/security-review.mjs and scripts/code-review-wait.mjs) let a review of an earlier commit stand for the head
// where only updates from main follow it, merges whose second parent is no commit of the pull request's; read by their
// parents alone, such a merge could carry a change of its own that no review saw. This proves, of each update from main
// among the pull request's commits (#2420; the statuses' walks choose which they pass), that git's own merge of its two parents (`git merge-tree --write-tree`, git 2.38 and later, the
// strategy GitHub's "Update branch" uses too) makes it without a conflict and writes the merge's own tree. A merge it
// cannot prove so (a conflict resolved by hand, a change of its own, parents other than GitHub says, an object
// missing, a git too old) is left out, and the statuses stop there: a review of that merge or of a later commit is
// then what stands. Run by the core's workflow security-review.yml from the default branch's copy, inside a clone of its
// own that holds the head's commits and checks nothing out, so that nothing of the pull request's runs; it reads git's
// objects and writes only the trees git's merge makes into that clone. It prints, as JSON, the SHAs of the merges proved
// ([] where none is). It proves a merge only where its second parent is the default branch's newest commit, which the
// workflow fetches into the clone and names, or one before it, so that nothing but the default branch enters a pull
// request under an earlier review (#1858, points 1 and 2): of any pull request, Dependabot's or anyone's, it proves none
// without that commit, so that a workflow that gives none, an older one or one whose step changed, fails closed.
// Git and Node's own modules only.
//
// Usage (in that clone):  node scripts/clean-merges.mjs <the pull request, as GitHub's API gives it> <its commits, the same>
//                           <the default branch's newest commit, as a whole SHA>
import path from "node:path";
import { listCutShort } from "./review-stands.mjs";
import { started } from "./started.mjs";
import { parseBounded } from "./guards.mjs";
import { MIB, readOwn } from "./own-read.mjs";
import { guardProcess } from "./revision.mjs";
import { gitExec } from "./git-entry.mjs";
guardProcess();

const SHA = /^[0-9a-f]{40}$/u;
const flat = (pages) => (Array.isArray(pages) ? pages.flat() : []).filter((entry) => entry !== null && typeof entry === "object");
const git = (args, cwd) => gitExec(args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 }).trim();

// whether git's merge of the commit's two parents, as the pull request's list gives them, is the commit's own tree, its
// second parent `onto`, the default branch's newest commit, or one before it
export function isGits(at, parents, cwd, onto) {
  if (![at, ...parents, onto].every((sha) => typeof sha === "string" && SHA.test(sha)) || parents.length !== 2) return false;
  try {
    // (its parents as git holds them, so that a list that names others proves nothing; a conflict exits 1, and throws)
    if (git(["show", "-s", "--format=%P", at], cwd) !== parents.join(" ")) return false;
    // (a second parent that is not the default branch's exits 1, and throws)
    git(["merge-base", "--is-ancestor", parents[1], onto], cwd);
    const made = git(["merge-tree", "--write-tree", "--no-messages", parents[0], parents[1]], cwd).split("\n")[0];
    return SHA.test(made) && made === git(["rev-parse", `${at}^{tree}`], cwd);
  } catch {
    return false;
  }
}

// the merges proved, of every update from main among the pull request's commits (a merge whose second parent is no
// commit of the pull request's), newest first: the statuses' own walks choose which they pass, across checked commits
// too, and stop at the first not proved (#2420); `onto` as isGits reads it, so that none is proved without it. A list
// GitHub cut short proves none, as standsFrom reads it
export function proved(pull, commits, cwd, onto) {
  const head = pull?.head?.sha;
  if (typeof head !== "string" || !SHA.test(head) || typeof onto !== "string" || !SHA.test(onto)) return [];
  const list = flat(commits);
  if (listCutShort(pull, list)) return [];
  const own = new Set(list.map((commit) => commit.sha));
  return list.filter((commit) => {
    const parents = commit.parents;
    return typeof commit.sha === "string" && Array.isArray(parents) && parents.length === 2 && !own.has(parents[1]?.sha)
      && isGits(commit.sha, parents.map((parent) => parent?.sha), cwd, onto);
  }).map((commit) => commit.sha).reverse();
}

if (started(import.meta.url)) {
  const [pullFile, commitsFile, onto] = process.argv.slice(2);
  if (!pullFile || !commitsFile || !onto) {
    console.error("usage: node scripts/clean-merges.mjs <the pull request, as JSON> <its commits, as JSON> <the default branch's newest commit>");
    process.exit(2);
  }
  // (each file the workflow wrote from the host's answers, read where it stands: within 64 mebibytes, since the commits
  // are every page of them, up to 250)
  const read = (file) => parseBounded(readOwn(file, { root: path.dirname(file), bound: 64 * MIB }));
  console.log(JSON.stringify(proved(read(pullFile), read(commitsFile), process.cwd(), onto)));
}
