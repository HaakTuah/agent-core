// Check the inventory's handling of moving pages and hostile projected GitHub fields.
import assert from "node:assert/strict";
import { openInventory } from "../scripts/stalled.mjs";

const head = "a".repeat(40);
const row = (number, ref = "feature/x", base = "main", labels = ["needs-owner"], body = null) =>
  [number, "title", ref, head, "o/r", true, body, labels, base, "main"];

// #101 closes after page one. #1 stayed open and shifted onto the page already read.
const page = Array.from({ length: 100 }, (_, i) => row(101 - i));
const shifted = await openInventory("o/r", path => JSON.stringify(path.endsWith("page=1") ? page : []));
assert.deepEqual(shifted.pagination, { pages: 2, mayOmitOpenPulls: true });
assert.equal(shifted.pulls[0].number, 2);
assert.equal(shifted.pulls.at(-1).number, 101);

const invalid = ["a b", " main ", "a/../b", "a//b", "a/b.lock", "a\0b", "a@{b", "a[cmd]", "a\\b", "é".repeat(128)];
const labels = [[""], [" needs-owner"], ["x\ny"], ["x".repeat(51)], [null]];
const rows = [
  ...invalid.map((ref, i) => row(i + 1, ref, ref)),
  ...labels.map((names, i) => row(20 + i, "é/branch", "main", names)),
  row(30, "valid/start", "main", [], "x".repeat((256 << 10) + 1)),
  row(31, "valid/start", "main", ["needs-owner", "é".repeat(50)]),
];
const { pulls, pagination } = await openInventory("o/r", () => JSON.stringify(rows));
assert.deepEqual(pagination, { pages: 1, mayOmitOpenPulls: false });
assert.ok(pulls.slice(0, invalid.length).every(p => p.ref === null && p.base === null));
assert.ok(pulls.slice(invalid.length, -2).every(p => p.ref === "é/branch" && p.needsOwner === null && p.ownerMismatch === null));
assert.equal(pulls.at(-2).bodyHash, null);
assert.equal(pulls.at(-2).handOff, null);
assert.equal(pulls.at(-1).needsOwner, true);
await assert.rejects(openInventory("o/r", () => " ".repeat((64 << 20) + 1)), /64 MiB/u);
console.log("ok   the inventory marks possible omissions and keeps malformed or oversized input unknown");
