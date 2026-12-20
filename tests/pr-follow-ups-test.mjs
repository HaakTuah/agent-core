// A report of an unfiled bug in a PR needs an issue in the same part (#1992, "Bugs don't wait").
import assert from "node:assert/strict";
import test from "node:test";
import { followUpMends } from "../scripts/pr-follow-ups.mjs";

const readings = "## Readings taken";
const left = "## Left";
const defect = "Export fails. Left for a follow-up.";
const missing = "The fault is not filed.";

test("either fixed phrase in either part, with a mend for each affected part", () => {
  for (const heading of [readings, left]) {
    for (const words of [defect, missing, "- **NOT FILED** yet.", "Left for\r\n  a follow-up", "not\tfiled"]) {
      const result = followUpMends(`${heading}\n${words}`);
      assert.equal(result.length, 1, words);
      assert.ok(result[0].includes(`Mend: file the bug and name its issue under "${heading.slice(3)}"`));
    }
  }
  assert.equal(followUpMends(`  ### **readings TAKEN** (unsure first)\r\n${defect}\r\n###### left:\n${missing}`).length, 2);
});

test("a part cannot borrow an issue from another part, even one with the same title", () => {
  for (const heading of [readings, left, "## Work", "### Next"]) {
    assert.equal(followUpMends(`Fixes #2\n${left}\n${defect}\n${heading}\n#4`).length, 1);
    assert.equal(followUpMends(`${heading}\n#4\n${left}\n${defect}`).length, 1);
  }
});

test("an issue can stand anywhere in the part, including in an incorporating project's own form", () => {
  for (const ref of ["(#3).", "#123456789", "team/core#7", "Filed—#31", "[tracked](https://github.com/org/core/issues/42#issuecomment-88)", "inbox/export.md"]) {
    assert.deepEqual(followUpMends(`${readings}\n${defect}\n\nTracked in ${ref}\n${left}\n${ref}\n${missing}`), [], ref);
  }
});

test("a heading and the exact words matter, not a mention of the check or a similar status", () => {
  for (const sample of ["## Leftovers", "## Readings takenly", "**Left**", "> ## Left", "    ## Left", "#Left", "## What the owner can try"]) {
    assert.deepEqual(followUpMends(`${sample}\n${missing}`), [], sample);
  }
  for (const sample of ["not filing", "cannot filed", "not filed2", "Nothing left for a follow-up", "It was not left for a follow-up", "left for follow-up", "left for a follow-upgrade", "follow-up"]) {
    assert.deepEqual(followUpMends(`${readings}\n${sample}`), [], sample);
  }
});

test("quoted words and examples neither report a bug nor supply its issue", () => {
  for (const sample of ['"not filed"', '“not filed”', '«not filed»', "The output says 'not filed'.", "‘not filed’", '`not filed`', "> not filed", "    not filed", "~~~md\nnot filed\n~~~", "<!--\nnot filed\n-->"]) {
    assert.deepEqual(followUpMends(`${readings}\n${sample}`), [], sample);
    assert.equal(followUpMends(`${left}\n${defect}\n${sample.replace("not filed", "#2")}`).length, 1, sample);
  }
  for (const sample of ["not `x` filed", "left\n> quote\nfor a follow-up", "not\n\nfiled"]) {
    assert.deepEqual(followUpMends(`${left}\n${sample}`), [], sample);
  }
  assert.equal(followUpMends(`${left}\n> ## Other\n\n${missing}`).length, 1);
});

test("absent or non-text input, long text, markup, paths and invalid numbers supply no evidence", () => {
  for (const value of [null, undefined, [left, missing], { toString() { throw new Error(); } }]) assert.deepEqual(followUpMends(value), []);
  for (const sample of ["#0", "#1234567890", "&#35;", "../#4", "part#3", "#3x", "[anchor](#4)", "x".repeat(65536), "::error::hidden"]) {
    const result = followUpMends(`${left}\n${missing} ${sample}`);
    assert.equal(result.length, 1);
    assert.ok(!result[0].includes(sample));
  }
});
