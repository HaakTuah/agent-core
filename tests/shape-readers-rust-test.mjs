// #3392, choice 030. Hold Rust source to the existing function marks and preserve gaps in coverage.
import assert from "node:assert/strict";
import { reading } from "../scripts/shape-readers.mjs";
import { survey, verdict } from "../scripts/shape.mjs";
import { numbersOf, written } from "../scripts/shape-baseline.mjs";
import { cfg, config, ids, listed, mended } from "../scripts/shape-scratch.mjs";
import { LARGEST, MOST_NODES } from "../scripts/tree-walk.mjs";

const file = "src/lib.rs";
const rust = text => reading(file, text);
const sample = `trait Reader {
    fn needed(&self);
    fn ready(&self) -> bool { true }
}
impl Reader for Unit {
    fn needed(&self) {
        let s = r#"if false { fn fake() {} }"#;
        // fn skip() { loop {} }
        let c = '}';
        let keep = |a, b| { if a && b { 1 } else { 0 } };
        let plain = || true;
        if let Some(x) = self.get() {
            match x {
                0 | 1 if self.ready() || plain() => {}
                _ => for _ in 0..1 { loop { break; } }
            }
        } else if false { } else { while false {} }
        fn local<'a>(s: &'a str) -> &'a str { s }
    }
}
generate! { fn generated() {} }`;
const read = rust(sample);
assert.equal(read.reader, "rust-tree");
assert.equal(read.imports, null);
assert.deepEqual(read.functions.map(f => [f.name, f.line, f.lines, f.branches, f.depth]), [
  ["ready", 3, 1, 0, 0], ["needed", 6, 14, 9, 4], ["keep", 10, 1, 2, 1], ["local", 18, 1, 0, 0],
]);
assert.deepEqual(rust(sample.replaceAll("\n", "\r\n")).functions.map(f => f.lines), [1, 14, 1, 1]);
const branchy = (n = 16) => `fn work() { ${"if true {} ".repeat(n)}}`;
const nested = "fn root() { if true { if true { if true { if true { if true {} } } } } }";
const at = text => ({ [file]: text });
const check = (now, before = {}, baseline = listed([])) => verdict({
  config: cfg(), at: "checks/shape.json", self: "core/scripts/shape.mjs",
  found: survey(now, cfg()), baselineText: baseline,
  base: { name: "main", config: config(), baseline, standing: () => ({ texts: before }) },
});
const mixed = { ...at(branchy()), "src/b.rs": nested, "src/m.js": "export function js(){}", "src/broken.rs": "fn bad() {" };
const partial = survey(mixed, cfg());
assert.deepEqual(ids(partial), ["function: src/b.rs#root", "function: src/lib.rs#work", "lost: src/broken.rs"]);
assert.equal(partial.read.functions, 3);
assert.ok(partial.unsure.has(file));
const failures = check(mixed).fail.flat().join("\n");
assert.ok(mended(failures));
assert.match(failures, /16 branch points/);
assert.match(failures, /5 deep/);
assert.match(failures, /Rust/);
assert.match(failures, /broken\.rs/);
assert.deepEqual(ids(survey(at(branchy(15)), cfg())), []);
assert.deepEqual(ids(survey(at(branchy()), cfg(), new Set([file]))), []);
assert.deepEqual(ids(survey(at(`#[test]\n${branchy()}\n#[cfg(test)] mod tests { ${nested} }`), cfg())), []);
const attributes = `# /* why */ [test /* unit */] ${branchy()}
#[cfg /* here */ ( // enabled
  test )] mod checks { ${nested} }
#[cfg(not(test))] fn release() {}
#[cfg(feature = "test")] fn optional() {}
#[test_case] fn parameter() {}`;
assert.deepEqual(rust(attributes).functions.map(f => f.name), ["release", "optional", "parameter"]);
const inherited = check(at(branchy()), at(branchy()));
assert.deepEqual(inherited.fail, []);
assert.match(inherited.notes.join("\n"), /Rust/);
assert.equal(check(at(branchy(17)), at(branchy())).fail.length, 1);
const long = `fn work() {\n${"    // a reason\n".repeat(59)}}`;
const advice = check(at(long));
assert.deepEqual(advice.fail, []);
assert.match(advice.warnings[0], /work.*61 lines/);
assert.deepEqual(check(at("\n" + long), at(long)).warnings, []);
assert.deepEqual(ids(survey(at(long), cfg())), []);
const crlf = ("\n".repeat(50) + long).replaceAll("\n", "\r\n");
assert.deepEqual(check(at(crlf), at(long)).warnings, []);
assert.match(check(at(crlf.replace("reason", "detail")), at(long)).warnings[0], /61 lines/);
assert.doesNotMatch(check({ "src/main.js": "export function run() {}" }).notes.join("\n"), /Rust/);

// The grammar predates a valid use of raw as an identifier. Recovery cannot certify the file.
for (const bad of ["fn f(raw:u32){let _ = &raw;}", "fn f() {", "fn broken(", "<b>markup</b>", "../lib.rs", " ".repeat(LARGEST.rust + 1)]) {
  assert.equal(rust(bad).functions, null);
}
assert.deepEqual(rust("").functions, []);
assert.equal(rust("fn f(){if let Some(x)=a && let Some(y)=b && x && y {}}").functions[0].branches, 4);
assert.deepEqual(rust("impl A { fn run() {} } impl B { fn run() {} }").functions.map(f => f.owner), ["A", "B"]);
const implementation = (header, n) => `impl ${header} { ${branchy(n)} }`;
for (const [a, b] of [["First for Item", "Second for Item"], ["Store<u8>", "Store<u16>"],
  ["Trait<u8> for Store", "Trait<u16> for Store"], ["Item", "Trait for Item"],
  ["a::Item", "b::Item"], ["<T> Read for Store<T> where T: A", "<T> Read for Store<T> where T: B"]]) {
  const old = implementation(a, 16), small = implementation(b, 15), big = implementation(b, 16);
  const owners = rust(old + small).functions.map(f => f.owner);
  assert.notEqual(owners[0], owners[1]);
  assert.ok(owners.every(owner => owner.length > 0 && owner.length <= 256));
  assert.deepEqual(check(at(small + old), at(old + small)).fail, []);
  assert.ok(check(at(big), at(old)).fail.length);
  assert.ok(check(at(big + implementation(a, 15)), at(old + small)).fail.length);
  const prior = survey(at(old + small), cfg());
  const text = written(new Map([...prior.entries].map(([id, entry]) => [id, numbersOf(entry.n)])), {}, null, prior.slots, true);
  assert.deepEqual(check(at(small + old), at(old + small), text).fail, []);
  assert.ok(check(at(big), at(old + small), text).fail.length);
}
for (const item of ["const", "static"]) {
  const scope = (name, n) => `${item} ${name}: () = { ${branchy(n)} };`;
  const a = scope("A", 16), b = scope("B", 15);
  const owners = rust(a + b).functions.map(fn => fn.owner);
  assert.notEqual(owners[0], owners[1]);
  assert.deepEqual(check(at(b + a), at(a + b)).fail, []);
  assert.ok(check(at(scope("B", 16)), at(a + b)).fail.length);
  assert.ok(check(at(scope("B", 16) + scope("A", 15)), at(a + b)).fail.length);
}
// Compare both sides of the rewrite. A surviving method, even one below
// the marks, cannot take the allowance carried off by a deleted file.
const record = texts => {
  const prior = survey(texts, cfg());
  return written(new Map([...prior.entries].map(([id, e]) => [id, numbersOf(e.n)])), {}, null, prior.slots, true);
};
const compare = (now, before, baselineText, baseline = record(before)) => verdict({
  config: cfg(), at: "checks/shape.json", self: "core/scripts/shape.mjs",
  found: survey(now, cfg()), baselineText,
  base: { name: "main", config: config(), baseline, standing: () => ({ texts: before }) },
}).fail;
for (const body of [branchy(), implementation("Owner", 16), implementation("Owner", 16).replace("work", "r#type")]) {
  const then = { "src/a#old.RS": body }, next = { "src/b#new.rs": body };
  assert.deepEqual(check(next, then).fail, []);
  for (const baseline of [record(then), record(next)]) {
    assert.deepEqual(compare(next, then, baseline), []);
    assert.ok(compare({ ...then, ...next }, then, baseline).length);
    assert.ok(compare({ ...next, "src/extra.rs": body }, then, baseline).length);
  }
  assert.deepEqual(check(next, next, record(then)).fail, []);
  const prior = { ...then, "src/b#new.rs": body.replace("if true {}", "") };
  assert.ok(compare(next, prior, record(prior)).length);
  assert.ok(compare(next, prior, record(next)).length);
}
// A block declaring a local function can occur anywhere the grammar
// accepts a constant expression, including a discriminant or array bound.
for (const scope of [
  (name, n) => `enum Status { ${name} = { ${branchy(n)} 1 } }`,
  (name, n) => `enum ${name} { Ready = { ${branchy(n)} 1 } }`,
  (name, n) => `struct Data { ${name}: [u8; { ${branchy(n)} 1 }] }`,
  (name, n) => `fn ${name}() -> [u8; { ${branchy(n)} 1 }] { [1] }`,
  (name, n) => `fn f() { let (${name},) = ({ ${branchy(n)} 1 },); }`,
  (name, n) => `type ${name} = [u8; { ${branchy(n)} 1 }];`,
]) {
  const before = at(scope("First", 16)), other = at(scope("Second", 16));
  assert.ok(check(other, before).fail.length);
  assert.ok(compare(other, before, record(before)).length);
  assert.ok(compare(other, before, record(other)).length);
  assert.deepEqual(compare(before, before, record(before)), []);
}
// Leaving unrelated code or another owner behind does not prevent a
// split. A surviving method, ambiguous move or second copy never qualifies.
const moved = implementation("A", 16), rest = implementation("B", 15);
const combined = at(moved + rest), split = { ...at(rest), "src/split.rs": moved };
assert.deepEqual(check(split, combined).fail, []);
for (const baseline of [record(combined), record(split)]) {
  assert.deepEqual(compare(split, combined, baseline), []);
  for (const text of [implementation("A", 15), moved, implementation("B", 16)]) {
    assert.ok(compare({ ...split, ...at(text) }, combined, baseline).length);
  }
  assert.ok(compare({ ...split, "src/second.rs": moved }, combined, baseline).length);
  assert.ok(compare({ ...split, "src/split.rs": implementation("A", 17) }, combined, baseline).length);
}
assert.deepEqual(check(split, split, record(combined)).fail, []);
assert.ok(check({ ...split, "src/second.rs": implementation("A", 15) }, combined).fail.length);
assert.ok(check(split, { ...combined, "src/other.rs": moved }).fail.length);

// The same name can occur in independent bindings inside one function.
// Deleting one binding must not promote its quiet sibling.
for (const binding of [
  (name, n) => `${name}: [u8; { ${branchy(n)} 0 }]`,
  (name, n) => `(${name},): ([u8; { ${branchy(n)} 0 }],)`,
]) {
  const declaration = (...params) => at(`fn caller(${params.join(", ")}) {}`);
  const first = binding("first", 16), last = binding("last", 15);
  const before = declaration(first, last), after = declaration(binding("last", 16));
  assert.ok(check(after, before).fail.length);
  assert.ok(compare(after, before, record(before)).length);
  assert.ok(compare(after, before, record(after)).length);
  assert.deepEqual(compare(declaration(last, first), before, record(before)), []);
}
const arm = (pattern, n, guard) => at(`fn caller(value: u8) { match value {
  ${pattern} if ${guard} => { ${branchy(n)} }, _ => {}
} }`);
const earlier = arm("first", 16, "true");
assert.ok(check(arm("last", 16, "true"), earlier).fail.length);
assert.deepEqual(check(arm("first", 16, "false"), earlier).fail, []);

// A guard changes the caller's branches, never the arm's binding.
// Keep anonymous patterns and complete alternatives as distinct owners.
for (const pattern of ["first", "_", "0 | 1", "item @ 1..=3"]) {
  const guarded = arm(pattern, 16, "/* guard */ true");
  const plain = at(guarded[file].replace(" if /* guard */ true", ""));
  const before = rust(guarded[file]).functions, after = rust(plain[file]).functions;
  assert.equal(before[0].branches, after[0].branches + 1);
  assert.equal(before[1].owner, after[1].owner);
  assert.deepEqual(check(plain, guarded).fail, []);
  assert.deepEqual(compare(plain, guarded, record(guarded)), []);
  assert.deepEqual(compare(guarded, plain, record(guarded)), []);
  const other = arm("last", 16, "true");
  assert.ok(check(other, plain).fail.length);
  assert.ok(compare(other, plain, record(plain)).length);
  assert.ok(compare(other, plain, record(other)).length);
}

// A repeated binding identifies a set of arms. Each arm has its own
// scope even when its body is empty or the function is below the marks.
{
  const sibling = (guard, n, pattern = "Some(x)") =>
    `${pattern}${guard ? " if " + guard : ""} => { ${n ? branchy(n) : ""} }`;
  const match = (...arms) => at(`fn caller(v: Option<u8>) { match v { ${arms.join(", ")}, None => {} } }`);
  const checkLists = (before, after, ok) => {
    const old = record(before), next = record(after);
    for (const failures of [check(after, before).fail, compare(after, before, old), compare(after, before, next)]) {
      assert.equal(!failures.length, ok, JSON.stringify({ before, after, failures }));
    }
  };
  const a = n => sibling("x == 0", n), b = n => sibling("", n), c = n => sibling("x == 1", n);
  for (const [left, right] of [[a, b], [b, a], [a, c]]) {
    const single = match(right(16)), both = match(left(15), right(16));
    for (const rest of [single, match(left(), right(16))]) {
      checkLists(both, rest, true);
      checkLists(rest, both, true);
      checkLists(match(left(16), right(15)), rest, false);
      checkLists(rest, match(left(16), right(15)), false);
    }
    checkLists(both, match(right(16), left(15)), true);
    checkLists(both, match(right(15), left(16)), false);
    checkLists(both, match(right(17)), false);
    checkLists(match(left(16), right()), match(left(), right(16)), false);
    checkLists(match(left(16), right()), match(right(16), left()), false);
  }
  checkLists(match(a(16), b(15)), match(c(16), b(15)), true);
  const pair = arm => ({ ...match(arm(16)), "src/b.rs": match(a(17))[file] });
  checkLists(pair(a), pair(b), true);
  checkLists(match(a(15), b(16)), match(sibling("x /* guard */ == 0", 15), b(16)), true);
  checkLists(match(a(15), a(16)), match(a(), a(16)), true);
  checkLists(match(a(16), a(15)), match(a(), a(16)), false);
  checkLists(match(a(16), a(15)), match(a(16)), false);
  // The same input may be matched again in the same caller. Sibling
  // selectors still distinguish their owners across statements.
  const statement = arm => `match v { ${arm}, _ => {} }`;
  const series = (...arms) => at(`fn caller(v: Option<u8>) { ${arms.map(statement).join(" ")} }`);
  const quiet = "None => {}";
  for (const [left, right] of [[a, b], [a, c], [c, a]]) {
    const before = series(left(15), right(16)), one = series(right(16));
    for (const after of [one, series(left(), right(16)), series(right(16), left(15))]) {
      checkLists(before, after, true);
      checkLists(after, before, true);
      checkLists(series(left(16), right(15)), after, false);
      checkLists(after, series(left(16), right(15)), false);
    }
    for (const after of [series(quiet, right(16)), series(right(16), quiet)]) {
      checkLists(one, after, true);
      checkLists(after, one, true);
      checkLists(series(right(15)), after, false);
    }
    checkLists(series(left(16), right()), series(left(), right(16)), false);
  }
  const two = (first, last) => ({ ...match(first), "src/b.rs": match(last)[file] });
  for (const [from, to] of [[a, b], [a, c], [c, b]]) {
    for (const n of [15, 16]) {
      const before = two(from(n), from(17)), after = two(to(n), to(17));
      checkLists(before, after, true);
      checkLists(after, before, true);
      checkLists(before, two(to(n + 1), to(17)), false);
      checkLists(before, two(to(n), to(18)), false);
    }
  }
  checkLists(two(a(16), c(17)), two(c(16), b(17)), true);
  checkLists(two(a(16), c(17)), two(c(17), b(16)), false);
  const binding = (v, n) => `let (x,) = ({ ${n ? branchy(n) : ""} ${v} },);`;
  const local = (...items) => at(`fn caller() { ${items.join(" ")} }`);
  for (const empty of ["let (x,) = (1,);", "#[cfg(test)] " + binding(0, 17), binding(1), binding(1, 15)]) {
    const first = binding(0, 16);
    for (const rest of [local(first, empty), local(empty, first)]) {
      checkLists(local(first), rest, true);
      checkLists(rest, local(first), true);
      checkLists(rest, local(binding(0, 17)), false);
    }
  }
  checkLists(local(binding(0, 16), binding(1, 15)), local(binding(1, 16)), false);
  checkLists(local(binding(0, 15), binding(1, 16)), local(binding(1, 16)), true);
  // A predicate can itself contain closures, blocks or a second match.
  // The operator, literal or parameter still belongs to its declaration.
  const swap = (left, right, wrap) => {
    const before = wrap(left(16), right(15));
    checkLists(before, wrap(right(15), left(16)), true);
    checkLists(before, wrap(right(16), left(15)), false);
  };
  for (const guard of [
    i => "[0u8].into_iter().any(|a| a " + (i ? "!=" : "==") + " x)",
    i => "[x].iter().any(|n| { *n == " + i + " })",
    i => "match x { " + i + " => true, _ => false }",
  ]) swap(n => sibling(guard(0), n), n => sibling(guard(1), n), match);
  for (const value of [
    i => "match 1 { " + i + " => 0, _ => 1 }",
    i => "[1].into_iter().any(|x| { x == " + i + " })",
  ]) swap(n => binding(value(0), n), n => binding(value(1), n), local);
  const closure = args => n => "let f = |" + args + "| { " + "if true {} ".repeat(n) + "};";
  swap(closure(""), closure("x: u8"), local);
  const argument = arg => n => "Some(1).map(|" + arg + "| { " + "if true {} ".repeat(n) + "});";
  swap(argument("x"), argument("y"), local);
  const assigned = (...arms) => at("fn caller(v: Option<u8>) { let _ = match v { " + arms.join(", ") + ", _ => {} }; }");
  swap(a, b, assigned);
  checkLists(assigned(a(15), b(16)), assigned(b(16)), true);
  checkLists(assigned(a(16), b(15)), assigned(b(16)), false);
  checkLists(local(closure("")(17), closure("x: u8")(15)), local(closure("")(16), closure("x: u8")(14)), true);
  const inner = n => "let _ = match 1 { x => { " + branchy(n) + " } };";
  for (const [item, spare] of [
    [n => binding(0, n), binding(0)],
    [n => binding(0, n), binding(0).replace("{ ", "{ fn other() {} ")],
    [inner, "let _ = match 2 { _ => {} };"],
  ]) {
    for (const withSpare of [n => local(item(n), spare), n => local(spare, item(n))]) {
      checkLists(local(item(16)), withSpare(16), true);
      checkLists(withSpare(16), local(item(16)), true);
      checkLists(local(item(16)), withSpare(17), false);
    }
  }
  checkLists(local(binding(0, 16), binding(0, 15)), local(binding(0, 16)), false);
  // Neither initializer changes when both local functions shrink.
  checkLists(local(binding(0, 17), binding(1, 15)), local(binding(0, 16), binding(1, 14)), true);
  // A last unmatched duplicate is not a unique move. A new declaration
  // shifted the positions, leaving no proof for the third occurrence.
  const blocks = (a, b) => `{ ${branchy(a)} } { ${branchy(b)} }`;
  checkLists(local(blocks(16, 15)), local(implementation("Other", 15), blocks(15, 16)), false);
  checkLists(local(blocks(16, 15)), {
    ...local(implementation("Other", 15), `{ ${branchy(15)} }`),
    "src/b.rs": local(`{ ${branchy(16)} }`)[file],
  }, false);
  // A list from the earlier reader needs the base to recover the arm.
  const old = match(a(15), b(16)), raised = match(a(15), b(17));
  const saved = JSON.parse(record(raised)), id = `function: ${file}#work`;
  assert.ok(saved.functionPositions[id][1].length <= 256);
  saved.functionPositions[id][1] = rust(old[file]).functions[2].owner;
  const prior = JSON.stringify(saved);
  assert.match(compare(old, old, prior, prior).flat().join("\n"), /--write/);
  assert.deepEqual(compare(raised, old, record(raised), prior), []);
  const other = match(a(17), b(15));
  assert.ok(compare(other, old, record(other), prior).length);
  const nested = (first, second) => at(`fn f(v: u8) { match v {
    x if x > 1 => { match x { y => { ${first ? branchy(first) : ""} } } },
    x => { match x { y => { ${branchy(second)} } } }
  } }`);
  checkLists(nested(16, 15), nested(0, 16), false);
  checkLists(nested(15, 16), nested(0, 16), true);
  const survivor = at(`fn f(v: u8) { match v { x => { match x { y => { ${branchy(16)} } } } } }`);
  checkLists(nested(15, 16), survivor, true);
  checkLists(nested(16, 15), survivor, false);
  // A retained allowance covers its earlier ceiling, never a neighbour's.
  checkLists(match(a(17), b(16)), match(b(17)), false);
  checkLists(match(a(17), b(16)), match(a(17)), true);
  checkLists(match(a(15), b(16)), match(b(16), a(16)), false);
  checkLists(match(a(16), b()), match(b(), a(16)), true);
  checkLists(match(a(16), b(15)), match(a(16), b(15), c(16)), false);
  const repeated = (a, b) => at(`fn caller() {
    let (x,) = ({ ${a ? branchy(a) : ""} 0 },);
    let (x,) = ({ ${b ? branchy(b) : ""} 1 },);
  }`);
  checkLists(repeated(15, 16), repeated(0, 16), true);
  checkLists(repeated(16, 15), repeated(0, 16), false);
  const many = Array.from({ length: 200 }, (_, i) => sibling("x == " + i, i === 199 ? 16 : 0));
  const crowded = match(...many);
  assert.equal(survey(crowded, cfg()).read.functions, 2);
  checkLists(crowded, match(...many.toReversed()), true);
  const otherMatch = (a, b) => at(`fn caller(u: u8, v: u8) {
    match u { x => { ${a ? branchy(a) : ""} } }
    match v { x => { ${b ? branchy(b) : ""} } }
  }`);
  const remaining = at(`fn caller(u: u8, v: u8) { match v { x => { ${branchy(16)} } } }`);
  for (const rest of [remaining, otherMatch(0, 16)]) {
    checkLists(otherMatch(16, 15), rest, false);
    checkLists(otherMatch(15, 16), rest, true);
  }
  const attr = (a, b) => at(`fn caller(v: u8) { match v {
    #[cfg(windows)] x => { ${a ? branchy(a) : ""} },
    #[cfg(unix)] x => { ${b ? branchy(b) : ""} },
  } }`);
  checkLists(attr(16, 15), attr(0, 16), false);
  checkLists(attr(15, 16), attr(0, 16), true);
  checkLists(match(sibling("{ x == 0 }", 15), sibling("{ x == 1 }", 16)), match(sibling("{ x == 1 }", 16)), true);
}

// The saved list alone must distinguish a moved breach from a copy.
const sparse = { ...at(branchy()), "src/b.rs": branchy(15) };
const renamed = { "src/c.rs": branchy(), "src/b.rs": branchy(15) };
const standalone = now => verdict({ config: cfg(), at: "checks/shape.json", self: "core/scripts/shape.mjs",
  found: survey(now, cfg()), baselineText: record(sparse) }).fail;
assert.ok(standalone(renamed).length);
assert.ok(standalone({ "src/c.rs": branchy(15), "src/b.rs": branchy() }).length);
assert.match(compare(renamed, sparse, record(sparse)).flat().join("\n"), /--write/);
assert.deepEqual(compare(renamed, sparse, record(renamed)), []);
assert.ok(standalone({ ...sparse, ...renamed }).length);
assert.ok(standalone({ ...renamed, "src/copy.rs": branchy() }).length);

const borrow = at("fn f(raw:u32){let _ = &raw;}");
const gap = "lost: " + file;
const explained = reason => JSON.stringify({ ...JSON.parse(record(borrow)), grown: { [gap]: reason } });
const reviewed = explained("Borrows of raw are outside the grammar.");
// Restoration still needs both lists to name the declaration at its
// actual position. An edited position cannot borrow an adjacent limit.
{
  const pair = (name, n) => at(implementation("A", 15) + implementation(name, n));
  const original = pair("B", 16), entry = `function: ${file}#work`;
  const saved = JSON.parse(record(original));
  const held = { ...saved, listed: { ...saved.listed, [gap]: true }, grown: JSON.parse(reviewed).grown };
  const prior = JSON.stringify(held);
  for (const missing of [{ ...held, grown: {} }, { ...held, listed: saved.listed }]) {
    assert.ok(compare(original, borrow, record(original), JSON.stringify(missing)).length);
  }
  assert.deepEqual(compare(original, borrow, record(original), prior), []);
  for (const changed of [pair("C", 16), pair("B", 17), at(implementation("B", 16))]) {
    const failed = compare(changed, borrow, record(changed), prior);
    assert.match(failed.flat().join("\n"), /work.*\(line /);
  }
  saved.functionPositions[entry][0] = 3;
  assert.ok(compare(original, borrow, JSON.stringify(saved), prior).length);
}
// A retained slot in an unread file cannot stand in for a different
// selector that moved into the same position.
{
  const statement = (v, n) => `match x { y if y == ${v} => { ${branchy(n)} }, _ => {} }`;
  const source = (...statements) => at(`fn caller(x: u8) { ${statements.join(" ")} }`);
  const before = source(statement(0, 16), statement(1, 15));
  const held = JSON.parse(record(before));
  held.listed[gap] = true;
  held.grown = JSON.parse(reviewed).grown;
  const restored = now => compare(now, borrow, record(now), JSON.stringify(held));
  assert.deepEqual(restored(before), []);
  assert.deepEqual(restored(source(statement(2, 16), statement(1, 15))), []);
  assert.ok(restored(source(statement(1, 16))).length);
  assert.ok(restored(source(statement(1, 16), statement(0, 15))).length);
}
assert.deepEqual(compare(borrow, {}, reviewed), []);
assert.ok(compare(borrow, {}, explained(" ")).length);
assert.ok(compare(at("fn g("), borrow, reviewed, reviewed).length);
assert.ok(compare(at("fn g("), borrow, explained(" Borrows of raw are outside the grammar. "), reviewed).length);
for (const text of [null, "fn g(){}\0", " ".repeat(LARGEST.rust + 1)]) assert.ok(compare(at(text), {}, reviewed).length);
assert.deepEqual(check(at("fn bad(\n"), at("fn bad(\r\n")).fail, []);
assert.ok(check(at("fn bad(\r"), at("fn bad(\n")).fail.length);
const type = "A".repeat(280);
assert.notEqual(rust(implementation(type, 16)).functions[0].owner, rust(implementation(type + "B", 16)).functions[0].owner);
assert.deepEqual(compare(at(implementation(type, 16)), at(implementation(type, 16)), record(at(implementation(type, 16)))), []);
const optional = (condition, n) => `#[cfg(${condition})] ${implementation("Read for Store<u8>", n)}`;
assert.ok(check(at(optional("windows", 16)), at(optional("unix", 16))).fail.length);
assert.deepEqual(check(at(implementation("Read /* bytes */ for Store< u8 >", 16)),
  at(implementation("Read for Store<u8>", 16))).fail, []);
assert.deepEqual(check(at("fn bad("), at("fn bad(")).fail, []);
assert.ok(check(at("fn changed("), at("fn bad(")).fail.length);
assert.ok(check(at(null), at(null)).fail.length);
assert.deepEqual(ids(survey(at(branchy().replace("work", "r#mod")), cfg())), ["function: src/lib.rs#r#mod"]);
for (const value of [null, 1e50, {}]) assert.ok(rust(value).failure);
assert.equal(rust("fn a() {}\0fn b() {}").functions, null);
const { read: parseRust } = await import("../scripts/rust-functions.mjs");
let deleted = false;
assert.equal(parseRust((language, text, budget) => {
  assert.equal(language, "rust");
  assert.equal(text.length, LARGEST.rust);
  assert.equal(budget, 1800);
  return null;
}, " ".repeat(LARGEST.rust)), null);
assert.equal(parseRust(() => ({ rootNode: { descendantCount: MOST_NODES + 1 },
  delete() { deleted = true; } }), "fn x() {}"), null);
assert.ok(deleted);
assert.equal(rust("fn next() {}").functions.length, 1);
console.log("ok   Rust functions, control blocks, partial coverage, old allowances and advisory length");
