// #3392. The conditional step may list existing Rust breaches alone.
// Run this check and its writer against a scratch project. No project code runs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { root, scratchRepositories } from "../scripts/scratch-core.mjs";
import { reading as dose } from "../scripts/dose.mjs";
import { shape as state } from "../scripts/state-report.mjs";
import { mended } from "../scripts/mend.mjs";
import { config, long, lostBaseline } from "../scripts/shape-scratch.mjs";
import { shapeReadsParsed } from "../scripts/step-checks-shape.mjs";

const { env, fresh, git, run, tmp } = scratchRepositories("shape-rust-");
const dir = fresh("mixed");
const at = name => path.join(dir, name);
for (const folder of ["checks", "src", "outside"]) fs.mkdirSync(at(folder));
const baseline = "checks/shape-baseline.json", cfg = "checks/shape.json";
const put = (name, text) => fs.writeFileSync(at(name), text);
const get = name => fs.readFileSync(at(name), "utf8");
const project = { manifest: "", root: dir, read: get };
const check = (...args) => run(dir, path.join(root, "scripts/shape.mjs"), cfg, ...args);
const commit = () => { git(dir, "add", "-A"); git(dir, "commit", "-qm", "before"); };
const branchy = (n = 16) => `fn work() { ${"if true {} ".repeat(n)}}`;
put(cfg, config());
put(baseline, lostBaseline);
put("outside/other.rs", "fn f(");
assert.equal(shapeReadsParsed(project, "rust-tree"), null);
put("src/before.rs", branchy());
assert.match(shapeReadsParsed(project, "rust-tree"), /Rust.*--write/);
commit();
env.SHAPE_BASE = "HEAD";
assert.equal(dose("", dir).read, 1);
const old = check();
assert.equal(old.status, 0, old.out);
assert.match(old.out, /1 of 1 files measured, 1 function/);
put("src/new.rs", branchy(17));
env.SHAPE_BASE = "";
const local = check("--write");
assert.equal(local.status, 0, local.out);
assert.deepEqual(Object.keys(JSON.parse(get(baseline)).listed), ["function: src/before.rs#work"]);
put(baseline, lostBaseline);
env.SHAPE_BASE = "HEAD";
const changed = check("--write");
assert.equal(changed.status, 0, changed.out);
const now = JSON.parse(get(baseline));
assert.ok(now.reads.includes("rust-tree"));
assert.deepEqual(Object.keys(now.listed), ["function: src/before.rs#work"]);
const newBreach = check();
assert.notEqual(newBreach.status, 0);
assert.match(newBreach.out, /new\.rs/);
assert.ok(mended(newBreach.out, { from: dir }));
put("src/new.rs", "fn work() {}");
assert.equal(shapeReadsParsed(project, "rust-tree"), null);
const again = check("--write");
assert.equal(again.status, 0, again.out);
assert.deepEqual(JSON.parse(get(baseline)), now);
commit();

// Excluding a file that still stands is no evidence that its finding went away.
put(cfg, config({ code: ["src/new.rs"] }));
const omitted = check();
assert.equal(omitted.status, 0, omitted.out);
assert.match(omitted.out, /2 outside the config/);
assert.doesNotMatch(omitted.out, /no longer stand/);
assert.notEqual(check("--write").status, 0);
assert.deepEqual(JSON.parse(get(baseline)), now);
put(cfg, config());

put("src/mixed.js", long("big", 62));
put("src/new.rs", branchy());
for (const invalid of ["fn incomplete(", Buffer.from([47, 47, 255])]) {
  put("src/before.rs", invalid);
  assert.throws(() => dose("", dir), /Rust/);
  const report = state(dir, "");
  assert.equal(report.count, 1);
  assert.match(report.why, /Rust/);
  const bad = check();
  assert.notEqual(bad.status, 0, bad.out);
  assert.match(bad.out, /1 of 2 files measured.*1 unread/);
  for (const file of ["before.rs", "mixed.js", "new.rs"]) assert.ok(bad.out.includes(file), bad.out);
  assert.ok(mended(bad.out, { from: dir }), bad.out);
  const refused = check("--write");
  assert.notEqual(refused.status, 0, refused.out);
  assert.deepEqual(JSON.parse(get(baseline)), now);
}
// A manual edit cannot erase an old breach while the file is unread.
put("src/before.rs", "fn incomplete(");
put(baseline, JSON.stringify({ ...now, listed: {} }));
assert.match(check().out, /unread Rust/);

// Neither a hash in a path nor a raw identifier or ordinal may hide the file's old entries.
const tagged = "src/odd#name.RS";
put(cfg, config({ code: [tagged] }));
put(baseline, lostBaseline);
const method = branchy().replace("work", "r#type");
put(tagged, `impl A { ${method} } impl B { ${method} }`);
const added = check("--write");
assert.equal(added.status, 0, added.out);
assert.deepEqual(JSON.parse(get(baseline)).listed, {});
commit();
assert.equal(check("--write").status, 0);
const held = get(baseline);
assert.equal(Object.keys(JSON.parse(held).listed).length, 2);
put(tagged, "fn unfinished(");
const unread = check("--write");
assert.notEqual(unread.status, 0, unread.out);
assert.equal(get(baseline), held);

// An older project can adopt the reader while some sources remain unread.
const binary = "src/bytes.rs", partial = "src/unfinished.rs";
const bytes = Buffer.from([47, 47, 255]);
put(cfg, config({ code: [binary, partial] }));
put(baseline, lostBaseline);
put(binary, bytes);
put(partial, "fn unfinished(");
commit();
for (const result of [check(), check("--write"), check()]) {
  assert.equal(result.status, 0, result.out);
  assert.match(result.out, /0 of 2 files measured.*2 unread/);
  assert.match(result.out, /bytes\.rs/);
  assert.match(result.out, /unfinished\.rs/);
}
const losses = get(baseline);
assert.deepEqual(JSON.parse(losses).listed, { ["lost: " + binary]: true, ["lost: " + partial]: true });
for (const previous of [lostBaseline, losses]) {
  put(baseline, previous);
  if (previous === losses) commit();
  for (const [name, value] of [[binary, Buffer.from([47, 47, 254])], [partial, "fn other("]]) {
    const original = fs.readFileSync(at(name));
    put(name, value);
    for (const failure of [check(), check("--write")]) {
      assert.notEqual(failure.status, 0, failure.out);
      assert.ok(failure.out.includes(name) && mended(failure.out, { from: dir }), failure.out);
      assert.equal(get(baseline), previous);
    }
    put(name, original);
  }
}
assert.equal(check("--write").status, 0);
assert.equal(get(baseline), losses);

// Preserve each declaration's own allowance, including through adoption and
// a rewrite. A different reader or enclosing item has no claim on it.
const fixture = name => {
  const place = fresh(name);
  const file = f => path.join(place, f);
  const save = (f, body) => fs.writeFileSync(file(f), body);
  const read = () => JSON.parse(fs.readFileSync(file(baseline), "utf8"));
  const record = () => { git(place, "add", "-A"); git(place, "commit", "-qm", "source"); };
  const expect = (status, ...args) => {
    const result = run(place, path.join(root, "scripts/shape.mjs"), cfg, ...args);
    assert.equal(result.status, status, name + " " + args.join(" ") + "\n" + result.out);
    if (status) assert.ok(mended(result.out, { from: place }), result.out);
    return result.out;
  };
  const repeat = () => {
    expect(0, "--write");
    const once = read();
    expect(0);
    expect(0, "--write");
    assert.deepEqual(read(), once);
    return once;
  };
  for (const folder of ["checks", "src"]) fs.mkdirSync(file(folder));
  save(cfg, config());
  save(baseline, lostBaseline);
  return { save, read, record, expect, repeat, file, git: (...args) => git(place, ...args) };
};
const src = "src/source.rs", dest = "src/renamed.rs";
const enclosed = (scope, n) => `const ${scope}: () = { ${branchy(n)} };`;
{
  const { save, record, expect, read, repeat } = fixture("owners");
  save(src, enclosed("A", 16) + enclosed("B", 15));
  record();
  for (const adopted of [false, true]) {
    save(src, enclosed("B", 16));
    assert.match(expect(1), /16 branch points/);
    expect(0, "--write");
    assert.deepEqual(read().listed, {});
    if (!adopted) {
      save(baseline, lostBaseline);
      save(src, enclosed("A", 16) + enclosed("B", 15));
      assert.equal(Object.keys(repeat().listed).length, 1);
      record();
    }
  }
}
{
  const { save, record, expect, repeat, git: change } = fixture("move");
  const body = enclosed("A", 16);
  save(src, body);
  record();
  repeat();
  record();
  change("mv", src, dest);
  expect(0);
  save(src, body);
  expect(1);
  change("add", src);
  change("rm", "-q", src);
  save(dest, enclosed("B", 16));
  expect(1);
  save(dest, body);
  assert.deepEqual(Object.keys(repeat().listed), [`function: ${dest}#work`]);
  save("src/copy.rs", body);
  expect(1);
}
for (const [from, into] of [[src, "src/other.js"], ["src/other.js", dest]]) {
  const { save, record, expect, repeat, read, git: change } = fixture("reader-" + path.extname(from));
  const source = f => f.endsWith(".rs") ? branchy() : long("work", 61);
  save(from, source(from));
  record();
  repeat();
  record();
  save(into, source(into));
  change("rm", "-q", from);
  expect(1);
  expect(0, "--write");
  assert.deepEqual(read().listed, {});
  expect(1);
}
{
  const { save, file, record, expect, repeat, git: change } = fixture("checkout");
  save(".gitattributes", "*.rs text eol=crlf\n");
  save(src, "fn unfinished(\n");
  record();
  fs.unlinkSync(file(src));
  change("checkout", "--", src);
  assert.equal(fs.readFileSync(file(src), "utf8"), "fn unfinished(\r\n");
  assert.equal(change("status", "--porcelain"), "");
  expect(0);
  assert.deepEqual(repeat().listed, { [`lost: ${src}`]: true });
  record();
  save(src, "fn edited(\r\n");
  expect(1);
  expect(1, "--write");
}
{
  const { save, record, expect, read, repeat } = fixture("exception");
  const original = enclosed("A", 15) + enclosed("B", 16);
  save(src, original);
  record();
  repeat();
  record();
  const borrow = "fn f(raw:u32){let _ = &raw;}";
  save(dest, borrow);
  assert.match(expect(1), /grown/);
  expect(1, "--write");
  const loss = "lost: " + dest;
  const grown = { [loss]: "The installed grammar cannot parse a borrow of raw." };
  save(baseline, JSON.stringify({ ...read(), grown }));
  const accepted = repeat();
  assert.equal(accepted.listed[loss], true);
  assert.deepEqual(accepted.grown, grown);
  assert.equal(accepted.listed[`function: ${src}#work`].branches, 16);
  record();
  save(dest, borrow + "\nfn unknown(");
  expect(1);
  expect(1, "--write");
  assert.deepEqual(read(), accepted);
  save(dest, borrow);
  save(src, borrow);
  const review = { ...grown, ["lost: " + src]: "The same grammar limitation affects the original function." };
  save(baseline, JSON.stringify({ ...accepted, grown: review }));
  const preserved = repeat();
  assert.equal(preserved.listed[`function: ${src}#work`].branches, 16);
  assert.equal(preserved.listed["lost: " + src], true);
  assert.deepEqual(preserved.functionPositions, accepted.functionPositions);
  const moved = structuredClone(preserved);
  moved.functionPositions[`function: ${src}#work`][1] = "other";
  save(baseline, JSON.stringify(moved));
  expect(1);
  save(baseline, JSON.stringify(preserved));
  record();
  save(src, enclosed("A", 15) + enclosed("C", 16));
  expect(1);
  save(src, original);
  expect(0);
  assert.deepEqual(repeat(), accepted);
  save(dest, Buffer.from([255]));
  save(baseline, JSON.stringify({ ...accepted, grown: { [loss]: "A different reason." } }));
  expect(1);
  expect(1, "--write");
}

{
  const { save, record, expect, repeat } = fixture("split");
  const moved = enclosed("A", 16), rest = "fn stay() {}";
  save(src, moved + rest);
  record();
  const original = repeat();
  record();
  save(src, rest);
  save(dest, moved);
  expect(0);
  const next = repeat();
  assert.deepEqual(next.listed, { [`function: ${dest}#work`]: original.listed[`function: ${src}#work`] });
  save(src, moved + rest);
  expect(1);
}
// Git converts the 200,000-character blob to 210,000 on checkout. The
// parser's limit still applies after restoring Rust's LF representation.
{
  const { save, file, record, expect, repeat, read, git: change } = fixture("limit");
  save(".gitattributes", "*.rs text eol=crlf\n");
  const lf = (branchy() + "\n".repeat(9999)).padEnd(199999) + "\n";
  save(src, lf);
  record();
  fs.unlinkSync(file(src));
  change("checkout", "--", src);
  assert.equal(change("status", "--porcelain"), "");
  assert.equal(Number(change("cat-file", "-s", "HEAD:" + src)), lf.length);
  const checkout = fs.readFileSync(file(src), "utf8");
  assert.equal(checkout.length, 210000);
  assert.match(expect(0), /1 of 1 files measured, 1 function/);
  const adopted = repeat();
  assert.equal(adopted.listed[`function: ${src}#work`].branches, 16);
  record();
  save(src, checkout + " ");
  assert.match(expect(1), /1 unread/);
  expect(1, "--write");
  assert.deepEqual(read(), adopted);
}
// The file was renamed in an earlier change without updating its list.
// Carry the compact slot, the owner and its limit through a reviewed gap.
{
  const { save, record, expect, repeat, read, git: change } = fixture("renamed-gap");
  const body = enclosed("A", 15) + enclosed("B", 16);
  save(src, body);
  record();
  const original = repeat();
  record();
  change("mv", src, dest);
  expect(0);
  record();
  save(dest, "fn f(raw:u32){let _ = &raw;}");
  expect(1, "--write");
  const loss = "lost: " + dest;
  save(baseline, JSON.stringify({ ...read(), grown: { [loss]: "The grammar cannot parse a borrow of raw." } }));
  const gap = repeat();
  const before = `function: ${src}#work`, after = `function: ${dest}#work`;
  assert.deepEqual(gap.listed, { [after]: original.listed[before], [loss]: true });
  assert.deepEqual(gap.functionPositions, { [after]: original.functionPositions[before] });
  record();
  save(dest, enclosed("A", 15) + enclosed("C", 16));
  expect(1);
  save(dest, body);
  expect(0);
  assert.deepEqual(repeat().listed, { [after]: original.listed[before] });
}

// A committed restoration can still carry the reviewed gap. The push
// and next PR must use the same owner and slot as the original verdict.
{
  const { save, read, record, expect, repeat } = fixture("restored-push");
  const body = enclosed("A", 15) + enclosed("B", 16);
  save(src, body);
  record();
  repeat();
  record();
  save(src, "fn f(raw:u32){let _ = &raw;}");
  save(baseline, JSON.stringify({ ...read(), grown: { ["lost: " + src]: "Grammar cannot parse a borrow of raw." } }));
  repeat();
  record();
  save(src, body);
  expect(0);
  record();
  env.SHAPE_BASE = "";
  expect(0);
  env.SHAPE_BASE = "HEAD";
  expect(0);
}
// The sparse list alone cannot distinguish a move from growth at the
// quiet neighbour. Require a rewrite before the PR may pass, then check
// the push with no base and the next PR with the new base.
{
  const { save, file, record, expect, repeat, git: change } = fixture("sparse");
  const quiet = "src/other.rs";
  save(src, branchy());
  save(quiet, branchy(15));
  record();
  repeat();
  record();
  change("mv", src, dest);
  assert.match(expect(1), /--write/);
  assert.deepEqual(Object.keys(repeat().listed), [`function: ${dest}#work`]);
  record();
  for (const base of ["", "HEAD"]) {
    env.SHAPE_BASE = base;
    expect(0);
    save(src, branchy());
    assert.match(expect(1), /16 branch points/);
    fs.unlinkSync(file(src));
  }
}
// A proven improvement retires the allowance before a reviewed loss.
// Both a renamed file and one left in place remain below the marks.
{
  const { save, read, record, expect, repeat, git: change } = fixture("quiet-gap");
  const fixed = "src/fixed.rs";
  const method = (owner, n) => `impl ${owner} { ${branchy(n)} }`;
  save(src, method("A", 16));
  save(fixed, method("B", 16));
  record();
  repeat();
  record();
  change("mv", src, dest);
  save(dest, method("A", 15));
  save(fixed, method("B", 15));
  expect(0);
  record();
  const grown = {};
  for (const name of [dest, fixed]) {
    save(name, "fn f(raw:u32){let _ = &raw;}");
    grown["lost: " + name] = "Grammar cannot parse this borrow of raw.";
  }
  save(baseline, JSON.stringify({ ...read(), grown }));
  const gap = repeat();
  assert.deepEqual(gap.listed, { ["lost: " + dest]: true, ["lost: " + fixed]: true });
  assert.equal(gap.functionPositions, undefined);
  record();
  save(dest, method("A", 16));
  save(fixed, method("B", 16));
  const failed = expect(1);
  for (const name of [dest, fixed]) assert.ok(failed.includes(name), failed);
  save(dest, method("A", 15));
  save(fixed, method("B", 15));
  expect(0);
  assert.deepEqual(repeat().listed, {});
}

// Only the compact key of the second method changes when a comment
// takes the first across 60 lines. Exercise both directions together.
{
  const { save, record, expect, read, repeat } = fixture("restored-length");
  const methods = (lines, owner = "B") =>
    `impl A { ${branchy(15).replace(" { ", " { " + "// detail\n".repeat(lines - 1))} } impl ${owner} { ${branchy()} }`;
  const first = `function: ${src}#work`, second = `function: ${dest}#work`;
  save(src, methods(60));
  save(dest, methods(61));
  record();
  expect(0, "--write");
  assert.deepEqual(read().functionPositions, { [first]: [2, "B"], [second + "#2"]: [2, "B"] });
  record();
  const grown = {};
  for (const name of [src, dest]) {
    save(name, "fn f(raw:u32){let _ = &raw;}");
    grown["lost: " + name] = "Grammar cannot parse the borrow of raw.";
  }
  save(baseline, JSON.stringify({ ...read(), grown }));
  expect(0, "--write");
  record();
  save(src, methods(61, "C"));
  save(dest, methods(60));
  assert.match(expect(1), /16 branch points/);
  save(src, methods(61));
  expect(0);
  const restored = repeat();
  assert.deepEqual(restored.functionPositions, { [first + "#2"]: [2, "B"], [second]: [2, "B"] });
  record();
  env.SHAPE_BASE = "";
  expect(0);
  env.SHAPE_BASE = "HEAD";
  expect(0);
}

// Two match arms can bind the same name. Retire the deleted declaration
// alone, even when its surviving sibling now occupies the first position.
{
  const { save, read, record, expect, repeat, git: change } = fixture("match-arms");
  const arms = (a, b) => `fn caller(v: u8) { match v {
    ${a ? `x if x == 0 => { ${branchy(a)} },` : ""}
    x => { ${b ? branchy(b) : ""} }
  } }`;
  const id = `function: ${src}#work`, other = `function: ${dest}#work`;
  save(src, arms(15, 16));
  save(dest, arms(16, 15));
  record();
  for (const adopted of [false, true]) {
    save(src, arms(0, 16));
    save(dest, arms(0, 16));
    assert.match(expect(1), /renamed\.rs#work .*16 branch points/);
    expect(0, "--write");
    assert.deepEqual(Object.keys(read().listed), [id]);
    if (!adopted) {
      save(src, arms(15, 16));
      save(dest, arms(16, 15));
      save(baseline, lostBaseline);
      const original = repeat();
      assert.equal(original.functionPositions[id][0], 2);
      assert.equal(original.functionPositions[other][0], 1);
      record();
    }
  }
  change("checkout", "--", baseline);
  save(dest, arms(16, 0));
  expect(0);
  const kept = repeat();
  assert.equal(kept.functionPositions[id][0], 1);
  assert.equal(kept.listed[id].branches, 16);
  assert.equal(kept.listed[other].branches, 16);
  record();
  env.SHAPE_BASE = "";
  expect(0);
  env.SHAPE_BASE = "HEAD";
  save(src, arms(15, 16));
  expect(0);
  assert.equal(repeat().functionPositions[id][0], 2);
}

// Match the two files independently, then remove one of two matches on
// the same input. A rewrite must retire just the deleted declaration.
{
  const { save, record, expect, repeat } = fixture("same-input");
  const use = (guard, n) => `match v { x if x == ${guard} => { ${branchy(n)} }, _ => {} }`;
  const call = (...matches) => `fn caller(v: u8) { ${matches.join(" ")} }`;
  save(src, call(use(0, 16)));
  save(dest, call(use(1, 17)));
  record();
  save(src, call(use(2, 16)));
  save(dest, call(use(3, 17)));
  expect(0);
  const a = `function: ${src}#work`, b = `function: ${dest}#work`;
  const kept = repeat();
  assert.equal(kept.listed[a].branches, 16);
  assert.equal(kept.listed[b].branches, 17);
  record();
  save(src, call(use(0, 15), use(2, 16)));
  save(dest, call(use(3, 17), use(2, 15)));
  const pair = repeat();
  assert.equal(pair.functionPositions[a][0], 2);
  assert.equal(pair.functionPositions[b][0], 1);
  record();
  save(src, call(use(2, 16)));
  save(dest, call(use(2, 17)));
  assert.match(expect(1), /renamed\.rs#work .*17 branch points/);
  save(dest, call(use(2, 15)));
  const left = repeat();
  assert.deepEqual(Object.keys(left.listed), [a]);
  assert.equal(left.functionPositions[a][0], 1);
  record();
  env.SHAPE_BASE = "";
  expect(0);
  env.SHAPE_BASE = "HEAD";
  expect(0);
  save(dest, call(use(2, 16)));
  expect(1);
}

// A first project with just Rust. No registry access, no build and no test command.
const first = fresh("rust");
for (const folder of ["checks", "src"]) fs.mkdirSync(path.join(first, folder));
fs.writeFileSync(path.join(first, cfg), config());
fs.writeFileSync(path.join(first, "src/lib.rs"), branchy());
env.SHAPE_BASE = "";
const start = run(first, path.join(root, "scripts/shape.mjs"), cfg, "--first");
assert.equal(start.status, 0, start.out);
const saved = fs.readFileSync(path.join(first, baseline), "utf8");
assert.deepEqual(Object.keys(JSON.parse(saved).listed), ["function: src/lib.rs#work"]);

// Simulate the registry not answering (#654). The missing reader can neither
// lend the project's old entry nor erase it. Checks off the parser still run.
const copy = path.join(tmp, "copy");
for (const part of ["scripts", ".packages/parser"]) fs.cpSync(path.join(root, part), path.join(copy, part),
  { recursive: true, filter: f => path.basename(f) !== "node_modules" });
fs.mkdirSync(path.join(copy, "tests"));
const unavailable = (...args) => run(first, path.join(copy, "scripts/shape.mjs"), cfg, ...args);
delete env.CORE_PACKAGES_UNREACHED;
const missing = unavailable();
assert.notEqual(missing.status, 0, missing.out);
assert.match(missing.out, /0 of 1 files measured.*1 unread/);
assert.match(missing.out, /could not load the Rust grammar/);
assert.ok(mended(missing.out, { from: first }), missing.out);
env.CORE_PACKAGES_UNREACHED = "1";
const skipped = unavailable();
assert.equal(skipped.status, 0, skipped.out);
assert.match(skipped.out, /0 of 1 files measured.*1 unread/);
assert.match(skipped.out, /rust-tree.*1 entry.*kept/);
for (const [here, there] of [["a", "b"], ["b", "a"]]) {
  fs.writeFileSync(path.join(first, `src/${here}.js`), `import "./${there}.js";`);
}
const incomplete = unavailable();
assert.notEqual(incomplete.status, 0, incomplete.out);
assert.match(incomplete.out, /cycle between files/);
assert.notEqual(unavailable("--write").status, 0);
assert.equal(fs.readFileSync(path.join(first, baseline), "utf8"), saved);
delete env.CORE_PACKAGES_UNREACHED;
fs.writeFileSync(path.join(copy, "scripts/await-reply.mjs"), "export const awaitReply = () => ({});");
const alone = fresh("worker");
for (const folder of ["checks", "src"]) fs.mkdirSync(path.join(alone, folder));
fs.writeFileSync(path.join(alone, cfg), config());
fs.writeFileSync(path.join(alone, "src/lib.rs"), branchy());
const noReply = run(alone, path.join(copy, "scripts/shape.mjs"), cfg, "--first");
assert.notEqual(noReply.status, 0, noReply.out);
assert.match(noReply.out, /thread signalled/);
assert.ok(mended(noReply.out, { from: alone }));
assert.equal(fs.existsSync(path.join(alone, baseline)), false);
git(alone, "add", "src/lib.rs");
fs.unlinkSync(path.join(alone, "src/lib.rs"));
const absent = run(alone, path.join(root, "scripts/shape.mjs"), cfg, "--first");
assert.notEqual(absent.status, 0, absent.out);
assert.ok(mended(absent.out, { from: alone }));
assert.equal(fs.existsSync(path.join(alone, baseline)), false);
console.log("ok   Conditional Rust adoption, fresh and repeated writes, mixed and unread files");
