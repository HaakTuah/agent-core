// #3393: exercise scripts/queue-trace.mjs through the queue command without trusting a match or changing the file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mended } from "../scripts/mend.mjs";
import { command, LARGEST } from "../scripts/queue.mjs";

const plan = [
  "|#14, point 2|builder||",
  "|#12 to #14|builder|#11|",
  "- #14 another part, waits on after #15",
  "|#16|the owner||",
  "|#17, rest|builder|a condition <hidden>|",
].join("\r\n");
const trace = (args, text = plan) => command("--trace", { read: () => text }, args);

test("a decision can lack a line even after assessment or when mentioned as a wait", () => {
  for (const [n, wait] of [["11", "2"], ["15", "3"], ["1", null]]) {
    const result = trace([n + ":12345678901"]);
    assert.equal(result.status, 0);
    assert.ok(result.out.includes("issues/" + n + "#issuecomment-12345678901"));
    assert.match(result.out, /No matching issue line.*admission/);
    if (wait) assert.ok(result.out.includes("Wait references: " + wait));
    else assert.doesNotMatch(result.out, /Wait references/);
    assert.deepEqual(trace([n + ":12345678901"]), result);
  }
});

test("line evidence includes all scopes, ranges and holds, even for a closed issue sharing an open row", () => {
  assert.match(trace(["14"]).out, /Issue lines: 1, 2 \(shared, wait\), 3 \(wait\)/);
  assert.match(trace(["13"]).out, /Issue lines: 2 \(shared, wait\)/);
  assert.match(trace(["16"]).out, /4 \(owner\)/);
  assert.match(trace(["17"]).out, /5 \(wait, uncertain\)/);
  assert.doesNotMatch(trace(["17"]).out, /hidden|free to start|admission/);
  assert.match(trace(["14"]).out, /scope.*holds.*delivery/);
});

test("uncertain or absent evidence never proves a gap", () => {
  assert.match(trace(["100"], "- #1 to #200").out, /unresolved|uncertain/);
  for (const text of [null, "x".repeat(LARGEST + 1), "", "nothing readable"]) {
    const result = trace(["99"], text);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.out, /No matching/);
    assert.ok(mended(result.out));
    assert.match(result.out, /Mend:/);
  }
});

test("one bounded citation only, never a write option or a route", () => {
  for (const args of [[], ["--clear"], ["1", "--clear"], ["1", "2"], [1], ["0"], ["01"], ["1000000000"], ["1:0"], ["1:123456789012345678901"], ["1\n"], ["<img>"], ["../private"]]) {
    const result = trace(args);
    assert.equal(result.status, 1);
    assert.ok(mended(result.out));
    assert.match(result.out, /Mend:.*--trace/);
    assert.doesNotMatch(result.out, /img|private/);
  }
  assert.equal(trace(["999999999:12345678901234567890"]).status, 0);
});

test("a misplaced trace cannot clear a queue and a long list reports the remainder", () => {
  const mixed = command("--clear", { read: () => assert.fail() }, ["--trace", "1"]);
  assert.equal(mixed.status, 1);
  assert.ok(mended(mixed.out));
  assert.match(trace(["1"], "- #1\n".repeat(21)).out, /20 and 1 more/);
  assert.doesNotMatch(trace(["16"]).out, /Verify uncertain/);
});

test("an exact line leaves unresolved ranges visible, including wrapped and reversed ones", () => {
  const mixed = [
    "- #100 point 1",
    "- #1 to #200",
    "- #90 through",
    "  #300",
    "|#101–#99|builder||",
    "|#1 to #5, #200 to #500|builder||",
    "- #5 and #500",
  ].join("\n");
  const { out } = trace(["100"], mixed);
  assert.match(out, /Issue lines: 1\./);
  assert.match(out, /Verify uncertain lines: 2, 3, 5\./);
  assert.doesNotMatch(out, /No matching|admission/);
  assert.match(trace(["100"], "- #100\n" + "- #1 to #200\n".repeat(21)).out, /21 and 1 more/);
});

test("either unresolved range on a row can cover an issue with its own exact line", () => {
  const mixed = [
    "- #100",
    "|#1 to #200, #300 to #500|builder||",
    "|#300 to #500, #1 to #200|builder||",
    "|#90 to #1, #700 to #500|builder||",
  ].join("\n");
  const { status, out } = trace(["100"], mixed);
  assert.equal(status, 0);
  assert.match(out, /^Issue lines: 1\./m);
  assert.match(out, /^Verify uncertain lines: 2, 3\.$/m);
});

test("a mixed file can have other records even when a numbered line matches", () => {
  const mixed = "- inbox/task.md\n- #23\n";
  for (const issue of ["23", "24"]) {
    const { out } = trace([issue], mixed);
    assert.match(out, /numbered.*check.*directly/i);
    assert.doesNotMatch(out, /inbox|task\.md/);
  }
  const file = trace(["inbox/task.md"], mixed);
  assert.equal(file.status, 1);
  assert.ok(mended(file.out));
  assert.doesNotMatch(file.out, /inbox|task\.md/);
});
