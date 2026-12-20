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

test("a nested issue stays visible at either list indentation, a nested code example does not", () => {
  for (const indent of ["  ", "    ", "\t"]) {
    assert.deepEqual(followUpMends(`${readings}\n- ${defect}\n${indent}- Filed as #42.`), []);
    assert.equal(followUpMends(`${left}\n- Export\n${indent}1. ${missing}`).length, 1);
  }
  for (const example of ["      - #42", "    ~~~\n    #42\n    ~~~"]) {
    assert.equal(followUpMends(`${left}\n- ${defect}\n\n${example}`).length, 1);
  }
});

test("ordinary negative and affirmative reports still differ with a linking verb", () => {
  for (const verb of ["was", "is", "has been"]) {
    assert.deepEqual(followUpMends(`${readings}\nNothing ${verb} left for a follow-up.`), []);
    assert.equal(followUpMends(`${readings}\nA defect ${verb} left for a follow-up.`).length, 1);
  }
});

test("a soft wrap inside a quotation changes neither reports nor references", () => {
  for (const sample of ["left for\na follow-up", "This bug is\nnot filed"]) {
    assert.deepEqual(followUpMends(`${left}\nThe expected error is “${sample}”.`), []);
    assert.equal(followUpMends(`${readings}\n${sample}`).length, 1);
    assert.equal(followUpMends(`${left}\n"${sample}"\n\n${defect}\nThe example says "See\n#42".`).length, 1);
  }
});

test("a final stop is punctuation, an extra filename extension is part of the name", () => {
  const text = `${readings}\n${defect} See inbox/export.md`;
  assert.deepEqual(followUpMends(text + "."), []);
  assert.deepEqual(followUpMends(text + ". More details there."), []);
  assert.deepEqual(followUpMends(text + ".\n\n- More details there."), []);
  assert.equal(followUpMends(text + ".old").length, 1);
});

test("a list's continuation indent follows its marker and returns to its parent", () => {
  for (const item of ["- ", "12. ", "1) "]) {
    const prefix = `${left}\n${item}${defect}\n\n`;
    const margin = " ".repeat(item.length);
    assert.deepEqual(followUpMends(prefix + margin + "  Tracked in #42."), []);
    assert.equal(followUpMends(prefix + margin + "    Tracked in #42.").length, 1);
  }
  assert.deepEqual(followUpMends(`${left}\n- Export\n    - ${defect}\n        - See #4.`), []);
  assert.equal(followUpMends(`${left}\n- Export\n    - ${defect}\n- Another item.\n\n      - #4`).length, 1);
  assert.equal(followUpMends(`${left}\n- ${defect}\n\nSummary.\n\n    - #42`).length, 1);
});

test("a quote ends within one paragraph or list item and cannot hide the report next to it", () => {
  for (const sample of ['"one\ntwo". A defect is not filed. "three\nfour"', '"one\n\nnot filed\n\ntwo"', '- "example\n- not filed\n- end"']) {
    assert.equal(followUpMends(`${left}\n${sample}`).length, 1, sample);
  }
  assert.deepEqual(followUpMends(`${left}\n- Expected «not\n    filed».`), []);
  assert.equal(followUpMends(`${left}\n- Left for\n    a follow-up.`).length, 1);
  assert.equal(followUpMends(`${left}\nNothing was left for a follow-up. ${missing}`).length, 1);
});

test("a fence belongs to its list item, even when the closing indent changes", () => {
  for (const open of ["- ~~~", "- Example\n    ~~~"]) {
    for (const close of ["  ~~~", "    ~~~", ""]) {
      const example = `${open}\n    #42\n${close}`;
      assert.equal(followUpMends(`${left}\n${example}\n${missing}`).length, 1);
      assert.deepEqual(followUpMends(`${left}\n${example.replace("#42", missing)}\nDone.`), []);
    }
  }
});

test("list markers and indentation still matter to the heading reader", () => {
  assert.deepEqual(followUpMends(`- ${left}\n${missing}`), []);
  assert.equal(followUpMends(`${left}\n- Export\n    ## Example\n    ${missing}`).length, 1);
});

test("a simple negative subject denies only its own follow-up", () => {
  const affirmative = "Two bugs were left for a follow-up.";
  for (const heading of [readings, left]) {
    const check = words => followUpMends(`${heading}\n${words}`);
    assert.equal(check(affirmative).length, 1);
    assert.equal(check("No tests failed. " + affirmative).length, 1);
    for (const subject of ["No bugs were", "No work was", "No issues are", "No defects have been", "No regressions"]) {
      const denial = `${subject} left for a follow-up.`;
      assert.deepEqual(check(denial), [], denial);
      assert.equal(check(`${denial} ${affirmative}`).length, 1);
      assert.equal(check(`${affirmative} ${denial}`).length, 1);
      assert.equal(check(`${denial}\n${missing}`).length, 1);
      assert.deepEqual(check(`${denial} ${affirmative} See #42.`), []);
    }
  }
});
