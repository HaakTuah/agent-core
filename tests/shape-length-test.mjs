// #3352. A changed long function earns advice. Only branching and depth count against old records.
import assert from "node:assert/strict";
import { survey, verdict } from "../scripts/shape.mjs";
import { cfg, config, listed, mended } from "../scripts/shape-scratch.mjs";

const source = (name, lines, body = "return n;") =>
  `export function ${name}(n) {\n${"  n++;\n".repeat(lines - 3)}  ${body}\n}\n`;
const entry = (file, lines, depth = 0, branches = 0) => [`function: ${file}#work`, { lines, depth, branches }];
const judge = (now, before, entries = [], current = entries, marks = {}) => {
  const conf = cfg({ marks }), baseline = listed(entries);
  return verdict({ config: conf, at: "checks/shape.json", self: "core/scripts/shape.mjs",
    found: survey(now, conf), baselineText: listed(current),
    base: { name: "main", config: config({ marks }), baseline, standing: () => ({ texts: before }) } });
};
const at = text => ({ "src/a.js": text }), moved = text => ({ "src/b.js": text });
const other = source("untouched", 87);
const old = source("work", 60);
const comment = old.replace("  return", "  // Keep the last increment.\n  return");
const change = judge(at(comment + other), at(old + other));
assert.deepEqual(change.fail, []);
assert.equal(change.warnings.length, 1);
assert.match(change.warnings[0], /src\/a.js#work.*61 lines.*60.*clearer/);
assert.deepEqual(judge(at(old), {}).warnings, []);
assert.equal(judge(at(old), {}, [], [], { lines: 59 }).warnings.length, 1);
assert.equal(judge(at(comment.replace("last", "final")), at(comment)).warnings.length, 1);
assert.deepEqual(judge(at("\n" + comment), at(comment)).warnings, []);

const legacy = [entry("src/a.js", 61)];
for (const now of [at, moved]) {
  const grown = judge(now(source("work", 80)), at(comment), legacy);
  assert.equal(grown.warnings.length, 1);
  assert.deepEqual(grown.fail, []);
  assert.equal(grown.listed, 0);
  assert.doesNotMatch(grown.notes.join("\n"), /work|gone or moved/);
  for (const lines of [4, 92]) {
    for (const body of ["if(n){".repeat(5) + " return n;" + "}".repeat(5), "return " + "n || ".repeat(16) + "0;"]) {
      const bad = judge(now(source("work", lines, body)), at(comment), legacy);
      assert.equal(bad.fail.length, 1);
      assert.ok(mended(bad.fail.flat().join("\n")));
      assert.match(bad.fail[0][0], /4 blocks deep, 15 branch points/);
      assert.equal(bad.warnings.length, lines > 60 ? 1 : 0);
    }
  }
  for (const [depth, branches] of [[5, 5], [0, 16]]) {
    const code = (lines, extra) => source("work", lines, depth
      ? "if(n){".repeat(depth + extra) + " return n;" + "}".repeat(depth + extra) : "return " + "n || ".repeat(branches + extra) + "0;");
    const record = [entry("src/a.js", 61, depth, branches)], before = at(code(61, 0));
    const longer = judge(now(code(70, 0)), before, record);
    assert.deepEqual(longer.fail, []);
    assert.equal(longer.warnings.length, 1);
    assert.equal(longer.listed, 1);
    for (const lines of [4, 70]) assert.equal(judge(now(code(lines, 1)), before, record).fail.length, 1);
  }
}
// Removing the first of three old records must preserve the two different limits.
const repeated = depth => source("work", 61, "if(n){".repeat(depth) + "return 0;" + "}".repeat(depth));
const same = at([0, 5, 6].map(repeated).join(""));
const sequence = [0, 5, 6].map((depth, i) =>
  [`function: src/a.js#work${i ? `#${i + 1}` : ""}`, { lines: 61, depth, branches: depth }]);
const unchanged = judge(same, same, sequence);
assert.deepEqual(unchanged.fail, []);
assert.deepEqual(unchanged.warnings, []);
assert.equal(unchanged.listed, 2);
assert.equal(judge(at([0, 6, 6].map(repeated).join("")), same, sequence).fail.length, 1);
console.log("ok   function length advice, previous records, moves, depth and branches");
