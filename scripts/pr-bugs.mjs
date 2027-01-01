// What a pull request that mends a bug says (tasks/bugs.md; #308): of one whose description closes an issue labelled
// `bug` ("Fixes #n"), the lines CAUSE and SIBLINGS, each on a line of its own with words after it; a test file it
// adds or changes, as the *shape check*'s config names them (weakened.mjs's testFiles, a deleted one not counted), or
// the line NO_TEST; and the heading THROUGH. As done-when.mjs does of a feature's, an issue it cannot read is asked
// nothing and named, and one GitHub's rate limit refused fails, since an outsider can spend the limit to pass a bug
// unasked. It reads that the lines are there, never whether they are true: that stays with the reviews.
// pr-description.mjs, beside this file, says what the check asks as a whole, runs this one and exports what it holds.
import { closes, descriptionFailures, headingOf, shown, takesIt } from "./done-when.mjs";
import { testFiles } from "./weakened.mjs";
import { own } from "./own-mend.mjs";

export const KIND = "bug", CAUSE = "Cause:", SIBLINGS = "Siblings:", NO_TEST = "No test:", THROUGH = "What let it through";
// The issues read at most, as done-when.mjs reads a dozen.
export const MOST = 12;

const lines = text => String(text ?? "").split(/\r\n|\r|\n/u);
// A line that opens with `mark`, after a list's marker or none, and holds words after it.
export const said = (body, mark) => lines(body).some(l => {
  const t = l.trim().replace(/^(?:[-*+]|\d{1,3}[.)])[ \t]+/u, "");
  return t.startsWith(mark) && t.slice(mark.length).trim() !== "";
});
const heading = (body, name) => lines(body).some(l => headingOf(l)?.toLowerCase().startsWith(name.toLowerCase()));

// Identify the bugs from the issues' labels, even when their current wording is unknown.
function closedBugs(body, read, at, fail) {
  const items = closes(body), notes = [], bugs = [];
  // (past the most read, it fails, as doneMends does: a bug placed past them would pass unasked)
  if (items.length > MOST) {
    fail(null, own`this pull request closes ${items.length} issues, more than the ${MOST} the description check reads for a bug. Mend: split it into pull requests that each close ${MOST} or fewer (${at}tasks/bugs.md)`);
    return { notes, bugs };
  }
  for (const item of items) {
    const got = read(item);
    if (got?.limited) fail(null, own`${shown(item)} could not be read: GitHub's rate limit for this repository's token was reached. Mend: run the check again once the hour turns (re-run its job), or later (${at}tasks/bugs.md)`);
    else if (!got) notes.push(`${shown(item)} could not be read, so whether it is a bug is not asked`);
    else if ((got.labels ?? []).includes(KIND)) bugs.push(item);
    else if (got.labelsIncomplete) notes.push(`${shown(item)}'s labels could not be read in full, so whether it is a bug is unknown`);
  }
  return { notes, bugs };
}

// { mends, keys, notes, bugs }: `read(item)` gives an issue as done-when.mjs's readItem does ({ labels }, { limited }, or null);
// `tested`, the test files the pull request changes, null where they cannot be read.
export function bugMends({ body, read, tested, at = "", reportTests = false }) {
  const { mends, keys, fail } = descriptionFailures();
  const { notes, bugs } = closedBugs(body, read, at, fail);
  if (!bugs.length) return { mends, keys, notes, bugs };
  const of = `it closes ${bugs.join(", ")}, labelled \`${KIND}\` (${at}tasks/bugs.md)`;
  if (!said(body, CAUSE)) fail("tasks/bugs.md: A bug is mended at its cause", own`${of}, and holds no line "${CAUSE}". Mend: add it, in a line or two what caused the bug and why the change removes it; where the fix is one of the five shapes that mend a symptom, why nothing better exists`);
  if (!said(body, SIBLINGS)) fail("tasks/bugs.md: A bug's siblings are looked for", own`${of}, and holds no line "${SIBLINGS}". Mend: search for the same fault elsewhere, mend or file what you find, and add the line, saying where you looked and what you found`);
  if (tested === null) {
    if (!reportTests) notes.push("the test files it changes could not be read, so a test is not asked");
  }
  else if (!tested.length && !said(body, NO_TEST)) fail("tasks/bugs.md: A bug is made to happen before it is mended", own`${of}, and changes no test the shape check's config names. Mend: add a test that fails on the commit the work started from and passes now, with a neighbour on each side of the reported case; where none can be written, add the line "${NO_TEST}" saying why and what you ran instead`);
  if (!heading(body, THROUGH)) fail("tasks/bugs.md: What let a bug through is named", own`${of}, and has no heading "${THROUGH}". Mend: add "## ${THROUGH}" with three lines: what should have caught it (which test, check or review), why it did not, and what does now`);
  return { mends, keys, notes, bugs, unreadTests: tested === null && !said(body, NO_TEST) };
}

// What the description check does of a bug's lines (pr-description.mjs runs it): `asked`, its day come and the base's
// copy holding it, else `why` it is not; `queue`, the base as done-when.mjs's queueAt reads it, null where it could not
// be read. Gives { line } where nothing is asked, else bugMends' result, the test files read in `dir` against its base
// (the merge commit's first parent), a deleted one not counted.
export function bugCheck({ asked, why, queue, at = "", body, read, dir = ".", config }) {
  const not = `the lines of a bug's mend are not asked here: `;
  if (!asked) return { line: `${not}${why}` };
  if (!queue) return { line: `${not}the change could not be read against its base` };
  if (!takesIt(queue.manifest, at, "bugs.md")) return { line: `${not}the manifest leaves bugs.md out` };
  return bugMends({ body, read, tested: testFiles(dir, "HEAD^1", { kept: true, config }), at, reportTests: config !== undefined });
}
