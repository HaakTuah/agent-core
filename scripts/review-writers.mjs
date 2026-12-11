// Whose posted review the security-review check (security-review.mjs, beside this file) counts, and which comments
// are posted reviews: GitHub's word for who wrote a comment, a review's opening, a comment as first posted, the
// accounts named and those the host lets write. A part of the check that one who changes it reads alone (#931);
// code-review-wait.mjs, size.mjs and the scripts that read the host's rights read it too. It reads; it writes nothing.
// Node's own modules.
import { flat } from "./review-codex.mjs";

export const WRITERS = ["OWNER", "MEMBER", "COLLABORATOR"]; // GitHub's own word for who wrote a comment, not the comment's
export const POSTED = /^(?:\*\*)?Security review:/u;
// whether a comment stands as it was first posted: GitHub's two times for it the same, never edited since (a reaction
// changes neither)
export const asPosted = (comment) => typeof comment.created_at === "string" && comment.updated_at === comment.created_at;
// the posted reviews that count (all), whether one that would count was edited since it was posted (edited), and
// those that would count, edited or not (theirs), whose newest's blocking count the status reads
export function postedBy(pull, list, bound, reviewers, rights) {
  const whose = counted(pull, reviewers, writersOf(rights));
  const writers = list.filter((comment) => typeof comment.body === "string" && POSTED.test(comment.body) && WRITERS.includes(comment.author_association));
  // (a review counts only from an account counted, on every pull request; of one whose head does not hold this check
  // as the default branch does, which stood before it came, an edited one counts too: core-changes/projects.md, "Nothing locks a
  // project")
  const theirs = writers.filter((comment) => whose(comment.user));
  const all = bound ? theirs.filter(asPosted) : theirs;
  return { all, edited: all.length < theirs.length, theirs };
}

// whose posted review counts (#99): the repository's owner's, the accounts the project names (the workflow's input
// "reviewers"), and a person's account the host lets write (#412), each by its login in any case, as GitHub reads one;
// nobody else's, a member's or a collaborator's who may only read or triage neither, nor an app's. One login may post
// the builder's work and its review alike: that this tells no one apart stays with the reviews (#187)
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/u;
export const reviewersOf = (text) => (typeof text === "string" ? text.split(/[\s,]+/u) : []).filter((name) => LOGIN.test(name));
export function counted(pull, reviewers, writers) {
  const names = new Set([pull.base?.repo?.owner?.login, ...(Array.isArray(reviewers) ? reviewers : [])].filter((name) => typeof name === "string" && LOGIN.test(name)).map((name) => name.toLowerCase()));
  return (user) => typeof user?.login === "string" && (names.has(user.login.toLowerCase()) || (user.type === "User" && writers.has(user.login.toLowerCase())));
}
// the logins, in lower case, of the people the host lets write, from GitHub's answers on rights
// (repos/<owner>/<repo>/collaborators/<login>/permission), read strictly: a person's account (of type User, no app's),
// its role write, maintain or admin, and its permission the one GitHub gives that role (write, write, admin), and where
// the answer says whether it may push, true; anything else, a custom role among them, is read as no right to write
const ROLES = { write: "write", maintain: "write", admin: "admin" };
const writes = (answer) => answer !== null && typeof answer === "object" && typeof answer.role_name === "string" && Object.hasOwn(ROLES, answer.role_name) && answer.permission === ROLES[answer.role_name]
  && answer.user !== null && typeof answer.user === "object" && answer.user.type === "User" && typeof answer.user.login === "string" && LOGIN.test(answer.user.login) && !answer.user.login.endsWith("[bot]")
  && (answer.user.permissions === undefined || answer.user.permissions?.push === true);
export const writersOf = (rights) => new Set(flat(rights).filter(writes).map((answer) => answer.user.login.toLowerCase()));

// The posted reviews of `kind` (a pattern of a body's opening) that name no account counted only because the host's
// answer on their poster's rights is not among `rights` (#792): a person's account GitHub gives a say in the repository,
// not counted, with no answer read, so that a status can say the rights went unread and not only that no review is posted.
// None where no rights were given: nothing was asked of the host then.
export function unreadBy(pull, list, kind, reviewers, rights) {
  if (!Array.isArray(rights)) return [];
  const whose = counted(pull, reviewers, writersOf(rights));
  const read = new Set(flat(rights).map((answer) => answer.user?.login).filter((login) => typeof login === "string").map((login) => login.toLowerCase()));
  return list.filter((comment) => typeof comment.body === "string" && kind.test(comment.body) && WRITERS.includes(comment.author_association)
    && comment.user?.type === "User" && typeof comment.user.login === "string" && LOGIN.test(comment.user.login) && !whose(comment.user) && !read.has(comment.user.login.toLowerCase()));
}

// Of `logins`, those the host lets write, each right read through `right(login)`, at most `most`: { writers, unread },
// the logins past `most` and those whose right could not be read counted in `unread`, each read as no right to write.
export function writersAmong(logins, right, most) {
  const rights = [];
  let unread = Math.max(0, logins.length - most);
  for (const login of logins.slice(0, most)) { try { rights.push(right(login)); } catch { unread++; } }
  return { writers: writersOf(rights), unread };
}
