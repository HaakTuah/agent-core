// #3352. A changed long function earns advice. Only branching and depth count against old records.
import assert from "node:assert/strict";
import { numbersOf, parseBaseline, written } from "../scripts/shape-baseline.mjs";
import { survey } from "../scripts/shape.mjs";
import { sameConfig, verdict } from "../scripts/shape-verdict.mjs";
import lengthStep from "../scripts/steps/930-function-length.mjs";
import { cfg, config, listed, mended } from "../scripts/shape-scratch.mjs";

// Advice must not create a required cleanup step or a new baseline write.
assert.equal(lengthStep.asks, "nothing");
assert.equal(lengthStep.write, undefined);

// Only the order of the systems themselves breaks ties between equal paths.
const app = { domain: "rules", paths: ["src/"] }, lib = { paths: ["src/"] };
const settings = cfg({ systems: { app, lib }, suites: { unit: 60, smoke: 30 }, changes: ["sample"] });
const reordered = { suites: { smoke: 30, unit: 60 }, changes: ["sample"] };
assert.ok(sameConfig(settings, cfg({ ...reordered, systems: { app: { paths: app.paths, domain: app.domain }, lib } })));
assert.ok(!sameConfig(settings, cfg({ ...reordered, systems: { lib, app } })));
assert.ok(!sameConfig(settings, cfg({ ...reordered, systems: { app, lib }, changes: ["other"] })));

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

// The variable is outside the arrow's span. Only the first assignment changed.
const arrow = (name, n) => "export const " + name + " = () => {\n" + "  // note\n".repeat(n - 2) + "};\n";
for (const neighbour of ["", arrow("second", 61)]) {
  const v = judge(at(arrow("first", 61) + neighbour), at(arrow("first", 60) + arrow("second", 61)));
  assert.equal(v.warnings.length, 1);
  assert.match(v.warnings[0], /^src\/a.js#first \(line 1\): 61 lines/);
}

// Legacy ordinals included long methods that never broke another mark, and long
// methods already repaired since the baseline was written.
const methods = (values, depth, apart = false) => {
  const files = {};
  for (const [i, n] of values.entries()) {
    const file = "src/" + (apart ? i : "a") + ".js";
    const body = depth ? "if(n){".repeat(n) + "return n;" + "}".repeat(n) : "return " + "n || ".repeat(n) + "0;";
    files[file] = (files[file] ?? "") + "export class T" + i + " { work(n) {\n" + "  n++;\n".repeat(58) + body + "\n} }\n";
  }
  return files;
};
const rows = (values, depth, apart = false) => values.map((n, i) =>
  ["function: src/" + (apart ? i : "a") + ".js#work" + (apart || !i ? "" : "#" + (i + 1)), { lines: 61, depth: depth ? n : 0, branches: n }]);
for (const depth of [false, true]) {
  const was = depth ? [5, 6, 7] : [16, 20, 18], now = [depth ? 0 : 15, ...was.slice(1)];
  const code = methods(now, depth), records = rows(was, depth);
  assert.deepEqual(judge(code, code, records).fail, []);
  assert.deepEqual(verdict({ config: cfg({}), found: survey(code, cfg({})), baselineText: listed(records) }).fail, []);
  assert.deepEqual(judge(code, code, records, records.slice(1)).fail, []);
  const worse = methods([now[0], now[1], now[2] + 1], depth);
  for (const prior of [records, records.slice(1)]) assert.ok(judge(worse, code, prior).fail.length);
  for (const apart of [false, true]) {
    const original = depth ? [6, 5] : [18, 16], changed = depth ? [4, 6] : [15, 17];
    for (const [a, b] of [[original, changed], [[0, original[1]], [original[1], 0]]]) {
      const before = methods(a, depth, apart), after = methods(b, depth, apart);
      const oldRows = rows(a, depth, apart), rewrite = rows(b, depth, apart).filter(([, n]) => n.depth > 4 || n.branches > 15);
      for (const current of [oldRows, rewrite]) assert.ok(judge(after, before, oldRows, current).fail.length);
      const move = Object.fromEntries(Object.entries(before).map(([file, text]) => [file.replace("src/", "src/new/"), text]));
      assert.deepEqual(judge(move, before, oldRows).fail, []);
    }
  }
}

// A comment on an unlisted sibling does not change the other methods' limits.
// The same final files can also come from transferring an allowance. Without
// earlier source the old structural refusal must stand.
const together = methods([0, 16, 20], false), shorter = at(together["src/a.js"].replace("  n++;\n", ""));
const checkPush = (file, entries) => verdict({ config: cfg({}), found: survey(file, cfg({})), baselineText: listed(entries) });
const unresolved = (file, entries, name) => {
  const { fail, notes } = checkPush(file, entries);
  assert.equal(fail.length, 1);
  assert.equal(fail[0].kind, "function");
  assert.match(fail[0][0], /prior source.*SHAPE_BASE.*unchanged/);
  assert.ok(fail[0][1].includes(name + " (line "));
  assert.doesNotMatch(notes.join(" "), /improved|--write/);
};
for (const [now, was, oldRows] of [[together, shorter, rows([16, 20], false)], [shorter, together, rows([0, 16, 20], false)]]) {
  assert.deepEqual(judge(now, was, oldRows).fail, []);
  assert.deepEqual(verdict({ config: cfg({}), found: survey(now, cfg({})), baselineText: listed(oldRows),
    previous: () => survey(was, cfg({})) }).fail, []);
  unresolved(now, oldRows, "work#3");
}
assert.deepEqual(checkPush(at(comment), legacy).fail, []);
assert.deepEqual(checkPush(at(comment + source("work", 80)), legacy).fail, []);
assert.deepEqual(checkPush(methods([16, 20], false), rows([16, 20], false).map(([key, n]) => [key, { ...n, lines: 60 }])).fail, []);

// An older reader numbers only marked methods. Keep those ids on disk,
// carrying their actual positions and reasons through a round trip.
const fixture = values => at(methods(values, false)["src/a.js"].replaceAll("  n++;\n", ""));
const record = (texts, grown = {}) => {
  const found = survey(texts, cfg({}));
  const numbers = new Map([...found.entries].map(([id, e]) => [id, numbersOf(e.n)]));
  return written(numbers, grown, null, found.slots);
};
const id = "function: src/a.js#work", next = id + "#2", third = id + "#3";
// Global and function entries can have the same group. They never cover one another.
assert.equal(checkPush(fixture([16]), [["global: src/b.js: work", true]]).fail[0]?.kind, "function");
const original = fixture([0, 16, 18]), saved = record(original, { [next]: "reason" });
const raw = JSON.parse(saved), read = text => parseBaseline(text, "b.json", "restore it", cfg({}).marks);
assert.deepEqual(Object.keys(raw.listed), [id, next]);
assert.deepEqual(raw.functionPositions, { [id]: [2, "T1"], [next]: [3, "T2"] });
assert.deepEqual(raw.grown, { [id]: "reason" });
assert.deepEqual([...read(saved).listed.keys()], [next, third]);
assert.deepEqual(read(saved).grown, { [next]: "reason" });
assert.equal(JSON.parse(record(fixture([0]))).functionPositions, undefined);
const check = (now, before, baseline, baselineText = baseline) => verdict({
  config: cfg({}), at: "config", self: "shape", found: survey(now, cfg({})), baselineText,
  base: { name: "main", config: config({}), baseline, standing: () => ({ texts: before }) },
});
assert.deepEqual(check(original, original, saved).fail, []);
assert.ok(check(fixture([0, 18, 16]), original, saved).fail.length);
const elsewhere = moved(original["src/a.js"]);
assert.deepEqual(check(elsewhere, original, saved, record(elsewhere)).fail, []);
assert.ok(check(moved(fixture([0, 16, 19])["src/a.js"]), original, saved).fail.length);
// An old writer can restore the compact list and omit the position table.
const oldWriter = JSON.stringify({ reads: raw.reads, listed: raw.listed, grown: raw.grown });
assert.deepEqual(check(original, original, saved, oldWriter).fail, []);
assert.ok(check(fixture([0, 17, 18]), original, oldWriter).fail.length);
const previous = record(fixture([18, 16, 0])), repaired = fixture([0, 16, 0]);
assert.deepEqual(check(repaired, fixture([18, 16, 0]), previous).fail, []);
assert.ok(check(fixture([0, 17, 0]), repaired, previous).fail.length);
for (const functionPositions of [null, [], 1, "<p>", { "../src": 2 }, { [id]: "2" }, { [id]: 0 }, { [id]: 250001 },
  { [third]: 4 }, { [id]: 2 }, { [id]: 4, [next]: 3 }, { [id]: 3, [next]: 3 }]) {
  assert.throws(() => read(JSON.stringify({ ...raw, functionPositions })), /function positions/);
}
assert.throws(() => read(JSON.stringify({ ...raw, listed: { [id]: raw.listed[id] } })), /function positions/);

// A matching method in another declaration must not consume the warning.
for (const make of [
  (k, n) => "export class " + k + " { work() {\n" + "// note\n".repeat(n - 2) + "} }\n",
  (k, n) => "export const " + k + " = { work() {\n" + "// note\n".repeat(n - 2) + "} };\n",
  (k, n) => "export const " + k + " = { work: () => {\n" + "// note\n".repeat(n - 2) + "} };\n",
]) {
  const before = at(make("A", 60) + make("B", 61));
  for (const end of ["", make("B", 61)]) {
    const v = judge(at(make("A", 61) + end), before);
    assert.equal(v.warnings.length, 1);
    assert.match(v.warnings[0], /^src\/a.js#work \(line 1\): 61 lines/);
  }
}

const mixed = (list, depth = false, object = false) => list.map(([name, n, lines = 3]) => {
  const body = depth ? "if(n){".repeat(n) + "return 0;" + "}".repeat(n) : "return " + "n || ".repeat(n) + "0;";
  return "export " + (object ? "const " + name + " =" : "class " + name) + " { work(n) {\n" + "  n++;\n".repeat(lines - 3) + body + "\n} }\n";
}).join("");
for (const lines of [3, 61]) {
  const before = mixed([["A", 0, 60], ["B", 0, 61], ["C", 16, lines]]);
  const after = at(before.replace("return", "// explanation\nreturn"));
  const oldRows = rows([0, 16], false);
  oldRows[1][1].lines = lines;
  assert.deepEqual(judge(after, at(before), oldRows).fail, []);
  unresolved(after, oldRows, "work#3");
  const withHistory = first => verdict({ config: cfg({}), found: survey(after, cfg({})),
    baselineText: listed(oldRows), previous: () => survey(at(first), cfg({})) });
  assert.deepEqual(withHistory(before).fail, []);
  assert.ok(withHistory(mixed([["A", 0, 61], ["B", 16, lines], ["C", 0, 60]])).fail.length);
  assert.deepEqual(judge(after, after, oldRows).fail, []);
}
for (const depth of [false, true]) {
  const [a, b, c] = depth ? [5, 6, 7] : [16, 18, 20];
  const before = at(mixed([["A", a, 61], ["B", depth ? c : b, 61]], depth, true));
  const after = at(mixed([["Q", 0], ["A", a + 1, 61], ["B", a - 1, 61]], depth, true));
  const older = listed(rows([a, depth ? c : b], depth));
  const stale = listed(rows([a, b, c], depth).map(([k, v]) => [k, { ...v, lines: 3 }]));
  const edit = n => at(mixed([["D", 0], ["A", n], ["B", b]], depth));
  for (const [now, was, initial] of [[after, before, older], [edit(a + 1), edit(a), stale]]) {
    for (const baseline of [initial, record(was)]) {
      assert.deepEqual(check(was, was, baseline).fail, []);
      assert.ok(check(now, was, baseline).fail.length);
      assert.ok(check(now, was, baseline, record(now)).fail.length);
    }
  }
}
const fixed = fixture([0, 18, 0]);
const shortRows = rows([16, 18], false).map(([k, v]) => [k, { ...v, lines: 3 }]);
const movedEarlier = { ...at(mixed([["A", 0]])), ...moved(mixed([["B", 16, 61]])) };
for (const [now, prior] of [[fixed, shortRows], [movedEarlier, rows([16], false)]]) {
  assert.deepEqual(checkPush(now, prior).fail, []);
  assert.deepEqual(judge(now, now, prior).fail, []);
  assert.deepEqual(check(now, now, listed(prior), record(now)).fail, []);
}

// The first quoted name ends in digits. A generated ordinal is separate,
// including in a file that also contains the second ordinary work method.
const quoted = n => mixed([["A", 0], ["B", n]]).replaceAll("work", '"work#2"');
for (const extra of ["", mixed([["C", 16], ["D", 17]])]) {
  const now = at(extra + quoted(18)), lower = at(extra + quoted(16));
  const method = next + "#2", reason = { [method]: "kept" };
  const text = record(now, reason), saved = read(text);
  assert.equal(saved.listed.size, extra ? 3 : 1);
  assert.equal(saved.listed.get(method).branches, 18);
  assert.deepEqual(saved.grown, reason);
  assert.deepEqual(check(now, now, text).fail, []);
  assert.deepEqual(check(lower, now, text, record(lower, saved.grown)).fail, []);
  assert.ok(check(at(extra + quoted(19)), now, text).fail.length);
}

// A vacant legacy slot can cover a later method even after a long sibling
// stops crossing the former threshold. Keep the actual old claim.
const already = at(mixed([["A", 0, 60], ["B", 18, 60], ["C", 16, 60]]));
const former = rows([0, 16, 18], false);
assert.deepEqual(judge(already, already, former).fail, []);
assert.deepEqual(checkPush(already, former).fail, []);
const inserted = at(mixed([["Q", 0], ["T0", 16], ["T1", 18]]));
const firstPair = fixture([16, 18]), pairRecord = record(firstPair);
assert.deepEqual(check(inserted, firstPair, pairRecord).fail, []);
assert.deepEqual(check(inserted, inserted, pairRecord).fail, []);
assert.deepEqual(verdict({ config: cfg({}), found: survey(inserted, cfg({})), baselineText: pairRecord }).fail, []);

// A sparse numeric-only table has no named container. Unnamed or duplicate
// declarations must retain the source positions through a round trip too.
const numeric = JSON.stringify({ ...raw, functionPositions: { [id]: 2, [next]: 3 } });
assert.deepEqual(check(original, original, numeric).fail, []);
assert.deepEqual(read(numeric).grown, { [next]: "reason" });
const bare = at([0, 16, 18].map(n => source("work", 3, "return " + "n || ".repeat(n) + "0;")).join(""));
assert.deepEqual(JSON.parse(record(bare)).functionPositions, { [id]: 2, [next]: 3 });
assert.deepEqual(check(bare, bare, record(bare)).fail, []);
for (const data of [[2], [2, 1], [2, "../bad"], [2, "Z".repeat(257)], [2, "X", 1], [2, "X", 0], [2, "X", 1, 2]]) {
  assert.throws(() => read(JSON.stringify({ ...raw, functionPositions: { ...raw.functionPositions, [id]: data } })), /function positions/);
}

// The active method may have preceded its quiet neighbour at the last write.
const activeFirst = at(mixed([["B", 16, 61], ["A", 0]]));
const savedFirst = record(activeFirst);
assert.deepEqual(check(movedEarlier, activeFirst, savedFirst).fail, []);
assert.deepEqual(check(movedEarlier, movedEarlier, savedFirst).fail, []);
assert.deepEqual(verdict({ config: cfg({}), found: survey(movedEarlier, cfg({})), baselineText: savedFirst }).fail, []);

// An improvement and a later comment can cancel out in the old row count.
// Use the actual previous declarations, including on a push.
for (const depth of [false, true]) {
  const [a, b] = depth ? [5, 7] : [16, 18];
  const make = list => at(mixed(list, depth));
  const push = (now, was, text) => verdict({ config: cfg({}), found: survey(now, cfg({})), baselineText: text,
    previous: () => survey(was, cfg({})) });
  const earlier = make([["A", 0, 60], ["B", a, 61], ["C", 0, 60]]);
  const noted = at(earlier["src/a.js"].replace("return", "// explanation\nreturn"));
  const old = listed(rows([a, 0], depth));
  assert.deepEqual(check(noted, earlier, old).fail, []);
  assert.deepEqual(push(noted, earlier, old).fail, []);
  assert.deepEqual(check(noted, noted, old).fail, []);
  assert.ok(push(noted, make([["A", a, 61], ["B", 0, 61], ["C", 0, 60]]), old).fail.length);
  // Without a prior source, keep the refusal for swapping active limits.
  assert.ok(checkPush(make([["A", 0, 61], ["B", a, 61]]), rows([a, 0], depth)).fail.length);
  // Delete C and shorten B before the upgrade. The comment in A restores
  // the old row count. The unchanged next PR must keep the same protection.
  const shifted = make([["A", 0, 60], ["B", b]]);
  const comment = at(shifted["src/a.js"].replace("return", "// useful\nreturn"));
  const earlierRows = rows([b, a], depth);
  earlierRows[1][1].lines = 3;
  const listing = listed(earlierRows);
  unresolved(comment, earlierRows, "work#2");
  assert.deepEqual(push(comment, shifted, listing).fail, []);
  assert.deepEqual(check(comment, comment, listing).fail, []);
  assert.deepEqual(check(comment, comment, listing, record(comment)).fail, []);
  const direct = make([["A", b, 61], ["B", a]]);
  assert.ok(push(comment, direct, listing).fail.length);
  assert.ok(check(comment, direct, listing).fail.length);
  // One short active method used to occupy the same compact slot in
  // either class. With evidence the checked swap is a new breach.
  const one = make([["A", a], ["B", 0]]), other = make([["A", 0], ["B", a]]);
  const compact = rows([a], depth);
  compact[0][1].lines = 3;
  assert.deepEqual(checkPush(other, compact).fail, []);
  assert.deepEqual(push(other, other, listed(compact)).fail, []);
  assert.ok(push(other, one, listed(compact)).fail.length);
  assert.ok(check(other, one, listed(compact)).fail.length);
  // A previously repaired method may have released a larger allowance.
  // Follow the survivor's actual claim, even when its position shifted.
  const survived = make([["A", 0, 60], ["B", a, 61]]);
  const raised = make([["A", 0, 60], ["B", b, 61]]);
  const two = rows([b, a], depth);
  two[0][1].lines = 60;
  assert.ok(check(raised, survived, listed(two)).fail.length);
  assert.ok(push(raised, survived, listed(two)).fail.length);
  const quiet = make([["A", 0, 60], ["B", 0, 61]]);
  assert.ok(push(raised, quiet, old).fail.length);
  const both = rows([a, b], depth);
  both.forEach(([, n]) => { n.lines = 60; });
  const only = make([["A", 0, 60], ["B", b, 60]]);
  assert.deepEqual(push(raised, only, listed(both)).fail, []);
  const was = make([["A", a, 61], ["B", b, 61]]);
  const quoted = files => at("export const methods = {\n" +
    files["src/a.js"].replaceAll(/export class (\w+)/gu, '"$1":').replaceAll("} }", "} },") + "};");
  const keyed = files => at(quoted(files)["src/a.js"].replaceAll(/"(\w+)"/gu, '"$1-item"'));
  for (const [before, after, limits = [a, b]] of [
    [was, make([["A", a + 1, 61], ["C", a - 1, 61]])],
    [make([["A", b, 61], ["B", a, 61]]), make([["C", 0, 61], ["D", a + 1, 61]]), [b, a]],
    [make([["A", b, 61], ["B", a, 61]]), make([["B", 0, 61], ["C", a + 1, 61]]), [b, a]],
    [quoted(was), quoted(make([["Q", 0], ["A", a + 1, 61], ["B", a - 1, 61]]))],
    [keyed(was), keyed(make([["Q", 0], ["A", a + 1, 61], ["B", a - 1, 61]]))],
  ]) {
    for (const base of [listed(rows(limits, depth)), record(before)]) {
      assert.ok(check(after, before, base).fail.length);
      assert.ok(check(after, before, base, record(after)).fail.length);
      assert.ok(push(after, before, base).fail.length);
    }
  }
  const calm = make([["A", 0, 61], ["B", b, 61]]);
  // When both owners disappear use the older occupied order. The first
  // active slot cannot cover a second one after the first becomes quiet.
  const replaced = make([["A", 0, 60], ["B", a, 61]]);
  for (const [current, fails] of [
    [make([["C", 0, 61], ["D", a, 61]]), true],
    [make([["C", a, 61], ["D", 0, 60]]), false],
  ]) {
    const previous = listed(rows([a], depth));
    assert.equal(check(current, replaced, previous).fail.length > 0, fails);
    assert.equal(push(current, replaced, previous).fail.length > 0, fails);
  }
  const traded = make([["A", a, 61], ["C", 0, 61]]);
  for (const base of [listed(rows([0, b], depth)), record(calm)]) {
    assert.ok(check(traded, calm, base).fail.length);
    assert.ok(check(traded, calm, base, record(traded)).fail.length);
    assert.ok(push(traded, calm, base).fail.length);
  }
  // A shifted method must fit its own limit. A replacement must fit
  // both the earlier occupied order and the remaining limits one to one.
  const twoBefore = make([["A", b, 61], ["B", a, 61]]);
  // A project can also allow more than the default in the other dimension.
  const allowance = depth ? { branches: 18 } : { depth: 6 };
  for (const excess of [0, 1]) {
    const blocks = depth ? a : allowance.depth + excess;
    const branches = depth ? allowance.branches + excess : a;
    const body = "if(n){".repeat(blocks) + "return " + "n || ".repeat(branches - blocks) + "0;" + "}".repeat(blocks);
    const now = at(mixed([["B", 0, 61]], depth) + mixed([["D", 0, 61]]).replace("return 0;", body));
    const limits = rows([b, a], depth);
    assert.equal(judge(now, twoBefore, limits, limits, allowance).fail.length, excess);
  }
  const mixedShift = n => {
    const body = mixed([["D", n, 61]], depth);
    const extra = depth ? body.replace("return 0;", "return n || 0;") :
      body.replace("return n || ", "if(n){ return ").replace("0;", "0; }");
    return at(mixed([["B", 0, 61]], depth) + extra);
  };
  for (const base of [listed(rows([b, a], depth)), record(twoBefore)]) {
    for (const n of [a, a + 1]) {
      const now = mixedShift(n);
      assert.equal(check(now, twoBefore, base).fail.length > 0, n > a);
      assert.equal(push(now, twoBefore, base).fail.length > 0, n > a);
      assert.equal(check(now, twoBefore, base, record(now)).fail.length > 0, n > a);
    }
  }
  const three = make([["A", b, 61], ["B", a, 61], ["C", b + 1, 61]]);
  for (const base of [listed(rows([b, a, b + 1], depth)), record(three)]) {
    for (const [x, y, z, fails] of [[0, a, b + 1, false], [0, a + 1, b + 1, true], [0, a, b + 2, true], [a + 1, a, b, true]]) {
      const next = make([["B", x, 61], ["D", y, 61], ["E", z, 61]]);
      assert.equal(check(next, three, base).fail.length > 0, fails);
      assert.equal(push(next, three, base).fail.length > 0, fails);
      assert.equal(check(next, three, base, record(next)).fail.length > 0, fails);
    }
  }
  const text = quoted(make([["A", 0, 60], ["B", 0, 61]]));
  const warning = judge(at(text["src/a.js"].replace("return", "  n++;\nreturn")), text);
  assert.equal(warning.warnings.length, 1);
  assert.match(warning.warnings[0], /work \(line 2\)/);
  const keyedText = keyed(make([["first", 0, 60], ["second", 0, 61]]));
  const edited = at(keyedText["src/a.js"].replace("return", "  n++;\nreturn"));
  assert.match(judge(edited, keyedText).warnings[0], /work \(line 2\)/);

  // A moved, literal suffix has no corresponding declaration at the old path.
  const short = rows([a, a], depth).map(([key, n]) => [key, { ...n, lines: 3 }]);
  const numeric = n => mixed([["C", n]], depth).replace("work", '"work#2"');
  const ordinary = mixed([["A", a], ["B", 0]], depth);
  const otherFile = { "src/z.js": mixed([["X", a], ["Y", a]], depth) };
  const four = [...short, ...short.map(([key, n]) => [key.replace("a.js", "z.js"), n])];
  // Use the earlier declarations even when none of their full ids survived.
  // Check the edit, an unrelated push and the saved positions separately.
  const retained = (before, now, rows, worse) => {
    const text = listed(rows), saved = record(now);
    assert.equal(read(saved).listed.size, rows.length);
    for (const prior of [before, now]) {
      assert.deepEqual(check(now, prior, text).fail, []);
      assert.deepEqual(push(now, prior, text).fail, []);
      assert.deepEqual(check(now, prior, text, saved).fail, []);
      for (const changed of worse) {
        assert.ok(check(changed, prior, text).fail.length);
        assert.ok(push(changed, prior, text).fail.length);
      }
    }
    for (const changed of worse) {
      assert.ok(check(changed, now, saved).fail.length);
      assert.ok(push(changed, now, saved).fail.length);
    }
  };
  const pairFiles = (x, y) => ({ ...moved(mixed([["A", a]], depth) + numeric(x)),
    "src/y.js": mixed([["X", a], ["Y", y]], depth) });
  retained({ ...at(mixed([["A", a]], depth) + numeric(a)), ...otherFile }, pairFiles(a, a), four,
    [pairFiles(a + 1, a), pairFiles(a, a + 1)]);
  const larger = { ...short[1][1], branches: b, depth: depth ? b : 0 };
  const unequal = four.map(([key, n], i) => [key, i === 1 ? larger : n]);
  // The isolated list is not evidence for trading two standing limits.
  const trade = { ...at(mixed([["A", a]], depth) + numeric(a)), "src/z.js": mixed([["X", a], ["Y", a + 1]], depth) };
  assert.ok(checkPush(trade, unequal).fail.length);
  // The two vacant rows cannot cover a new breach after the other pair
  // has proved its own separate claims.
  const standing = at(mixed([["A", a]], depth) + numeric(a));
  const expanded = { ...standing, ...moved(mixed([["X", a]], depth)) };
  assert.ok(push(expanded, standing, listed(four)).fail.length);
  retained({ ...at(mixed([["A", a]], depth) + numeric(b)), ...otherFile }, pairFiles(b, a), unequal,
    [pairFiles(b + 1, a), pairFiles(a, a + 1)]);
  unresolved(pairFiles(a + 1, a), four, "work#2#1");
  // Moving just the literal leaves an unused ordinal at its old path.
  // Neither a short nor a long quiet neighbour claims a structural row.
  for (const [x, lines] of [[0, 3], [a, 3], [a, 60], [a, 61]]) {
    const rest = mixed([["A", x], ["B", 0, lines]], depth);
    const after = n => ({ ...at(rest), ...moved(numeric(n)) });
    retained(at(rest + numeric(a)), after(a), x ? short : short.slice(1), [after(a + 1)]);
  }
  // Exchange an ordinary method with a literal, leaving their compact rows
  // in place. Only the original pair has a first ordinary row.
  for (const path of ["src/z.js", "src/y.js"]) {
    const exchange = (x, y) => ({ ...at(mixed([["A", a]], depth) + numeric(x)), [path]: mixed([["B", y]], depth) });
    for (const cap of [a, b]) {
      const before = { ...at(mixed([["A", a], ["B", a]], depth)), "src/z.js": numeric(cap) };
      const entries = [...short, [four[3][0], cap === b ? larger : short[1][1]]];
      retained(before, exchange(cap, a), entries, [exchange(cap + 1, a), exchange(a, a + 1)]);
    }
  }
  const leading = mixed([["B", 0, 60]], depth);
  const notedLeading = leading.replace("return", "// explanation\nreturn");
  const repeatedLiteral = (quiet, n) => at((quiet + mixed([["A", n], ["D", b]], depth)).replaceAll("work", '"work#2"'));
  const literalRows = [short[1], [short[1][0] + "#2", larger]];
  retained(repeatedLiteral(leading, a), repeatedLiteral(notedLeading, a), literalRows, [repeatedLiteral(notedLeading, a + 1)]);
  unresolved(repeatedLiteral(notedLeading, a), literalRows, "work#2#3");
  const rooted = (quiet, n) => at(mixed([["Z", a]], depth) + repeatedLiteral(quiet, n)["src/a.js"]);
  retained(rooted(leading, a), rooted(notedLeading, a), [short[0], ...literalRows], [rooted(notedLeading, a + 1)]);
  const distinct = [rows([b], depth)[0], short[1]];
  for (const first of [true, false]) {
    const join = (left, right) => first ? left + right : right + left;
    // An older writer could keep only the last of two colliding rows.
    // Seeing the same three active methods again cannot restore the third.
    const lost = at(join(numeric(b), mixed([["A", a], ["B", a]], depth)));
    const overwritten = first ? short : [short[0], [short[1][0], larger]];
    assert.match(push(lost, lost, listed(overwritten)).fail[0][0], /prior source.*SHAPE_BASE/);
    const both = (quiet, x, y) => at(join(numeric(y), quiet + mixed([["A", x, 61]], depth)));
    retained(both(leading, b, a), both(notedLeading, b, a), distinct,
      [both(notedLeading, b + 1, a), both(notedLeading, b, a + 1)]);
    unresolved(both(notedLeading, b, a + 1), distinct, first ? "work#2#1" : "work#2");
    const names = (quiet, n) => at(join(quiet, mixed([["A", n, 61]], depth)).replaceAll("work", '"work#2"'));
    retained(names(leading, a), names(notedLeading, a), [rows([a, a], depth)[1]], [names(notedLeading, a + 1)]);
    unresolved(names(notedLeading, a + 1), [rows([a, a], depth)[1]], first ? "work#2#2" : "work#2#1");
  }
  // A compact ordinal counts a long, straight neighbour for position only.
  // It cannot displace a literal here or compete with it in another file.
  const retired = { "src/z.js": mixed([["X", a], ["Y", 0, 61]], depth) };
  const older = [...four.slice(0, 3), [four[3][0], { lines: 61, branches: 0, depth: 0 }]];
  const shorter = mixed([["A", a], ["B", 0, 60]], depth);
  const long = shorter.replace("  n++;", "  // explain\n  n++;");
  const single = mixed([["A", a]], depth);
  for (const first of [true, false]) {
    const together = (n, text) => first ? numeric(n) + text : text + numeric(n);
    const before = at(together(a, shorter));
    const after = at(together(a, long));
    assert.deepEqual(check(after, before, listed(short)).fail, []);
    assert.deepEqual(push(after, before, listed(short)).fail, []);
    // A leading comment can put two active declarations at the same old
    // spelling. Both still need separate limits after an unrelated push.
    const shifted = (x, y) => at(together(y, mixed([["B", 0, 61], ["A", x]], depth)));
    const same = shifted(a, a), text = listed(short);
    assert.deepEqual(check(same, same, text).fail, []);
    assert.deepEqual(push(same, same, text).fail, []);
    assert.deepEqual(check(same, same, text, record(same)).fail, []);
    for (const worse of [shifted(a + 1, a), shifted(a, a + 1)]) {
      assert.ok(check(worse, same, text).fail.length);
      assert.ok(push(worse, same, text).fail.length);
    }
    assert.ok(check(same, same, listed(short.slice(1))).fail.length);
  }
  for (const [fixture, entries, count] of [
    [n => at(numeric(n) + ordinary), short],
    [n => at(ordinary + numeric(n)), short],
    [n => at(numeric(n) + long), short],
    [n => at(long + numeric(n)), short],
    [n => ({ ...moved(single + numeric(n)), ...otherFile }), four],
    [n => ({ ...moved(single + numeric(n)), ...retired }), older, 3],
    [n => ({ ...moved(numeric(n) + single), ...retired }), older, 3],
  ]) {
    const now = fixture(a), worse = fixture(a + 1);
    const before = listed(entries), after = record(now);
    assert.equal(read(after).listed.size, count ?? entries.length);
    assert.deepEqual(checkPush(now, entries).fail, []);
    assert.deepEqual(check(now, now, before, after).fail, []);
    for (const base of [before, after]) {
      assert.deepEqual(check(now, now, base).fail, []);
      assert.deepEqual(push(now, now, base).fail, []);
      assert.ok(check(worse, now, base).fail.length);
      assert.ok(push(worse, now, base).fail.length);
    }
  }
  const literal = moved(mixed([["A", a, 61]], depth).replace("work", '"work#2"'));
  // Moving an ordinary method cannot turn its allowance into a literal's.
  assert.equal(checkPush(literal, short.slice(0, 1)).fail[0]?.kind, "function");
  const legacy = listed([[next, rows([a], depth)[0][1]]]);
  assert.deepEqual(check(literal, literal, legacy).fail, []);
  assert.deepEqual(check(literal, literal, legacy, record(literal)).fail, []);
  assert.deepEqual(verdict({ config: cfg({}), found: survey(literal, cfg({})), baselineText: legacy }).fail, []);
  const pair = listed(rows([a, a], depth));
  for (const name of ["work", '"work#2"']) {
    const move = n => moved(mixed([["A", a, 61]], depth) + mixed([["B", n, 61]], depth).replace("work", name));
    const same = move(a), worse = move(a + 1);
    for (const text of [pair, record(same)]) {
      assert.deepEqual(check(same, same, pair, text).fail, []);
      assert.deepEqual(push(same, same, text).fail, []);
      assert.ok(check(worse, same, text).fail.length);
      assert.ok(push(worse, same, text).fail.length);
    }
  }
}
console.log("ok   function length advice, previous records, moves, depth, branches and repeated names");
