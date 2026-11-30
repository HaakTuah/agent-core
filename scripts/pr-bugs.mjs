// What a pull request that mends a bug says (tasks/bugs.md; #308): of one whose description closes an issue labelled
// `bug` ("Fixes #n"), the lines CAUSE and SIBLINGS, each on a line of its own with words after it; a test file it
// adds or changes, as the *shape check*'s config names them (weakened.mjs's testFiles, a deleted one not counted), or
// the line NO_TEST; and the heading THROUGH. An issue it cannot read is asked nothing and named, as done-when.mjs does
// of a feature's. It reads that the lines are there, never whether they are true: that stays with the reviews.
// pr-description.mjs, beside this file, says what the check asks as a whole, runs this one and exports what it holds.
import { closes, headingOf, shown } from "./done-when.mjs";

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

// { mends, notes }: `read(item)` gives an issue as done-when.mjs's readItem does ({ labels }, { limited }, or null);
// `tested`, the test files the pull request changes, null where they cannot be read.
export function bugMends({ body, read, tested }) {
  const items = closes(body), notes = [], bugs = [];
  if (items.length > MOST) notes.push(`only the first ${MOST} of the ${items.length} issues it closes are read for a bug`);
  for (const item of items.slice(0, MOST)) {
    const got = read(item);
    if (!got || got.limited) notes.push(`${shown(item)} could not be read${got?.limited ? " (GitHub's rate limit)" : ""}, so whether it is a bug is not asked`);
    else if ((got.labels ?? []).includes(KIND)) bugs.push(item);
  }
  if (!bugs.length) return { mends: [], notes, bugs };
  const of = `it closes ${bugs.join(", ")}, labelled \`${KIND}\` (tasks/bugs.md)`, mends = [];
  if (!said(body, CAUSE)) mends.push(`${of}, and holds no line "${CAUSE}". Mend: add it, in a line or two what caused the bug and why the change removes it; where the fix is one of the five shapes that mend a symptom, why nothing better exists`);
  if (!said(body, SIBLINGS)) mends.push(`${of}, and holds no line "${SIBLINGS}". Mend: search for the same fault elsewhere, mend or file what you find, and add the line, saying where you looked and what you found`);
  if (tested === null) notes.push("the test files it changes could not be read, so a test is not asked");
  else if (!tested.length && !said(body, NO_TEST)) mends.push(`${of}, and changes no test the shape check's config names. Mend: add a test that fails on the commit the work started from and passes now, with a neighbour on each side of the reported case; where none can be written, add the line "${NO_TEST}" saying why and what you ran instead`);
  if (!heading(body, THROUGH)) mends.push(`${of}, and has no heading "${THROUGH}". Mend: add "## ${THROUGH}" with three lines: what should have caught it (which test, check or review), why it did not, and what does now`);
  return { mends, notes, bugs };
}
